/**
 * INV-KART-DURUM-1..2 — scripts/board/kart-durum.cjs ve kancadaki tazeleme eki (ALT-326).
 *
 * Betik, yeni sitenin "bekleyen menü sayfası" listesindeki (apps/site/e2e/bekleyen-menu.ts) URN kartlarının durumunu Kanban'ın yerel
 * SQLite'ından SALT OKUYUP commit'li bir dosyaya (apps/site/e2e/kart-durum.json) yazar; `--dogrula` dosyayı panonun şimdiki okumasıyla
 * karşılaştırır. Canlı menü testi bu dosyaya dayanarak "bilinen bekleyen sayfa" ile "kırmızı"yı ayırır: dosya yalan söylerse kapı gevşer.
 * Sahte pano dosyası (geçici sqlite) kullanılır; gerçek pano okunmaz. Sözleşme: ölçemediğinde sessiz yeşil YOK (çıkış 3), pano YAZILMAZ,
 * kartlar kimlikle eşlenir, belirsiz numara tahmin edilmez, Done kartta completedAt zorunlu.
 *
 * Eşlik testleri (DB'siz) apps/site/e2e/bekleyen-menu.test.ts'tedir (INV-YENI-SITE-MENU-2).
 */
import { execFileSync, spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const require_ = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '..', '..', '..')
const BETIK = path.join(KOK, 'scripts', 'board', 'kart-durum.cjs')
const KANCA = path.join(KOK, '.claude', 'hooks', 'kanban-tutarlilik-onarimi.cjs')

interface Kart {
  id: string
  title: string
  columnId: string
  status: string
  priority?: string
  completedAt?: string
  archived?: boolean
}
interface Dosya {
  surum: number
  generatedAt: string
  hash: string
  kartlar: Array<{ urn: string; id: string; numara: string; sutun: string; columnId: string; durum: string; acik: boolean; completedAt: string | null }>
}
interface Betik {
  hashHesapla: (kartlar: unknown[]) => string
  dosyaSorunlari: (dosya: unknown, secenek?: { beklenenUrnler?: string[] }) => string[]
  baslikNumarasi: (baslik: string) => string | null
  CIKIS: { TAMAM: number; KIRMIZI: number; KULLANIM: number; OLCULEMEDI: number }
}
const betik = require_(BETIK) as Betik

interface Veritabani {
  exec(sql: string): void
  prepare(sql: string): { run(...a: unknown[]): unknown }
  close(): void
}
// @types/node bu sürümde node:sqlite'ı tanımıyor; yalnız kullanılan yüzey elle yazıldı (kanban-anlik.test.ts ile aynı).
const { DatabaseSync } = require_('node:sqlite') as { DatabaseSync: new (yol: string) => Veritabani }

const SUTUNLAR = [
  { id: 'backlog', title: 'Backlog' },
  { id: 'todo', title: 'To Do' },
  { id: 'in-progress', title: 'In Progress' },
  { id: 'review', title: 'Review' },
  { id: 'done', title: 'Done' },
]
const MENU = `import { x } from 'y'

export const BEKLEYEN_MENU: Readonly<Record<string, string>> = {
  // Markalar
  '/tr/markalar': 'URN-202',
  '/en/brands': 'URN-202',
  // Bilgi Merkezi
  '/tr/bilgi-merkezi': 'URN-204',
}

export const BASKA = 1
`
const A = (o: Partial<Kart> = {}): Kart => ({ id: 'kart-a', title: 'URN-202 · Markalar listesi', columnId: 'backlog', status: 'pending', ...o })
const B = (o: Partial<Kart> = {}): Kart => ({ id: 'kart-b', title: 'URN-204 · Bilgi merkezi', columnId: 'backlog', status: 'pending', ...o })
const ILGISIZ: Kart = { id: 'kart-x', title: 'URN-999 · İlgisiz', columnId: 'backlog', status: 'pending' }

let klasor = ''
let db = ''
let menu = ''
let cikti = ''

function panoKur(kartlar: Kart[], yol = db): void {
  fs.rmSync(yol, { force: true })
  const d = new DatabaseSync(yol)
  d.exec('create table kanban_boards (id text primary key, payload text, revision integer, updated_at text)')
  const pano = { id: 'p1', title: 'Pano', columns: SUTUNLAR, tasks: kartlar }
  d.prepare('insert into kanban_boards values (?,?,?,?)').run('p1', JSON.stringify(pano), 1, 'x')
  d.close()
}

function kos(...args: string[]): { kod: number | null; cikti: string } {
  const r = spawnSync(process.execPath, [BETIK, '--db', db, '--menu', menu, '--cikti', cikti, ...args], { encoding: 'utf8', timeout: 20000 })
  return { kod: r.status, cikti: `${r.stdout}${r.stderr}` }
}

const dosyaOku = (): Dosya => JSON.parse(fs.readFileSync(cikti, 'utf8')) as Dosya
const sha = (yol: string): string => crypto.createHash('sha256').update(fs.readFileSync(yol)).digest('hex')
const SIMDI_1 = '2026-12-16T10:00:00.000Z'
const SIMDI_2 = '2026-12-17T10:00:00.000Z'

beforeAll(() => {
  klasor = fs.mkdtempSync(path.join(os.tmpdir(), 'kart-durum-'))
  db = path.join(klasor, '_kanban.sqlite')
  menu = path.join(klasor, 'bekleyen-menu.ts')
  cikti = path.join(klasor, 'kart-durum.json')
  fs.writeFileSync(menu, MENU, 'utf8')
})
afterAll(() => fs.rmSync(klasor, { recursive: true, force: true }))
beforeEach(() => {
  fs.rmSync(cikti, { force: true })
  panoKur([A(), B(), ILGISIZ])
})

describe('INV-KART-DURUM-1 · --yaz', () => {
  it('yalnız bekleyen listedeki URN\'leri yazar (ilgisiz kart girmez), alanlar kanonik, hash içerikle tutarlı', () => {
    const r = kos('--yaz', '--simdi', SIMDI_1)
    expect(r.kod, r.cikti).toBe(0)
    const d = dosyaOku()
    expect(d.kartlar.map((k) => k.urn)).toEqual(['URN-202', 'URN-204'])
    expect(d.kartlar[0]).toEqual({ urn: 'URN-202', id: 'kart-a', numara: 'URN-202', sutun: 'Backlog', columnId: 'backlog', durum: 'pending', acik: true, completedAt: null })
    expect(d.generatedAt).toBe(SIMDI_1)
    expect(d.hash).toBe(betik.hashHesapla(d.kartlar))
    expect(betik.dosyaSorunlari(d, { beklenenUrnler: ['URN-202', 'URN-204'] })).toEqual([])
  })

  it('hash generatedAt\'tan BAĞIMSIZ (aynı içerik, farklı zaman → aynı hash); kart durumu değişince hash DEĞİŞİR', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    const bir = dosyaOku()
    kos('--yaz', '--simdi', SIMDI_2)
    const iki = dosyaOku()
    expect(iki.generatedAt).toBe(SIMDI_2)
    expect(iki.hash).toBe(bir.hash)
    panoKur([A({ columnId: 'done', status: 'completed', completedAt: '2026-12-16T09:00:00.000Z' }), B(), ILGISIZ])
    kos('--yaz', '--simdi', SIMDI_2)
    expect(dosyaOku().hash).not.toBe(bir.hash)
  })

  it('Done kart: acik=false ve completedAt panodan; açık kartta completedAt her zaman null (Done\'dan geri alınan eski tarih girmez)', () => {
    panoKur([A({ columnId: 'done', status: 'completed', completedAt: '2026-12-16T09:00:00.000Z' }), B({ completedAt: '2026-11-01T00:00:00.000Z' }), ILGISIZ])
    expect(kos('--yaz', '--simdi', SIMDI_1).kod).toBe(0)
    const [a, b] = dosyaOku().kartlar
    expect(a).toMatchObject({ urn: 'URN-202', acik: false, sutun: 'Done', completedAt: '2026-12-16T09:00:00.000Z' })
    expect(b).toMatchObject({ urn: 'URN-204', acik: true, completedAt: null })
  })

  it('Done kartta completedAt YOKSA üretim reddedilir (tarih uydurulmaz) ve dosyaya dokunulmaz', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    const once = sha(cikti)
    panoKur([A({ columnId: 'done', status: 'archived' }), B(), ILGISIZ])
    const r = kos('--yaz', '--simdi', SIMDI_2)
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('completedAt yok')
    expect(sha(cikti)).toBe(once)
  })

  it('arşivli ama Done sütununda olmayan kart belirsizdir: üretim reddedilir', () => {
    panoKur([A({ status: 'archived' }), B(), ILGISIZ])
    const r = kos('--yaz')
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('arşivli ama Done sütununda değil')
    expect(fs.existsSync(cikti)).toBe(false)
  })

  it('panoda kartı olmayan URN: üretim reddedilir, dosya YAZILMAZ', () => {
    panoKur([A(), ILGISIZ])
    const r = kos('--yaz')
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('URN-204: panoda bu numarayla başlayan kart yok')
    expect(fs.existsSync(cikti)).toBe(false)
  })

  it('aynı numaralı birden çok kart BELİRSİZDİR: tahmin edilmez, kırmızı (numara tekil değil)', () => {
    panoKur([A(), B(), ILGISIZ, A({ id: 'kart-a2', title: 'URN-202 · başka pano kartı' })])
    const r = kos('--yaz')
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('2 kart bu numarayla başlıyor')
    expect(r.cikti).toContain('kart-a2')
    expect(fs.existsSync(cikti)).toBe(false)
  })

  it('kimlik kararlıdır: ilk bağlamadan sonra aynı numaralı yeni bir kart eklense bile dosyadaki KİMLİK korunur', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    panoKur([A(), B(), ILGISIZ, A({ id: 'kart-a2', title: 'URN-202 · sonradan açılan' })])
    const r = kos('--yaz', '--simdi', SIMDI_2)
    expect(r.kod, r.cikti).toBe(0)
    expect(dosyaOku().kartlar[0]!.id).toBe('kart-a')
  })

  it('arşivli kopya yoksayılır: arşivsiz tek kart varsa o seçilir; yalnız arşivli kopya varsa o kullanılır', () => {
    panoKur([A({ id: 'eski', status: 'archived', columnId: 'done', completedAt: '2026-10-01T00:00:00.000Z' }), A(), B(), ILGISIZ])
    expect(kos('--yaz').kod).toBe(0)
    expect(dosyaOku().kartlar[0]!.id).toBe('kart-a')
    panoKur([A({ id: 'sadece-arsiv', status: 'archived', columnId: 'done', completedAt: '2026-10-01T00:00:00.000Z' }), B(), ILGISIZ])
    fs.rmSync(cikti, { force: true })
    expect(kos('--yaz').kod).toBe(0)
    expect(dosyaOku().kartlar[0]).toMatchObject({ id: 'sadece-arsiv', acik: false })
  })

  it('--degisirse: içerik aynıysa dosyaya DOKUNMAZ (generatedAt de aynı kalır); durum değişince yeniden yazar', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    const once = sha(cikti)
    const r = kos('--yaz', '--degisirse', '--simdi', SIMDI_2)
    expect(r.kod).toBe(0)
    expect(r.cikti).toContain('değişmedi')
    expect(sha(cikti)).toBe(once)
    expect(dosyaOku().generatedAt).toBe(SIMDI_1)

    panoKur([A({ columnId: 'done', status: 'completed', completedAt: '2026-12-16T09:00:00.000Z' }), B(), ILGISIZ])
    const r2 = kos('--yaz', '--degisirse', '--simdi', SIMDI_2)
    expect(r2.kod).toBe(0)
    expect(r2.cikti).toContain('yeniden üretildi')
    expect(dosyaOku().generatedAt).toBe(SIMDI_2)
    expect(dosyaOku().kartlar[0]!.acik).toBe(false)
  })

  it('--degisirse bozuk/elle düzenlenmiş eski dosyayı "değişmedi" diye KORUMAZ: yeniden üretir', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    const d = dosyaOku()
    d.kartlar[0]!.acik = false
    fs.writeFileSync(cikti, JSON.stringify(d), 'utf8')
    expect(kos('--yaz', '--degisirse', '--simdi', SIMDI_2).cikti).toContain('yeniden üretildi')
    expect(betik.dosyaSorunlari(dosyaOku())).toEqual([])
  })

  it('panoya YAZMAZ: pano dosyasının baytları üretimden ve doğrulamadan sonra aynı', () => {
    const once = sha(db)
    kos('--yaz')
    kos('--dogrula')
    expect(sha(db)).toBe(once)
  })
})

describe('INV-KART-DURUM-1 · --dogrula', () => {
  it('dosya panoyla aynıyken çıkış 0 ve özet basılır', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    const r = kos('--dogrula')
    expect(r.kod, r.cikti).toBe(0)
    expect(r.cikti).toContain('doğrulandı')
  })

  it('FARK: kart Done olmuş ama dosya "açık" diyor → çıkış 1, fark alan alan basılır', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    panoKur([A({ columnId: 'done', status: 'completed', completedAt: '2026-12-16T09:00:00.000Z' }), B(), ILGISIZ])
    const r = kos('--dogrula')
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('URN-202: columnId dosyada "backlog", panoda "done"')
    expect(r.cikti).toContain('URN-202: acik dosyada true, panoda false')
    expect(r.cikti).not.toContain('URN-204')
  })

  it('FARK: kart panodan silinmiş ya da başlığı başka numaraya çevrilmiş → kırmızı (kart kimlikle aranır, numarayla değil)', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    panoKur([B(), ILGISIZ])
    expect(kos('--dogrula').cikti).toContain('URN-202: kart kart-a panoda YOK')
    panoKur([A({ title: 'URN-777 · yeniden numaralandı' }), B(), ILGISIZ])
    const r = kos('--dogrula')
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('başlığı bu numarayla başlamıyor')
  })

  it('FARK: aynı numaralı yeni bir kart açılsa bile doğrulama dosyadaki KİMLİKLİ karta bakar (numarayla bağlanmaz)', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    panoKur([A(), B(), ILGISIZ, A({ id: 'kart-a2', title: 'URN-202 · kopya', columnId: 'done', status: 'completed', completedAt: '2026-12-16T09:00:00.000Z' })])
    expect(kos('--dogrula').kod).toBe(0)
  })

  it('ELLE DÜZENLENMİŞ dosya: alan değişmiş, hash eski → çıkış 1; pano dosyası YOKKEN bile (DB\'siz kapı) 1, 3 değil', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    const d = dosyaOku()
    d.kartlar[0]!.columnId = 'done'
    d.kartlar[0]!.acik = false
    d.kartlar[0]!.completedAt = '2026-12-16T09:00:00.000Z'
    fs.writeFileSync(cikti, JSON.stringify(d, null, 2), 'utf8')
    const r = kos('--dogrula')
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('hash içerikle tutarsız')
    fs.rmSync(db, { force: true })
    expect(kos('--dogrula').kod).toBe(1)
  })

  it('ÖLÇÜLEMEDİ: pano dosyası yok → çıkış 3 ("geçti" DEĞİL, sessiz yeşil yok); --yaz da 3 ve dosyaya dokunmaz', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    const once = sha(cikti)
    fs.rmSync(db, { force: true })
    const dogrula = kos('--dogrula')
    expect(dogrula.kod).toBe(betik.CIKIS.OLCULEMEDI)
    expect(dogrula.cikti).toContain('ÖLÇÜLEMEDİ')
    expect(dogrula.cikti).toContain('"geçti" DEĞİLDİR')
    const yaz = kos('--yaz', '--simdi', SIMDI_2)
    expect(yaz.kod).toBe(3)
    expect(yaz.cikti).toContain('Dosyaya dokunulmadı')
    expect(sha(cikti)).toBe(once)
  })

  it('dosya yok ya da JSON değil → çıkış 1 (okunamayan dosya "geçti" sayılmaz)', () => {
    expect(kos('--dogrula').kod).toBe(1)
    fs.writeFileSync(cikti, '{ bozuk', 'utf8')
    expect(kos('--dogrula').kod).toBe(1)
  })

  it('bekleyen listeye URN eklenmiş ama dosya yenilenmemiş → çıkış 1 (liste ile dosya kümesi eşit olmalı)', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    fs.writeFileSync(menu, MENU.replace("'/tr/bilgi-merkezi': 'URN-204',", "'/tr/bilgi-merkezi': 'URN-204',\n  '/tr/belgeler': 'URN-205',"), 'utf8')
    const r = kos('--dogrula')
    fs.writeFileSync(menu, MENU, 'utf8')
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('bekleyen listede olup dosyada olmayan kart: URN-205')
  })

  it('bozuk liste biçimi (tanınmayan satır) sessizce atlanmaz: çıkış 1', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    fs.writeFileSync(menu, MENU.replace("'/tr/markalar': 'URN-202',", "...EK_ADRESLER,\n  '/tr/markalar': 'URN-202',"), 'utf8')
    const r = kos('--dogrula')
    fs.writeFileSync(menu, MENU, 'utf8')
    expect(r.kod).toBe(1)
    expect(r.cikti).toContain('tanınmayan satır')
  })

  it('ARC-425 BOŞ liste: --yaz boş kartlı dosya üretir, --dogrula pano OLMADAN da 0 verir (okunacak kart yok); dolu dosya + boş liste, bildirimsiz liste ve dosyasız boş liste çıkış 1', () => {
    const bos = MENU.replace(/\n {2}'\/[^\n]*/g, '') // girdi satırları gider, bildirim ve kapanış kalır
    expect(bos).not.toMatch(/'URN-/)
    fs.writeFileSync(menu, bos, 'utf8')
    try {
      const y = kos('--yaz', '--simdi', SIMDI_1)
      expect(y.kod, y.cikti).toBe(0)
      expect(dosyaOku().kartlar).toEqual([])
      fs.rmSync(db, { force: true }) // pano yok: boş listede pano okunmaz, ÖLÇÜLEMEDİ (3) olmaz
      const d = kos('--dogrula')
      expect(d.kod, d.cikti).toBe(0)
      // kart-durum.json'u olmayan boş liste kırmızıdır (dosya sessizce yok sayılmaz)
      fs.rmSync(cikti, { force: true })
      expect(kos('--dogrula').kod).toBe(1)
      // liste boşalmış ama dosyada eski kart kalmış → kırmızı
      fs.writeFileSync(menu, MENU, 'utf8')
      panoKur([A(), B(), ILGISIZ])
      kos('--yaz', '--simdi', SIMDI_1)
      fs.writeFileSync(menu, bos, 'utf8')
      const k = kos('--dogrula')
      expect(k.kod).toBe(1)
      expect(k.cikti).toContain('dosyada olup bekleyen listede olmayan kart')
      // bildirim yok ("liste boş göründü" ayrıştırma hatası) → kırmızı
      fs.writeFileSync(menu, 'export const BASKA = {\n}\n', 'utf8')
      const b = kos('--dogrula')
      expect(b.kod).toBe(1)
      expect(b.cikti).toContain('bulunamadı')
    } finally {
      fs.writeFileSync(menu, MENU, 'utf8')
    }
  })
})

describe('INV-KART-DURUM-1 · kullanım', () => {
  it('kip verilmemiş, ikisi birden ya da bilinmeyen bayrak: çıkış 2 ve kullanım metni', () => {
    for (const args of [[], ['--yaz', '--dogrula'], ['--yaz', '--bilinmeyen']]) {
      const r = kos(...args)
      expect(r.kod, args.join(' ')).toBe(2)
      expect(r.cikti).toContain('kullanım')
    }
  })

  it('başlık numarası: bitişik harf eki ve numarasız başlık numara sayılmaz', () => {
    expect(betik.baslikNumarasi('URN-202 · x')).toBe('URN-202')
    expect(betik.baslikNumarasi('  urn-202: x')).toBe('URN-202')
    expect(betik.baslikNumarasi('URN-202a · x')).toBeNull()
    expect(betik.baslikNumarasi('Başlık URN-202')).toBeNull()
  })
})

describe('INV-KART-DURUM-1 · K1 salt okunur pano · K3 hata yolları', () => {
  const kaynak = fs.readFileSync(BETIK, 'utf8')
  const yorumsuz = (kod: string): string => kod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  /** Betik kaynağında panoyu YAZMA riski taşıyan her şey: readOnly olmayan DatabaseSync, yazan SQL. Boş dizi = salt okunur. */
  function yazmaRiskleri(kod: string): string[] {
    const k = yorumsuz(kod)
    const sorun: string[] = []
    const acilislar = [...k.matchAll(/new DatabaseSync\(([^)]*)\)/g)]
    if (acilislar.length === 0) sorun.push('new DatabaseSync( bulunamadı: pano okuması kaynakta görünmüyor')
    for (const a of acilislar) if (!/readOnly:\s*true/.test(a[1] ?? '')) sorun.push(`DatabaseSync readOnly: true olmadan açılıyor: (${(a[1] ?? '').trim()})`)
    for (const s of k.matchAll(/\.(exec|prepare)\(\s*(['"`])([\s\S]*?)\2/g)) {
      if (/\b(insert|update|delete|drop|create|alter|replace|attach|vacuum|reindex)\b/i.test(s[3] ?? '')) sorun.push(`yazabilen SQL: ${(s[3] ?? '').slice(0, 60)}`)
    }
    return sorun
  }

  it('K1: pano YALNIZ readOnly: true ile açılır ve yazabilen SQL yoktur (kaynak taraması; baytların aynı kalması ayrıca ölçülür)', () => {
    expect(yazmaRiskleri(kaynak)).toEqual([])
  })

  it('K1 SABOTAJ: readOnly kaldırılırsa/false olursa ya da yazan SQL eklenirse denetleyici AYRIŞIR', () => {
    expect(kaynak.includes('new DatabaseSync(yol, { readOnly: true })'), 'sabotaj hedefi kaynakta yok; kaynak değişti, sabotajı güncelle').toBe(true)
    expect(yazmaRiskleri(kaynak.replace('new DatabaseSync(yol, { readOnly: true })', 'new DatabaseSync(yol)')).length).toBeGreaterThan(0)
    expect(yazmaRiskleri(kaynak.replace('readOnly: true', 'readOnly: false')).length).toBeGreaterThan(0)
    expect(yazmaRiskleri(kaynak.replace("veritabani.exec('PRAGMA busy_timeout = 3000')", "veritabani.exec('insert into kanban_boards values (1)')")).length).toBeGreaterThan(0)
    expect(yazmaRiskleri('const x = 1')).toContain('new DatabaseSync( bulunamadı: pano okuması kaynakta görünmüyor')
    // yorumdaki "insert" ya da "new DatabaseSync(x)" sayılmaz
    expect(yazmaRiskleri("// new DatabaseSync(x) insert\nconst d = new DatabaseSync(yol, { readOnly: true })")).toEqual([])
  })

  it('K3: pano içeriği JSON değilse ÖLÇÜLEMEDİ (çıkış 3) olur, "beklenmeyen hata" (1) değil; --yaz dosyaya dokunmaz', () => {
    kos('--yaz', '--simdi', SIMDI_1)
    const once = sha(cikti)
    fs.rmSync(db, { force: true })
    const d = new DatabaseSync(db)
    d.exec('create table kanban_boards (id text primary key, payload text, revision integer, updated_at text)')
    d.prepare('insert into kanban_boards values (?,?,?,?)').run('p1', 'bozuk{ bu JSON değil', 1, 'x')
    d.close()
    const y = kos('--yaz', '--simdi', SIMDI_2)
    expect(y.kod, y.cikti).toBe(3)
    expect(y.cikti).toMatch(/ÖLÇÜLEMEDİ.*pano/)
    expect(y.cikti).not.toMatch(/beklenmeyen hata/)
    const v = kos('--dogrula')
    expect(v.kod, v.cikti).toBe(3)
    expect(sha(cikti)).toBe(once)
  })

  it('K3: --yaz yarıda kalırsa (hedef yeniden adlandırılamıyor) geçici dosya SİLİNİR; sessiz çöp bırakılmaz', () => {
    const hedef = path.join(klasor, 'hedef-dizin.json')
    fs.rmSync(hedef, { recursive: true, force: true })
    fs.mkdirSync(hedef)
    fs.writeFileSync(path.join(hedef, 'dolu'), 'x', 'utf8') // dolu dizine rename edilemez
    try {
      const r = spawnSync(process.execPath, [BETIK, '--db', db, '--menu', menu, '--cikti', hedef, '--yaz', '--simdi', SIMDI_1], { encoding: 'utf8', timeout: 20000 })
      expect(r.status, `${r.stdout}${r.stderr}`).toBe(1)
      expect(fs.readdirSync(klasor).filter((a) => a.endsWith('.tmp')), 'geçici dosya kaldı').toEqual([])
    } finally {
      fs.rmSync(hedef, { recursive: true, force: true })
    }
  })

  it('K3: iptal edilmiş (Done + arşivli + completedAt yok) liste kartı REDDEDİLİR ve ne yapılacağı açık söylenir: adresi başka karta bağla ya da menüden çıkar', () => {
    panoKur([A({ columnId: 'done', status: 'archived' }), B(), ILGISIZ])
    const y = kos('--yaz', '--simdi', SIMDI_1)
    expect(y.kod, y.cikti).toBe(1)
    expect(y.cikti).toContain('completedAt yok')
    expect(y.cikti).toContain('adresi başka karta bağla ya da menüden çıkar')
    expect(fs.existsSync(cikti)).toBe(false)
    // --dogrula yolu aynı mesajı verir (dosyadaki kart sonradan iptal edilirse)
    panoKur([A(), B(), ILGISIZ])
    expect(kos('--yaz', '--simdi', SIMDI_1).kod).toBe(0)
    panoKur([A({ columnId: 'done', status: 'archived' }), B(), ILGISIZ])
    const v = kos('--dogrula')
    expect(v.kod, v.cikti).toBe(1)
    expect(v.cikti).toContain('adresi başka karta bağla ya da menüden çıkar')
  })

  it('K3: Done ama ARŞİVSİZ ve completedAt yok kartta eski mesaj (iptal yönlendirmesi yalnız arşivlilerde)', () => {
    panoKur([A({ columnId: 'done', status: 'completed' }), B(), ILGISIZ])
    const y = kos('--yaz', '--simdi', SIMDI_1)
    expect(y.kod, y.cikti).toBe(1)
    expect(y.cikti).toContain('completedAt yok')
    expect(y.cikti).not.toContain('adresi başka karta bağla')
  })
})

describe('INV-KART-DURUM-2 · kanca eki: Done geçişinde kart-durum.json YALNIZ ALTYAPI worktree\'sinde ve temizse yazılır (ALT-326, O1 O2 K4)', () => {
  type Calistir = (args: string[]) => { status: number | null; stdout?: string; stderr?: string }
  interface Kanca {
    kartDurumuTazele: (k: { kartKimligi?: string }, secenek?: { kok?: string; calistir?: Calistir; git?: (args: string[]) => string }) => string | null
    onarimGerekli: (girdi: unknown) => { gerekli: boolean; doneGecisi?: boolean; kartKimligi?: string; sebep: string }
    agacDurumu: (kok: string, git?: (args: string[]) => string) => { tur: 'ana' | 'worktree' | 'bilinmiyor'; temiz: boolean | null; dal: string | null }
    gitOku: (kok: string, args: string[]) => string
  }
  const kanca = require_(KANCA) as Kanca

  type Tur = 'worktree' | 'ana' | 'gitYok'
  let kok = '' // kancanın çalıştığı ağaç
  let ana = '' // ana depo (worktree türünde kok'tan farklıdır)
  let n = 0
  const dosyaYolu = () => path.join(kok, 'apps', 'site', 'e2e', 'kart-durum.json')

  /** Yalnız ölçüm için git (testin kendi yardımcısı; kancanınki değil). */
  const git = (dizin: string, ...args: string[]): string =>
    execFileSync('git', ['-C', dizin, '-c', 'core.autocrlf=false', '-c', 'user.name=t', '-c', 'user.email=t@t.t', '-c', 'commit.gpgsign=false', ...args], {
      encoding: 'utf8',
      timeout: 30000,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

  const DONE_A = (o: Partial<Kart> = {}) => A({ columnId: 'done', status: 'completed', completedAt: '2026-12-16T09:00:00.000Z', ...o })

  /** Gerçek betiğin kopyasını geçici ağaca kurar; `tur`a göre ana depo, bağlı worktree ya da git'siz klasör olur. Dosya commit'li ve temiz başlar. */
  function agacKur(tur: Tur = 'worktree', jsonUret = true, kartlar: Kart[] = [A(), B(), ILGISIZ], dal?: string): void {
    panoKur(kartlar)
    n += 1
    ana = fs.mkdtempSync(path.join(klasor, 'agac-'))
    fs.mkdirSync(path.join(ana, 'scripts', 'board'), { recursive: true })
    fs.mkdirSync(path.join(ana, 'apps', 'site', 'e2e'), { recursive: true })
    fs.copyFileSync(BETIK, path.join(ana, 'scripts', 'board', 'kart-durum.cjs'))
    fs.writeFileSync(path.join(ana, 'apps', 'site', 'e2e', 'bekleyen-menu.ts'), MENU, 'utf8')
    if (jsonUret) betigiKos(ana, '--yaz', '--simdi', SIMDI_1)
    if (tur === 'gitYok') {
      kok = ana
      return
    }
    git(ana, 'init', '-q')
    git(ana, 'symbolic-ref', 'HEAD', 'refs/heads/master')
    git(ana, 'add', '-A')
    git(ana, 'commit', '-q', '-m', 'taban')
    if (tur === 'ana') {
      kok = ana
      return
    }
    kok = path.join(klasor, `wt-${n}`)
    git(ana, 'worktree', 'add', '-q', '-b', dal ?? `altyapi/wt-${n}`, kok)
  }
  function betigiKos(dizin: string, ...args: string[]): void {
    const r = spawnSync(process.execPath, [path.join(dizin, 'scripts', 'board', 'kart-durum.cjs'), '--db', db, ...args], { encoding: 'utf8', timeout: 20000 })
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(0)
  }
  /** Kancanın varsayılan çalıştırıcısı panoyu env ile bulur (test panosu). */
  function panoEnvIle<T>(is: () => T): T {
    const eski = process.env.VENTHUB_KANBAN_DB
    process.env.VENTHUB_KANBAN_DB = db
    try {
      return is()
    } finally {
      if (eski === undefined) delete process.env.VENTHUB_KANBAN_DB
      else process.env.VENTHUB_KANBAN_DB = eski
    }
  }
  const tazele = (kartKimligi: string): string | null => panoEnvIle(() => kanca.kartDurumuTazele({ kartKimligi }, { kok }))

  /**
   * Kancayı GERÇEK süreç olarak koşar (stdin → stdout, Y3): kopyası ağacın `.claude/hooks` dizinindedir ve kök o ağaçtır. `kopuk-baslat.cjs`
   * ile `kanca-sayac.cjs` ağaçta YOK: onarım süreci başlatılmaz, sayaç yazılmaz (kanca ikisini de try/catch ile atlar); yalnız Done eki ölçülür.
   */
  function kancayiKos(girdi: unknown, env: Record<string, string> = {}): { kod: number | null; cikti: string; hata: string } {
    const hedef = path.join(kok, '.claude', 'hooks', 'kanban-tutarlilik-onarimi.cjs')
    fs.mkdirSync(path.dirname(hedef), { recursive: true })
    fs.copyFileSync(KANCA, hedef)
    const ortam: NodeJS.ProcessEnv = { ...process.env, VENTHUB_KANBAN_DB: db, ...env }
    for (const vana of ['VENTHUB_KART_DURUM_KAPAT', 'VENTHUB_KANBAN_ONARIM_KAPALI']) if (!(vana in env)) delete ortam[vana]
    const r = spawnSync(process.execPath, [hedef], {
      input: typeof girdi === 'string' ? girdi : JSON.stringify(girdi),
      encoding: 'utf8',
      timeout: 30000,
      env: ortam,
      windowsHide: true,
    })
    return { kod: r.status, cikti: String(r.stdout ?? ''), hata: String(r.stderr ?? '') }
  }
  const KANBAN_ARACI = 'mcp__wrongstack-kanban__kanban_manage'
  const doneCagrisi = (o: Record<string, unknown> = {}) => ({
    tool_name: KANBAN_ARACI,
    tool_input: { action: 'move_task', taskId: 'kart-a', columnId: 'done', ...o },
    tool_response: { ok: true },
  })

  it('UÇTAN UCA (bağlı worktree + dosya temiz): listedeki kart Done olunca dosya YAZILIR, ana depo temiz kalır; satır "COMMIT + PR GEREKLİ" der; sonraki çağrı sessiz', () => {
    agacKur('worktree')
    panoKur([DONE_A(), B(), ILGISIZ])
    const satir = tazele('kart-a')
    expect(satir).toContain('URN-202')
    expect(satir).toContain('yeniden üretildi')
    expect(satir).toContain('COMMIT + PR GEREKLİ')
    expect(satir).toContain('commit/push yapmaz')
    const d = JSON.parse(fs.readFileSync(dosyaYolu(), 'utf8')) as Dosya
    expect(d.kartlar[0]).toMatchObject({ urn: 'URN-202', acik: false, completedAt: '2026-12-16T09:00:00.000Z' })
    expect(betik.dosyaSorunlari(d)).toEqual([])
    expect(git(kok, 'status', '--porcelain').trim()).toBe('M apps/site/e2e/kart-durum.json') // yazılan worktree'dedir
    expect(git(ana, 'status', '--porcelain').trim(), 'ana depo kirlendi').toBe('')
    // dosya artık güncel ve kirli: ikinci çağrı yazmaz, bağlama satır eklemez
    const once = sha(dosyaYolu())
    expect(tazele('kart-a')).toBeNull()
    expect(sha(dosyaYolu())).toBe(once)
  })

  it('O2 ANA DEPO: kart Done olsa bile dosyaya YAZILMAZ (ana ağaç kirlenmez); "bayat" satırı ALTYAPI worktree\'sini ve komutu söyler', () => {
    agacKur('ana')
    panoKur([DONE_A(), B(), ILGISIZ])
    const once = sha(dosyaYolu())
    const satir = tazele('kart-a')
    expect(satir).toContain('kart-durum.json bayat')
    expect(satir).toContain('URN-202')
    expect(satir).toContain("ALTYAPI worktree'sinde node scripts/board/kart-durum.cjs --yaz")
    expect(satir).toContain('ana depo')
    expect(sha(dosyaYolu()), 'ana depodaki dosya DEĞİŞTİ').toBe(once)
    expect(git(kok, 'status', '--porcelain').trim(), 'ana ağaç kirlendi').toBe('')
  })

  it("O2 worktree ama DOSYA KİRLİ (commit'lenmemiş değişiklik): üzerine YAZILMAZ; bayat satırı kirli olduğunu söyler", () => {
    agacKur('worktree')
    fs.appendFileSync(dosyaYolu(), '\n', 'utf8') // elle dokunulmuş
    panoKur([DONE_A(), B(), ILGISIZ])
    const kirli = sha(dosyaYolu())
    const satir = tazele('kart-a')
    expect(satir).toContain('kart-durum.json bayat')
    expect(satir).toContain("ALTYAPI worktree'sinde node scripts/board/kart-durum.cjs --yaz")
    expect(satir).toMatch(/commit'lenmemiş/)
    expect(sha(dosyaYolu()), 'kirli dosyanın üstüne yazıldı').toBe(kirli)
  })

  it('O2 ağaç türü BELİRLENEMİYORSA (git deposu değil): yazılmaz (fail-closed), satır belirlenemediğini söyler', () => {
    agacKur('gitYok')
    panoKur([DONE_A(), B(), ILGISIZ])
    const once = sha(dosyaYolu())
    const satir = tazele('kart-a')
    expect(satir).toContain('kart-durum.json bayat')
    expect(satir).toMatch(/belirlenemedi/)
    expect(sha(dosyaYolu())).toBe(once)
  })

  it('O2 ana depoda dosya GÜNCELSE (doğrulama 0) sessiz: gürültü yok', () => {
    agacKur('ana')
    expect(tazele('kart-a')).toBeNull()
  })

  it('agacDurumu: ana / bağlı worktree / git yok ayrımı, temizlik ve yol yazımı (sondaki ayırıcı, düz bölü) farkı sonucu değiştirmez', () => {
    agacKur('worktree')
    const wtDal = git(kok, 'rev-parse', '--abbrev-ref', 'HEAD').trim()
    expect(wtDal).toMatch(/^altyapi\/wt-\d+$/)
    expect(kanca.agacDurumu(kok)).toEqual({ tur: 'worktree', temiz: true, dal: wtDal })
    expect(kanca.agacDurumu(kok + path.sep)).toEqual({ tur: 'worktree', temiz: true, dal: wtDal })
    expect(kanca.agacDurumu(ana)).toEqual({ tur: 'ana', temiz: true, dal: 'master' })
    expect(kanca.agacDurumu(ana.split(path.sep).join('/') + '/')).toEqual({ tur: 'ana', temiz: true, dal: 'master' })
    fs.appendFileSync(path.join(kok, 'apps', 'site', 'e2e', 'kart-durum.json'), '\n', 'utf8')
    expect(kanca.agacDurumu(kok)).toMatchObject({ tur: 'worktree', temiz: false })
    // izlenmeyen (untracked) dosya da kirlidir: yeni dosya yazmak da "temiz değil" sayılır
    agacKur('worktree', false)
    fs.writeFileSync(dosyaYolu(), '{}', 'utf8')
    expect(kanca.agacDurumu(kok).temiz).toBe(false)
    agacKur('gitYok')
    expect(kanca.agacDurumu(kok)).toEqual({ tur: 'bilinmiyor', temiz: null, dal: null })
    // git çıktısı bozuksa da bilinmiyor
    expect(kanca.agacDurumu(kok, () => '')).toEqual({ tur: 'bilinmiyor', temiz: null, dal: null })
    expect(kanca.agacDurumu(kok, () => { throw new Error('git yok') })).toEqual({ tur: 'bilinmiyor', temiz: null, dal: null })
  })

  it('Y5 DAL KAPISI (gerçek git): yazma YALNIZ dalı `altyapi/` ile başlayan bağlı worktree\'de; başka dalda ya da ayrık HEAD\'de `--dogrula` ile bayatlık bildirilir ve dosyaya YAZILMAZ', () => {
    agacKur('worktree', true, [A(), B(), ILGISIZ], 'urun/menu-x')
    panoKur([DONE_A(), B(), ILGISIZ])
    const once = sha(dosyaYolu())
    expect(kanca.agacDurumu(kok)).toEqual({ tur: 'worktree', temiz: true, dal: 'urun/menu-x' })
    const satir = tazele('kart-a')
    expect(satir).toContain('kart-durum.json bayat')
    expect(satir).toContain('urun/menu-x')
    expect(satir).toContain('altyapi/')
    expect(sha(dosyaYolu()), 'altyapi/ dışındaki dalda dosya YAZILDI').toBe(once)
    expect(git(kok, 'status', '--porcelain').trim()).toBe('')
    // ayrık HEAD: dal adı yok, yazılmaz
    git(kok, 'checkout', '-q', '--detach')
    expect(kanca.agacDurumu(kok)).toEqual({ tur: 'worktree', temiz: true, dal: 'HEAD' })
    expect(tazele('kart-a')).toContain('kart-durum.json bayat')
    expect(sha(dosyaYolu())).toBe(once)
    // aynı ağaç altyapi/ dalına dönünce yazar (ölçüt gerçekten dal adıdır, başka bir koşul değil)
    git(kok, 'checkout', '-q', '-b', 'altyapi/yeniden')
    expect(tazele('kart-a')).toContain('yeniden üretildi')
    expect(sha(dosyaYolu())).not.toBe(once)
  })

  it('Y5 dal ölçütü TAM ön ektir (`altyapi/`): benzer ad, büyük harf, boş ya da okunamayan dal yazdırmaz; ana depoda altyapi/ dalı da yazdırmaz (saf kol, sahte git)', () => {
    agacKur('worktree')
    const cagrilar: string[][] = []
    const calistir: Calistir = (args) => {
      cagrilar.push(args)
      return { status: 0, stdout: 'KART-DURUM: yeniden üretildi — 2 kart' }
    }
    const sahteGit = (dal: string | null, secenek: { kirli?: boolean; ana?: boolean } = {}) => (args: string[]): string => {
      if (args[0] === 'rev-parse' && args.includes('--git-common-dir')) return secenek.ana ? path.join(kok, '.git') : path.join(path.dirname(kok), 'baska-ana', '.git')
      if (args[0] === 'status') return secenek.kirli ? ' M apps/site/e2e/kart-durum.json' : ''
      if (args[0] === 'rev-parse' && args.includes('--abbrev-ref')) {
        if (dal === null) throw new Error('dal okunamadi')
        return `${dal}\n`
      }
      throw new Error(`beklenmeyen git: ${args.join(' ')}`)
    }
    const dene = (dal: string | null, secenek: { kirli?: boolean; ana?: boolean } = {}): string[][] => {
      cagrilar.length = 0
      kanca.kartDurumuTazele({ kartKimligi: 'kart-a' }, { kok, calistir, git: sahteGit(dal, secenek) })
      return [...cagrilar]
    }
    for (const dal of ['altyapi/alt326-x', 'altyapi/a']) expect(dene(dal), dal).toEqual([['--yaz', '--degisirse']])
    for (const dal of ['urun/menu', 'master', 'HEAD', 'altyapi-x', 'xaltyapi/y', 'Altyapi/x', 'ALTYAPI/x', 'altyapi', '', null]) {
      expect(dene(dal), String(dal)).toEqual([['--dogrula']])
    }
    // altyapi/ dalı da olsa kirli dosya ve ana depo yazdırmaz (önceki kapılar durur)
    expect(dene('altyapi/alt326-x', { kirli: true })).toEqual([['--dogrula']])
    expect(dene('altyapi/alt326-x', { ana: true })).toEqual([['--dogrula']])
  })

  it('Y2 başlık yorumu çıktıyı dürüstçe söyler: "Çıktı vermez" iddiası YOK; Done geçişinde additionalContext bastığı ve dal kapısı yazılı', () => {
    const kaynak = fs.readFileSync(KANCA, 'utf8')
    const baslik = kaynak.slice(0, kaynak.indexOf('*/'))
    expect(baslik).not.toMatch(/Çıktı vermez/)
    expect(baslik).toMatch(/additionalContext/)
    expect(baslik).toMatch(/altyapi\//)
  })

  it('Y3 UÇTAN UCA (gerçek süreç, stdin → stdout): ALTYAPI worktree\'sinde Done geçişi dosyayı yazar ve stdout\'a TEK satır PostToolUse additionalContext JSON basar; çıkış 0, stderr boş', () => {
    agacKur('worktree')
    panoKur([DONE_A(), B(), ILGISIZ])
    const r = kancayiKos(doneCagrisi())
    expect(r.kod).toBe(0)
    expect(r.hata).toBe('')
    expect(r.cikti.endsWith('\n')).toBe(true)
    expect(r.cikti.trimEnd().split('\n')).toHaveLength(1)
    const cikti = JSON.parse(r.cikti) as { hookSpecificOutput: { hookEventName: string; additionalContext: string } }
    expect(Object.keys(cikti)).toEqual(['hookSpecificOutput'])
    expect(Object.keys(cikti.hookSpecificOutput).sort()).toEqual(['additionalContext', 'hookEventName'])
    expect(cikti.hookSpecificOutput.hookEventName).toBe('PostToolUse')
    expect(cikti.hookSpecificOutput.additionalContext).toContain('URN-202')
    expect(cikti.hookSpecificOutput.additionalContext).toContain('COMMIT + PR GEREKLİ')
    const d = JSON.parse(fs.readFileSync(dosyaYolu(), 'utf8')) as Dosya
    expect(d.kartlar[0]).toMatchObject({ urn: 'URN-202', acik: false })
    expect(git(ana, 'status', '--porcelain').trim(), 'ana depo kirlendi').toBe('')
  })

  it('Y3 uçtan uca, yazılmayan ağaçlar: ana depoda ve altyapi/ dışı dalda stdout "kart-durum.json bayat" der, dosya DEĞİŞMEZ', () => {
    agacKur('ana')
    panoKur([DONE_A(), B(), ILGISIZ])
    const anaOnce = sha(dosyaYolu())
    const anaCikti = kancayiKos(doneCagrisi())
    expect(anaCikti.kod).toBe(0)
    const anaBaglam = (JSON.parse(anaCikti.cikti) as { hookSpecificOutput: { additionalContext: string } }).hookSpecificOutput.additionalContext
    expect(anaBaglam).toContain('kart-durum.json bayat')
    expect(anaBaglam).toContain('ana depo')
    expect(sha(dosyaYolu())).toBe(anaOnce)

    agacKur('worktree', true, [A(), B(), ILGISIZ], 'urun/menu-x')
    panoKur([DONE_A(), B(), ILGISIZ])
    const wtOnce = sha(dosyaYolu())
    const wt = kancayiKos(doneCagrisi())
    expect(wt.kod).toBe(0)
    expect((JSON.parse(wt.cikti) as { hookSpecificOutput: { additionalContext: string } }).hookSpecificOutput.additionalContext).toContain('altyapi/')
    expect(sha(dosyaYolu())).toBe(wtOnce)
  })

  it('Y3 uçtan uca, SESSİZ kollar (stdout BOŞ, çıkış 0): Done olmayan çağrı, başarısız çağrı, başka araç, kart listede değil, bozuk/boş stdin, iki vana', () => {
    agacKur('worktree')
    panoKur([DONE_A(), B(), ILGISIZ])
    const once = sha(dosyaYolu())
    const sessiz = (r: { kod: number | null; cikti: string }, ad: string) => {
      expect(r.kod, ad).toBe(0)
      expect(r.cikti, ad).toBe('')
      expect(sha(dosyaYolu()), `${ad}: dosya değişti`).toBe(once)
    }
    sessiz(kancayiKos(doneCagrisi({ columnId: 'review' })), 'Done olmayan geçiş')
    sessiz(kancayiKos({ ...doneCagrisi(), tool_response: { ok: false } }), 'başarısız çağrı')
    sessiz(kancayiKos({ ...doneCagrisi(), tool_name: 'Bash' }), 'başka araç')
    sessiz(kancayiKos(doneCagrisi({ taskId: 'kart-yok' })), 'kart listede değil')
    sessiz(kancayiKos('{ bozuk'), 'bozuk stdin')
    sessiz(kancayiKos(''), 'boş stdin')
    sessiz(kancayiKos(doneCagrisi(), { VENTHUB_KART_DURUM_KAPAT: '1' }), 'ek vanası')
    sessiz(kancayiKos(doneCagrisi(), { VENTHUB_KANBAN_ONARIM_KAPALI: '1' }), 'kanca vanası')
    // vanalar kapalıyken aynı çağrı yazar (sessizlik vanadan, çağrıdan değil)
    expect(kancayiKos(doneCagrisi()).cikti).toContain('additionalContext')
  })

  it('listede OLMAYAN kart ya da kimliksiz çağrı: sessiz, betik ÇAĞRILMAZ', () => {
    agacKur('worktree')
    const cagrilar: string[][] = []
    const calistir: Calistir = (args) => {
      cagrilar.push(args)
      return { status: 0, stdout: '' }
    }
    expect(kanca.kartDurumuTazele({ kartKimligi: 'kart-x' }, { kok, calistir })).toBeNull()
    expect(kanca.kartDurumuTazele({ kartKimligi: '' }, { kok, calistir })).toBeNull()
    expect(kanca.kartDurumuTazele({}, { kok, calistir })).toBeNull()
    expect(cagrilar).toEqual([])
  })

  it('bu ağaçta kart-durum.json yoksa (ya da bozuksa) sessiz: tazelenecek bir şey yok', () => {
    agacKur('worktree', false)
    const calistir: Calistir = () => ({ status: 0, stdout: 'x' })
    expect(kanca.kartDurumuTazele({ kartKimligi: 'kart-a' }, { kok, calistir })).toBeNull()
    fs.writeFileSync(dosyaYolu(), '{ bozuk', 'utf8')
    expect(kanca.kartDurumuTazele({ kartKimligi: 'kart-a' }, { kok, calistir })).toBeNull()
  })

  it('O1 kısa kart kimliği: önce TAM eşitlik, yoksa TEK eşleşen ÖNEK (done-kanit-kapisi.cjs ile aynı kural); belirsiz ya da eşleşmeyen önek sessiz', () => {
    const TAM_A = '11112222-aaaa-bbbb-cccc-000000000001'
    const TAM_B = '33334444-aaaa-bbbb-cccc-000000000002'
    agacKur('worktree', true, [A({ id: TAM_A }), B({ id: TAM_B }), ILGISIZ])
    panoKur([DONE_A({ id: TAM_A }), B({ id: TAM_B }), ILGISIZ])
    const cagrilar: string[][] = []
    const calistir: Calistir = (args) => {
      cagrilar.push(args)
      return { status: 0, stdout: 'KART-DURUM: yeniden üretildi — 2 kart' }
    }
    // 8 haneli önek: tek kart eşleşir
    expect(kanca.kartDurumuTazele({ kartKimligi: '11112222' }, { kok, calistir })).toContain('URN-202')
    // tam kimlik de çalışır
    expect(kanca.kartDurumuTazele({ kartKimligi: TAM_B }, { kok, calistir })).toContain('URN-204')
    expect(cagrilar).toHaveLength(2)
    // eşleşmeyen önek sessiz, betik çağrılmaz
    expect(kanca.kartDurumuTazele({ kartKimligi: '99999999' }, { kok, calistir })).toBeNull()
    expect(cagrilar).toHaveLength(2)
    // belirsiz önek (iki kart de aynı önekle başlıyor) tahmin edilmez
    agacKur('worktree', true, [A({ id: 'abcd0001-x' }), B({ id: 'abcd0002-x' }), ILGISIZ])
    const once = cagrilar.length
    expect(kanca.kartDurumuTazele({ kartKimligi: 'abcd' }, { kok, calistir })).toBeNull()
    expect(cagrilar).toHaveLength(once)
    // tam eşitlik önekten önce gelir: 'abcd0001-x' hem tam eşleşir hem başka kartın öneki değildir
    expect(kanca.kartDurumuTazele({ kartKimligi: 'abcd0001-x' }, { kok, calistir })).toContain('URN-202')
  })

  it('UÇTAN UCA önekli kimlik: kısa kimlikle Done geçişi dosyayı yeniden üretir (kısa kimlik sessizce atlanmaz)', () => {
    const TAM_A = '11112222-aaaa-bbbb-cccc-000000000001'
    agacKur('worktree', true, [A({ id: TAM_A }), B(), ILGISIZ])
    panoKur([DONE_A({ id: TAM_A }), B(), ILGISIZ])
    expect(tazele('11112222')).toContain('yeniden üretildi')
    const d = JSON.parse(fs.readFileSync(dosyaYolu(), 'utf8')) as Dosya
    expect(d.kartlar[0]).toMatchObject({ urn: 'URN-202', acik: false })
  })

  it('betik yazma yolunda --yaz --degisirse, yazmama yolunda --dogrula ile çağrılır; "değişmedi" sessiz, "üretildi" bildirir', () => {
    agacKur('worktree')
    const cagrilar: string[][] = []
    const yap = (stdout: string): Calistir => (args) => {
      cagrilar.push(args)
      return { status: 0, stdout }
    }
    expect(kanca.kartDurumuTazele({ kartKimligi: 'kart-b' }, { kok, calistir: yap('KART-DURUM: değişmedi, dosyaya dokunulmadı — 2 kart') })).toBeNull()
    expect(kanca.kartDurumuTazele({ kartKimligi: 'kart-b' }, { kok, calistir: yap('KART-DURUM: yeniden üretildi — 2 kart') })).toContain('URN-204')
    expect(cagrilar).toEqual([['--yaz', '--degisirse'], ['--yaz', '--degisirse']])
    agacKur('ana')
    cagrilar.length = 0
    expect(kanca.kartDurumuTazele({ kartKimligi: 'kart-b' }, { kok, calistir: yap('KART-DURUM: doğrulandı — dosya panoyla aynı') })).toBeNull()
    expect(cagrilar).toEqual([['--dogrula']])
  })

  it('FAIL-OPEN (yazma yolu): betik 1/3 ile düşer, zaman aşımı (null) olur ya da fırlatır → asla fırlatmaz; düşenler UYARI satırı verir, fırlatan sessiz', () => {
    agacKur('worktree')
    const dene = (calistir: Calistir) => kanca.kartDurumuTazele({ kartKimligi: 'kart-a' }, { kok, calistir })
    expect(dene(() => ({ status: 1, stderr: 'KIRMIZI: URN-202: panoda yok' }))).toMatch(/UYARI.*yeniden ÜRETİLEMEDİ.*çıkış 1.*URN-202/)
    expect(dene(() => ({ status: 3, stderr: 'ÖLÇÜLEMEDİ: pano dosyası yok' }))).toMatch(/çıkış 3/)
    expect(dene(() => ({ status: null }))).toMatch(/yok\/zaman aşımı/)
    expect(dene(() => { throw new Error('spawn patladı') })).toBeNull()
  })

  it('FAIL-OPEN (yazmama yolu, ana depo): doğrulama FARK (1) → "bayat"; ölçülemedi (3) / zaman aşımı → UYARI; fırlatırsa sessiz; hiçbirinde dosya yazılmaz', () => {
    agacKur('ana')
    const once = sha(dosyaYolu())
    const dene = (calistir: Calistir) => kanca.kartDurumuTazele({ kartKimligi: 'kart-a' }, { kok, calistir })
    expect(dene(() => ({ status: 1, stderr: 'KIRMIZI: URN-202: acik dosyada true, panoda false' }))).toMatch(/kart-durum\.json bayat.*ana depo/)
    expect(dene(() => ({ status: 3, stderr: 'ÖLÇÜLEMEDİ: pano dosyası yok' }))).toMatch(/UYARI.*çıkış 3/)
    expect(dene(() => ({ status: null }))).toMatch(/UYARI.*yok\/zaman aşımı/)
    expect(dene(() => { throw new Error('spawn patladı') })).toBeNull()
    expect(sha(dosyaYolu())).toBe(once)
  })

  it('kanca git yalnız OKUR: yazma yolunda da HEAD, dal listesi, hazırlık alanı (index) ve stash aynı kalır; yalnız dosya değişir', () => {
    agacKur('worktree')
    panoKur([DONE_A(), B(), ILGISIZ])
    const oncesi = [git(ana, 'rev-parse', 'HEAD'), git(ana, 'branch', '--list'), git(kok, 'diff', '--cached', '--name-only'), git(kok, 'stash', 'list')]
    expect(tazele('kart-a')).toContain('yeniden üretildi')
    const sonrasi = [git(ana, 'rev-parse', 'HEAD'), git(ana, 'branch', '--list'), git(kok, 'diff', '--cached', '--name-only'), git(kok, 'stash', 'list')]
    expect(sonrasi).toEqual(oncesi)
    expect(git(kok, 'diff', '--cached', '--name-only')).toBe('') // hazırlık alanına eklenmedi (commit'lenmedi)
  })

  it('gitOku yalnız okuma alt komutlarını çalıştırır: yazan komutlar git ÇAĞRILMADAN reddedilir (kapı kodda, yalnız kaynak taraması değil)', () => {
    agacKur('ana')
    const once = git(kok, 'rev-parse', 'HEAD')
    for (const yazan of ['commit', 'push', 'add', 'checkout', 'reset', 'stash', 'merge', 'rebase', 'restore', 'clean', 'rm', 'mv', 'fetch', 'worktree', 'update-ref', 'config', 'tag', 'branch']) {
      expect(() => kanca.gitOku(kok, [yazan, '-A']), yazan).toThrow(/yalniz okuma/)
    }
    expect(kanca.gitOku(kok, ['rev-parse', 'HEAD']).trim()).toBe(once.trim())
    expect(git(kok, 'status', '--porcelain').trim()).toBe('')
  })

  it('TETİK DARALTMA (O2): Done geçişi yalnız hedef sütun/aşama alanından anlaşılır; başlıkta/açıklamada "done" ya da "completed" geçmesi tetiklemez', () => {
    const cagri = (girdi: Record<string, unknown>) =>
      kanca.onarimGerekli({ tool_name: 'mcp__wrongstack-kanban__kanban_manage', tool_input: { taskId: 'kart-a', ...girdi }, tool_response: { ok: true } })
    for (const girdi of [
      { action: 'move_task', columnId: 'done' },
      { action: 'move_task', columnId: ' Done ' },
      { action: 'transition_task', targetColumnId: 'done' },
      { action: 'transition_task', lifecycleStage: 'DONE' },
    ]) {
      expect(cagri(girdi), JSON.stringify(girdi)).toMatchObject({ gerekli: true, doneGecisi: true })
    }
    for (const girdi of [
      { action: 'update_task', description: 'is done and completed soon' },
      { action: 'move_task', columnId: 'review', title: 'done criteria' },
      { action: 'update_task', status: 'completed', title: 'x' },
      { action: 'move_task', columnId: 'backlog', note: 'completed' },
    ]) {
      expect(cagri(girdi).doneGecisi, JSON.stringify(girdi)).not.toBe(true)
    }
    // ARC-125 onarım tetiği (done/completed/karar-verildi sözcüğü) DEĞİŞMEDİ: ek yalnız bu alan
    expect(cagri({ action: 'update_task', description: 'is done' })).toMatchObject({ gerekli: true, sebep: 'tetik' })
    expect(cagri({ action: 'update_task', labels: ['karar-verildi'] })).toMatchObject({ gerekli: true, doneGecisi: false })
  })

  it('kaynak taraması (K4): ana akış ekin vanasını ve YALNIZ Done geçişinde çağrıyı taşır; kanca git komutlarından yalnız okuma (rev-parse, status) çalıştırır, yazan komut yok', () => {
    const kaynak = fs.readFileSync(KANCA, 'utf8')
    expect(kaynak).toMatch(/VENTHUB_KART_DURUM_KAPAT !== '1'/)
    expect(kaynak).toMatch(/kartDurumuTazele\(k\)/)
    expect(kaynak).toMatch(/k\.doneGecisi/)
    const kod = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    expect(kod).toMatch(/IZINLI_GIT = new Set\(\['rev-parse', 'status'\]\)/)
    expect(kod).not.toMatch(/['"](commit|push|add|checkout|reset|stash|merge|rebase|restore|clean|rm|mv|fetch|pull|update-ref|config|tag|branch)['"]/)
    // Başlık yorumu eski iddiayı ("git çalıştırmaz") taşımaz; okuma-git'i dürüstçe söyler
    expect(kaynak).not.toMatch(/git çalıştırmaz/i)
    expect(kaynak).toMatch(/git-common-dir/)
    // Mevcut onarım tetiği ve vanası bozulmamış
    expect(kaynak).toMatch(/VENTHUB_KANBAN_ONARIM_KAPALI === '1'/)
    expect(kaynak).toMatch(/kopukBaslat\(betik, args\)/)
  })
})
