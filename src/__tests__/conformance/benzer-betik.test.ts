/**
 * INV-ARAC-BENZER-BETIK-1 — benzer betik kapısı (ARC-444, OPS-911).
 * Modül: scripts/hijyen/benzer-betik.cjs · eşikler docs/audits/benzer-betik-olcumu-2026-12-25.md (kör etiketleme).
 * Saf fonksiyonlar sentetik betiklerle sınanır; bir gerçek süreç testi vana ve elle aramayı doğrular.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const gerek = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const MODUL = path.join(KOK, 'scripts', 'hijyen', 'benzer-betik.cjs')

interface Aday { yol: string; icerik: number }
interface Karar { yol: string; satirSayisi: number; en: Aday[]; kirmizi: boolean; bilgi: boolean }
interface Modul {
  ESIK: { kirmizi: number; bilgi: number; minSatir: number }
  betikMi: (y: string) => boolean
  degerlendir: (yeni: { yol: string; metin: string }, adaylar: { yol: string; metin: string }[]) => Karar
  kirmiziMesaji: (d: Karar) => string
  benzerSatiriGecerli: (govde: unknown, d: Karar) => boolean
  yasakKontrol: (yeni: { yol: string; metin: string }, kurallar: unknown[]) => string[]
  yasakKurallari: (dosya?: string) => unknown[]
}
const m = gerek(MODUL) as Modul

// Sayılar normalleştirmede `0` olduğundan satırlar HARFLE ayrışır.
const harf = (i: number) => String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + (Math.floor(i / 26) % 26))
const satirlar = (n: number, onek = 'alan') => Array.from({ length: n }, (_, i) => `const ${onek}${harf(i)} = cagir('${onek}${harf(i)}')`)
const betik = (n: number, onek = 'alan') => satirlar(n, onek).join('\n')

describe('INV-ARAC-BENZER-BETIK-1 · eşik ve karar', () => {
  it('eşikler ölçümdeki değerler: kırmızı 0,6, bilgi 0,3, en az 30 satır', () => {
    expect(m.ESIK).toEqual({ kirmizi: 0.6, bilgi: 0.3, minSatir: 30 })
  })

  it('yeni betiğin satırları adayda %60+ varsa ve 30+ satırsa KIRMIZI; mesaj dosya adını ve oranı söyler', () => {
    const aday = { yol: 'scripts/db/product-data/ktl236-yaz.mjs', metin: betik(40) }
    const yeni = { yol: 'scripts/db/product-data/ktl248-yaz.mjs', metin: betik(40) }
    const d = m.degerlendir(yeni, [aday, { yol: 'scripts/x/baska.cjs', metin: betik(40, 'bambaska') }])
    expect(d.kirmizi).toBe(true)
    expect(d.en[0].yol).toBe(aday.yol)
    const mesaj = m.kirmiziMesaji(d)
    expect(mesaj).toContain('ktl236-yaz.mjs')
    expect(mesaj).toContain('100%')
    expect(mesaj).toContain('Benzer: scripts/db/product-data/ktl236-yaz.mjs · neden geliştirilmedi:')
  })

  it('30 satırdan küçük kablo betiği tam kopya olsa da KIRMIZI DEĞİL (ölçümdeki yanlış alarm grubu)', () => {
    const aday = { yol: 'scripts/a/motor.mjs', metin: betik(29) }
    const d = m.degerlendir({ yol: 'scripts/a/kablo.mjs', metin: betik(29) }, [aday])
    expect(d.satirSayisi).toBe(29)
    expect(d.kirmizi).toBe(false)
  })

  it('0,3-0,6 arası yalnız bilgi; 0,3 altı sessiz', () => {
    const tam = satirlar(50)
    const yarim = [...tam.slice(0, 20), ...satirlar(30, 'baska')].join('\n') // 20/50 = 0,4
    const d = m.degerlendir({ yol: 'scripts/a/yeni.mjs', metin: yarim }, [{ yol: 'scripts/a/eski.mjs', metin: tam.join('\n') }])
    expect(d.kirmizi).toBe(false)
    expect(d.bilgi).toBe(true)
    const az = [...tam.slice(0, 5), ...satirlar(45, 'baska')].join('\n') // 0,1
    const e = m.degerlendir({ yol: 'scripts/a/yeni2.mjs', metin: az }, [{ yol: 'scripts/a/eski.mjs', metin: tam.join('\n') }])
    expect(e).toMatchObject({ kirmizi: false, bilgi: false })
  })

  it('sınır: 30 satırın 18\'i adayda (0,60) KIRMIZI, 17\'si (0,57) değil', () => {
    const aday = { yol: 'scripts/a/eski.mjs', metin: satirlar(30).join('\n') }
    const yeni = (k: number) => ({ yol: 'scripts/a/yeni.mjs', metin: [...satirlar(30).slice(0, k), ...satirlar(30 - k, 'baska')].join('\n') })
    expect(m.degerlendir(yeni(18), [aday]).kirmizi).toBe(true)
    expect(m.degerlendir(yeni(17), [aday]).kirmizi).toBe(false)
  })

  it('başlık yorumu URL taşısa da toplanır (comment-scrubber-scheme-safety alt sınırı): https:// şemasını yorum başı saymaz', () => {
    const b = (m as unknown as { baslikSozcukleri: (s: string) => Set<string> }).baslikSozcukleri
    const s = b('// kaynak: https://example.test/ozelsozcuk yolu\n// ikinci satir\nconst a = 1\n')
    expect(s.has('ozelsozcuk')).toBe(true)
    expect(s.has('ikinci')).toBe(true)
    expect(b('const a = 1\n// sonra yorum\n').size).toBe(0)
  })

  it('yeni betiğin kendisi aday sayılmaz', () => {
    const yeni = { yol: 'scripts/a/ayni.mjs', metin: betik(40) }
    const d = m.degerlendir(yeni, [yeni])
    expect(d.en).toEqual([])
    expect(d.kirmizi).toBe(false)
  })

  it('betikMi: yalnız scripts/tools/.claude/hooks altındaki betikler; testler ve node_modules hariç', () => {
    expect(m.betikMi('scripts/db/product-data/x-yaz.mjs')).toBe(true)
    expect(m.betikMi('.claude/hooks/kanca.cjs')).toBe(true)
    expect(m.betikMi('scripts/db/product-data/__tests__/x-yaz.test.ts')).toBe(false)
    expect(m.betikMi('src/__tests__/conformance/x.test.ts')).toBe(false)
    expect(m.betikMi('apps/site/lib/x.ts')).toBe(false)
    expect(m.betikMi('scripts/node_modules/x.js')).toBe(false)
  })
})

describe('INV-ARAC-BENZER-BETIK-1 · "Benzer:" geçiş satırı', () => {
  const d = {
    yol: 'scripts/a/yeni.mjs', satirSayisi: 40, kirmizi: true, bilgi: false,
    en: [{ yol: 'scripts/db/product-data/ktl236-yaz.mjs', icerik: 0.9 }, { yol: 'scripts/a/ikinci.mjs', icerik: 0.5 }],
  }
  it('dosya ilk üç adaydan biri ve gerekçe içerikliyse geçerli (tam yol ya da dosya adı)', () => {
    expect(m.benzerSatiriGecerli('Benzer: scripts/db/product-data/ktl236-yaz.mjs · neden geliştirilmedi: farklı tablo ve karar mantığı', d)).toBe(true)
    expect(m.benzerSatiriGecerli('- Benzer: ktl236-yaz.mjs | neden geliştirilmedi: farklı tablo ve karar mantığı', d)).toBe(true)
    expect(m.benzerSatiriGecerli('metin\r\nBenzer: `scripts/a/ikinci.mjs` · neden geliştirilmedi: yalnız okur, ayrı iş\r\n', d)).toBe(true)
  })
  it('çok uzun satır hızlı geçersiz sayılır (geri izleme tavanı)', () => {
    const t0 = Date.now()
    expect(m.benzerSatiriGecerli('Benzer: ' + 'a '.repeat(100_000) + 'x', d)).toBe(false)
    expect(Date.now() - t0).toBeLessThan(2000)
  })
  it('gerekçe boş/içeriksiz, dosya adayda yok ya da satır yoksa geçersiz', () => {
    for (const g of ['yok', '-', '...', 'kısa', '']) {
      expect(m.benzerSatiriGecerli(`Benzer: ktl236-yaz.mjs · neden geliştirilmedi: ${g}`, d), g).toBe(false)
    }
    expect(m.benzerSatiriGecerli('Benzer: scripts/rastgele.mjs · neden geliştirilmedi: farklı tablo ve karar mantığı', d)).toBe(false)
    expect(m.benzerSatiriGecerli('Kanban: ARC-444 (kapatır)', d)).toBe(false)
    expect(m.benzerSatiriGecerli(undefined, d)).toBe(false)
  })
})

describe('INV-ARAC-BENZER-BETIK-1 · yasak kural satırları (Katalog D1d)', () => {
  const kural = { dizin: '^scripts/db/product-data/', yazimBayragi: '--apply|--yaz', muaf: ['scripts/db/product-data/eski-yaz.mjs'], neden: 'yeni yazıcı yasak' }
  it('dizin + yazım bayrağı varsa KIRMIZI; muaf, bayraksız ve başka dizin geçer', () => {
    expect(m.yasakKontrol({ yol: 'scripts/db/product-data/yeni-yaz.mjs', metin: "if (argv.includes('--apply')) yaz()" }, [kural])).toHaveLength(1)
    expect(m.yasakKontrol({ yol: 'scripts/db/product-data/eski-yaz.mjs', metin: '--apply' }, [kural])).toEqual([])
    expect(m.yasakKontrol({ yol: 'scripts/db/product-data/okuyucu.mjs', metin: 'salt okur' }, [kural])).toEqual([])
    expect(m.yasakKontrol({ yol: 'scripts/baska/yeni.mjs', metin: '--apply' }, [kural])).toEqual([])
  })
  it('bozuk regex satırı kapıyı çökertmez; dosya yoksa ya da bozuksa kural listesi boş', () => {
    expect(m.yasakKontrol({ yol: 'scripts/a.mjs', metin: 'x' }, [{ dizin: '(', yazimBayragi: 'x' }])).toEqual([])
    expect(m.yasakKurallari(path.join(KOK, 'yok', 'boyle-dosya.json'))).toEqual([])
    expect(Array.isArray(m.yasakKurallari())).toBe(true)
  })
})

describe('INV-ARAC-BENZER-BETIK-1 · --pr yolu (sahte gh)', () => {
  const pr = (m as unknown as { prKontrol: (a: string[], gh: (a: string[]) => string) => { satirlar: string[]; kirmizi: boolean } }).prKontrol
  const kopya = 'scripts/hijyen/merge-ritueli.cjs'
  const icerik = readFileSync(path.join(KOK, kopya), 'utf8')
  const sahteGh = (govde: string, metin: () => string) => (a: string[]) => {
    if (a[0] === 'api' && a.some((x) => x.includes('/files'))) return JSON.stringify([{ f: 'scripts/hijyen/yeni-kopya.cjs', s: 'added' }, { f: 'docs/x.md', s: 'added' }])
    if (a[0] === 'pr') return JSON.stringify({ body: govde, headRefOid: 'abc' })
    return metin()
  }
  const argv = ['--pr', '1', '--taban', 'HEAD']

  it('tam kopya betik ve Benzer satırı yok: KIRMIZI, mesaj benzeyen dosyayı ve oranı yazar', () => {
    const s = pr(argv, sahteGh('Kanban: ARC-1', () => icerik))
    expect(s.kirmizi).toBe(true)
    expect(s.satirlar.join('\n')).toContain('merge-ritueli.cjs')
  })
  it('geçerli Benzer satırı kırmızıyı geçirir', () => {
    const s = pr(argv, sahteGh(`Benzer: ${kopya} · neden geliştirilmedi: ayrı süreçte koşan başka iş`, () => icerik))
    expect(s.kirmizi).toBe(false)
  })
  it('içerik okunamazsa ÖLÇÜLEMEDİ satırı (fail-open, kırmızı değil); kurulmuş kırmızı hata ile silinmez', () => {
    const s = pr(argv, sahteGh('', () => { throw new Error('ağ yok') }))
    expect(s.kirmizi).toBe(false)
    expect(s.satirlar.join('\n')).toContain('ÖLÇÜLEMEDİ')
  })
})

describe('INV-ARAC-BENZER-BETIK-1 · gerçek süreç', () => {
  it('KABLOLAMA: merge-ritueli --merge kolu benzer-betik.cjs --pr çağırır, çıkış 1 = birleştirmeden dur, hata fail-open', async () => {
    const fs = await import('node:fs')
    const rit = fs.readFileSync(path.join(KOK, 'scripts', 'hijyen', 'merge-ritueli.cjs'), 'utf8')
    expect(rit).toMatch(/benzer-betik\.cjs'\), '--pr', pr\]/)
    expect(rit).toMatch(/b\.status === 1[\s\S]{0,200}process\.exit\(1\)/)
    expect(rit).toMatch(/catch \{ \/\* fail-open: kapi calismadi \*\/ \}/)
    expect(rit.indexOf('benzer-betik.cjs')).toBeLessThan(rit.indexOf("'pr', 'merge'"))
  })

  it('elle arama: modülün kendisi için bilgi satırı basar, çıkış 0; vana kapatır', () => {
    const r = spawnSync(process.execPath, [MODUL, 'scripts/hijyen/benzer-betik.cjs', '--taban', 'HEAD'], { encoding: 'utf8', timeout: 60_000, windowsHide: true, cwd: KOK })
    expect(r.status).toBe(0)
    expect(r.stdout).toMatch(/^\[benzer-betik\] (bilgi|KIRMIZI|ÖLÇÜLEMEDİ)/)
    const v = spawnSync(process.execPath, [MODUL, 'scripts/hijyen/benzer-betik.cjs'], { encoding: 'utf8', timeout: 30_000, env: { ...process.env, VENTHUB_BENZER_BETIK_KAPAT: '1' } })
    expect(v.stdout).toContain('vana kapalı')
  })
  it('--pr sayısal değilse ÖLÇÜLEMEDİ (yeşil sayılmaz) ve çıkış 0 (fail-open)', () => {
    const r = spawnSync(process.execPath, [MODUL, '--pr', 'abc'], { encoding: 'utf8', timeout: 30_000 })
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('ÖLÇÜLEMEDİ')
  })
})
