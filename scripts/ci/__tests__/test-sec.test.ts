import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * INV-TEST-SEC-1 · TEST SEÇİCİNİN KARAR MANTIĞI (scripts/ci/test-sec.cjs, karar 308).
 *
 * Tek değişmez: seçici bir testi YANLIŞLIKLA ELEMEZ. Şüphe, hata, bilinmeyen ve hesaplanamayan her durum `tam`dır; `tam` sonucunda
 * `secilen` de TÜM testlerdir (bayrağı okumayı unutan tüketici bile hepsini koşturur). Bu dosya bunu iki katmanda ölçer:
 *   1. SENARYOLAR (aşağıdaki `SENARYOLAR`): her biri `sec`in bir kararını ölçer ve ADLI bir `Error` fırlatır.
 *   2. SABOTAJ: seçicinin KAYNAĞINA tek tek hata sokulur (`SABOTAJLAR`: küresel girdi daralır, harita yok sayılır, bilinmeyen test
 *      seçilmez, `tam` yerine boş seçim döner...) ve her hatalı kopyada EN AZ BİR senaryonun kırmızı vermesi beklenir. Kırmızı vermeyen
 *      sabotaj = o karar hiçbir testle korunmuyor demektir ve burası KIRMIZI olur.
 *
 * Bloklar:
 *   1. GERÇEK modül için her senaryo yeşil,
 *   2. SABOTAJ tablosu (her hatalı kopya en az bir senaryoyu kırmızıya çevirir; sabotaj noktası kaynakta TAM BİR KEZ bulunur),
 *   3. küresel girdi örnek tablosu eksiksiz (yeni küresel girdi örneksiz eklenemez),
 *   4. glob eşleştirici tablosu (olumlu, olumsuz, süslü parantez, tanınmayan söz dizimi → daha geniş),
 *   5. CLI (`calistir`): enjeksiyonlu git/vitest ile çıktı sözleşmesi, hata → tam, çıktı enjeksiyonu.
 */

type Kayit = {
  sha: string
  okunan?: string[]
  dizin?: string[]
  ozy?: string[]
  desenler?: string[]
  surec?: string[]
  belirsiz?: string[]
}
type Harita = {
  surum: number
  uretim: Record<string, string>
  arac: string
  kokler: string[]
  kuresel: string[]
  kuresel_desenler: string[]
  testler: Record<string, Kayit>
}
type Tazelik = { arac: string; testler: Record<string, string> }
type Girdi = {
  degisenDosyalar: unknown
  testDosyalari: unknown
  harita: unknown
  ilgili?: unknown
  tazelik?: unknown
  dosyaVarMi?: unknown
  siniflayici?: unknown
}
type Sonuc = { tam: boolean; secilen: string[]; neden: string[]; cikisKodu?: number }
type Modul = {
  KOK_VITEST_DISI: RegExp
  KURESEL_GIRDILER: readonly string[]
  SINIFLAYICIDAN_ALINMAYAN: readonly string[]
  DOSYA_SINIRI: number
  siteEkTestleri: (degisen: string[]) => string[]
  lintDosyalari: (degisen: string[], varMi: (y: string) => boolean) => { dosyalar: string[]; site: string[]; kes: boolean; sayi: number; yoksayilan: number }
  LINT_TAVAN: number
  SITE_LINT_AYAR: string[]
  sec: (girdi: unknown) => Sonuc
  globEslesir: (desenler: string[], yol: string) => boolean
  suslerleAc: (desen: string) => string[] | null
  sabitOnek: (desen: string) => string
  yoluNormalle: (ham: unknown) => { yol?: string; sebep?: string }
  yollariAyir: (ham: unknown) => string[]
  satirTemizle: (metin: string) => string
  icerikOzeti: (metin: string) => string
  aracOzeti: (kok: string) => string
  ilgiliAdaylari: (yollar: string[], dosyaVarMi?: (y: string) => boolean) => string[]
  kureselGirdiNedeni: (yol: string, girdiler: readonly string[]) => string | null
  calistir: (argv: string[], secenekler: Record<string, unknown>) => Promise<Sonuc>
  parcala: <T>(liste: T[], n: number) => T[][]
  isciSayisi: (ortam?: Record<string, string | undefined>, cekirdek?: number) => number
  grafikBirlestir: (parcalar: unknown, beklenenTestler: string[]) => Map<string, Set<string>>
  grafikKur: (g: {
    n: number
    testler: string[]
    isciCalistir: (i: number, n: number) => Promise<unknown>
    siraliKur: () => Promise<Map<string, Set<string>>>
  }) => Promise<Map<string, Set<string>>>
}

const require_ = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const KAYNAK_YOLU = path.join(KOK, 'scripts/ci/test-sec.cjs')
const KAYNAK = readFileSync(KAYNAK_YOLU, 'utf8')
const M = require_(KAYNAK_YOLU) as Modul

// ---------------------------------------------------------------------------------------------------------------------------
// FİKSTÜR: bilerek her karar kolunu ayrı bir teste bağlar (aynı yolu iki test okumaz: yanlış kola düşen sonuç görünür olur).
// ---------------------------------------------------------------------------------------------------------------------------

const T_BELGE = 'src/__tests__/conformance/belge-okur.test.ts'
const T_DIZIN = 'src/__tests__/conformance/dizin-okur.test.ts'
const T_AGAC = 'src/__tests__/conformance/alt-agac.test.ts'
const T_GLOB = 'src/__tests__/conformance/glob-okur.test.ts'
const T_BELIRSIZ = 'src/__tests__/conformance/belirsiz.test.ts'
const T_SAF = 'src/lib/__tests__/saf.test.ts'
const T_YENI = 'src/lib/__tests__/yeni.test.ts'
const T_HAYALET = 'src/lib/__tests__/silinmis.test.ts'

function haritaKur(): Harita {
  return {
    surum: 1,
    uretim: { vitest: '4.1.11', kip: 'dislan', node: '22' },
    arac: 'ARAC-A',
    kokler: ['.github', 'docs', 'scripts', 'src', 'supabase', 'public', 'README.md', 'package.json', 'tsconfig', 'vitest-yardim'],
    kuresel: ['docs/ortak-kurulum.json'],
    kuresel_desenler: ['public/ortak/**'],
    testler: {
      [T_BELGE]: { sha: 'sha-belge', okunan: ['docs/a.md'] },
      [T_DIZIN]: { sha: 'sha-dizin', dizin: ['docs/audits'] },
      [T_AGAC]: { sha: 'sha-agac', ozy: ['docs/standards'] },
      [T_GLOB]: { sha: 'sha-glob', desenler: ['src/**/*.{ts,tsx}', '!src/**/__tests__/**'] },
      [T_BELIRSIZ]: { sha: 'sha-belirsiz', belirsiz: ['git ls-files (repo içinde): izlenemeyen süreç'] },
      [T_SAF]: { sha: 'sha-saf' },
      [T_HAYALET]: { sha: 'sha-hayalet', okunan: ['docs/a.md'] },
    },
  }
}

const TESTLER = [T_AGAC, T_BELGE, T_BELIRSIZ, T_DIZIN, T_GLOB, T_SAF, T_YENI]

function tazelikKur(): Tazelik {
  const h = haritaKur()
  const testler: Record<string, string> = { [T_YENI]: 'sha-yeni' }
  for (const t of TESTLER) if (h.testler[t]) testler[t] = h.testler[t].sha
  return { arac: h.arac, testler }
}

/** `vitest related` sahtesi: sabit sonuç döner ve çağrılarını kaydeder. */
function ilgiliSahte(sonuc: string[]) {
  const cagrilar: string[][] = []
  return {
    fonksiyon: (d: string[]) => {
      cagrilar.push([...d])
      return sonuc
    },
    cagrilar,
  }
}

function calistirSec(m: Modul, degisen: unknown, ek: Partial<Girdi> = {}): Sonuc {
  return m.sec({
    degisenDosyalar: degisen,
    testDosyalari: TESTLER,
    harita: haritaKur(),
    ilgili: () => [],
    tazelik: tazelikKur(),
    ...ek,
  })
}

function esit(gercek: unknown, beklenen: unknown, ne: string): void {
  if (JSON.stringify(gercek) !== JSON.stringify(beklenen)) {
    throw new Error(`${ne}: beklenen ${JSON.stringify(beklenen)} ama gelen ${JSON.stringify(gercek)}`)
  }
}

function dogru(kosul: boolean, ne: string): void {
  if (!kosul) throw new Error(ne)
}

function tamMi(s: Sonuc, ne: string): void {
  dogru(s.tam === true, `${ne}: tam bekleniyordu, gelen ${JSON.stringify(s)}`)
  esit(s.secilen, [...TESTLER].sort(), `${ne}: tam sonucunda secilen TÜM testler olmalı`)
}

function darMi(s: Sonuc, ne: string): void {
  dogru(s.tam === false, `${ne}: dar seçim bekleniyordu, gelen ${JSON.stringify(s)}`)
}

// Küresel girdi → o girdiyi tetikleyen örnek yollar. Yeni girdi örneksiz eklenemez (blok 3).
const KURESEL_ORNEKLER: Record<string, string[]> = {
  '.github/': ['.github/workflows/ci.yml', '.github/CODEOWNERS'],
  '.githooks/': ['.githooks/pre-commit'],
  'scripts/ci/': ['scripts/ci/test-sec.cjs', 'scripts/ci/__tests__/x.test.ts'],
  'supabase/migrations/': ['supabase/migrations/20260101000000_x.sql'],
  'scripts/assert-node-major.mjs': ['scripts/assert-node-major.mjs'],
  'scripts/setup-hooks.mjs': ['scripts/setup-hooks.mjs'],
  'scripts/board/vitest-defter-ortami.cjs': ['scripts/board/vitest-defter-ortami.cjs'],
  'scripts/board/vitest-home-ortami.cjs': ['scripts/board/vitest-home-ortami.cjs'],
  'package.json': ['package.json'],
  'pnpm-lock.yaml': ['pnpm-lock.yaml'],
  'pnpm-workspace.yaml': ['pnpm-workspace.yaml'],
  '.npmrc': ['.npmrc'],
  '.nvmrc': ['.nvmrc'],
  '.node-version': ['.node-version'],
  '.gitignore': ['.gitignore'],
  '.gitattributes': ['.gitattributes'],
  'tsconfig*.json': ['tsconfig.json', 'tsconfig.build.json'],
  'vitest*': ['vitest.config.ts', 'vitest.smoke.config.ts', 'vitest.setup.ts', 'vitest-setup.tsx', 'vitest.global-setup.ts'],
  'playwright*': ['playwright.config.ts'],
  'next.config.*': ['next.config.mjs'],
  'eslint.config.*': ['eslint.config.cjs'],
  '.eslintrc*': ['.eslintrc.json'],
  'tailwind.config.*': ['tailwind.config.js'],
  'postcss.config.*': ['postcss.config.js'],
  'knip.*': ['knip.json'],
  'middleware.*': ['middleware.ts'],
}

// Küresel OLMAYAN komşular (kök yazımlar yalnız kökte; önek sınırı; tam yol girdisi başka dosyaya yayılmaz).
// `tsconfig/x.json` ve `vitest-yardim/a.ts`: kök desen önekiyle başlayan ALT DİZİN adları (desen yalnız KÖK dosya adına uygulanır).
const KURESEL_DEGIL = ['docs/package.json', 'docs/vitest.config.md', 'scripts/assert-node-major.mjs.bak', 'scripts/cix/a.cjs', 'src/tsconfig.json', 'scripts/ci-extra/a.cjs', 'tsconfig/x.json', 'vitest-yardim/a.ts']

// ---------------------------------------------------------------------------------------------------------------------------
// SENARYOLAR: her biri bir KARARI ölçer; hata fırlatır. Gerçek modülde hepsi susar; sabotajlı kopyada en az biri konuşur.
// ---------------------------------------------------------------------------------------------------------------------------

type Senaryo = { ad: string; kos: (m: Modul) => void }

const SENARYOLAR: Senaryo[] = [
  {
    ad: 'küresel girdi tablosu: her girdinin örneği vardır ve her örnek TAM verir',
    kos: (m) => {
      esit([...m.KURESEL_GIRDILER].sort(), Object.keys(KURESEL_ORNEKLER).sort(), 'küresel girdi listesi ile örnek tablosu')
      for (const [girdi, ornekler] of Object.entries(KURESEL_ORNEKLER)) {
        for (const yol of ornekler) {
          const s = calistirSec(m, [yol])
          tamMi(s, `küresel ${girdi} (${yol})`)
          dogru(s.neden.join(' ').includes(yol), `neden dosyayı adıyla söylemeli (${yol}): ${JSON.stringify(s.neden)}`)
        }
      }
    },
  },
  {
    ad: 'küresel olmayan komşular daralır (kök yazım yalnız kökte, önek sınırı)',
    kos: (m) => {
      for (const yol of KURESEL_DEGIL) darMi(calistirSec(m, [yol]), `komşu ${yol}`)
    },
  },
  {
    ad: 'küresel yol listede TEK olsa da, sıradan dosyaların arasında GÖMÜLÜ olsa da TAM',
    kos: (m) => {
      tamMi(calistirSec(m, ['docs/a.md', 'src/lib/x.ts', 'package.json', 'docs/b.md']), 'gömülü küresel')
    },
  },
  {
    ad: 'haritanın kurulum evresi okumaları ve test dışı kodun glob deseni küreseldir',
    kos: (m) => {
      tamMi(calistirSec(m, ['docs/ortak-kurulum.json']), 'kuresel okuma')
      tamMi(calistirSec(m, ['public/ortak/x/y.png']), 'kuresel desen')
      darMi(calistirSec(m, ['public/baska/y.png']), 'desen dışı')
    },
  },
  {
    ad: 'sınıflayıcının HER_ZAMAN_TAM girdileri küresele eklenir, ama src/ ve public/ eklenmez',
    kos: (m) => {
      const siniflayici = { HER_ZAMAN_TAM: ['.husky/', 'src/', 'public/', 'yeni-kok.json'] }
      const h = haritaKur()
      h.kokler.push('.husky', 'yeni-kok.json')
      tamMi(calistirSec(m, ['.husky/pre-push'], { siniflayici, harita: h }), 'sınıflayıcı dizin')
      tamMi(calistirSec(m, ['yeni-kok.json'], { siniflayici, harita: h }), 'sınıflayıcı kök dosya')
      darMi(calistirSec(m, ['src/lib/x.ts'], { siniflayici, harita: h }), 'src/ küresel olmamalı')
      darMi(calistirSec(m, ['public/a.png'], { siniflayici, harita: h }), 'public/ küresel olmamalı')
      darMi(calistirSec(m, ['docs/a.md'], { siniflayici: 'bozuk', harita: h }), 'bozuk sınıflayıcı yok sayılır')
      esit([...m.SINIFLAYICIDAN_ALINMAYAN].sort(), ['public/', 'src/'], 'sınıflayıcıdan alınmayanlar')
    },
  },
  {
    ad: 'değişen TEST dosyası seçilir (haritada kaydı olsa da olmasa da)',
    kos: (m) => {
      const s = calistirSec(m, [T_SAF])
      darMi(s, 'test değişti')
      dogru(s.secilen.includes(T_SAF), `değişen test seçilmeli: ${JSON.stringify(s.secilen)}`)
      const y = calistirSec(m, [T_YENI])
      dogru(y.secilen.includes(T_YENI), 'yeni (kayıtsız) test değişince de seçilmeli')
    },
  },
  {
    ad: 'yalnız BELGE değişir: yalnız onu okuyan test + her zaman koşanlar; vitest related HESAPLANMAZ',
    kos: (m) => {
      const ilgili = ilgiliSahte([T_SAF])
      const s = calistirSec(m, ['docs/a.md'], { ilgili: ilgili.fonksiyon })
      darMi(s, 'belge')
      esit(s.secilen, [T_BELGE, T_BELIRSIZ, T_YENI].sort(), 'belge değişimi: okuyan + belirsiz + kayıtsız')
      esit(ilgili.cagrilar, [], 'belge için related çağrılmamalı')
    },
  },
  {
    ad: 'dizin eşleşmesi yalnız DOĞRUDAN çocuk için (yeni dosya eklenince dizini listeleyen test seçilir)',
    kos: (m) => {
      dogru(calistirSec(m, ['docs/audits/yeni-olcum.md']).secilen.includes(T_DIZIN), 'doğrudan çocuk: dizin okuyan seçilmeli')
      dogru(!calistirSec(m, ['docs/audits/derin/x.md']).secilen.includes(T_DIZIN), 'torun dosya dizin okuyanı seçmemeli')
      dogru(!calistirSec(m, ['docs/baska/x.md']).secilen.includes(T_DIZIN), 'başka dizin seçmemeli')
    },
  },
  {
    ad: 'alt ağaç eşleşmesi: derinlik fark etmez, ama komşu önek (standards-ekstra) eşleşmez',
    kos: (m) => {
      dogru(calistirSec(m, ['docs/standards/a/b/c.md']).secilen.includes(T_AGAC), 'alt ağaç derin dosya')
      dogru(calistirSec(m, ['docs/standards/x.md']).secilen.includes(T_AGAC), 'alt ağaç doğrudan dosya')
      dogru(!calistirSec(m, ['docs/standards-ekstra/x.md']).secilen.includes(T_AGAC), 'önek sınırı: standards-ekstra eşleşmemeli')
    },
  },
  {
    ad: 'glob deseni: yeni dosya da kapsanır, olumsuz desen dışlar; kod değişince related sonucu da eklenir',
    kos: (m) => {
      const ilgili = ilgiliSahte([T_SAF])
      const s = calistirSec(m, ['src/lib/foo.ts'], { ilgili: ilgili.fonksiyon })
      darMi(s, 'kod değişti')
      dogru(s.secilen.includes(T_GLOB), 'glob deseni src/**/*.ts kapsamalı')
      dogru(s.secilen.includes(T_SAF), 'related sonucu eklenmeli')
      esit(ilgili.cagrilar, [['src/lib/foo.ts']], 'related yalnız içe aktarılabilir adaylarla çağrılmalı')
      const olumsuz = calistirSec(m, ['src/lib/__tests__/yardimci.ts'])
      dogru(!olumsuz.secilen.includes(T_GLOB), 'olumsuz desen (__tests__) dışlamalı')
    },
  },
  {
    ad: 'related yalnız LİSTEDEKİ testleri ekler; liste dışı (dışlanmış/silinmiş) test seçilmez',
    kos: (m) => {
      const s = calistirSec(m, ['src/lib/foo.ts'], { ilgili: () => ['src/lib/__tests__/listede-yok.test.ts', T_SAF] })
      dogru(s.secilen.includes(T_SAF), 'listedeki ilgili test seçilmeli')
      dogru(!s.secilen.includes('src/lib/__tests__/listede-yok.test.ts'), 'liste dışı test seçilmemeli')
      dogru(!s.secilen.includes(T_HAYALET), 'haritada kayıtlı ama listede olmayan test seçilmemeli')
    },
  },
  {
    ad: 'related YALNIZ var olan, test olmayan, içe aktarılabilir dosyalarla çağrılır',
    kos: (m) => {
      const ilgili = ilgiliSahte([])
      calistirSec(m, ['docs/a.md', 'src/lib/foo.ts', 'src/lib/data.json', T_SAF, 'docs/audits/x.csv', 'public/a.png'], { ilgili: ilgili.fonksiyon })
      esit(ilgili.cagrilar, [['public/a.png', 'src/lib/data.json', 'src/lib/foo.ts']], 'related adayları')
    },
  },
  {
    ad: 'haritada kaydı OLMAYAN test HER ZAMAN seçilir (yeni test atlanamaz)',
    kos: (m) => {
      for (const degisen of [['docs/a.md'], ['docs/yok-sayilan.md'], ['README.md']]) {
        const s = calistirSec(m, degisen)
        darMi(s, `kayıtsız ${degisen[0]}`)
        dogru(s.secilen.includes(T_YENI), `kayıtsız test seçilmeli (${degisen[0]}): ${JSON.stringify(s.secilen)}`)
      }
    },
  },
  {
    ad: 'kaynağı ölçümden sonra DEĞİŞMİŞ (bayat kayıtlı) test HER ZAMAN seçilir',
    kos: (m) => {
      const t = tazelikKur()
      t.testler[T_SAF] = 'sha-degisti'
      const s = calistirSec(m, ['docs/yok-sayilan.md'], { tazelik: t })
      dogru(s.secilen.includes(T_SAF), `bayat kayıtlı test seçilmeli: ${JSON.stringify(s.secilen)}`)
      const taze = calistirSec(m, ['docs/yok-sayilan.md'])
      dogru(!taze.secilen.includes(T_SAF), 'taze ve ilgisiz test seçilmemeli (aksi halde seçim daralmaz)')
    },
  },
  {
    ad: 'belirsiz işaretli test HER ZAMAN seçilir',
    kos: (m) => {
      const s = calistirSec(m, ['docs/yok-sayilan.md'])
      dogru(s.secilen.includes(T_BELIRSIZ), `belirsiz test seçilmeli: ${JSON.stringify(s.secilen)}`)
    },
  },
  {
    ad: 'harita BAYAT (ölçüm aracı değişti) → tam',
    kos: (m) => {
      tamMi(calistirSec(m, ['docs/a.md'], { tazelik: { arac: 'ARAC-B', testler: tazelikKur().testler } }), 'araç özeti farklı')
    },
  },
  {
    ad: 'harita yok / bozuk / sürümü farklı → tam',
    kos: (m) => {
      const bozuklar: unknown[] = [
        null,
        undefined,
        'metin',
        [],
        {},
        { ...haritaKur(), surum: 2 },
        { ...haritaKur(), testler: [] },
        { ...haritaKur(), arac: '' },
        { ...haritaKur(), kokler: [] },
        { ...haritaKur(), testler: { x: 'dizge' } },
        { ...haritaKur(), testler: { [T_SAF]: { sha: 5 } } },
        { ...haritaKur(), testler: { [T_SAF]: { sha: 'a', okunan: 'docs' } } },
      ]
      for (const h of bozuklar) tamMi(calistirSec(m, ['docs/a.md'], { harita: h }), `bozuk harita ${JSON.stringify(h)?.slice(0, 40)}`)
    },
  },
  {
    ad: 'boş değişen liste, dizi olmayan, 2000 dosya → tam; 1999 dosya dar kalabilir',
    kos: (m) => {
      tamMi(calistirSec(m, []), 'boş liste')
      tamMi(calistirSec(m, 'docs/a.md'), 'dizi değil')
      tamMi(calistirSec(m, null), 'null')
      const yollar = (n: number) => Array.from({ length: n }, (_, i) => `docs/audits/dosya-${i}.md`)
      tamMi(calistirSec(m, yollar(m.DOSYA_SINIRI)), '2000 dosya')
      darMi(calistirSec(m, yollar(m.DOSYA_SINIRI - 1)), '1999 dosya')
    },
  },
  {
    ad: 'test listesi yok / boş / geçersiz → tam (karar verilemez)',
    kos: (m) => {
      for (const liste of [undefined, null, [], 'x', [1, 2]]) {
        const s = m.sec({ degisenDosyalar: ['docs/a.md'], testDosyalari: liste, harita: haritaKur(), ilgili: () => [], tazelik: tazelikKur() })
        dogru(s.tam === true, `test listesi ${JSON.stringify(liste)} → tam bekleniyordu`)
      }
    },
  },
  {
    ad: 'kötü yol (.., mutlak, NUL/satır sonu, metin olmayan, boş, çok uzun) → tam',
    kos: (m) => {
      // `/docs/a.md` ve `\\\\docs\\a.md` normalleşince BİLİNEN kök olurdu: mutlak yol kuralı olmasa "dar" çıkardı (bilinmeyen kök kuralı onları kurtarmaz)
      const kotuler: unknown[] = ['../x.md', 'docs/../src/a.ts', '/etc/passwd', '/docs/a.md', '\\\\docs\\a.md', 'C:/x.md', 'docs/a\0.md', 'docs/a\n::error::x.md', 'docs/a\u2028b.md', 42, null, '', '.', './', `docs/${'a'.repeat(1100)}.md`]
      for (const kotu of kotuler) tamMi(calistirSec(m, ['docs/a.md', kotu]), `kötü yol ${JSON.stringify(kotu)?.slice(0, 30)}`)
    },
  },
  {
    ad: 'yol yazımı normalleşir (./, //, \\): aynı dosya aynı karar',
    kos: (m) => {
      const temel = calistirSec(m, ['docs/a.md'])
      for (const yazim of ['./docs/a.md', 'docs//a.md', 'docs\\a.md', 'docs/./a.md']) esit(calistirSec(m, [yazim]).secilen, temel.secilen, `yazım ${yazim}`)
      esit(calistirSec(m, ['docs/a.md', 'docs/a.md', './docs/a.md']).secilen, temel.secilen, 'yinelenen yollar')
    },
  },
  {
    ad: 'haritanın bilmediği KÖK ad (yeni üst dizin / kök dosya) → tam; bilinen kök daralır',
    kos: (m) => {
      tamMi(calistirSec(m, ['yeni-kok/a.md']), 'yeni üst dizin')
      tamMi(calistirSec(m, ['YENI-DOSYA.txt']), 'yeni kök dosya')
      darMi(calistirSec(m, ['README.md']), 'bilinen kök dosya')
    },
  },
  {
    ad: 'SİLİNMİŞ kod dosyası → tam; silinmiş belge dar kalır ve okuyanı seçer',
    kos: (m) => {
      const var_ = (y: string) => y !== 'src/lib/silinen.ts' && y !== 'docs/a.md' && y !== 'scripts/x/eski.cjs'
      tamMi(calistirSec(m, ['src/lib/silinen.ts'], { dosyaVarMi: var_ }), 'silinen src')
      tamMi(calistirSec(m, ['scripts/x/eski.cjs'], { dosyaVarMi: var_ }), 'silinen betik')
      const belge = calistirSec(m, ['docs/a.md'], { dosyaVarMi: var_ })
      darMi(belge, 'silinen belge')
      dogru(belge.secilen.includes(T_BELGE), 'silinen belgeyi okuyan test seçilmeli')
      // Silinen TEST dosyası içe aktarılmaz: tam gerektirmez
      darMi(calistirSec(m, ['src/lib/__tests__/eski.test.ts'], { dosyaVarMi: (y: string) => y !== 'src/lib/__tests__/eski.test.ts' }), 'silinen test dosyası')
    },
  },
  {
    ad: 'related hatası / geçersiz sonuç / yok iken içe aktarılabilir dosya değişti → tam',
    kos: (m) => {
      const kod = ['src/lib/foo.ts']
      tamMi(
        calistirSec(m, kod, {
          ilgili: () => {
            throw new Error('vitest çöktü')
          },
        }),
        'related fırlattı',
      )
      tamMi(calistirSec(m, kod, { ilgili: () => null }), 'related null')
      tamMi(calistirSec(m, kod, { ilgili: () => 'x' }), 'related metin')
      tamMi(calistirSec(m, kod, { ilgili: () => [1, 2] }), 'related sayı dizisi')
      tamMi(calistirSec(m, kod, { ilgili: undefined }), 'related yok')
      darMi(calistirSec(m, ['docs/a.md'], { ilgili: undefined }), 'belge için related gerekmez')
    },
  },
  {
    ad: 'sec ASLA fırlatmaz (bozuk girdi, fırlatan getter)',
    kos: (m) => {
      const bomba = {
        get degisenDosyalar(): never {
          throw new Error('getter')
        },
      }
      for (const girdi of [undefined, null, 5, 'x', [], bomba]) {
        const s = m.sec(girdi)
        // Mesajda `JSON.stringify(girdi)` KULLANILMAZ: fırlatan getter'ı testin kendisi tetikler ve `sec`in fırlatıp fırlatmadığı karışır.
        dogru(typeof s === 'object' && s !== null && s.tam === true, `bozuk girdi (${typeof girdi}) → tam bekleniyordu`)
      }
    },
  },
  {
    ad: 'belirlenimli: değişen dosya ve test listesi SIRASI sonucu değiştirmez (4 shard seçiciyi ayrı koşar)',
    kos: (m) => {
      const degisen = ['docs/a.md', 'docs/audits/n.md', 'src/lib/foo.ts', T_SAF]
      const kos = (d: string[], t: string[]) => m.sec({ degisenDosyalar: d, testDosyalari: t, harita: haritaKur(), ilgili: () => [T_SAF, T_GLOB], tazelik: tazelikKur() })
      const normal = kos(degisen, [...TESTLER])
      esit(kos([...degisen].reverse(), [...TESTLER].reverse()), normal, 'ters sıra')
      esit(kos([...degisen, ...degisen], [...TESTLER]), normal, 'yinelenen değişen dosyalar')
      const tamNormal = calistirSec(m, ['package.json'])
      esit(m.sec({ degisenDosyalar: ['package.json'], testDosyalari: [...TESTLER].reverse(), harita: haritaKur() }), tamNormal, 'tam sonucu da sıralı')
    },
  },
  {
    ad: 'çıktı sıralı ve tekil; tam olmayan sonuçta neden özet satırı içerir',
    kos: (m) => {
      const s = calistirSec(m, ['docs/a.md', 'docs/audits/n.md', 'src/lib/foo.ts'], { ilgili: () => [T_SAF, T_SAF, T_BELGE] })
      esit(s.secilen, [...new Set(s.secilen)].sort(), 'sıralı ve tekil')
      dogru(
        s.neden.some((n) => /^seçilen \d+\/\d+ test dosyası$/.test(n)),
        `özet satırı: ${JSON.stringify(s.neden)}`,
      )
    },
  },
  {
    // ALT-83b: bayat + kayıtsız oranı yüzde 10'u AŞARSA "her zaman koşan" satırı tazeleme uyarısı taşır (bloklamaz: seçim aynı); sınırda (tam yüzde 10) ve küçük listede yok.
    ad: 'harita bayat uyarısı: oran yüzde 10\'u aşınca "her zaman koşan" satırına tazele komutu eklenir; sınırda ve 100\'den küçük listede eklenmez; seçimi değiştirmez',
    kos: (m) => {
      const KOMUT = 'node scripts/ci/test-haritasi-uret.cjs --bayat'
      const kur = (toplam: number, kayitsiz: number) => {
        const liste = Array.from({ length: toplam }, (_, i) => `src/lib/__tests__/toplu-${String(i).padStart(3, '0')}.test.ts`)
        const h = haritaKur()
        const testler: Record<string, string> = {}
        const kayit: Harita['testler'] = {}
        liste.slice(kayitsiz).forEach((t) => {
          kayit[t] = { sha: `sha-${t}` }
          testler[t] = `sha-${t}`
        })
        h.testler = kayit
        const s = m.sec({ degisenDosyalar: ['docs/a.md'], testDosyalari: liste, harita: h, ilgili: () => [], tazelik: { arac: h.arac, testler } })
        const satir = s.neden.find((n) => n.startsWith('her zaman koşan'))
        return { s, satir: satir ?? '' }
      }
      const sinir = kur(120, 12)
      darMi(sinir.s, 'sınır')
      dogru(sinir.satir.includes('haritada yok 12') && !sinir.satir.includes('UYARI'), `tam yüzde 10 uyarı vermemeli: ${sinir.satir}`)
      const asan = kur(120, 13)
      darMi(asan.s, 'eşik aşımı')
      dogru(asan.satir.includes('UYARI') && asan.satir.includes('yüzde 11') && asan.satir.includes('13/120') && asan.satir.includes(KOMUT), `uyarı + komut beklenir: ${asan.satir}`)
      esit(asan.s.secilen.length, 13, 'uyarı seçimi değiştirmez: yalnız 13 kayıtsız test koşar')
      dogru(!kur(99, 99).satir.includes('UYARI'), '100\'den küçük listede uyarı verilmez')
    },
  },
]

// ---------------------------------------------------------------------------------------------------------------------------
// SABOTAJ: seçicinin kaynağına TEK hata sokulur; en az bir senaryo kırmızı vermeli.
// ---------------------------------------------------------------------------------------------------------------------------

type Sabotaj = { ad: string; eski: string; yeni: string }

function kureselGirdiSil(girdi: string): Sabotaj {
  return { ad: `küresel liste daralır: ${girdi}`, eski: `  '${girdi}',\n`, yeni: '' }
}

const SABOTAJLAR: Sabotaj[] = [
  ...Object.keys(KURESEL_ORNEKLER).map(kureselGirdiSil),
  { ad: 'harita eşleşmeleri yok sayılır (satırlar siliniyor gibi)', eski: 'for (const t of haritaEslesmeleri(indeks, y)) {', yeni: 'for (const t of []) {' },
  { ad: 'haritada kaydı olmayan test seçilmez ("bilinmeyen test seçilmez")', eski: 'if (nedeni) secilen.add(t);', yeni: "if (nedeni && nedeni !== 'kayitsiz') secilen.add(t);" },
  { ad: 'bayat kayıtlı test seçilmez', eski: "nedeni = 'bayat';", yeni: 'nedeni = null;' },
  { ad: 'belirsiz test seçilmez', eski: "nedeni = 'belirsiz';", yeni: 'nedeni = null;' },
  { ad: '`tam` sonucunda boş seçim döner', eski: 'return { tam: true, secilen: hepsi, neden:', yeni: 'return { tam: true, secilen: [], neden:' },
  { ad: '`tam` bayrağı düşer (secilen dolu ama tam=false)', eski: 'return { tam: true, secilen: hepsi, neden:', yeni: 'return { tam: false, secilen: hepsi, neden:' },
  { ad: 'değişen test dosyası seçilmez', eski: 'for (const y of degisenTestler) if (liste.has(y)) secilen.add(y);', yeni: 'for (const y of degisenTestler) if (liste.has(y)) void y;' },
  { ad: 'related sonucu eklenmez', eski: 'secilen.add(norm.yol);', yeni: 'void norm.yol;' },
  {
    ad: 'related hatası tam yerine boş sonuç sayılır',
    eski: 'return tamSonuc([`vitest related hesaplanamadı (${hataMetni(e)}): güvenli tarafta tam`], testDosyalari);',
    yeni: 'sonuc = [];',
  },
  {
    ad: 'geçersiz related sonucu tam yerine boş sayılır',
    eski: "if (!dizgeDizisiMi(sonuc)) return tamSonuc(['vitest related sonucu yok ya da geçersiz: güvenli tarafta tam'], testDosyalari);",
    yeni: 'if (!dizgeDizisiMi(sonuc)) sonuc = [];',
  },
  { ad: 'bayat harita denetimi kalkar', eski: 'tazelik.arac !== harita.arac', yeni: 'false' },
  { ad: 'bilinmeyen kök denetimi kalkar', eski: "if (!kokler.has(y.split('/')[0]))", yeni: 'if (false)' },
  { ad: 'silinmiş kod denetimi kalkar', eski: 'dosyaVarMi(y) === false) {\n      return tamSonuc([`${y}: silinmiş', yeni: 'false) {\n      return tamSonuc([`${y}: silinmiş' },
  { ad: '2000 dosya sınırı gevşer', eski: 'degisenDosyalar.length >= DOSYA_SINIRI)', yeni: 'degisenDosyalar.length >= DOSYA_SINIRI * 10)' },
  { ad: 'boş değişen liste denetimi kalkar', eski: 'if (degisenDosyalar.length === 0) return tamSonuc(', yeni: 'if (false) return tamSonuc(' },
  { ad: '`..` bileşeni kabul edilir', eski: `if (parca === '..') return { sebep: "yol '..' bileşeni içeriyor" };`, yeni: "if (parca === '..') continue;" },
  { ad: 'mutlak yol kabul edilir', eski: "if (duz.charAt(0) === '/' || /^[A-Za-z]:/.test(duz)) return { sebep: 'yol mutlak' };", yeni: '' },
  { ad: 'kontrol karakteri kabul edilir', eski: 'if (kontrolVarMi(ham)) return {', yeni: 'if (false) return {' },
  { ad: 'çok uzun yol kabul edilir', eski: 'if (ham.length > EN_UZUN_YOL) return', yeni: 'if (false) return' },
  { ad: 'dizin eşleşmesi torun dosyaya da yayılır', eski: "tumu(indeks.dizin.get(uste.length > 0 ? uste[uste.length - 1] : '.'));", yeni: 'for (const u of uste) tumu(indeks.dizin.get(u));' },
  { ad: 'olumsuz glob deseni yok sayılır', eski: '!grup.derli.eksi.some((f) => f(yol))', yeni: 'true' },
  { ad: 'haritanın küresel listeleri yok sayılır', eski: '|| haritaKureselNedeni(harita, y);', yeni: ';' },
  { ad: 'sınıflayıcı girdileri yok sayılır', eski: '...siniflayiciGirdileri(siniflayici)', yeni: '' },
  { ad: 'sınıflayıcıdan src/ da alınır', eski: "Object.freeze(['src/', 'public/'])", yeni: 'Object.freeze([])' },
  { ad: 'liste dışı test seçilir', eski: 'if (liste.has(t)) secilen.add(t);', yeni: 'secilen.add(t);' },
  { ad: 'sec hata atınca yakalanmaz', eski: '} catch (e) {\n    return tamSonuc([`seçim sırasında beklenmeyen hata', yeni: '} catch (e) {\n    throw e;\n    return tamSonuc([`seçim sırasında beklenmeyen hata' },
  { ad: 'kök eşleşmesi alt dizine de yayılır (docs/package.json küresel olur)', eski: "const kokteMi = yol.indexOf('/') === -1;", yeni: 'const kokteMi = true;' },
  { ad: 'silinen test dosyası da tam üretir', eski: ' && !TEST_DESENI.test(y);', yeni: ';' },
  { ad: 'çıktı sıralanmaz (girdi sırasına bağımlı)', eski: 'const sirali = [...secilen].sort();', yeni: 'const sirali = [...secilen];' },
  { ad: 'tam sonucu sıralanmaz', eski: "testDosyalari.filter((t) => typeof t === 'string').sort()", yeni: "testDosyalari.filter((t) => typeof t === 'string')" },
  { ad: 'alt ağaç eşleşmesi önek sınırını kaybeder (standards-ekstra eşleşir)', eski: 'for (const u of uste) tumu(indeks.ozy.get(u));', yeni: 'for (const [k, v] of indeks.ozy) if (yol.startsWith(k)) tumu(v);' },
  { ad: 'bayat uyarısı tam sınırda da verilir (> yerine >=)', eski: 'bayatKayitsiz / liste.size > BAYAT_UYARI_ORANI', yeni: 'bayatKayitsiz / liste.size >= BAYAT_UYARI_ORANI' },
  { ad: 'bayat uyarısı küçük listede de verilir', eski: 'liste.size >= BAYAT_UYARI_ASGARI_TEST && ', yeni: '' },
  { ad: 'bayat uyarısı tazeleme komutunu yazmaz', eski: 'tazele: node scripts/ci/test-haritasi-uret.cjs --bayat`', yeni: 'tazele`' },
]

function sabotajliModul(sabotaj: Sabotaj, dizin: string, sira: number): Modul {
  const parca = KAYNAK.split(sabotaj.eski)
  if (parca.length !== 2) throw new Error(`sabotaj noktası kaynakta TAM BİR KEZ bulunmalı (${parca.length - 1} kez): ${sabotaj.ad}`)
  const hedef = path.join(dizin, `test-sec-sabotaj-${sira}.cjs`)
  writeFileSync(hedef, parca.join(sabotaj.yeni), 'utf8')
  return createRequire(hedef)(hedef) as Modul
}

function senaryoHatalari(m: Modul): string[] {
  const hatalar: string[] = []
  for (const s of SENARYOLAR) {
    try {
      s.kos(m)
    } catch (e) {
      hatalar.push(`${s.ad} → ${e instanceof Error ? e.message.slice(0, 120) : String(e)}`)
    }
  }
  return hatalar
}

describe('INV-TEST-SEC-1 · 1. gerçek modül: her senaryo yeşil', () => {
  it.each(SENARYOLAR.map((s) => [s.ad, s] as const))('%s', (_ad, senaryo) => {
    senaryo.kos(M)
  })
})

describe('INV-TEST-SEC-1 · 2. sabotaj: seçicinin kaynağına konan her tek hata en az bir senaryoyu KIRMIZIYA çevirir', () => {
  const dizin = mkdtempSync(path.join(tmpdir(), 'test-sec-sabotaj-'))
  it.each(SABOTAJLAR.map((s, i) => [s.ad, s, i] as const))('%s', (_ad, sabotaj, sira) => {
    const kopya = sabotajliModul(sabotaj, dizin, sira)
    const hatalar = senaryoHatalari(kopya)
    expect(hatalar.length, `sabotaj HİÇBİR senaryoyu kırmızıya çevirmedi: "${sabotaj.ad}" — bu karar testle korunmuyor`).toBeGreaterThan(0)
  })
})

describe('INV-TEST-SEC-1 · 3. küresel girdi örnek tablosu', () => {
  it('her küresel girdinin örneği var ve örnek tablosunda fazlalık yok', () => {
    expect([...M.KURESEL_GIRDILER].sort()).toEqual(Object.keys(KURESEL_ORNEKLER).sort())
  })
  it('vitest/playwright/test kurulum dosyaları ve scripts/ci küreseldir (karar 308 listesi)', () => {
    const zorunlu = ['.github/', 'scripts/ci/', 'scripts/assert-node-major.mjs', 'supabase/migrations/', 'package.json', 'pnpm-lock.yaml', 'tsconfig*.json', 'vitest*', 'playwright*', 'next.config.*']
    for (const g of zorunlu) expect(M.KURESEL_GIRDILER, `karar 308 küresel listesinde ${g} olmalı`).toContain(g)
  })
})

describe('INV-TEST-SEC-1 · 4. glob eşleştirici (olumlu, olumsuz, süslü parantez, tanınmayan söz dizimi → daha geniş)', () => {
  const tablo: Array<[string[], string, boolean]> = [
    [['src/**/*.{ts,tsx}'], 'src/a.ts', true],
    [['src/**/*.{ts,tsx}'], 'src/a/b/c.tsx', true],
    [['src/**/*.{ts,tsx}'], 'src/a.js', false],
    [['src/**/*.{ts,tsx}'], 'docs/src/a.ts', false],
    [['src/**/*.{ts,tsx}'], 'srcx/a.ts', false],
    [['supabase/migrations/*.sql'], 'supabase/migrations/20260101_x.sql', true],
    [['supabase/migrations/*.sql'], 'supabase/migrations/alt/x.sql', false],
    [['supabase/functions/**/*.ts'], 'supabase/functions/a/b/index.ts', true],
    [['.githooks/*'], '.githooks/pre-commit', true],
    [['package.json'], 'package.json', true],
    [['package.json'], 'docs/package.json', false],
    [['src/{views,hooks}/**/*.ts'], 'src/hooks/a/b.ts', true],
    [['src/{views,hooks}/**/*.ts'], 'src/lib/b.ts', false],
    [['a/{b,c{d,e}}/x'], 'a/ce/x', true],
    [['a/{b,c{d,e}}/x'], 'a/c/x', false],
    [['src/*.ts', '!src/gen.ts'], 'src/gen.ts', false],
    [['src/*.ts', '!src/gen.ts'], 'src/a.ts', true],
    [['src/**', '!**/*.compiled.*.ts'], 'src/a/x.compiled.1.ts', false],
    [['src/**', '!**/*.compiled.*.ts'], 'src/a/x.ts', true],
    [['**/*.md'], 'docs/a/b.md', true],
    [['**/*.md'], 'a.md', true],
    [['src/a?.ts'], 'src/ab.ts', true],
    [['src/a?.ts'], 'src/a/.ts', false],
    [['src/[ab].ts'], 'src/a.ts', true],
    [['src/[!ab].ts'], 'src/a.ts', false],
    // tanınmayan söz dizimi (extglob): SABİT ÖNEKİN tüm alt ağacına genişler (daha çok eşleşir: güvenli yön)
    [['src/@(a|b)/x.ts'], 'src/a/x.ts', true],
    [['src/@(a|b)/x.ts'], 'src/zzz/yy/x.ts', true],
    [['src/@(a|b)/x.ts'], 'docs/x.ts', false],
    [['@(a|b)/x.ts'], 'docs/x.ts', true],
  ]
  it.each(tablo)('%j ↔ %s = %s', (desenler, yol, beklenen) => {
    expect(M.globEslesir(desenler, yol)).toBe(beklenen)
  })
  it('olumsuz desen tanınmayan söz dizimiyse YOK SAYILIR (daha az dışlar: güvenli)', () => {
    expect(M.globEslesir(['src/**', '!src/@(a|b)/**'], 'src/a/x.ts')).toBe(true)
  })
  it('süslü parantez açılımı patlamasında (>1000) önek eşleşmesine düşer', () => {
    const patlama = `x/${Array.from({ length: 11 }, () => '{a,b}').join('')}/y.ts`
    expect(M.suslerleAc(patlama)).toBeNull()
    expect(M.globEslesir([patlama], 'x/herhangi/y.ts')).toBe(true)
  })
  it('sabit önek: ilk özel karakterli bileşenden önce', () => {
    expect(M.sabitOnek('src/**/*.ts')).toBe('src')
    expect(M.sabitOnek('supabase/migrations/*.sql')).toBe('supabase/migrations')
    expect(M.sabitOnek('**/x.ts')).toBe('')
    expect(M.sabitOnek('package.json')).toBe('package.json')
  })
})

describe('INV-TEST-SEC-1 · 5. CLI (calistir): çıktı sözleşmesi, hata → tam, çıktı enjeksiyonu', () => {
  function kokKur(): string {
    const kok = mkdtempSync(path.join(tmpdir(), 'test-sec-cli-'))
    mkdirSync(path.join(kok, 'scripts/ci'), { recursive: true })
    for (const t of [T_SAF, T_BELGE]) {
      mkdirSync(path.dirname(path.join(kok, t)), { recursive: true })
      writeFileSync(path.join(kok, t), `// ${t}\n`)
    }
    return kok
  }
  function haritaYaz(kok: string): void {
    const h: Harita = {
      surum: 1,
      uretim: { vitest: 'x', kip: 'dislan', node: '22' },
      arac: M.aracOzeti(kok),
      kokler: ['docs', 'scripts', 'src'],
      kuresel: [],
      kuresel_desenler: [],
      testler: {
        [T_BELGE]: { sha: M.icerikOzeti(`// ${T_BELGE}\n`), okunan: ['docs/a.md'] },
        [T_SAF]: { sha: M.icerikOzeti(`// ${T_SAF}\n`) },
      },
    }
    writeFileSync(path.join(kok, 'scripts/ci/test-haritasi.json'), JSON.stringify(h))
  }
  const oturum = (testler: string[]) => async () => ({ testler, ilgili: async () => [] as string[], kapat: async () => undefined })

  async function kos(kok: string, git: (args: string[]) => string, ek: Record<string, unknown> = {}, argv: string[] = []) {
    const yazilan: string[] = []
    const cikti = path.join(kok, 'githubcikti.txt')
    const sonuc = await M.calistir(argv, { gitCalistir: git, oturumAc: oturum([T_BELGE, T_SAF]), ortam: { GITHUB_OUTPUT: cikti }, kok, yaz: (m: string) => yazilan.push(m), ...ek })
    let githubCikti = ''
    try {
      githubCikti = readFileSync(cikti, 'utf8')
    } catch {
      githubCikti = ''
    }
    return { sonuc, yazilan: yazilan.join(''), githubCikti }
  }

  it('belge değişimi: dar seçim, JSON satırı, ::notice:: ve GITHUB_OUTPUT üç satır', async () => {
    const kok = kokKur()
    haritaYaz(kok)
    const s = await kos(kok, () => 'docs/a.md\0')
    expect(s.sonuc.tam).toBe(false)
    expect(s.sonuc.secilen).toEqual([T_BELGE])
    expect(s.yazilan).toContain('::notice::test seçimi: 1/2 test dosyası')
    expect(JSON.parse(s.yazilan.split('\n')[0])).toMatchObject({ tam: false, secilenSayisi: 1, toplam: 2 })
    expect(s.githubCikti.trim().split('\n')).toHaveLength(4)
    expect(s.githubCikti).toMatch(/^tam=false\nsecilen-sayisi=1\ntoplam=2\nneden=/)
  })

  it('--vitestsiz: vitest AÇILMAZ; test listesi git ls-files ile; belge değişimi dar seçim verir', async () => {
    const kok = kokKur()
    haritaYaz(kok)
    let oturumAcildi = false
    const git = (args: string[]) => (args.includes('ls-files') ? `${T_BELGE}\0${T_SAF}\0docs/a.md\0` : 'docs/a.md\0')
    const s = await kos(kok, git, { oturumAc: async () => { oturumAcildi = true; throw new Error('vitest açılmamalıydı') } }, ['--vitestsiz'])
    expect(oturumAcildi).toBe(false)
    expect(s.sonuc.tam).toBe(false)
    expect(s.sonuc.secilen).toEqual([T_BELGE])
    expect(s.githubCikti).toMatch(/\ntoplam=2\n/)
  })

  it('ARC-467: --vitestsiz listesi kök vitest\'in exclude yollarını (apps/**, tests/smoke/**, tests/e2e/empirical_*) İÇERMEZ; yoksa harita onları ölçemez, hep seçilir ve oran %50\'yi aşar', async () => {
    const kok = kokKur()
    haritaYaz(kok)
    const dis = ['apps/site/lib/a.test.ts', 'tests/smoke/s.test.ts', 'tests/e2e/empirical_db.test.ts']
    for (const y of dis) {
      mkdirSync(path.join(kok, path.dirname(y)), { recursive: true })
      writeFileSync(path.join(kok, y), 'export {}\n')
    }
    const git = (args: string[]) => (args.includes('ls-files') ? `${T_BELGE}\0${T_SAF}\0${dis.join('\0')}\0docs/a.md\0` : 'docs/a.md\0')
    const s = await kos(kok, git, {}, ['--vitestsiz'])
    expect(s.githubCikti).toMatch(/\ntoplam=2\n/)
    expect(s.sonuc.secilen).toEqual([T_BELGE])
    // tests/e2e altındaki empirical_ OLMAYAN test dışlanmaz (kök vitest onu toplar)
    mkdirSync(path.join(kok, 'tests/e2e'), { recursive: true })
    writeFileSync(path.join(kok, 'tests/e2e/normal.test.ts'), 'export {}\n')
    const s2 = await kos(kok, (args: string[]) => (args.includes('ls-files') ? `${T_BELGE}\0${T_SAF}\0tests/e2e/normal.test.ts\0tests/e2e/empirical_db.test.ts\0` : 'docs/a.md\0'), {}, ['--vitestsiz'])
    expect(s2.githubCikti).toMatch(/\ntoplam=3\n/)
  })

  it('ARC-467: KOK_VITEST_DISI, vitest.config.ts exclude listesinin sabit yol girdileriyle AYNI kümeyi dışlar (iki liste ayrışırsa kırmızı)', () => {
    const yapilandirma = readFileSync(path.join(KOK, 'vitest.config.ts'), 'utf8')
    const govde = /exclude:\s*\[([^\]]*)\]/.exec(yapilandirma)
    expect(govde, 'vitest.config.ts exclude dizisi okunamadı').not.toBeNull()
    // Sabit dize girdileri; `...dunyaDurumu.exclude` dinamik (listeyle ayrı yönetilir), node_modules/dist bağımsız yollardır.
    const sabit = [...(govde as RegExpExecArray)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((g) => !g.startsWith('**/'))
    expect(sabit.length).toBeGreaterThan(0)
    // glob → örnek yol: `**` bir iç yol, `*` bir ad parçası
    const ornek = (g: string) => g.replace(/\*\*/g, 'x/y.test.ts').replace(/\*/g, 'a')
    for (const g of sabit) expect(M.KOK_VITEST_DISI.test(ornek(g)), `config exclude '${g}' KOK_VITEST_DISI'de yok`).toBe(true)
    // ters yön: KOK_VITEST_DISI'nin üç kolunun her biri config'de bir girdiye karşılık gelmeli
    for (const kol of ['apps/', 'tests/smoke/', 'tests/e2e/empirical_']) {
      expect(sabit.some((g) => g.startsWith(kol)), `KOK_VITEST_DISI kolu '${kol}' config exclude'unda yok`).toBe(true)
      expect(M.KOK_VITEST_DISI.test(`${kol}z.test.ts`), kol).toBe(true)
    }
  })

  it('sınıflayıcı yükleme SIRASI: önce SEÇİCİNİN YANINDAKİ kopya, yoksa kök (ci.yml sınıflayıcıyı tabandan seçicinin yanına koyar; PR kopyası kurulumdan önce koşmaz)', () => {
    const kok = kokKur()
    haritaYaz(kok)
    // iki sınıflayıcı kökü de haritanın BİLDİĞİ kök adlar olmalı: yoksa "bilinmeyen kök → tam" kuralı sınıflayıcıdan bağımsız tam üretir ve ölçüm bozulur.
    const haritaYolu = path.join(kok, 'scripts/ci/test-haritasi.json')
    const harita = JSON.parse(readFileSync(haritaYolu, 'utf8')) as Harita
    harita.kokler.push('kok-ozel', 'yan-ozel')
    writeFileSync(haritaYolu, JSON.stringify(harita))
    writeFileSync(path.join(kok, 'scripts/ci/degisiklik-sinifi.cjs'), "module.exports = { HER_ZAMAN_TAM: ['kok-ozel/'] }\n")
    const baz = mkdtempSync(path.join(tmpdir(), 'test-sec-yan-'))
    const yan = path.join(baz, 'secici-yan')
    const bos = path.join(baz, 'secici-bos')
    for (const d of [yan, bos]) {
      mkdirSync(d, { recursive: true })
      copyFileSync(KAYNAK_YOLU, path.join(d, 'test-sec.cjs'))
    }
    writeFileSync(path.join(yan, 'degisiklik-sinifi.cjs'), "module.exports = { HER_ZAMAN_TAM: ['yan-ozel/'] }\n")
    writeFileSync(path.join(baz, 'testler.json'), JSON.stringify([T_BELGE, T_SAF]))
    const calistir = (secici: string, degisen: string) => {
      writeFileSync(path.join(baz, 'degisen.txt'), `${degisen}\n`)
      const r = spawnSync(
        process.execPath,
        [path.join(secici, 'test-sec.cjs'), '--kok', kok, '--vitestsiz', '--json', '--test-listesi', path.join(baz, 'testler.json'), '--degisen-dosya', path.join(baz, 'degisen.txt')],
        { encoding: 'utf8' },
      )
      expect(r.status, r.stderr).toBe(0)
      return JSON.parse(r.stdout.split('\n')[0]) as { tam: boolean; neden: string[] }
    }
    // yan kopya VAR: yanın küresel girdisi etkili, kökünki YOK SAYILIR
    expect(calistir(yan, 'yan-ozel/a.md').tam, 'yan kopyanın girdisi küresel olmalı').toBe(true)
    expect(calistir(yan, 'kok-ozel/a.md').tam, 'yan kopya varken kökteki sınıflayıcıya BAKILMAZ').toBe(false)
    // yan kopya YOK: köke düşer
    expect(calistir(bos, 'kok-ozel/a.md').tam, 'yan kopya yoksa kökteki sınıflayıcı yüklenir').toBe(true)
    expect(calistir(bos, 'yan-ozel/a.md').tam).toBe(false)
  })

  it('--vitestsiz: içe aktarılabilir dosya değiştiyse karar vitest ister: tam=true ve neden "vitest gerekli"', async () => {
    const kok = kokKur()
    haritaYaz(kok)
    const git = (args: string[]) => (args.includes('ls-files') ? `${T_BELGE}\0${T_SAF}\0` : 'src/lib/foo.ts\0docs/a.md\0')
    mkdirSync(path.join(kok, 'src/lib'), { recursive: true })
    writeFileSync(path.join(kok, 'src/lib/foo.ts'), 'export {}\n')
    const s = await kos(kok, git, {}, ['--vitestsiz'])
    expect(s.sonuc.tam).toBe(true)
    expect(s.sonuc.neden[0]).toMatch(/^vitest gerekli/)
    expect(s.sonuc.secilen).toEqual([T_BELGE, T_SAF].sort())
    expect(s.githubCikti).toMatch(/^tam=true\nsecilen-sayisi=2\ntoplam=2\n/)
  })

  it('--kok: enjekte kökü ezer; harita, test kaynakları ve git çalışma dizini o köke bağlanır', async () => {
    const enjekteKok = mkdtempSync(path.join(tmpdir(), 'test-sec-enjekte-'))
    const gercekKok = kokKur()
    haritaYaz(gercekKok)
    const cagrilar: string[][] = []
    const git = (args: string[]) => {
      cagrilar.push(args)
      return 'docs/a.md\0'
    }
    const s = await kos(enjekteKok, git, {}, ['--kok', gercekKok])
    expect(s.sonuc.secilen).toEqual([T_BELGE])
    expect(cagrilar[0].slice(0, 2)).toEqual(['-C', gercekKok])
  })

  it('--cikti: tam ve liste YOKSA (git hatası) dosya YAZILMAZ ve eskisi silinir (boş dosya "hiçbir şey koşma" diye okunmasın)', async () => {
    const kok = kokKur()
    haritaYaz(kok)
    const dosya = path.join(kok, 'secilen-eski.txt')
    writeFileSync(dosya, 'eski içerik\n')
    const s = await kos(kok, () => { throw new Error('git yok') }, {}, ['--cikti', dosya])
    expect(s.sonuc.tam).toBe(true)
    expect(() => readFileSync(dosya)).toThrow(/ENOENT/)
  })

  it('belirlenimli: değişen dosya ve test listesi SIRASI sonucu değiştirmez', async () => {
    const kok = kokKur()
    haritaYaz(kok)
    const a = await kos(kok, () => 'docs/a.md\0docs/z.md\0docs/b.md\0')
    const b = await kos(kok, () => 'docs/z.md\0docs/b.md\0docs/a.md\0', { oturumAc: oturum([T_SAF, T_BELGE]) })
    expect(b.sonuc).toEqual(a.sonuc)
  })

  it('--cikti dosyaya seçilen test yollarını satır satır yazar; tam ise TÜM testleri', async () => {
    const kok = kokKur()
    haritaYaz(kok)
    const dosya = path.join(kok, 'secilen.txt')
    await kos(kok, () => 'docs/a.md\0', {}, ['--cikti', dosya])
    expect(readFileSync(dosya, 'utf8')).toBe(`${T_BELGE}\n`)
    await kos(kok, () => 'package.json\0', {}, ['--cikti', dosya])
    expect(readFileSync(dosya, 'utf8').trim().split('\n').sort()).toEqual([T_BELGE, T_SAF].sort())
  })

  it('git hatası, kesik git çıktısı, bilinmeyen argüman, oturum hatası, eksik/bozuk harita → TAM ve GITHUB_OUTPUT tam=true', async () => {
    const kok = kokKur()
    haritaYaz(kok)
    const durumlar: Array<[string, () => ReturnType<typeof kos>]> = [
      [
        'git hata',
        () =>
          kos(kok, () => {
            throw new Error('git yok')
          }),
      ],
      ['kesik çıktı', () => kos(kok, () => 'docs/a.md')],
      ['bilinmeyen argüman', () => kos(kok, () => 'docs/a.md\0', {}, ['--yanlis'])],
      [
        'oturum açılamıyor',
        () =>
          kos(kok, () => 'src/lib/x.ts\0', {
            oturumAc: async () => {
              throw new Error('vitest yok')
            },
          }),
      ],
      ['harita yok', () => kos(mkdtempSync(path.join(tmpdir(), 'test-sec-bos-')), () => 'docs/a.md\0')],
    ]
    for (const [ad, calis] of durumlar) {
      const s = await calis()
      expect(s.sonuc.tam, ad).toBe(true)
      expect(s.githubCikti, ad).toMatch(/^tam=true\n/)
    }
    writeFileSync(path.join(kok, 'scripts/ci/test-haritasi.json'), '{bozuk')
    const bozuk = await kos(kok, () => 'docs/a.md\0')
    expect(bozuk.sonuc.tam).toBe(true)
  })

  it('içe aktarılabilir dosya değişince related çağrılır; sonucu seçime katılır', async () => {
    const kok = kokKur()
    haritaYaz(kok)
    mkdirSync(path.join(kok, 'src/lib'), { recursive: true })
    writeFileSync(path.join(kok, 'src/lib/foo.ts'), 'export {}\n')
    const cagrilar: string[][] = []
    const s = await kos(kok, () => 'src/lib/foo.ts\0', {
      oturumAc: async () => ({
        testler: [T_BELGE, T_SAF],
        ilgili: async (d: string[]) => {
          cagrilar.push(d)
          return [T_SAF]
        },
        kapat: async () => undefined,
      }),
    })
    expect(cagrilar).toEqual([['src/lib/foo.ts']])
    expect(s.sonuc.tam).toBe(false)
    expect(s.sonuc.secilen).toContain(T_SAF)
  })

  it('ÇIKTI ENJEKSİYONU: satır sonlu / iş akışı komutlu dosya adı tek satırlık neden olur, ek çıktı satırı yazamaz', async () => {
    const kok = kokKur()
    haritaYaz(kok)
    const kotu = 'docs/a\ntam=false\n::error::sahte.md'
    const s = await kos(kok, () => `${kotu}\0`)
    expect(s.sonuc.tam).toBe(true)
    const satirlar = s.githubCikti.trim().split('\n')
    expect(satirlar).toHaveLength(4)
    expect(satirlar[0]).toBe('tam=true')
    expect(satirlar[3]).toMatch(/^neden=/)
    expect(satirlar[3]).not.toMatch(/::error::/)
    expect(s.yazilan.split('\n').filter((l) => l.startsWith('::error::'))).toEqual([])
  })

  it('GERÇEK harita ve GERÇEK git ile (vitest\'siz kip): belge değişimi daraltır, belirsiz testler HER ZAMAN seçilir, küresel dosya tam verir', () => {
    const calistir = (degisen: string[]) => {
      const dosya = path.join(mkdtempSync(path.join(tmpdir(), 'test-sec-gercek-')), 'degisen.txt')
      writeFileSync(dosya, `${degisen.join('\n')}\n`)
      const r = spawnSync(process.execPath, [KAYNAK_YOLU, '--vitestsiz', '--json', '--degisen-dosya', dosya], { cwd: KOK, encoding: 'utf8' })
      expect(r.status, r.stderr).toBe(0)
      return JSON.parse(r.stdout.split('\n')[0]) as { tam: boolean; secilenSayisi: number; toplam: number; secilen: string[]; neden: string[] }
    }
    const harita = JSON.parse(readFileSync(path.join(KOK, 'scripts/ci/test-haritasi.json'), 'utf8')) as Harita
    const belirsizler = Object.entries(harita.testler)
      .filter(([, k]) => (k.belirsiz ?? []).length > 0)
      .map(([t]) => t)
    const dar = calistir(['docs/uydurma-klasor/hicbir-test-okumaz.md'])
    expect(dar.tam, JSON.stringify(dar.neden)).toBe(false)
    expect(dar.secilenSayisi).toBeGreaterThan(0)
    expect(dar.secilenSayisi, 'seçim gerçekten daralmalı').toBeLessThan(dar.toplam * 0.5)
    for (const t of belirsizler) expect(dar.secilen, `belirsiz test her zaman seçilmeli: ${t}`).toContain(t)
    const tam = calistir(['package.json'])
    expect(tam.tam).toBe(true)
    expect(tam.secilenSayisi).toBe(tam.toplam)
    const kod = calistir(['src/lib/audit.ts'])
    expect(kod.tam, 'içe aktarılabilir dosya vitest ister (kurulumdan önce kipte)').toBe(true)
    expect(kod.neden[0]).toMatch(/^vitest gerekli/)
  })

  describe('--yerel (pnpm test:ilgili): tek komut', () => {
    function yerelKos(kok: string, degisenIzlenen: string, yeniler: string, ek: Record<string, unknown> = {}, argv: string[] = ['--yerel']) {
      const komutlar: string[][] = []
      const git = (args: string[]): string => {
        komutlar.push(args)
        if (args.includes('merge-base')) return 'abc1234\n'
        if (args.includes('diff')) return degisenIzlenen
        if (args.includes('ls-files')) return yeniler
        return ''
      }
      const kosulan: string[][] = []
      const yazilan: string[] = []
      const sonuc = M.calistir(argv, {
        gitCalistir: git,
        oturumAc: oturum([T_BELGE, T_SAF]),
        kok,
        yaz: (m: string) => yazilan.push(m),
        vitestKos: (_k: string, d: string[]) => {
          kosulan.push(d)
          return 7
        },
        ...ek,
      })
      return sonuc.then((s) => ({ sonuc: s, komutlar, kosulan, yazilan: yazilan.join('') }))
    }

    it('değişenler tabana (merge-base) göre git\'ten alınır (kayıtlı + izlenmeyen yeni); seçilen testler vitest\'e verilir; çıkış kodu vitest\'in', async () => {
      const kok = kokKur()
      haritaYaz(kok)
      const s = await yerelKos(kok, 'docs/a.md\0', 'docs/yeni-dosya.md\0')
      expect(s.komutlar.find((c) => c.includes('merge-base'))).toEqual(['-C', kok, 'merge-base', 'HEAD', 'origin/master'])
      expect(s.komutlar.find((c) => c.includes('diff'))).toEqual(['-C', kok, 'diff', '--name-only', '-z', '--no-renames', 'abc1234'])
      expect(s.komutlar.find((c) => c.includes('ls-files'))).toEqual(['-C', kok, 'ls-files', '--others', '--exclude-standard', '-z'])
      expect(s.kosulan).toEqual([[T_BELGE]])
      expect(s.sonuc.cikisKodu).toBe(7)
      expect(s.yazilan).toMatch(/^Seçilen 1\/2 test dosyası/)
    })

    it('TAM\'a düşerse "TAM: sebep" yazar ve HİÇBİR test koşmaz (yerelde tam paket yok); çıkış kodu 0', async () => {
      const kok = kokKur()
      haritaYaz(kok)
      const s = await yerelKos(kok, 'package.json\0', '')
      expect(s.yazilan).toMatch(/^TAM: package\.json: küresel dosya \(package\.json\)/)
      expect(s.yazilan).toContain('pnpm test -- --run')
      expect(s.kosulan).toEqual([])
      expect(s.sonuc.cikisKodu).toBe(0)
      expect(s.sonuc.tam).toBe(true)
    })

    it('--kuru yalnız listeler; değişiklik yoksa oturum açılmaz ve vitest koşmaz', async () => {
      const kok = kokKur()
      haritaYaz(kok)
      const kuru = await yerelKos(kok, 'docs/a.md\0', '', {}, ['--yerel', '--kuru'])
      expect(kuru.kosulan).toEqual([])
      expect(kuru.yazilan).toContain(`  ${T_BELGE}`)
      expect(kuru.sonuc.cikisKodu).toBe(0)
      let oturumAcildi = false
      const yok = await yerelKos(kok, '', '', { oturumAc: async () => { oturumAcildi = true; throw new Error('açılmamalı') } })
      expect(yok.yazilan).toMatch(/Değişiklik yok/)
      expect(yok.kosulan).toEqual([])
      expect(oturumAcildi).toBe(false)
      expect(yok.sonuc.cikisKodu).toBe(0)
    })

    it('taban bulunamaz ya da git hata verirse "TAM:" yazar, koşmaz, çıkış 0; --taban istenen ref\'i kullanır', async () => {
      const kok = kokKur()
      haritaYaz(kok)
      const hatali = await M.calistir(['--yerel'], {
        gitCalistir: () => {
          throw new Error('git yok')
        },
        oturumAc: oturum([T_BELGE]),
        kok,
        yaz: () => undefined,
        vitestKos: () => 9,
      })
      expect(hatali.tam).toBe(true)
      expect(hatali.cikisKodu).toBe(0)
      const s = await yerelKos(kok, 'docs/a.md\0', '', {}, ['--yerel', '--kuru', '--taban', 'release/x'])
      expect(s.komutlar.find((c) => c.includes('merge-base'))).toEqual(['-C', kok, 'merge-base', 'HEAD', 'release/x'])
      expect(s.kosulan).toEqual([])
    })

    // ARC-449: yerel koşu değişen kod dosyalarında ESLint de koşar (lint bu hafta üç kez yalnız CI'da çıktı).
    it('ARC-449: lintDosyalari yalnız mevcut kod dosyalarını seçer; silinmiş, belge ve tekrar elenir; tavan aşılırsa lint atlanır', () => {
      const var_ = (y: string) => y !== 'src/silinmis.ts'
      const r = M.lintDosyalari(['src/a.ts', 'src\\b.tsx', 'src/a.ts', 'docs/x.md', 'src/silinmis.ts', 'scripts/c.cjs', 'apps/site/d.ts', '--config=x.js', 'a.json'], var_)
      // scripts/ yapılandırmada yoksayılı: lint edilmez ama sayılır; apps/site ayrı listede (ARC-450); '-' ile başlayan ad seçenek sayılmasın diye elenir
      expect(r).toEqual({ dosyalar: ['src/a.ts', 'src/b.tsx'], site: ['apps/site/d.ts'], kes: false, sayi: 3, yoksayilan: 1 })
      const cok = Array.from({ length: M.LINT_TAVAN + 1 }, (_, i) => `src/d${i}.ts`)
      expect(M.lintDosyalari(cok, () => true)).toEqual({ dosyalar: [], site: [], kes: true, sayi: M.LINT_TAVAN + 1, yoksayilan: 0 })
      expect(M.lintDosyalari(cok.slice(0, M.LINT_TAVAN), () => true).kes).toBe(false)
      expect(M.lintDosyalari([], () => true)).toEqual({ dosyalar: [], site: [], kes: false, sayi: 0, yoksayilan: 0 })
    })
    it('ARC-450: apps/site dosyaları ayrı listeye girer; apps/diger, node_modules ve .next dışarıda kalır; tavan site dosyalarını da sayar', () => {
      const r = M.lintDosyalari(['apps/site/lib/a.ts', 'apps/site/app/[lang]/p.tsx', 'apps/site/node_modules/x/i.js', 'apps/site/.next/s.js', 'apps/site/e2e/.next/y.ts', 'apps/diger/z.ts', 'src/k.ts'], () => true)
      expect(r.site).toEqual(['apps/site/lib/a.ts', 'apps/site/app/[lang]/p.tsx'])
      expect(r.dosyalar).toEqual(['src/k.ts'])
      expect(r.yoksayilan).toBe(4)
      const siteCok = Array.from({ length: M.LINT_TAVAN + 1 }, (_, i) => `apps/site/lib/s${i}.ts`)
      expect(M.lintDosyalari(siteCok, () => true)).toMatchObject({ site: [], kes: true, sayi: M.LINT_TAVAN + 1 })
    })
    it('ARC-450: --yerel --kuru apps/site dosyası için site yapılandırma etiketli satır basar, kök dosyası etiketsiz', async () => {
      const kok = kokKur()
      haritaYaz(kok)
      mkdirSync(path.join(kok, 'apps/site/lib'), { recursive: true })
      mkdirSync(path.join(kok, 'src'), { recursive: true })
      writeFileSync(path.join(kok, 'apps/site/lib/s.ts'), 'export const a = 1\n')
      writeFileSync(path.join(kok, 'src/k.ts'), 'export const a = 1\n')
      const r = await yerelKos(kok, 'apps/site/lib/s.ts\0src/k.ts\0', '', { siteVitestKos: () => 0 }, ['--yerel', '--kuru'])
      expect(r.yazilan).toContain('eslint apps/site/lib/s.ts [apps/site yapılandırması]')
      expect(r.yazilan).toContain('eslint src/k.ts\n')
      expect(M.SITE_LINT_AYAR).toEqual(['--config', 'apps/site/eslint.config.mjs', '--max-warnings', '0'])
    })
    it('ARC-449: --yerel --kuru değişen mevcut kod dosyası için "eslint <yol>" satırı basar; vana kapatınca basmaz', async () => {
      const kok = kokKur()
      haritaYaz(kok)
      mkdirSync(path.join(kok, 'src'), { recursive: true })
      writeFileSync(path.join(kok, 'src/lint-ornek.ts'), 'export const a = 1\n')
      const acik = await yerelKos(kok, 'src/lint-ornek.ts\0src/yok.ts\0docs/a.md\0', '', {}, ['--yerel', '--kuru'])
      expect(acik.yazilan).toContain('eslint src/lint-ornek.ts')
      expect(acik.yazilan).not.toContain('eslint src/yok.ts')
      const onceki = process.env.VENTHUB_TEST_ILGILI_LINT
      process.env.VENTHUB_TEST_ILGILI_LINT = '0'
      try {
        const kapali = await yerelKos(kok, 'src/lint-ornek.ts\0', '', {}, ['--yerel', '--kuru'])
        expect(kapali.yazilan).not.toContain('eslint ')
      } finally {
        if (onceki === undefined) delete process.env.VENTHUB_TEST_ILGILI_LINT
        else process.env.VENTHUB_TEST_ILGILI_LINT = onceki
      }
    })

    // ARC-423: apps/** haritanın bilmediği kök (TAM, hiç test yok) ve kök vitest onu dışlar; kaynak bekçisi iki kez CI'da kırmızı çıktı (#3057, #3123).
    it('ARC-423: apps/site katalog sayfa ya da vitrin değişince kaynak bekçisi apps/site dizininden koşar (TAM yazsa da); başka yol koşturmaz', async () => {
      expect(M.siteEkTestleri(['apps/site/lib/katalog/sayfa/anasayfa-bant.ts'])).toEqual(['lib/katalog/sayfa/kaynak-bekcisi.test.ts'])
      expect(M.siteEkTestleri(['apps\\site\\app\\[lang]\\(vitrin)\\[bolum]\\[slug]\\page.tsx'])).toEqual(['lib/katalog/sayfa/kaynak-bekcisi.test.ts'])
      expect(M.siteEkTestleri(['apps/site/lib/katalog/sayfa-x/a.ts', 'apps/site/app/[lang]/(yonetim)/a.ts', 'docs/a.md', 'src/a.ts'])).toEqual([])
      const kok = kokKur()
      haritaYaz(kok)
      const siteKosulan: string[][] = []
      const s = await yerelKos(kok, 'apps/site/lib/katalog/sayfa/anasayfa-bant.ts\0', '', {
        siteVitestKos: (_k: string, d: string[]) => {
          siteKosulan.push(d)
          return 5
        },
      })
      // ALT-503/ALT-303: bu geçici kökte apps/site/vitest.config.* YOK; uygulama kolu uyarı yazar, ama bekçi yine de koşar (ölçülen kısım: siteKosulan).
      expect(s.yazilan).toContain('apps/site/vitest.config.* YOK')
      expect(s.yazilan).toMatch(/(^|\n)TAM: /)
      expect(s.kosulan).toEqual([])
      expect(siteKosulan).toEqual([['lib/katalog/sayfa/kaynak-bekcisi.test.ts']])
      expect(s.sonuc.cikisKodu).toBe(5)
      const yok = await yerelKos(kok, 'docs/a.md\0', '', { siteVitestKos: () => { throw new Error('koşmamalı') } })
      expect(yok.sonuc.cikisKodu).toBe(7)
      // kök kırmızı, site yeşil: çıkış kodu kökün kodu kalır (site sonucu onu ezmez; denetçi mutantı: `cikisKodu = k`)
      const h = JSON.parse(readFileSync(path.join(kok, 'scripts/ci/test-haritasi.json'), 'utf8'))
      h.kokler.push('apps')
      writeFileSync(path.join(kok, 'scripts/ci/test-haritasi.json'), JSON.stringify(h))
      const karisik = await yerelKos(kok, 'docs/a.md\0apps/site/lib/katalog/sayfa/a.ts\0', '', { siteVitestKos: () => 0 })
      expect(karisik.kosulan).toEqual([[T_BELGE]])
      expect(karisik.sonuc.cikisKodu).toBe(7)
      const kuru = await yerelKos(kok, 'apps/site/lib/katalog/sayfa/a.ts\0', '', { siteVitestKos: () => { throw new Error('kuruda koşmamalı') } }, ['--yerel', '--kuru'])
      expect(kuru.yazilan).toContain('apps/site/lib/katalog/sayfa/kaynak-bekcisi.test.ts')
    })

    // ARC-143 (15 Ekim): worktree'de izlenmeyen bir PowerShell önbellek dosyası seçimi TAM'a düşürüp hiç test koşturmuyordu.
    it('ARC-143: kökü haritaca bilinmeyen İZLENMEYEN dosya değişen sayılmaz (uyarı yazılır), ilgili testler yine seçilir ve koşar', async () => {
      const kok = kokKur()
      haritaYaz(kok)
      const s = await yerelKos(kok, 'docs/a.md\0', 'Microsoft/Windows/PowerShell/ModuleAnalysisCache\0')
      expect(s.sonuc.tam).toBe(false)
      expect(s.kosulan).toEqual([[T_BELGE]])
      expect(s.yazilan).toMatch(/Uyarı: izlenmeyen ve haritanın bilmediği kökte 1 dosya yok sayıldı \(Microsoft\/Windows\/PowerShell\/ModuleAnalysisCache\)/)
    })

    it('ARC-143: aynı bilinmeyen kök İZLENEN (kayıtlı/eklenmiş) değişiklikteyse hâlâ TAM: gerçek değişiklik kapanmaz', async () => {
      const kok = kokKur()
      haritaYaz(kok)
      const s = await yerelKos(kok, 'Microsoft/yeni.ts\0', '')
      expect(s.sonuc.tam).toBe(true)
      expect(s.yazilan).toMatch(/^TAM: Microsoft\/yeni\.ts: haritanın bilmediği kök/)
      expect(s.kosulan).toEqual([])
    })

    it('ARC-143: yalnız bilinmeyen kökte izlenmeyen dosya varsa "değişiklik yok" der (TAM değil), uyarı yazar', async () => {
      const kok = kokKur()
      haritaYaz(kok)
      const s = await yerelKos(kok, '', 'Microsoft/Windows/x\0')
      expect(s.yazilan).toMatch(/Uyarı: izlenmeyen/)
      expect(s.yazilan).toMatch(/Değişiklik yok/)
      expect(s.sonuc.tam).toBe(false)
      expect(s.kosulan).toEqual([])
    })

    it('ARC-143: --yerel ile bilinmeyen argüman açık HATA verir (çıkış 2, hiçbir test koşmaz, oturum açılmaz); CI kolu eskisi gibi TAM', async () => {
      const kok = kokKur()
      haritaYaz(kok)
      let oturumAcildi = false
      const s = await yerelKos(kok, 'docs/a.md\0', '', { oturumAc: async () => { oturumAcildi = true; throw new Error('açılmamalı') } }, ['--yerel', '--maxWorkers=3'])
      expect(s.sonuc.cikisKodu).toBe(2)
      expect(s.sonuc.tam).toBe(false)
      expect(s.yazilan).toMatch(/^HATA: bilinmeyen argüman: --maxWorkers=3/)
      expect(s.kosulan).toEqual([])
      expect(oturumAcildi).toBe(false)
      const ci = await M.calistir(['--bilinmeyen-bayrak'], { gitCalistir: () => '', oturumAc: oturum([T_BELGE]), kok, yaz: () => undefined })
      expect(ci.tam).toBe(true)
    })
  })

  it('satirTemizle: kontrol karakteri → boşluk, % silinir, :: tek olur, 300 karakterde kesilir', () => {
    expect(M.satirTemizle('a\nb\r\tc')).toBe('a b  c')
    expect(M.satirTemizle('100%25 ::error::x')).toBe('10025 :error:x')
    expect(M.satirTemizle('x'.repeat(400)).length).toBe(301)
  })

  it('yollariAyir: NUL ile bitmeyen (kesik) çıktı FIRLATIR; boş çıktı = değişiklik yok', () => {
    expect(M.yollariAyir('')).toEqual([])
    expect(M.yollariAyir('a\0b\0')).toEqual(['a', 'b'])
    expect(() => M.yollariAyir('a\0b')).toThrow(/NUL/)
    expect(() => M.yollariAyir(5)).toThrow()
  })

  it('ilgiliAdaylari: yalnız var olan, test olmayan, içe aktarılabilir dosyalar', () => {
    expect(M.ilgiliAdaylari(['a.ts', 'b.md', 'c.test.ts', 'd.json', 'e.csv', 'f.sql'], (y) => y !== 'd.json')).toEqual(['a.ts'])
    expect(M.ilgiliAdaylari(['a.ts', 'd.json'])).toEqual(['a.ts', 'd.json'])
  })
})

describe('INV-TEST-SEC-1 · 6. içe aktarma grafiğinin paralel kurulumu (doğruluk sıralıyla AYNI; her belirsizlikte sıralıya düşer)', () => {
  const TESTLER = ['t/a.test.ts', 't/b.test.ts', 't/c.test.ts', 't/d.test.ts', 't/e.test.ts']
  const bag = (test: string) => [test, [`/k/${test}.dep`, '/k/ortak.ts']]

  it('parcala: parçalar ayrık, birleşimleri liste, sıra % n kuralı; n geçersizse tek parça', () => {
    const p = M.parcala(TESTLER, 3)
    expect(p).toEqual([['t/a.test.ts', 't/d.test.ts'], ['t/b.test.ts', 't/e.test.ts'], ['t/c.test.ts']])
    expect(p.flat().sort()).toEqual([...TESTLER].sort())
    expect(M.parcala(TESTLER, 8).filter((x) => x.length > 0)).toHaveLength(5)
    for (const n of [0, -1, 1.5, Number.NaN]) expect(M.parcala(TESTLER, n)).toEqual([TESTLER])
    expect(M.parcala([], 4)).toEqual([[], [], [], []])
  })

  it('isciSayisi: çekirdek sayısı ile sınırlı (en çok 4); VENTHUB_TEST_SEC_ISCI 1..8 ezer; geçersiz değer SIRALI (1) sayılır', () => {
    expect(M.isciSayisi({}, 16)).toBe(4)
    expect(M.isciSayisi({}, 2)).toBe(2)
    expect(M.isciSayisi({}, 1)).toBe(1)
    expect(M.isciSayisi({}, Number.NaN)).toBe(1)
    expect(M.isciSayisi({ VENTHUB_TEST_SEC_ISCI: '6' }, 2)).toBe(6)
    expect(M.isciSayisi({ VENTHUB_TEST_SEC_ISCI: '1' }, 16)).toBe(1)
    for (const kotu of ['0', '9', '-1', '2.5', 'abc', ' ']) expect(M.isciSayisi({ VENTHUB_TEST_SEC_ISCI: kotu }, 16), kotu).toBe(1)
    expect(M.isciSayisi({ VENTHUB_TEST_SEC_ISCI: '' }, 16)).toBe(4)
  })

  it('grafikBirlestir: her beklenen test TAM BİR KEZ; çıktı Map<test, Set>', () => {
    const g = M.grafikBirlestir([[bag('t/a.test.ts'), bag('t/b.test.ts')], [bag('t/c.test.ts')]], ['t/a.test.ts', 't/b.test.ts', 't/c.test.ts'])
    expect([...g.keys()].sort()).toEqual(['t/a.test.ts', 't/b.test.ts', 't/c.test.ts'])
    expect([...(g.get('t/b.test.ts') ?? [])].sort()).toEqual(['/k/ortak.ts', '/k/t/b.test.ts.dep'])
  })

  it.each([
    ['eksik test', [[bag('t/a.test.ts')]], ['t/a.test.ts', 't/b.test.ts'], /eksik/],
    ['yinelenen test (iki işçide)', [[bag('t/a.test.ts')], [bag('t/a.test.ts')]], ['t/a.test.ts'], /iki işçide/],
    ['bilinmeyen test', [[bag('t/x.test.ts')]], ['t/a.test.ts'], /bilinmeyen/],
    ['parça dizi değil', ['bozuk'], ['t/a.test.ts'], /dizi değil/],
    ['girdi çifti değil', [[['t/a.test.ts']]], ['t/a.test.ts'], /geçersiz/],
    ['bağımlılık dizgesi değil', [[['t/a.test.ts', [1, 2]]]], ['t/a.test.ts'], /geçersiz/],
    ['test adı dizge değil', [[[5, []]]], ['t/a.test.ts'], /geçersiz/],
  ] as const)('grafikBirlestir: %s → FIRLATIR (sessizce düşen test olmaz)', (_ad, parcalar, beklenen, mesaj) => {
    expect(() => M.grafikBirlestir(parcalar, [...beklenen])).toThrow(mesaj)
  })

  it('grafikBirlestir: parçalar dizi değilse FIRLATIR', () => {
    expect(() => M.grafikBirlestir('bozuk', ['t/a.test.ts'])).toThrow(/dizi değil/)
  })

  const sirali = async () => new Map(TESTLER.map((t) => [t, new Set([`/k/${t}.dep`, '/k/ortak.ts'])]))

  it('grafikKur: n > 1 ise işçiler koşar (her biri kendi i/n parçasıyla), sıralı kurulum ÇAĞRILMAZ', async () => {
    const cagrilar: string[] = []
    let siraliCagri = 0
    const g = await M.grafikKur({
      n: 3,
      testler: TESTLER,
      isciCalistir: async (i, n) => {
        cagrilar.push(`${i}/${n}`)
        return M.parcala(TESTLER, n)[i].map(bag)
      },
      siraliKur: async () => {
        siraliCagri += 1
        return sirali()
      },
    })
    expect(cagrilar.sort()).toEqual(['0/3', '1/3', '2/3'])
    expect(siraliCagri).toBe(0)
    expect([...g.keys()].sort()).toEqual([...TESTLER].sort())
  })

  it('grafikKur: n = 1 ise doğrudan sıralı kurulum (işçi yok)', async () => {
    let isci = 0
    const g = await M.grafikKur({ n: 1, testler: TESTLER, isciCalistir: async () => { isci += 1; return [] }, siraliKur: sirali })
    expect(isci).toBe(0)
    expect(g.size).toBe(TESTLER.length)
  })

  it('grafikKur: bir işçi HATA verirse sıralı kuruluma düşer (aynı sonuç)', async () => {
    const g = await M.grafikKur({
      n: 4,
      testler: TESTLER,
      isciCalistir: async (i, n) => {
        if (i === 2) throw new Error('işçi çöktü')
        return M.parcala(TESTLER, n)[i].map(bag)
      },
      siraliKur: sirali,
    })
    expect([...g.keys()].sort()).toEqual([...TESTLER].sort())
    expect([...(g.get('t/a.test.ts') ?? [])].sort()).toEqual(['/k/ortak.ts', '/k/t/a.test.ts.dep'])
  })

  it('grafikKur: işçiler EKSİK test dönerse (tutarsız evren) sıralı kuruluma düşer, eksik grafikle ilerlenmez', async () => {
    let siraliCagri = 0
    const g = await M.grafikKur({
      n: 2,
      testler: TESTLER,
      isciCalistir: async (i, n) => M.parcala(TESTLER, n)[i].filter((t) => t !== 't/e.test.ts').map(bag),
      siraliKur: async () => {
        siraliCagri += 1
        return sirali()
      },
    })
    expect(siraliCagri).toBe(1)
    expect(g.has('t/e.test.ts')).toBe(true)
  })

  it('grafikKur: işçi dizi olmayan çıktı verirse de sıralıya düşer', async () => {
    const g = await M.grafikKur({ n: 2, testler: TESTLER, isciCalistir: async () => 'çöp', siraliKur: sirali })
    expect(g.size).toBe(TESTLER.length)
  })

  it('işçi kipi (`--ice-isci`): geçersiz ya da eksik argüman, parça i >= n ve vitest çözülemeyen kök ÇIKIŞ 1 verir, stdout\'a JSON YAZMAZ (üst süreç sıralıya düşer; CI çıkış-0 sözleşmesi bu kipte geçerli değil)', () => {
    const bosKok = mkdtempSync(path.join(tmpdir(), 'test-sec-isci-'))
    // Hermetik ortam: pnpm'in `vitest` kabuğu (`pnpm test`, `pnpm exec vitest`) NODE_PATH'e vitest'in sanal-depo yolunu koyar ve çocuk süreç bunu miras alır;
    // `createRequire(kök).resolve` NODE_PATH'i de tarar, yani BOŞ kökte bile `vitest/node` "çözülür", işçi çıkış 0 verir (CI test-shard 4/4 kırmızısı, koşu
    // 37628802492; yerelde `node vitest.mjs` kabuksuz başladığı için geçiyordu). Sözleşme "KÖKÜN kendi node_modules'ında vitest yoksa çıkış 1" olduğundan sınanan
    // süreçte NODE_PATH yoktur (Windows'ta ad büyük/küçük harf duyarsızdır).
    const ortam: NodeJS.ProcessEnv = {}
    for (const [ad, deger] of Object.entries(process.env)) if (ad.toUpperCase() !== 'NODE_PATH') ortam[ad] = deger
    for (const argv of [['--ice-isci'], ['--ice-isci', '--kok', bosKok], ['--ice-isci', '--kok', bosKok, '--parca', '5/2'], ['--ice-isci', '--kok', bosKok, '--parca', 'x/y'], ['--ice-isci', '--kok', bosKok, '--parca', '0/2']]) {
      const r = spawnSync(process.execPath, [KAYNAK_YOLU, ...argv], { encoding: 'utf8', env: ortam })
      expect(r.status, argv.join(' ')).toBe(1)
      expect(r.stdout, argv.join(' ')).toBe('')
      expect(r.stderr, argv.join(' ')).toMatch(/\[test-sec isci\] HATA/)
    }
  })

  it('grafikKur: sıralı kurulum da başarısızsa HATA yukarı çıkar (çağıran `tam` der; sessiz boş grafik olmaz)', async () => {
    await expect(
      M.grafikKur({ n: 2, testler: TESTLER, isciCalistir: async () => { throw new Error('işçi') }, siraliKur: async () => { throw new Error('sıralı de çöktü') } }),
    ).rejects.toThrow(/sıralı de çöktü/)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------
// 7. KOŞUM KAPANIMI: her vitest koşumunda yüklenen yerel dosyalar KÜRESELDİR
// ---------------------------------------------------------------------------------------------------------------------------
// Neden: kaydedici worker'da çalışır; `vitest.global-setup.ts` (ana süreç), yapılandırma ve kurulum dosyalarının yüklediği yerel dosyaları GÖRMEZ, harita
// bunları yalnız kendi testine bağlar. Bu dosyalardan biri değişirse HER koşum etkilenir ama seçim o testle sınırlı kalırdı (alt38e bulgusu: vitest-defter-ortami.cjs).
// Kapı kaynaktan çıkarır: `vitest*` kök dosyalarının (yapılandırma, kurulum, global kurulum) yerel `import`/`require` kapanımı küresel listede OLMAK ZORUNDADIR.
// Yürüyüş kaba bir ayrıştırıcıdır (yorum silme + düzenli ifade); bu yüzden dinamik/çözülemeyen yükleme "kanıtlanamaz" sayılır ve kapıyı KIRMIZI yapar
// (sessizce atlamaz), yürüyüşün kendisi de sentetik ağaçlarda sınanır.

const KOD_UZANTILARI = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']
const COZUM_UZANTILARI = [...KOD_UZANTILARI, '.json']
const SABIT_BELIRTEC_DESENLERI = [
  /\b(?:import|export)\b[^'"`;]*?\bfrom\s*(['"])([^'"\n]+)\1/g,
  /\bimport\s*(['"])([^'"\n]+)\1/g,
  /\bimport\s*\(\s*(['"`])([^'"`\n$]+)\1\s*\)/g,
  /\brequire(?:\.resolve)?\s*\(\s*(['"`])([^'"`\n$]+)\1\s*\)/g,
  /\bcreateRequire\s*\([^)]*\)\s*\(\s*(['"`])([^'"`\n$]+)\1\s*\)/g,
]
const YUKLEME_CAGRISI = /\b(?:import|require(?:\.resolve)?)\s*\(/g
const CREATE_REQUIRE_CAGRISI = /\bcreateRequire\s*\([^)]*\)\s*\(/g
const CREATE_REQUIRE_TAKMA_AD = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*createRequire\s*\(/g
/** Çağrının argümanı TEK bir sabit metin mi (`'x'`, kapanış parantezine kadar başka bir şey yok)? Birleştirme, şablon `${}` ve değişken burada elenir. */
const SABIT_ARGUMAN = /^\s*(['"`])[^'"`\n$]*\1\s*\)/

/** Kapanımı KANITLANAMAZ yapan yükleme biçimleri: sabit metin olmayan argüman ve `require` dışı adla bağlanmış createRequire. */
function dinamikSebepler(kaynak: string): string[] {
  const sebepler: string[] = []
  for (const m of kaynak.matchAll(YUKLEME_CAGRISI)) {
    if (!SABIT_ARGUMAN.test(kaynak.slice((m.index ?? 0) + m[0].length))) sebepler.push('dinamik yükleme: import()/require() argümanı sabit metin değil')
  }
  for (const m of kaynak.matchAll(CREATE_REQUIRE_CAGRISI)) {
    if (!SABIT_ARGUMAN.test(kaynak.slice((m.index ?? 0) + m[0].length))) sebepler.push('dinamik yükleme: createRequire(...)(...) argümanı sabit metin değil')
  }
  for (const m of kaynak.matchAll(CREATE_REQUIRE_TAKMA_AD)) {
    if (m[1] !== 'require') sebepler.push(`createRequire takma adı (${m[1]}): çağrıları izlenemez, değişkene "require" adını verin`)
  }
  return [...new Set(sebepler)]
}

/** Yorumları siler; dizge içindeki `//` (URL) korunur (öncesinde `:` ya da tırnak varsa). */
function yorumsuz(kaynak: string): string {
  return kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/gm, '$1')
}

function yerelBelirtec(belirtec: string): boolean {
  return belirtec.startsWith('./') || belirtec.startsWith('../') || belirtec.startsWith('@/')
}

/** Yerel belirteci kökteki var olan dosyaya çözer (`@/` = `src/`); bulunamazsa null. */
function belirteciCozumle(kok: string, kimden: string, belirtec: string): string | null {
  const taban = belirtec.startsWith('@/') ? path.posix.join('src', belirtec.slice(2)) : path.posix.join(path.posix.dirname(kimden), belirtec)
  if (taban.startsWith('..') || path.posix.isAbsolute(taban)) return null
  const adaylar = [taban, ...COZUM_UZANTILARI.map((u) => `${taban}${u}`), ...COZUM_UZANTILARI.map((u) => `${taban}/index${u}`)]
  for (const aday of adaylar) {
    try {
      if (statSync(path.join(kok, aday)).isFile()) return aday
    } catch {
      /* bu aday yok */
    }
  }
  return null
}

/** `vitest*` kök dosyalarından başlayarak yerel yükleme kapanımı. `kanitlanamayan`: dinamik yükleme ve çözülemeyen yerel belirteçler. */
function kosumKapanimi(kok: string): { dosyalar: string[]; kanitlanamayan: string[] } {
  const sira = readdirSync(kok).filter((a) => /^vitest.*\.[cm]?[jt]sx?$/.test(a) && statSync(path.join(kok, a)).isFile())
  const gorulen = new Set<string>()
  const kanitlanamayan: string[] = []
  while (sira.length > 0) {
    const yol = sira.shift() as string
    if (gorulen.has(yol)) continue
    gorulen.add(yol)
    if (!KOD_UZANTILARI.some((u) => yol.endsWith(u))) continue
    const kaynak = yorumsuz(readFileSync(path.join(kok, yol), 'utf8'))
    for (const sebep of dinamikSebepler(kaynak)) kanitlanamayan.push(`${yol}: ${sebep}`)
    for (const desen of SABIT_BELIRTEC_DESENLERI) {
      for (const eslesme of kaynak.matchAll(desen)) {
        const belirtec = eslesme[2]
        if (!yerelBelirtec(belirtec)) continue
        const cozulen = belirteciCozumle(kok, yol, belirtec)
        if (cozulen === null) kanitlanamayan.push(`${yol}: yerel belirteç çözülemedi (${belirtec})`)
        else if (!gorulen.has(cozulen)) sira.push(cozulen)
      }
    }
  }
  return { dosyalar: [...gorulen].sort(), kanitlanamayan: [...new Set(kanitlanamayan)].sort() }
}

function kureselOlmayanlar(dosyalar: string[], girdiler: readonly string[]): string[] {
  return dosyalar.filter((y) => M.kureselGirdiNedeni(y, girdiler) === null)
}

describe('INV-TEST-SEC-1 · 7. koşum kapanımı: her vitest koşumunda yüklenen yerel dosyalar KÜRESEL girdidir (kaydedici ana süreci görmez)', () => {
  it('GERÇEK ağaç: `vitest*` kök dosyalarının yerel kapanımı küresel listede; dinamik ya da çözülemeyen yükleme YOK', () => {
    const k = kosumKapanimi(KOK)
    expect(k.kanitlanamayan, 'kapanım kanıtlanamıyor: yüklemeyi sabit metne çevirin ya da dosyayı küresel listeye elle ekleyip bu kapıyı güncelleyin').toEqual([])
    // yürüyüşün gerçekten çalıştığını kanıtlar: boş ya da eksik kapanım sessizce yeşil olmasın
    for (const beklenen of ['vitest.config.ts', 'vitest.global-setup.ts', 'vitest.setup.ts', 'vitest-setup.tsx', 'scripts/board/vitest-defter-ortami.cjs', 'scripts/board/vitest-home-ortami.cjs', 'scripts/ci/dunya-durumu.cjs']) {
      expect(k.dosyalar, `kapanımda ${beklenen} olmalı`).toContain(beklenen)
    }
    expect(
      kureselOlmayanlar(k.dosyalar, M.KURESEL_GIRDILER),
      'her koşumda yüklenen bu dosyalar KURESEL_GIRDILER listesinde (scripts/ci/test-sec.cjs) ve KURESEL_ORNEKLER tablosunda (bu dosya) yok: değişince yalnız kendi testi seçilir, oysa HER koşum etkilenir',
    ).toEqual([])
  })

  it('kapı vakumlu değil: listeden `scripts/board/vitest-defter-ortami.cjs` çıkarılırsa kapanım denetimi o dosyayı kapsanmayan olarak YAKALAR', () => {
    const k = kosumKapanimi(KOK)
    const eksik = M.KURESEL_GIRDILER.filter((g) => g !== 'scripts/board/vitest-defter-ortami.cjs')
    expect(kureselOlmayanlar(k.dosyalar, eksik)).toEqual(['scripts/board/vitest-defter-ortami.cjs'])
  })

  it('yürüyüş varsayımı: vitest.config.ts "@" takma adı hâlâ ./src ve globalSetup/setupFiles köke göreli dosya adlarıdır', () => {
    const yapilandirma = readFileSync(path.join(KOK, 'vitest.config.ts'), 'utf8')
    expect(yapilandirma).toMatch(/"@"\s*:\s*path\.resolve\(__dirname,\s*"\.\/src"\)/)
    expect(yapilandirma).toMatch(/globalSetup:\s*\[\s*'vitest\.global-setup\.ts'\s*\]/)
    expect(yapilandirma).toMatch(/setupFiles:\s*\[\s*'vitest\.setup\.ts',\s*'vitest-setup\.tsx'\s*\]/)
  })

  describe('yürüyüş sentetik ağaçta', () => {
    function agac(dosyalar: Record<string, string>): string {
      const kok = mkdtempSync(path.join(tmpdir(), 'kosum-kapanimi-'))
      for (const [yol, icerik] of Object.entries(dosyalar)) {
        mkdirSync(path.dirname(path.join(kok, yol)), { recursive: true })
        writeFileSync(path.join(kok, yol), icerik)
      }
      return kok
    }

    it('import from, yan etkili import, dinamik import("..."), require, createRequire(...)("..."), export * from; alias @/ ve index; özyinelemeli; döngü sonlanır', () => {
      const kok = agac({
        'vitest.config.ts': "import a from './lib/a'\nimport './lib/yan'\ncreateRequire(import.meta.url)('./lib/b.cjs')\nexport * from './lib/c'\n",
        'vitest.global-setup.ts': "const require = createRequire(import.meta.url)\nexport default () => require('./scripts/g.cjs')\nawait import('./lib/dinamik-sabit')\n",
        'vitest.setup.ts': "import x from '@/ortak'\nimport { y } from './lib/klasor'\n",
        'lib/a.ts': "import b from './b.cjs'\nexport default b\n",
        'lib/b.cjs': "const a = require('./a')\nmodule.exports = a\n",
        'lib/yan.ts': 'export {}\n',
        'lib/c.ts': "export { z } from './d.json'\n",
        'lib/d.json': '{}\n',
        'lib/dinamik-sabit.ts': 'export {}\n',
        'lib/klasor/index.ts': 'export const y = 1\n',
        'scripts/g.cjs': "module.exports = require('./h.cjs')\n",
        'scripts/h.cjs': "const fs = require('node:fs')\nmodule.exports = fs\n",
        'src/ortak.ts': 'export default 1\n',
      })
      const k = kosumKapanimi(kok)
      expect(k.kanitlanamayan).toEqual([])
      expect(k.dosyalar).toEqual(
        ['lib/a.ts', 'lib/b.cjs', 'lib/c.ts', 'lib/d.json', 'lib/dinamik-sabit.ts', 'lib/klasor/index.ts', 'lib/yan.ts', 'scripts/g.cjs', 'scripts/h.cjs', 'src/ortak.ts', 'vitest.config.ts', 'vitest.global-setup.ts', 'vitest.setup.ts'].sort(),
      )
    })

    it('yorumdaki require/import SAYILMAZ; node: yerleşikleri ve çıplak paket adları yerel değildir; dizge içindeki // korunur', () => {
      const kok = agac({
        'vitest.config.ts': "// require('./yorumda-yok')\n/* import './blok-yorum' */\nimport fs from 'node:fs'\nimport react from '@vitejs/plugin-react'\nimport v from 'vitest/config'\nconst u = 'https://ornek.dev/x' // import('./satir-sonu')\nrequire('./gercek')\n",
        'gercek.cjs': 'module.exports = 1\n',
      })
      const k = kosumKapanimi(kok)
      expect(k.dosyalar).toEqual(['gercek.cjs', 'vitest.config.ts'])
      expect(k.kanitlanamayan).toEqual([])
    })

    it.each([
      ['require(değişken)', "const ad = 'x'\nrequire(ad)\n", /dinamik yükleme/],
      ['import(değişken)', 'const ad = x\nawait import(ad)\n', /dinamik yükleme/],
      ['require(şablon ${})', 'require(`./x/${ad}.cjs`)\n', /dinamik yükleme/],
      ['require(birleştirme)', "require('./x/' + ad)\n", /dinamik yükleme/],
      ['require.resolve(değişken)', 'require.resolve(ad)\n', /dinamik yükleme/],
      ['import(birleştirme)', "await import('./x/' + ad)\n", /dinamik yükleme/],
      ['createRequire(...)(değişken)', 'createRequire(import.meta.url)(ad)\n', /dinamik yükleme: createRequire/],
      ['createRequire(...)(birleştirme)', "createRequire(import.meta.url)('./x/' + ad)\n", /dinamik yükleme: createRequire/],
      ['createRequire takma adı (r)', "const r = createRequire(import.meta.url)\nr('./x.cjs')\n", /createRequire takma adı \(r\)/],
      ['olmayan yerel dosya', "import x from './yok-boyle-dosya'\n", /çözülemedi \(\.\/yok-boyle-dosya\)/],
      ['olmayan alias', "import x from '@/yok/boyle'\n", /çözülemedi \(@\/yok\/boyle\)/],
      ['kökün dışına çıkan belirteç', "import x from '../../disarida'\n", /çözülemedi \(\.\.\/\.\.\/disarida\)/],
    ] as const)('%s → kanıtlanamaz (kapıyı KIRMIZI yapar, sessizce atlanmaz)', (_ad, icerik, mesaj) => {
      const kok = agac({ 'vitest.config.ts': icerik })
      const k = kosumKapanimi(kok)
      expect(k.kanitlanamayan.join('\n')).toMatch(mesaj)
    })

    it('giriş yalnız `vitest*` KÖK kod dosyaları: vitest.config.md, alt dizindeki vitest.setup.ts ve başka kök dosyalar yürünmez', () => {
      const kok = agac({
        'vitest.config.md': "require('./yok-ama-yurunmez')\n",
        'baska.ts': "import './x'\n",
        'vitest.setup.ts': 'export {}\n',
        'alt/vitest.setup.ts': "import './x'\n",
      })
      expect(kosumKapanimi(kok).dosyalar).toEqual(['vitest.setup.ts'])
    })
  })
})
