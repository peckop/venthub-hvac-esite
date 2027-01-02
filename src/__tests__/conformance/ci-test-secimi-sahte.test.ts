import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

/**
 * INV-CI-SECIM-4 · `pnpm test:ilgili` değişen kod dosyasını `vi.mock` ile SAHTELEYEN testleri de seçer (ALT-503, cetvel: docs/standards/execution-method-standard.md ve test:ilgili seçici testi).
 *
 * NİÇİN VAR: `vi.mock('<modül>', fabrika)` modülü gerçekten içe aktarmaz; `vitest related` grafiğinde test → modül kenarı YOKTUR ve harita (çalışırken okunan dosya) sahte modülü hiç okumaz.
 * Modüle yeni bir dışa aktarım bağlanınca sahteleyen test (fabrika yeni adı vermez) yalnız CI'da düşer: #4219'da yükleyiciye export bağlandı, iki sayfa testi (53 örnek) yerelde görünmedi.
 * Bozulma yolları (hepsi SESSİZDİR): (1) kol hiç çağrılmaz, (2) `vi.doMock`/`vi.unmock`/`vi.mock(import(...))` biçimleri düşer, (3) `@/` ya da `/index` ya da uzantı çözümü bozulur,
 * (4) kaynağı okunamayan test seçilmez (güvenli taraf), (5) CLI yükleyicisi `kaynakOku` vermez (kol saf kararda yeşil, gerçek koşuda ölü).
 * (A) saf işlevler, (B) seçici kararı (kök ve uygulama), (C) gerçek `calistir` koşusu, (D) sabotaj: seçicinin KAYNAĞINA tek tek hata sokulur, her kopyada EN AZ BİR senaryo kırmızı olmalı.
 * Bilinen sınır (kapsam dışı, kodda yazılı): belirteç değişken ya da şablonlu dizgeyse çözülemez; sahteyi bir YARDIMCI dosya kuruyorsa (test kaynağında vi.mock yok) görülmez.
 */

const require_ = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const KAYNAK_YOLU = path.join(KOK, 'scripts/ci/test-sec.cjs')
const KAYNAK = readFileSync(KAYNAK_YOLU, 'utf8')

type Sonuc = { tam: boolean; secilen: string[]; neden: string[] }
type KosuSonuc = Sonuc & { cikisKodu?: number }
type Modul = {
  sahtelenenBelirtecler: (kaynak: unknown) => string[]
  sahteHedefi: (belirtec: string, testYolu: string, takmaKoku: string) => string | null
  sahteleyenTestler: (degisen: string[], testler: string[], kaynakOku: unknown, takmaKoku: string) => { secilen: string[]; okunamayan: string[] }
  uygulamaSec: (girdi: unknown) => Sonuc
  sec: (girdi: unknown) => Sonuc
  aracOzeti: (kok: string) => string
  icerikOzeti: (metin: string) => string
  calistir: (argv: string[], secenekler: Record<string, unknown>) => Promise<KosuSonuc>
}
const M = require_(KAYNAK_YOLU) as Modul

function dogru(kosul: unknown, mesaj: string): void {
  if (!kosul) throw new Error(mesaj)
}
function esit(gercek: unknown, beklenen: unknown, mesaj: string): void {
  const a = JSON.stringify(gercek)
  const b = JSON.stringify(beklenen)
  if (a !== b) throw new Error(`${mesaj}: beklenen ${b}, gelen ${a}`)
}

const GECICILER: string[] = []
afterAll(() => {
  for (const d of GECICILER) rmSync(d, { recursive: true, force: true })
})

function yaz(kok: string, rel: string, icerik: string): void {
  const hedef = path.join(kok, rel)
  mkdirSync(path.dirname(hedef), { recursive: true })
  writeFileSync(hedef, icerik)
}

// ─── Fikstür: değişen modül `lib/yukleyici`; bir test onu sahteler, biri başka modülü, biri hiç sahtelemez ───
const SAHTELEYEN = "import { vi } from 'vitest'\nvi.mock('@/lib/yukleyici', () => ({ bir: 1 }))\n"
const BASKA = "import { vi } from 'vitest'\nvi.mock('@/lib/diger', () => ({ bir: 1 }))\n"
const SAFSIZ = '// mock yok\n'

// ─── (B) saf seçici kararı: uygulama ───
const UYG_TESTLER = ['app/sahteleyen.test.tsx', 'app/baska.test.tsx', 'app/saf.test.tsx']
const UYG_KAYNAK: Record<string, string> = { 'app/sahteleyen.test.tsx': SAHTELEYEN, 'app/baska.test.tsx': BASKA, 'app/saf.test.tsx': SAFSIZ }
function uygulamaKarari(m: Modul, degisen: string[], ek: Record<string, unknown> = {}): Sonuc {
  return m.uygulamaSec({
    degisen,
    testDosyalari: UYG_TESTLER,
    ilgili: () => [],
    fsOkuyorMu: () => false,
    dosyaVarMi: () => true,
    kaynakOku: (t: string) => UYG_KAYNAK[t] ?? '',
    ...ek,
  })
}

// ─── (C) gerçek `calistir` koşusu: geçici kök, gerçek dosya okuma ───
const T_BELGE = 'src/__tests__/conformance/belge.test.ts'
const T_SAHTE = 'src/__tests__/conformance/sahteleyen.test.ts'
const KOK_SAHTELEYEN = "import { vi } from 'vitest'\nvi.mock('@/lib/yukleyici', () => ({ bir: 1 }))\n"
const APP_SAHTE = 'app/sahteleyen.test.tsx'
const APP_SAF = 'app/saf.test.tsx'

function kokKur(): string {
  const kok = mkdtempSync(path.join(tmpdir(), 'ci-secim-sahte-'))
  GECICILER.push(kok)
  yaz(kok, 'docs/a.md', '# a\n')
  yaz(kok, 'src/lib/yukleyici.ts', 'export const bir = 1\n')
  yaz(kok, T_BELGE, `// ${T_BELGE}\n`)
  yaz(kok, T_SAHTE, KOK_SAHTELEYEN)
  yaz(kok, 'apps/site/vitest.config.ts', 'export default {}\n')
  yaz(kok, 'apps/site/package.json', JSON.stringify({ name: '@venthub/site' }))
  yaz(kok, 'apps/site/lib/yukleyici.ts', 'export const bir = 1\n')
  yaz(kok, `apps/site/${APP_SAHTE}`, SAHTELEYEN)
  yaz(kok, `apps/site/${APP_SAF}`, SAFSIZ)
  const harita = {
    surum: 1,
    uretim: { vitest: 'x', kip: 'dislan', node: '22' },
    arac: M.aracOzeti(kok),
    kokler: ['docs', 'scripts', 'src'],
    kuresel: [],
    kuresel_desenler: [],
    testler: {
      [T_BELGE]: { sha: M.icerikOzeti(`// ${T_BELGE}\n`), okunan: ['docs/a.md'] },
      [T_SAHTE]: { sha: M.icerikOzeti(KOK_SAHTELEYEN) },
    },
  }
  yaz(kok, 'scripts/ci/test-haritasi.json', JSON.stringify(harita))
  return kok
}

async function yerelKos(m: Modul, izlenen: string) {
  const kok = kokKur()
  const kokKosulan: string[][] = []
  const uygulamaKosulan: Array<{ dosyalar: string[] | null }> = []
  const git = (args: string[]): string => (args.includes('merge-base') ? 'abc1234\n' : args.includes('diff') ? izlenen : '')
  const oturumAc = async (dizin: string) =>
    path.resolve(dizin) === path.resolve(kok)
      ? { testler: [T_BELGE, T_SAHTE], ilgili: async () => [] as string[], kapat: async () => undefined }
      : { testler: [APP_SAHTE, APP_SAF], ilgili: async () => [] as string[], kapat: async () => undefined }
  const sonuc = await m.calistir(['--yerel'], {
    gitCalistir: git,
    oturumAc,
    kok,
    ortam: {},
    yaz: () => undefined,
    vitestKos: (_k: string, d: string[]) => {
      kokKosulan.push(d)
      return 0
    },
    uygulamaKos: (_k: string, _u: unknown, d: string[] | null) => {
      uygulamaKosulan.push({ dosyalar: d })
      return 0
    },
  })
  return { sonuc, kokKosulan, uygulamaKosulan }
}

type Senaryo = { ad: string; kos: (m: Modul) => void | Promise<void> }
const SENARYOLAR: Senaryo[] = [
  {
    ad: 'belirteç ayıklama: mock, doMock, unmock, doUnmock ve mock(import(...)) okunur; değişken ve şablonlu belirteç okunmaz',
    kos: (m) => {
      const k = [
        "vi.mock('./a')",
        'vi.doMock("../b", () => ({}))',
        "vi.unmock('@/c')",
        "vi.doUnmock('./d')",
        "vi.mock(import('./e'))",
        'vi.mock(ad)',
        'vi.mock(`./${x}`)',
      ].join('\n')
      esit(m.sahtelenenBelirtecler(k), ['./a', '../b', '@/c', './d', './e'], 'belirteçler')
      esit(m.sahtelenenBelirtecler('// vi yok'), [], 'mock yok')
      esit(m.sahtelenenBelirtecler(undefined), [], 'geçersiz kaynak')
    },
  },
  {
    ad: 'belirteç çözümü: göreli, `@/` (takma kök), uzantı ve `/index` atılır; paket adı ve node: çözülmez (null)',
    kos: (m) => {
      esit(m.sahteHedefi('./yukleyici', 'src/lib/a.test.ts', 'src/'), 'src/lib/yukleyici', 'göreli')
      esit(m.sahteHedefi('../lib/yukleyici.ts', 'src/app/a.test.ts', 'src/'), 'src/lib/yukleyici', 'üst dizin + uzantı')
      esit(m.sahteHedefi('@/lib/yukleyici', 'src/app/a.test.ts', 'src/'), 'src/lib/yukleyici', '@/ kök testte src/')
      esit(m.sahteHedefi('@/lib/yukleyici', 'app/a.test.tsx', ''), 'lib/yukleyici', '@/ uygulamada kök')
      esit(m.sahteHedefi('@/lib/yukleyici/index', 'app/a.test.tsx', ''), 'lib/yukleyici', '/index atılır')
      esit(m.sahteHedefi('react', 'app/a.test.tsx', ''), null, 'paket adı')
      esit(m.sahteHedefi('node:fs', 'app/a.test.tsx', ''), null, 'node:')
    },
  },
  {
    ad: 'sahteleyenTestler: değişen modülü sahteleyen seçilir, başkasını sahteleyen ve sahtelemeyen seçilmez; kaynağı okunamayan ayrıca döner; değişen belge sayılmaz',
    kos: (m) => {
      const testler = ['app/sahteleyen.test.tsx', 'app/baska.test.tsx', 'app/saf.test.tsx', 'app/bozuk.test.tsx']
      const oku = (t: string): string => {
        if (t === 'app/bozuk.test.tsx') throw new Error('okunamadı')
        return UYG_KAYNAK[t] ?? ''
      }
      const s = m.sahteleyenTestler(['lib/yukleyici.ts'], testler, oku, '')
      esit(s.secilen, ['app/sahteleyen.test.tsx'], 'seçilen')
      esit(s.okunamayan, ['app/bozuk.test.tsx'], 'okunamayan')
      esit(m.sahteleyenTestler(['README.md'], testler, oku, ''), { secilen: [], okunamayan: [] }, 'belge değişimi hiçbir şey seçmez')
      esit(m.sahteleyenTestler(['lib/yukleyici.ts'], testler, undefined, ''), { secilen: [], okunamayan: [] }, 'okuyucu yok')
    },
  },
  {
    ad: 'uygulama kararı: `related` boşken bile sahteleyen test seçilir, diğerleri seçilmez; neden satırı yazılır',
    kos: (m) => {
      const s = uygulamaKarari(m, ['lib/yukleyici.ts'])
      dogru(!s.tam, 'tam olmamalı')
      esit(s.secilen, ['app/sahteleyen.test.tsx'], 'seçim')
      dogru(s.neden.some((n) => n.includes('vi.mock ile sahtelenen modül: 1 test (1 yeni)')), `neden: ${JSON.stringify(s.neden)}`)
    },
  },
  {
    ad: 'uygulama kararı: `/index` ve uzantılı belirteç aynı modüldür; `vi.doMock` da sayılır',
    kos: (m) => {
      const kaynak: Record<string, string> = { ...UYG_KAYNAK, 'app/saf.test.tsx': "vi.doMock('@/lib/yukleyici/index.ts', () => ({}))\n" }
      const s = uygulamaKarari(m, ['lib/yukleyici.ts'], { kaynakOku: (t: string) => kaynak[t] ?? '' })
      esit(s.secilen, ['app/saf.test.tsx', 'app/sahteleyen.test.tsx'], 'doMock + index')
    },
  },
  {
    ad: 'uygulama kararı: kaynağı okunamayan test güvenli tarafta seçilir; `kaynakOku` hiç verilmezse kol sessizce kapalıdır (geriye uyum)',
    kos: (m) => {
      const s = uygulamaKarari(m, ['lib/yukleyici.ts'], {
        kaynakOku: (t: string) => {
          if (t === 'app/saf.test.tsx') throw new Error('okunamadı')
          return UYG_KAYNAK[t] ?? ''
        },
      })
      esit(s.secilen, ['app/saf.test.tsx', 'app/sahteleyen.test.tsx'], 'okunamayan da seçilir')
      esit(uygulamaKarari(m, ['lib/yukleyici.ts'], { kaynakOku: undefined }).secilen, [], 'okuyucu yok: kol kapalı')
    },
  },
  {
    ad: 'kök kararı: `@/` src/ köküne çıkar; `sec` değişen modülü sahteleyen kök testi `related` ve harita boşken bile seçer',
    kos: (m) => {
      const kok = kokKur()
      const harita = JSON.parse(readFileSync(path.join(kok, 'scripts/ci/test-haritasi.json'), 'utf8'))
      const s = m.sec({
        degisenDosyalar: ['src/lib/yukleyici.ts'],
        testDosyalari: [T_BELGE, T_SAHTE],
        harita,
        ilgili: () => [],
        dosyaVarMi: () => true,
        kaynakOku: (t: string) => readFileSync(path.join(kok, t), 'utf8'),
      })
      dogru(!s.tam, `tam olmamalı: ${JSON.stringify(s.neden)}`)
      dogru(s.secilen.includes(T_SAHTE), `sahteleyen kök test seçilmedi: ${JSON.stringify(s.secilen)}`)
      dogru(s.neden.some((n) => n.startsWith('vi.mock ile sahtelenen modül')), `neden satırı yok: ${JSON.stringify(s.neden)}`)
      // Kaynağı okunamayan kök testi güvenli tarafta seçilir.
      const o = m.sec({
        degisenDosyalar: ['src/lib/yukleyici.ts'],
        testDosyalari: [T_BELGE, T_SAHTE],
        harita,
        ilgili: () => [],
        dosyaVarMi: () => true,
        kaynakOku: (t: string) => {
          if (t === T_BELGE) throw new Error('okunamadı')
          return readFileSync(path.join(kok, t), 'utf8')
        },
      })
      dogru(o.secilen.includes(T_BELGE) && o.secilen.includes(T_SAHTE), `okunamayan kök test seçilmedi: ${JSON.stringify(o.secilen)}`)
    },
  },
  {
    ad: 'gerçek `calistir` (--yerel) koşusu: kök ve uygulama yükleyicileri `kaynakOku` verir; sahteleyen test iki kolda da koşar (kol saf kararda değil, gerçek koşuda canlı)',
    kos: async (m) => {
      const k = await yerelKos(m, 'src/lib/yukleyici.ts\0apps/site/lib/yukleyici.ts\0')
      dogru(k.kokKosulan.length === 1 && k.kokKosulan[0].includes(T_SAHTE), `kök koşusu: ${JSON.stringify(k.kokKosulan)}`)
      dogru(!k.kokKosulan[0].includes(T_BELGE), `belge testi seçilmemeliydi: ${JSON.stringify(k.kokKosulan)}`)
      dogru(k.uygulamaKosulan.length === 1, `uygulama koşusu: ${JSON.stringify(k.uygulamaKosulan)}`)
      esit(k.uygulamaKosulan[0].dosyalar, [APP_SAHTE], 'uygulama koşusu yalnız sahteleyen')
    },
  },
]

async function senaryoHatalari(m: Modul): Promise<string[]> {
  const hatalar: string[] = []
  for (const s of SENARYOLAR) {
    try {
      await s.kos(m)
    } catch (e) {
      hatalar.push(`${s.ad} → ${e instanceof Error ? e.message.slice(0, 160) : String(e)}`)
    }
  }
  return hatalar
}

describe('INV-CI-SECIM-4 · senaryolar: gerçek modül için her senaryo yeşil', () => {
  it.each(SENARYOLAR.map((s) => [s.ad, s] as const))('%s', async (_ad, senaryo) => {
    await senaryo.kos(M)
  })
})

// ─── (D) SABOTAJ ───
type Sabotaj = { ad: string; eski: string; yeni: string }
const SABOTAJLAR: Sabotaj[] = [
  { ad: 'kök kolu hiç çağrılmaz', eski: "const sahte = sahteleyenTestler(tekil, testDosyalari, kaynakOku, 'src/');", yeni: 'const sahte = { secilen: [], okunamayan: [] };' },
  { ad: 'uygulama kolu hiç çağrılmaz', eski: "const sahte = sahteleyenTestler(tekil, testDosyalari, kaynakOku, '');", yeni: 'const sahte = { secilen: [], okunamayan: [] };' },
  { ad: 'kök kolunda `@/` uygulama köküne çıkar (src/ unutulur)', eski: "kaynakOku, 'src/');", yeni: "kaynakOku, '');" },
  { ad: 'uygulama kolunda `@/` src/ köküne çıkar', eski: "kaynakOku, '');", yeni: "kaynakOku, 'src/');" },
  { ad: '`@/` belirteci hiç çözülmez', eski: "else if (belirtec.startsWith('@/')) ham = takmaKoku + belirtec.slice(2);", yeni: '' },
  { ad: 'göreli belirteç hiç çözülmez', eski: "if (belirtec.startsWith('./') || belirtec.startsWith('../')) ham = path.posix.join(path.posix.dirname(testYolu), belirtec);", yeni: 'if (false) ham = null;' },
  { ad: '`vi.doMock`, `vi.unmock`, `vi.doUnmock` düşer', eski: '(?:mock|doMock|unmock|doUnmock)', yeni: '(?:mock)' },
  { ad: '`vi.mock(import(...))` biçimi düşer', eski: '(?:import\\s*\\(\\s*)?', yeni: '' },
  { ad: 'modül adayında `/index` atılmaz', eski: ".replace(/\\/index$/, '')", yeni: '' },
  { ad: 'modül adayında uzantı atılmaz', eski: ".replace(/\\.(?:[cm]?[jt]sx?|json)$/, '')", yeni: '' },
  { ad: 'kaynağı okunamayan test ayrılmaz (sessizce atlanır)', eski: 'okunamayan.push(t);\n      continue;', yeni: 'continue;' },
  {
    ad: 'kök kolunda kaynağı okunamayan test seçilmez',
    eski: "const sahte = sahteleyenTestler(tekil, testDosyalari, kaynakOku, 'src/');\n    let sahteYeni = 0;\n    for (const t of [...sahte.secilen, ...sahte.okunamayan])",
    yeni: "const sahte = sahteleyenTestler(tekil, testDosyalari, kaynakOku, 'src/');\n    let sahteYeni = 0;\n    for (const t of [...sahte.secilen])",
  },
  {
    ad: 'uygulama kolunda kaynağı okunamayan test seçilmez',
    eski: "const sahte = sahteleyenTestler(tekil, testDosyalari, kaynakOku, '');\n    let sahteYeni = 0;\n    for (const t of [...sahte.secilen, ...sahte.okunamayan])",
    yeni: "const sahte = sahteleyenTestler(tekil, testDosyalari, kaynakOku, '');\n    let sahteYeni = 0;\n    for (const t of [...sahte.secilen])",
  },
  { ad: 'sahteleyen test seçime eklenmez (yalnız sayılır): kök', eski: "      if (!secilen.has(t)) sahteYeni += 1;\n      secilen.add(t);\n    }\n    if (sahte.secilen.length > 0 || sahte.okunamayan.length > 0) {\n      neden.push(`vi.mock ile sahtelenen modül: ${sahte.secilen.length} test (${sahteYeni} yeni)${sahte.okunamayan.length > 0 ? `; kaynağı okunamayan ${sahte.okunamayan.length}` : ''}`);\n    }\n  }\n\n  let belirsiz = 0;", yeni: "      if (!secilen.has(t)) sahteYeni += 1;\n    }\n    if (sahte.secilen.length > 0 || sahte.okunamayan.length > 0) {\n      neden.push(`vi.mock ile sahtelenen modül: ${sahte.secilen.length} test (${sahteYeni} yeni)${sahte.okunamayan.length > 0 ? `; kaynağı okunamayan ${sahte.okunamayan.length}` : ''}`);\n    }\n  }\n\n  let belirsiz = 0;" },
  { ad: 'kök CLI yükleyicisi `kaynakOku` vermez (kol gerçek koşuda ölü)', eski: 'dosyaVarMi, siniflayici, kaynakOku };', yeni: 'dosyaVarMi, siniflayici };' },
  { ad: 'uygulama CLI yükleyicisi `kaynakOku` vermez (kol gerçek koşuda ölü)', eski: 'dosyaVarMi, fsOkuyorMu, kaynakOku };', yeni: 'dosyaVarMi, fsOkuyorMu };' },
]

function sabotajliModul(sabotaj: Sabotaj, dizin: string, sira: number): Modul {
  const parca = KAYNAK.split(sabotaj.eski)
  if (parca.length !== 2) throw new Error(`sabotaj noktası kaynakta TAM BİR KEZ bulunmalı (${parca.length - 1} kez): ${sabotaj.ad}`)
  const hedef = path.join(dizin, `test-sec-sahte-sabotaj-${sira}.cjs`)
  writeFileSync(hedef, parca.join(sabotaj.yeni), 'utf8')
  return createRequire(hedef)(hedef) as Modul
}

describe('INV-CI-SECIM-4 · sabotaj: seçicinin kaynağına konan her tek hata en az bir senaryoyu KIRMIZIYA çevirir', () => {
  const dizin = mkdtempSync(path.join(tmpdir(), 'ci-secim-sahte-sabotaj-'))
  GECICILER.push(dizin)
  it.each(SABOTAJLAR.map((s, i) => [s.ad, s, i] as const))('%s', async (_ad, sabotaj, sira) => {
    const kopya = sabotajliModul(sabotaj, dizin, sira)
    const hatalar = await senaryoHatalari(kopya)
    expect(hatalar.length, `sabotaj HİÇBİR senaryoyu kırmızıya çevirmedi: "${sabotaj.ad}" — bu karar testle korunmuyor`).toBeGreaterThan(0)
  })
})
