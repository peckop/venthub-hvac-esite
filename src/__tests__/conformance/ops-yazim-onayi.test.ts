/**
 * INV-OPS-YAZIM-ONAYI-1 — product-data betiklerinin canlı yazımı (--apply / --rollback) betiğin KENDİSİNDE de OPS onayı ister
 * (ARC-181; canli-yazim-kapisi.cjs kancasının ARKASINDAKİ ikinci katman, derinlemesine savunma).
 *
 * 1. Mantık: onayDurumu işlevi doğrudan çağrılır (anahtar dosyası yolu yalnız parametreyle verilir; üretim yolunda ortam
 *    değişkeniyle değiştirilemez, güvenlik taraması 19 Ekim).
 * 2. Uçtan uca: modül gerçek sabit yolla çalıştırılır; bayraksız geçer, bayrakla birlikte değişken yok / yanlış değer durur.
 * 3. Kapsam: has('apply') ya da arg('rollback') okuyan HER product-data betiği ilk içe aktarma olarak _ops-onay.mjs'i alır.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const KOK = path.resolve(__dirname, '../../..')
const KLASOR = path.join(KOK, 'scripts', 'db', 'product-data')
const YARDIMCI = path.join(KLASOR, '_ops-onay.mjs')
const APPLY = '--' + 'apply'
const ROLLBACK = '--' + 'rollback'

interface Durum { izin: boolean; sebep: string }
type OnayDurumu = (argv: string[], ortam: Record<string, string | undefined>, dosya?: string) => Durum
let onayDurumu: OnayDurumu
let gecici = ''
let anahtarDosyasi = ''

beforeAll(async () => {
  const modul = (await import(/* @vite-ignore */ pathToFileURL(YARDIMCI).href)) as { onayDurumu: OnayDurumu }
  onayDurumu = modul.onayDurumu
  gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'ops-onay-'))
  anahtarDosyasi = path.join(gecici, 'anahtar.txt')
  fs.writeFileSync(anahtarDosyasi, 'dogru-anahtar\n')
})

afterAll(() => {
  fs.rmSync(gecici, { recursive: true, force: true })
})

describe('INV-OPS-YAZIM-ONAYI-1 · mantık', () => {
  it('bayraksız (kuru koşum) onay istemeden geçer', () => {
    expect(onayDurumu(['--url', 'x'], {}, anahtarDosyasi).izin).toBe(true)
  })

  it.each([APPLY, ROLLBACK, `${ROLLBACK}=x.json`])('%s: değişken yoksa durur', (bayrak) => {
    const s = onayDurumu([bayrak], {}, anahtarDosyasi)
    expect(s.izin).toBe(false)
    expect(s.sebep).toContain('tanımlı değil')
  })

  it('değişken var ama anahtar dosyası yok: durur', () => {
    const s = onayDurumu([APPLY], { VENTHUB_OPS_YAZIM_ONAYI: 'dogru-anahtar' }, path.join(gecici, 'yok.txt'))
    expect(s.izin).toBe(false)
    expect(s.sebep).toContain('okunamadı')
  })

  it('anahtar dosyası boş: durur', () => {
    const bos = path.join(gecici, 'bos.txt')
    fs.writeFileSync(bos, '\n')
    expect(onayDurumu([APPLY], { VENTHUB_OPS_YAZIM_ONAYI: 'x' }, bos).izin).toBe(false)
  })

  it('yanlış değer: durur', () => {
    const s = onayDurumu([APPLY], { VENTHUB_OPS_YAZIM_ONAYI: 'tahmin' }, anahtarDosyasi)
    expect(s.izin).toBe(false)
    expect(s.sebep).toContain('eşleşmiyor')
  })

  it('doğru değer: geçer', () => {
    expect(onayDurumu([APPLY], { VENTHUB_OPS_YAZIM_ONAYI: 'dogru-anahtar' }, anahtarDosyasi).izin).toBe(true)
  })

  it('üretim yolu ortam değişkeniyle başka dosyaya yönlendirilemez', () => {
    expect(fs.readFileSync(YARDIMCI, 'utf8')).not.toMatch(/ortam\.[A-Z_]*DOSYA/)
    expect(fs.readFileSync(YARDIMCI, 'utf8')).toContain('os.userInfo().homedir')
  })
})

describe('INV-OPS-YAZIM-ONAYI-1 · uçtan uca (gerçek sabit yol)', () => {
  const kos = (args: string[], ortam: Record<string, string | undefined> = {}) =>
    spawnSync(process.execPath, [YARDIMCI, ...args], { env: { ...process.env, VENTHUB_OPS_YAZIM_ONAYI: undefined, ...ortam }, encoding: 'utf8' })

  it('bayraksız çıkış 0', () => {
    expect(kos(['--url', 'x']).status).toBe(0)
  })

  it('bayrak + değişken yok: çıkış 1', () => {
    expect(kos([APPLY]).status).toBe(1)
  })

  it('bayrak + tahmin edilen değer: çıkış 1 (gerçek anahtar dosyası yok ya da eşleşmez)', () => {
    expect(kos([ROLLBACK, 'x.json'], { VENTHUB_OPS_YAZIM_ONAYI: 'tahmin' }).status).toBe(1)
  })
})

/**
 * Kapsam (KTL-306 dalga 1, OPS kararı D): yazım bayrağını OKUYAN ya da adı -yaz / -motor olan HER product-data betiği onay modülüne
 * ulaşmalıdır. Kabul yolları: (1) ilk içe aktarma `import './_ops-onay.mjs'` (içe aktarma onayı kendiliğinden koşar),
 * (2) `onayDurumu` / `yazimOnayi` adlarından birini içeren ADLI içe aktarma + yorum ve dize DIŞINDA gerçek bir ÇAĞRI (tanım biçimi
 * `ad(...) {` çağrı sayılmaz), (3) o kalıplardan birini taşıyan yerel bir modülden ADLI içe aktarılan bir adı gerçekten ÇAĞIRAN
 * sarmalayıcı (tek sıçrama: sarmalayıcı → motor). Yorumdaki içe aktarma ya da çağrı sayılmaz. İstisna listesi YOKTUR.
 * SINIR (ölçüldü): "yazımdan ÖNCE çağrılıyor" sırası metin sırasıyla ölçülemez (işlevler çağrıdan önce tanımlanır; 56 betikte 54'ü yanlış
 * kırmızı verdi). Sıra denetimi okuma işidir; kalıcı yazıcı için sıra, ağ istemcisi sahte verilen birim testiyle sınanır (KTL-306 D1a).
 */
const YAZIM_BAYRAGI = /has\('apply'\)|arg\('rollback'\)|['"]--apply['"]|argv\.includes\(['"]--apply|\bapply\b\s*[:=]|opts\.apply|args\.apply|['"]apply['"]|['"]--rollback['"]/
const ILK_IMPORT = /^import .*$/m
const ONAY_ADLI_IMPORT = /import\s*\{([^}]*)\}\s*from\s*['"]\.\/_ops-onay\.mjs['"]/
const ONAY_CAGRISI = /(?<![\w.])(?:function\s+)?(onayDurumu|yazimOnayi)\(/g

/**
 * TEK İSTİSNA (OPS kararı, 25 Aralık 2026; KTL-306 dalga 1): `_paket-arguman.mjs` komut satırı çözümleyicisidir. `apply` ve `rollback` sözcüklerini
 * argüman ADI olarak taşıdığı için yazım bayrağı kalıbına uyar, ama hiçbir şey yazmaz ve `_ops-onay.mjs` onu içe aktarır (tersi döngü olurdu).
 * Kural: tam dosya yolu, TEK dosya (kalıp, klasör, uzantı yok); dosyanın yazmadığı AYNI testte ölçülür (`yazimKaniti`: ağ, RPC, istemci, süreç,
 * dosya yazma, yazma yöntemi yok) ve içe aktarmaları beklenen listeyle birebir aynıdır; liste uzunluğu 1'e kilitlidir.
 */
const SAF_COZUMLEYICILER = ['scripts/db/product-data/_paket-arguman.mjs'] as const
const BEKLENEN_ICE_AKTARMALAR: Record<string, string[]> = { 'scripts/db/product-data/_paket-arguman.mjs': ['./veri-paketi-kurallar.mjs'] }
const YAZIM_KANITLARI: Array<[string, RegExp]> = [
  ['fetch', /\bfetch\s*\(/],
  ['http/https', /node:https?\b|from\s*['"]https?['"]|https?:\/\//],
  ['rpc', /\brpc\b/i],
  ['supabase', /supabase|createClient/i],
  ['child_process', /child_process|\bspawn(Sync)?\s*\(|\bexec(Sync|File|FileSync)?\s*\(/],
  ['dosya yazma', /\b(writeFile|writeFileSync|appendFile|appendFileSync|createWriteStream|mkdirSync|rmSync|unlinkSync|renameSync|copyFileSync|cpSync)\s*\(/],
  ['yazma yöntemi', /['"`](PUT|PATCH|POST|DELETE)['"`]|\bmethod\s*:/],
  ['dinamik yükleme', /\bimport\s*\(|\brequire\s*\(/],
]

/** Yorumlar silindikten sonra dosyada yazım/ağ kanıtı bulunan adların listesi (boş = yazmaz). */
function yazimKaniti(metin: string): string[] {
  const g = temizle(metin, false)
  return YAZIM_KANITLARI.filter(([, r]) => r.test(g)).map(([ad]) => ad)
}

/** Statik içe aktarma kaynakları (yorum dışı), dosyadaki sırayla. */
function iceAktarmalar(metin: string): string[] {
  return [...temizle(metin, false).matchAll(/\bfrom\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm)].map((e) => e[1] ?? e[2])
}

/** Yorumları siler (dizeler korunur); dizeSil true ise dize içeriklerini de boşaltır. */
function temizle(metin: string, dizeSil: boolean): string {
  let cikti = ''
  let i = 0
  while (i < metin.length) {
    const c = metin[i]
    const s = metin[i + 1]
    if (c === '/' && s === '/') {
      while (i < metin.length && metin[i] !== '\n') i += 1
      continue
    }
    if (c === '/' && s === '*') {
      const son = metin.indexOf('*/', i + 2)
      i = son < 0 ? metin.length : son + 2
      cikti += ' '
      continue
    }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1
      while (j < metin.length && metin[j] !== c) {
        if (metin[j] === '\\') j += 1
        j += 1
      }
      cikti += dizeSil ? c + c : metin.slice(i, j + 1)
      i = j + 1
      continue
    }
    cikti += c
    i += 1
  }
  return cikti
}

function onayCagrisiVar(metin: string): boolean {
  const k = temizle(metin, true)
  for (const e of k.matchAll(ONAY_CAGRISI)) {
    if (/^function\s/.test(e[0])) continue
    let derinlik = 1
    let j = (e.index ?? 0) + e[0].length
    while (j < k.length && derinlik > 0) {
      if (k[j] === '(') derinlik += 1
      else if (k[j] === ')') derinlik -= 1
      j += 1
    }
    if (/^\s*\{/.test(k.slice(j))) continue
    return true
  }
  return false
}

function yazanBetikler(klasor: string): string[] {
  return fs
    .readdirSync(klasor)
    .filter((f: string) => f.endsWith('.mjs') && f !== '_ops-onay.mjs')
    .filter((f: string) => !(SAF_COZUMLEYICILER as readonly string[]).includes(path.relative(KOK, path.join(klasor, f)).split(path.sep).join('/')))
    .filter((f: string) => /-(yaz|motor)\.mjs$/.test(f) || YAZIM_BAYRAGI.test(temizle(fs.readFileSync(path.join(klasor, f), 'utf8'), false)))
}

function onayaDogrudan(metin: string): boolean {
  const g = temizle(metin, false)
  if (ILK_IMPORT.exec(g)?.[0].trim() === "import './_ops-onay.mjs'") return true
  const ad = ONAY_ADLI_IMPORT.exec(g)
  if (!ad || !/\b(onayDurumu|yazimOnayi)\b/.test(ad[1])) return false
  return onayCagrisiVar(metin.replace(/^import .*$/gm, ''))
}

function yerelModulCagirir(metin: string, hedefDosya: string): boolean {
  const g = temizle(metin, false)
  const e = new RegExp(`import\\s*\\{([^}]*)\\}\\s*from\\s*['"]\\./${hedefDosya.replace(/[.]/g, '\\.')}['"]`).exec(g)
  if (!e) return false
  const k = temizle(metin.replace(/^import .*$/gm, ''), true)
  return e[1]
    .split(',')
    .map((x: string) => x.trim().split(/\s+as\s+/).pop() ?? '')
    .filter((x: string) => x.length > 0)
    .some((ad: string) => new RegExp(`(?<![\\w.])${ad}\\s*\\(`).test(k))
}

function onayaUlasamayanlar(klasor: string): string[] {
  const oku = (f: string): string => {
    const yol = path.join(klasor, f)
    return fs.existsSync(yol) ? fs.readFileSync(yol, 'utf8') : ''
  }
  return yazanBetikler(klasor).filter((f: string) => {
    const m = oku(f)
    if (onayaDogrudan(m)) return false
    const yerel = [...temizle(m, false).matchAll(/from ['"]\.\/([\w.-]+\.mjs)['"]/g)].map((x) => x[1])
    return !yerel.some((h: string) => h !== '_ops-onay.mjs' && onayaDogrudan(oku(h)) && yerelModulCagirir(m, h))
  })
}

describe('INV-OPS-YAZIM-ONAYI-1 · kapsam (erişim ve çağrı)', () => {
  const yazanlar = yazanBetikler(KLASOR)

  it('tarama genel yazıcıyı ve dolaylı giden betikleri görür (kör değil, ad ile)', () => {
    for (const ad of ['veri-paketi-yaz.mjs', 'yayin-paketi-yaz.mjs', 'ktl300-egri-yaz.mjs', 'ops870-yaz.mjs', 'yayin-sanikit-yaz.mjs']) {
      expect(yazanlar, ad).toContain(ad)
    }
  })

  it('her yazıcı betik onay modülüne ulaşır ve onu çağırır (tek istisna: saf argüman çözümleyici, aşağıda kanıtlı)', () => {
    expect(onayaUlasamayanlar(KLASOR)).toEqual([])
  })

  it('istisna listesi 1 dosyaya kilitli: tam yol, kalıp/klasör/uzantı yok, dosya var', () => {
    expect(SAF_COZUMLEYICILER).toHaveLength(1)
    for (const yol of SAF_COZUMLEYICILER) {
      expect(yol).toMatch(/^scripts\/db\/product-data\/[\w.-]+\.mjs$/)
      expect(yol).not.toMatch(/[*?[\]{}!]/)
      expect(fs.existsSync(path.join(KOK, yol))).toBe(true)
      expect(Object.keys(BEKLENEN_ICE_AKTARMALAR)).toContain(yol)
    }
    expect(Object.keys(BEKLENEN_ICE_AKTARMALAR)).toHaveLength(1)
  })

  it('istisna dosyası yazmaz: ağ, RPC, istemci, süreç, dosya yazma, yazma yöntemi yok; içe aktarmalar beklenen listeyle aynı', () => {
    for (const yol of SAF_COZUMLEYICILER) {
      const metin = fs.readFileSync(path.join(KOK, yol), 'utf8')
      expect(yazimKaniti(metin), yol).toEqual([])
      expect(iceAktarmalar(metin), yol).toEqual(BEKLENEN_ICE_AKTARMALAR[yol])
    }
  })

  it('yazım kanıtı dedektörü (sentetik girdi): kötü satırlar yakalanır, yorum satırı yakalanmaz', () => {
    const kotu: Array<[string, string]> = [
      ['fetch', "const r = await fetch('x')"],
      ['http/https', "import https from 'node:https'"],
      ['rpc', "const y = 'rest/v1/rpc/katalog_yukle'"],
      ['supabase', "import { createClient } from '@supabase/supabase-js'"],
      ['child_process', "import { spawnSync } from 'node:child_process'"],
      ['dosya yazma', "writeFileSync('a', 'b')"],
      ['yazma yöntemi', "const o = { method: 'PATCH' }"],
      ['dinamik yükleme', "const m = await import('./x.mjs')"],
    ]
    for (const [ad, satir] of kotu) expect(yazimKaniti(satir), satir).toContain(ad)
    expect(yazimKaniti("// fetch('x') ve writeFileSync('a') burada yalnız yorum\nexport const a = 1")).toEqual([])
    expect(iceAktarmalar("import { A } from './veri-paketi-kurallar.mjs'\nimport x from 'node:fs'")).toEqual(['./veri-paketi-kurallar.mjs', 'node:fs'])
  })

  it('sahte onay biçimleri KIRMIZI verir, gerçek biçimler yeşil kalır (bağımsız denetçi bulguları)', () => {
    const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'onaysiz-'))
    const yaz = (ad: string, m: string): void => fs.writeFileSync(path.join(kok, ad), m)
    const bayrak = `const u = process.argv.includes('${APPLY}')\n`
    try {
      yaz('a-onaysiz-yaz.mjs', bayrak)
      yaz('b-yorum-yaz.mjs', `import { betikIsNo } from './_ops-onay.mjs'\n// onayDurumu(argv)\n${bayrak}`)
      yaz('c-dize-yaz.mjs', `import { onayDurumu } from './_ops-onay.mjs'\nconsole.log('onayDurumu(')\n${bayrak}`)
      yaz('d-yontem-yaz.mjs', `import { onayDurumu } from './_ops-onay.mjs'\nconst o = { onayDurumu(x) { return x } }\n${bayrak}`)
      yaz('e-onayli-yaz.mjs', `import { onayDurumu } from './_ops-onay.mjs'\nexport function main() { const d = onayDurumu(process.argv); return d }\n${bayrak}`)
      yaz('f-sarmalayici-yaz.mjs', `import { main } from './e-onayli-yaz.mjs'\nmain(process.argv)\n`)
      yaz('g-cagirmayan-yaz.mjs', `import { main } from './e-onayli-yaz.mjs'\n${bayrak}`)
      yaz('h-yorumdan-yaz.mjs', `// import { main } from './e-onayli-yaz.mjs'\n${bayrak}`)
      yaz('i-eski-kalip-yaz.mjs', `import './_ops-onay.mjs'\n${bayrak}`)
      expect(onayaUlasamayanlar(kok)).toEqual(['a-onaysiz-yaz.mjs', 'b-yorum-yaz.mjs', 'c-dize-yaz.mjs', 'd-yontem-yaz.mjs', 'g-cagirmayan-yaz.mjs', 'h-yorumdan-yaz.mjs'])
    } finally {
      fs.rmSync(kok, { recursive: true, force: true })
    }
  })
})
