import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, describe, expect, it } from 'vitest'

/**
 * INV-CI-SECIM-3 · `pnpm test:ilgili` (`--yerel`) uygulama değişikliklerini (`apps/<ad>/`) o uygulamanın KENDİ vitest'inde seçer (ALT-303, cetvel: docs/standards/test-karnesi-standard.md §4.3).
 *
 * NİÇİN VAR: kök vitest `apps/**`'i dışlar ve harita `apps`'i tanımaz; her `apps/...` değişikliği seçicide "haritanın bilmediği kök" ile TAM'a düşüyor, `--yerel` TAM'da HİÇ test koşmuyordu.
 * Sonuç: apps/site'ın 38 testi dosya sistemini kendisi okur (ör. components/kabuk/sozluk-sizma.test.ts ağacı `readdirSync` ile tarar), `vitest related` onları ASLA bulamaz ve
 * yeni sitenin CI kırmızılarının yarısı yerelde görünmedi. Bozulma yolları (hepsi SESSİZDİR):
 *   1. uygulama değişikliği yine kök seçime gider (TAM yazar, hiçbir test koşmaz),
 *   2. dosya sistemini okuyan test seçimden düşer (`related` onu görmez; tek koruma statik tarama `FS_OKUMA_DESENI`),
 *   3. küresel girdi (package.json, tsconfig*.json, vitest*) ya da silinmiş kod dosyası uygulamanın TÜM testlerini seçtirmez,
 *   4. `related` hesaplanamayınca (hata, geçersiz sonuç) uygulamanın tüm testleri yerine boş seçim gelir,
 *   5. kök kolu hata verince ya da kökte değişiklik yokken uygulama seçimi yapılmaz / kök seçimi TAM yazar,
 *   6. çıkış kodu iki bölümün EN KÖTÜSÜ olmaz (kök kırmızı, uygulama yeşil: yeşil görünür),
 *   7. CI kolu (`--yerel` yok) etkilenir: orada `apps/**` hâlâ TAM'dır (bu değişiklik YALNIZ yerel kipe aittir).
 * Bu dosya üç katmanda ölçer: (A) ZORUNLU SABOTAJ KOLU, gerçek apps/site verisiyle; (B) senaryolar (saf karar, ayrım, `calistir` yerel koşusu, CI regresyon kilidi);
 * (C) sabotaj: seçicinin KAYNAĞINA tek tek hata sokulur ve her hatalı kopyada EN AZ BİR senaryo kırmızı vermelidir.
 * `related` bu dosyada SAHTEDİR (gerçek vitest açılmaz); gerçek `related` ve gerçek koşu ölçümü ALT-303 raporundadır.
 */

const require_ = createRequire(import.meta.url)
const KOK = path.resolve(__dirname, '../../..')
const KAYNAK_YOLU = path.join(KOK, 'scripts/ci/test-sec.cjs')
const KAYNAK = readFileSync(KAYNAK_YOLU, 'utf8')

type UygulamaSonuc = { tam: boolean; secilen: string[]; neden: string[] }
type Ayar = { dizin: string; paket: string }
type Ayrim = { uygulamalar: Map<string, { ayar: Ayar; degisen: string[] }>; geriKalan: string[]; uyarilar: string[] }
type KosuSonuc = {
  tam: boolean
  secilen: string[]
  neden: string[]
  cikisKodu?: number
  uygulamalar?: Array<{ ad: string; paket: string; tam: boolean; secilen: string[]; neden: string[] }>
}
type Modul = {
  FS_OKUMA_DESENI: RegExp
  UYGULAMA_KURESEL_GIRDILERI: readonly string[]
  aracOzeti: (kok: string) => string
  icerikOzeti: (metin: string) => string
  fsOkumaVarMi: (kaynak: unknown) => boolean
  sec: (girdi: unknown) => UygulamaSonuc
  uygulamaSec: (girdi: unknown) => UygulamaSonuc
  uygulamaDegisenleriniAyir: (degisen: unknown, uygulamaAyari: unknown) => Ayrim
  uygulamaAyariOku: (kok: string) => (ad: string) => Ayar | null
  uygulamaKomutu: (kok: string, uygulama: { dizin: string }, dosyalar: string[] | null) => { komut: string; cwd: string; argumanlar: string[] }
  calistir: (argv: string[], secenekler: Record<string, unknown>) => Promise<KosuSonuc>
}
const M = require_(KAYNAK_YOLU) as Modul

const posix = (p: string): string => p.split(path.sep).join('/')
function dogru(kosul: unknown, mesaj: string): void {
  if (!kosul) throw new Error(mesaj)
}
function esit(gercek: unknown, beklenen: unknown, mesaj: string): void {
  const a = JSON.stringify(gercek)
  const b = JSON.stringify(beklenen)
  if (a !== b) throw new Error(`${mesaj}: beklenen ${b}, gelen ${a}`)
}

// ─── (A) GERÇEK apps/site VERİSİ ────────────────────────────────────────────────────────────────────────────────────────────────────

const SITE = path.join(KOK, 'apps/site')
const ATLANAN = new Set(['node_modules', '.next'])
/** Uygulamanın kendi vitest'inin topladığı dosyalar (apps/site/vitest.config.ts: `**\/*.test.{ts,tsx}`, node_modules ve .next hariç). */
function gercekTestler(): string[] {
  const bulunan: string[] = []
  const gez = (dizin: string): void => {
    for (const girdi of readdirSync(dizin, { withFileTypes: true })) {
      if (girdi.isDirectory()) {
        if (!ATLANAN.has(girdi.name)) gez(path.join(dizin, girdi.name))
      } else if (/\.test\.tsx?$/.test(girdi.name)) bulunan.push(posix(path.relative(SITE, path.join(dizin, girdi.name))))
    }
  }
  gez(SITE)
  return bulunan.sort()
}
const GERCEK_TESTLER = gercekTestler()
const GERCEK_KAYNAK = new Map<string, string>(GERCEK_TESTLER.map((t) => [t, readFileSync(path.join(SITE, t), 'utf8')]))
/** Dosya sistemini okuyan HEDEF test: ağacı `readdirSync` ile tarar, `i18n/`i içe aktarmaz (yalnız yolunu bilir); `vitest related` onu i18n değişikliğinde BULAMAZ. */
const HEDEF = 'components/kabuk/sozluk-sizma.test.ts'
/** Gerçek bir sözlük dosyası (tr/en sözlüğü); içeriği ölçümde DEĞİŞTİRİLMEZ, yalnız "değişti" diye seçiciye verilir. */
const DEGISEN_SOZLUK = 'i18n/sozluk/tr.ts'

/** Gerçek test listesi + gerçek dosya taraması; `related` bilerek BOŞ (sözlük değişince hedefi grafik bulamaz: ölçülen durum). */
function gercekKarar(m: Modul, ek: Record<string, unknown> = {}): UygulamaSonuc {
  return m.uygulamaSec({
    degisen: [DEGISEN_SOZLUK],
    testDosyalari: GERCEK_TESTLER,
    ilgili: () => [],
    fsOkuyorMu: (t: string) => m.fsOkumaVarMi(GERCEK_KAYNAK.get(t)),
    dosyaVarMi: (y: string) => existsSync(path.join(SITE, y)),
    ...ek,
  })
}
/** Kolun ihlalleri: boş = yeşil. */
function sozlukKolu(s: UygulamaSonuc): string[] {
  const ihlal: string[] = []
  if (s.tam) ihlal.push('uygulama TAM seçildi (bu kolda seçim dar kalmalı: sözlük küresel girdi değil)')
  if (!s.secilen.includes(HEDEF)) ihlal.push(`${HEDEF} seçilmedi: sözlük değişince ağacı tarayan test koşmaz, sızma kapısı sessizce atlanır`)
  return ihlal
}

describe('INV-CI-SECIM-3 · A. ZORUNLU SABOTAJ KOLU: apps/site/i18n/sozluk/tr.ts değişince sozluk-sizma.test.ts seçilir; dosya sistemi taraması kapanınca kol KIRMIZI', () => {
  it('gerçek apps/site: hedef test var, dosya sistemini okuyor ve sözlük dosyasını içe aktarmıyor (related kör noktası)', () => {
    expect(GERCEK_TESTLER, 'gerçek test listesi').toContain(HEDEF)
    expect(existsSync(path.join(SITE, DEGISEN_SOZLUK)), `${DEGISEN_SOZLUK} gerçek dosya olmalı`).toBe(true)
    const kaynak = GERCEK_KAYNAK.get(HEDEF) ?? ''
    expect(M.fsOkumaVarMi(kaynak), 'hedef dosya sistemini okur').toBe(true)
    // Satır başında gerçek `import ... from '.../i18n/sozluk/tr'` aranır (testin kendi fikstür metinleri, örneğin şablon dizgesi içindeki içe alma, sayılmaz).
    expect(/^\s*import\b[^\n]*\bfrom\s+['"][^'"\n]*i18n\/sozluk\/tr['"]/m.test(kaynak), 'hedef sözlüğü içe aktarsaydı related onu bulurdu: bu kol anlamsızlaşırdı').toBe(false)
    expect(GERCEK_TESTLER.filter((t) => M.fsOkumaVarMi(GERCEK_KAYNAK.get(t))).length, 'dosya sistemini okuyan test sayısı').toBeGreaterThan(0)
  })

  it('i18n/sozluk/tr.ts değişince seçim sozluk-sizma.test.ts İÇERİR (related boş olsa bile) ve uygulama TAM seçilmez', () => {
    expect(sozlukKolu(gercekKarar(M))).toEqual([])
  })

  it('SABOTAJ 1 (enjekte): dosya sistemi taraması devre dışı (hiçbir test okumuyor sayılır) → kol KIRMIZI', () => {
    const ihlal = sozlukKolu(gercekKarar(M, { fsOkuyorMu: () => false }))
    expect(ihlal.length, 'tarama kapalıyken kol kırmızı OLMALI').toBeGreaterThan(0)
    expect(ihlal.join(' ')).toContain('sozluk-sizma.test.ts seçilmedi')
  })

  it('SABOTAJ 2 (kaynakta): FS_OKUMA_DESENI hiçbir şeyle eşleşmez → gerçek `fsOkumaVarMi` ile aynı kol KIRMIZI', () => {
    const dizin = mkdtempSync(path.join(tmpdir(), 'ci-secim-uygulama-sabotaj-'))
    GECICILER.push(dizin)
    const mutant = sabotajliModul(FS_TARAMA_KAPALI, dizin, 0)
    expect(mutant.fsOkumaVarMi(GERCEK_KAYNAK.get(HEDEF)), 'mutant taraması hedefi görmemeli').toBe(false)
    const ihlal = sozlukKolu(gercekKarar(mutant))
    expect(ihlal.length, 'tarama kaynakta kapalıyken kol kırmızı OLMALI').toBeGreaterThan(0)
  })
})

// ─── (B) SENARYOLAR ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const T_BELGE = 'src/__tests__/conformance/belge-okur.test.ts'
const T_SAF = 'src/lib/__tests__/saf.test.ts'
const OKUR = 'lib/okur.test.ts'
const SITE_TESTLER = ['components/c.test.tsx', 'lib/okur.test.ts', 'lib/x.test.ts', 'lib/yeni.test.ts']
const LISTE = ['components/c.test.tsx', 'lib/a.test.ts', 'lib/b.test.ts', 'lib/okur.test.ts', 'lib/yeni.test.ts']
const OKUYANLAR = new Set(['lib/okur.test.ts'])
const GECICILER: string[] = []
afterAll(() => {
  for (const d of GECICILER) rmSync(d, { recursive: true, force: true })
})

/** Saf karar: sentetik uygulama; `related` varsayılan boş, yalnız `lib/okur.test.ts` dosya sistemini okur. */
function kur(m: Modul, degisen: unknown, ek: Record<string, unknown> = {}): UygulamaSonuc {
  return m.uygulamaSec({ degisen, testDosyalari: LISTE, ilgili: () => [], fsOkuyorMu: (t: string) => OKUYANLAR.has(t), dosyaVarMi: () => true, ...ek })
}

function yaz(kok: string, rel: string, icerik: string): void {
  const hedef = path.join(kok, rel)
  mkdirSync(path.dirname(hedef), { recursive: true })
  writeFileSync(hedef, icerik)
}

/** Geçici kök: `apps/site` (vitest.config + package.json + testler), `apps/bos` (vitest.config YOK), kök testleri ve harita (kökleri `docs`, `scripts`, `src`: GERÇEK harita gibi `apps` YOK). */
function kokKur(): string {
  const kok = mkdtempSync(path.join(tmpdir(), 'ci-secim-uygulama-'))
  GECICILER.push(kok)
  yaz(kok, 'docs/a.md', '# a\n')
  yaz(kok, T_BELGE, `// ${T_BELGE}\n`)
  yaz(kok, T_SAF, `// ${T_SAF}\n`)
  yaz(kok, 'apps/site/vitest.config.ts', 'export default {}\n')
  yaz(kok, 'apps/site/package.json', JSON.stringify({ name: '@venthub/site' }))
  yaz(kok, 'apps/site/lib/x.ts', 'export const x = 1\n')
  for (const t of SITE_TESTLER) yaz(kok, `apps/site/${t}`, t === OKUR ? "import { readFileSync } from 'node:fs'\nreadFileSync\n" : '// saf test\n')
  yaz(kok, 'apps/bos/y.ts', 'export const y = 1\n')
  const harita = {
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
  yaz(kok, 'scripts/ci/test-haritasi.json', JSON.stringify(harita))
  return kok
}

type OturumAyari = { appHata?: boolean; ilgiliHata?: boolean }
/** Sahte vitest oturumları: kök dizini → kök testleri; uygulama dizini → uygulama testleri (`related`: `lib/x.ts` → `lib/x.test.ts`). Açılan dizinler kaydedilir. */
function oturumKur(kok: string, ayar: OturumAyari = {}) {
  const acilanlar: string[] = []
  const oturumAc = async (dizin: string) => {
    acilanlar.push(posix(path.relative(kok, dizin)) || '.')
    if (path.resolve(dizin) === path.resolve(kok)) return { testler: [T_BELGE, T_SAF], ilgili: async () => [] as string[], kapat: async () => undefined }
    if (ayar.appHata) throw new Error('oturum açılamadı')
    return {
      testler: SITE_TESTLER,
      ilgili: async (y: string[]) => {
        if (ayar.ilgiliHata) throw new Error('grafik kurulamadı')
        return y.includes('lib/x.ts') ? ['lib/x.test.ts'] : []
      },
      kapat: async () => undefined,
    }
  }
  return { oturumAc, acilanlar }
}

type Kosu = {
  kokKodu?: number
  uygulamaKodu?: number
  oturum?: OturumAyari
  argv?: string[]
}
/** `calistir` (`--yerel`): git ve vitest enjekte; kök ve uygulama koşucuları çağrıları kaydeder ve verilen çıkış kodunu döner. */
async function yerelKos(m: Modul, kok: string, izlenen: string, yeniler: string, ek: Kosu = {}) {
  const yazilan: string[] = []
  const kokKosulan: string[][] = []
  const uygulamaKosulan: Array<{ dizin: string; paket: string; dosyalar: string[] | null }> = []
  const { oturumAc, acilanlar } = oturumKur(kok, ek.oturum)
  const git = (args: string[]): string => {
    if (args.includes('merge-base')) return 'abc1234\n'
    if (args.includes('diff')) return izlenen
    if (args.includes('ls-files')) return yeniler
    return ''
  }
  const sonuc = await m.calistir(ek.argv ?? ['--yerel'], {
    gitCalistir: git,
    oturumAc,
    kok,
    ortam: {},
    yaz: (s: string) => yazilan.push(s),
    vitestKos: (_k: string, d: string[]) => {
      kokKosulan.push(d)
      return ek.kokKodu ?? 0
    },
    uygulamaKos: (_k: string, u: { dizin: string; paket: string }, d: string[] | null) => {
      uygulamaKosulan.push({ dizin: u.dizin, paket: u.paket, dosyalar: d })
      return ek.uygulamaKodu ?? 0
    },
  })
  return { sonuc, yazilan: yazilan.join(''), kokKosulan, uygulamaKosulan, acilanlar }
}

type Senaryo = { ad: string; kos: (m: Modul) => void | Promise<void> }

const SENARYOLAR: Senaryo[] = [
  // ── gerçek veri (A kolunun aynısı: sabotaj tablosu da bunu ölçer) ──
  {
    ad: 'gerçek apps/site: i18n/sozluk/tr.ts değişince sozluk-sizma.test.ts seçilir (dosya sistemi taraması)',
    kos: (m) => {
      const ihlal = sozlukKolu(gercekKarar(m))
      dogru(ihlal.length === 0, ihlal.join('; '))
    },
  },
  // ── saf karar ──
  {
    ad: 'belge değişimi: yalnız dosya sistemini okuyan testler seçilir; `related` hiç çağrılmaz',
    kos: (m) => {
      const cagri: string[][] = []
      const s = kur(m, ['README.md'], { ilgili: (d: string[]) => (cagri.push(d), []) })
      dogru(!s.tam, 'tam olmamalı')
      esit(s.secilen, ['lib/okur.test.ts'], 'belge değişimi')
      esit(cagri, [], 'related çağrıları')
    },
  },
  {
    ad: 'değişen test dosyası seçilir; uygulamanın listesinde olmayan test dosyası (ör. e2e .spec) seçilmez',
    kos: (m) => {
      const s = kur(m, ['lib/a.test.ts', 'e2e/x.spec.ts'])
      esit(s.secilen, ['lib/a.test.ts', 'lib/okur.test.ts'], 'değişen testler')
    },
  },
  {
    ad: '`related` sonucu eklenir; listede olmayan test eklenmez',
    kos: (m) => {
      const s = kur(m, ['lib/x.ts'], { ilgili: () => ['components/c.test.tsx', 'lib/listede-yok.test.ts'] })
      esit(s.secilen, ['components/c.test.tsx', 'lib/okur.test.ts'], 'related ∪ dosya sistemi')
    },
  },
  {
    ad: 'küresel girdiler (package.json, tsconfig*.json, vitest*) uygulamanın TÜM testlerini seçer; iç dizindeki aynı adlı dosya küresel değildir',
    kos: (m) => {
      for (const y of ['package.json', 'tsconfig.json', 'tsconfig.build.json', 'vitest.config.ts', 'vitest.setup.ts']) {
        const s = kur(m, [y])
        dogru(s.tam, `${y} küresel olmalı`)
        esit(s.secilen, LISTE, `${y}: tüm testler`)
      }
      dogru(!kur(m, ['lib/package.json']).tam, 'iç dizindeki package.json küresel değil')
    },
  },
  {
    ad: 'silinmiş KOD dosyası uygulamanın tamamını seçer; silinmiş belge ve silinmiş test dosyası seçmez',
    kos: (m) => {
      const yok = (y: string) => ({ dosyaVarMi: (v: string) => v !== y })
      dogru(kur(m, ['lib/silinen.ts'], yok('lib/silinen.ts')).tam, 'silinmiş kod')
      dogru(!kur(m, ['docs/eski.md'], yok('docs/eski.md')).tam, 'silinmiş belge')
      dogru(!kur(m, ['lib/eski.test.ts'], yok('lib/eski.test.ts')).tam, 'silinmiş test')
    },
  },
  {
    ad: '`related` hata verirse, geçersiz dönerse ya da yoksa uygulamanın TÜM testleri seçilir',
    kos: (m) => {
      const hata = kur(m, ['lib/x.ts'], {
        ilgili: () => {
          throw new Error('grafik')
        },
      })
      dogru(hata.tam && hata.neden[0].includes('vitest related hesaplanamadı'), `hata: ${JSON.stringify(hata.neden)}`)
      esit(hata.secilen, LISTE, 'hata: tüm testler')
      dogru(kur(m, ['lib/x.ts'], { ilgili: () => null }).tam, 'null sonuç')
      dogru(kur(m, ['lib/x.ts'], { ilgili: () => [1, 2] }).tam, 'sayı dizisi')
      dogru(kur(m, ['lib/x.ts'], { ilgili: undefined }).tam, 'related yok')
    },
  },
  {
    ad: 'dosya taraması bir test için fırlatırsa o test OKUYOR sayılır (seçilir); tarama işlevi hiç verilmezse tüm testler seçilir',
    kos: (m) => {
      const s = kur(m, ['README.md'], {
        fsOkuyorMu: (t: string) => {
          if (t === 'lib/b.test.ts') throw new Error('okunamadı')
          return false
        },
      })
      dogru(!s.tam, 'tam olmamalı')
      esit(s.secilen, ['lib/b.test.ts'], 'okunamayan test')
      esit(kur(m, ['README.md'], { fsOkuyorMu: undefined }).secilen, LISTE, 'tarama işlevi yok')
    },
  },
  {
    ad: 'bozuk girdi uygulamanın tamamıdır: boş değişen, geçersiz yol; test listesi geçersizse süzgeçsiz koşu (boş `secilen`, tam)',
    kos: (m) => {
      dogru(kur(m, []).tam, 'boş değişen')
      dogru(kur(m, ['../x.ts']).tam, '.. bileşeni')
      const s = m.uygulamaSec({ degisen: ['a.md'], testDosyalari: null })
      dogru(s.tam && s.secilen.length === 0, `geçersiz liste: ${JSON.stringify(s)}`)
    },
  },
  {
    ad: 'belirlenimli: değişen dosya sırası sonucu değiştirmez; çıktı sıralıdır',
    kos: (m) => {
      const a = kur(m, ['lib/a.test.ts', 'lib/x.ts', 'README.md'], { ilgili: () => ['lib/yeni.test.ts', 'components/c.test.tsx'] })
      const b = kur(m, ['README.md', 'lib/x.ts', 'lib/a.test.ts'], { ilgili: () => ['components/c.test.tsx', 'lib/yeni.test.ts'] })
      esit(a, b, 'sıra bağımsızlığı')
      esit(a.secilen, [...a.secilen].sort(), 'sıralı çıktı')
    },
  },
  // ── ayrım ──
  {
    ad: 'ayrım: apps/<ad>/ yolları uygulamaya (göreli), vitest.config.* olmayan uygulama UYARIYA, geri kalan (apps/<dosya>, geçersiz yol dahil) AYNEN kök seçime gider',
    kos: (m) => {
      const ayar = (ad: string): Ayar | null => (ad === 'site' ? { dizin: 'apps/site', paket: '@venthub/site' } : null)
      const r = m.uygulamaDegisenleriniAyir(['apps/site/lib/a.ts', 'apps/site/i18n/tr.ts', 'src/lib/x.ts', 'docs/a.md', 'apps/bos/x.ts', 'apps/bos/y.ts', 'apps/README.md', '../kotu'], ayar)
      esit([...r.uygulamalar.keys()], ['site'], 'uygulamalar')
      esit(r.uygulamalar.get('site')?.degisen, ['i18n/tr.ts', 'lib/a.ts'], 'uygulamaya göreli ve sıralı')
      esit(r.geriKalan, ['src/lib/x.ts', 'docs/a.md', 'apps/README.md', '../kotu'], 'geri kalan kök seçime gider')
      dogru(r.uyarilar.length === 1 && r.uyarilar[0].includes('apps/bos') && r.uyarilar[0].includes('2 dosya') && r.uyarilar[0].includes('vitest.config'), `uyarı: ${JSON.stringify(r.uyarilar)}`)
    },
  },
  {
    ad: 'ayrım: uygulama ayarı işlevi fırlatırsa uygulama AYARSIZ sayılır (uyarı yazılır; sessiz geçilmez)',
    kos: (m) => {
      const r = m.uygulamaDegisenleriniAyir(['apps/site/lib/a.ts'], () => {
        throw new Error('okunamadı')
      })
      esit(r.uygulamalar.size, 0, 'uygulama yok')
      dogru(r.uyarilar.length === 1 && r.uyarilar[0].startsWith('Uyarı: apps/site'), `uyarı: ${JSON.stringify(r.uyarilar)}`)
    },
  },
  {
    ad: 'uygulama ayarı: vitest.config.* (ts/mts/cjs...) olan dizin tanınır, paket adı package.json\'dan gelir (yoksa dizin adı); config olmayan ya da olmayan dizin null',
    kos: (m) => {
      const kok = mkdtempSync(path.join(tmpdir(), 'ci-secim-uygulama-ayar-'))
      GECICILER.push(kok)
      yaz(kok, 'apps/site/vitest.config.ts', '')
      yaz(kok, 'apps/site/package.json', JSON.stringify({ name: '@x/site' }))
      yaz(kok, 'apps/mts/vitest.config.mts', '')
      yaz(kok, 'apps/yok/lib/a.ts', '')
      const oku = m.uygulamaAyariOku(kok)
      esit(oku('site'), { dizin: 'apps/site', paket: '@x/site' }, 'site')
      esit(oku('mts'), { dizin: 'apps/mts', paket: 'apps/mts' }, 'package.json yok: dizin adı')
      esit(oku('yok'), null, 'config yok')
      esit(oku('olmayan'), null, 'dizin yok')
    },
  },
  {
    ad: 'uygulama komutu: uygulamanın KENDİ vitest\'i, cwd = uygulama dizini, `run --passWithNoTests` + dosyalar; TAM = dosya süzgeci YOK',
    kos: (m) => {
      const k = m.uygulamaKomutu(KOK, { dizin: 'apps/site' }, ['lib/a.test.ts'])
      esit(posix(path.relative(KOK, k.cwd)), 'apps/site', 'cwd uygulama dizini')
      esit(k.argumanlar.slice(1), ['run', '--passWithNoTests', 'lib/a.test.ts'], 'argümanlar')
      dogru(k.argumanlar[0].endsWith('vitest.mjs') && existsSync(k.argumanlar[0]), `vitest betiği: ${k.argumanlar[0]}`)
      esit(m.uygulamaKomutu(KOK, { dizin: 'apps/site' }, null).argumanlar.slice(1), ['run', '--passWithNoTests'], 'tam: süzgeç yok')
    },
  },
  // ── `calistir` (--yerel) ──
  {
    ad: 'yalnız apps değişince: kök seçimi ATLANIR (TAM yazmaz, kök oturumu açılmaz, kök vitest koşmaz); uygulama = değişen ∪ related ∪ dosya sistemi, kendi vitest\'inde; çıkış kodu uygulamanın',
    kos: async (m) => {
      const kok = kokKur()
      const s = await yerelKos(m, kok, 'apps/site/lib/x.ts\0', '', { uygulamaKodu: 3 })
      dogru(!/TAM: /.test(s.yazilan), `kök TAM yazmamalı: ${s.yazilan}`)
      dogru(s.yazilan.includes('== Kök testleri ==\nKökte değişiklik yok: kök test seçimi atlandı.'), `kök bölümü: ${s.yazilan}`)
      dogru(s.yazilan.includes('== Uygulama: @venthub/site (apps/site) ==\nSeçilen 2/4 test dosyası'), `uygulama bölümü: ${s.yazilan}`)
      esit(s.kokKosulan, [], 'kök vitest koşmamalı')
      esit(s.uygulamaKosulan, [{ dizin: 'apps/site', paket: '@venthub/site', dosyalar: ['lib/okur.test.ts', 'lib/x.test.ts'] }], 'uygulama koşusu')
      esit(s.acilanlar, ['apps/site'], 'yalnız uygulama oturumu açılır')
      esit(s.sonuc.cikisKodu, 3, 'çıkış kodu')
      esit(s.sonuc.uygulamalar?.[0].secilen, ['lib/okur.test.ts', 'lib/x.test.ts'], 'sonuç özeti')
    },
  },
  {
    ad: 'karışık değişiklik: iki bölüm AYRI (önce kök, sonra uygulama), iki taraf da seçilir ve koşar; çıkış kodu ikisinin EN KÖTÜSÜ',
    kos: async (m) => {
      const kok = kokKur()
      const iki = await yerelKos(m, kok, 'docs/a.md\0apps/site/lib/x.ts\0', '', { kokKodu: 7, uygulamaKodu: 0 })
      esit(iki.kokKosulan, [[T_BELGE]], 'kök seçimi')
      esit(iki.uygulamaKosulan.map((u) => u.dosyalar), [['lib/okur.test.ts', 'lib/x.test.ts']], 'uygulama seçimi')
      const kokBas = iki.yazilan.indexOf('== Kök testleri ==')
      const uygulamaBas = iki.yazilan.indexOf('== Uygulama: @venthub/site (apps/site) ==')
      dogru(kokBas >= 0 && uygulamaBas > kokBas, `bölüm sırası: ${iki.yazilan}`)
      esit(iki.sonuc.cikisKodu, 7, 'kök kırmızı, uygulama yeşil: kırmızı')
      const ters = await yerelKos(m, kok, 'docs/a.md\0apps/site/lib/x.ts\0', '', { kokKodu: 0, uygulamaKodu: 5 })
      esit(ters.sonuc.cikisKodu, 5, 'kök yeşil, uygulama kırmızı: kırmızı')
    },
  },
  {
    ad: 'CI kolu (--yerel YOK) DEĞİŞMEDİ: apps/** hâlâ "haritanın bilmediği kök" ile TAM; uygulama oturumu açılmaz, uygulama koşucusu çağrılmaz',
    kos: async (m) => {
      const kok = kokKur()
      const s = await yerelKos(m, kok, 'apps/site/lib/x.ts\0', '', { argv: [] })
      dogru(s.sonuc.tam, 'CI kolunda apps değişikliği TAM olmalı')
      dogru(/^apps\/site\/lib\/x\.ts: haritanın bilmediği kök/.test(s.sonuc.neden[0]), `neden: ${JSON.stringify(s.sonuc.neden)}`)
      esit(s.sonuc.secilen, [T_BELGE, T_SAF], 'TAM: tüm kök testleri')
      esit(s.uygulamaKosulan, [], 'uygulama koşucusu')
      esit(s.acilanlar, ['.'], 'yalnız kök oturumu (test listesi için)')
      dogru(s.sonuc.uygulamalar === undefined, 'CI sonucunda uygulama özeti olmamalı')
    },
  },
  {
    ad: 'CI kolu regresyon kilidi (saf `sec`): kökleri `apps` içermeyen harita ile apps/** değişikliği TAM',
    kos: (m) => {
      const harita = {
        surum: 1,
        uretim: {},
        arac: 'A',
        kokler: ['docs', 'scripts', 'src'],
        kuresel: [],
        kuresel_desenler: [],
        testler: { [T_SAF]: { sha: 's' } },
      }
      const s = m.sec({ degisenDosyalar: ['apps/site/i18n/sozluk/tr.ts'], testDosyalari: [T_SAF], harita, tazelik: { arac: 'A', testler: { [T_SAF]: 's' } } })
      dogru(s.tam && /haritanın bilmediği kök/.test(s.neden[0]), `neden: ${JSON.stringify(s.neden)}`)
    },
  },
  {
    ad: 'vitest.config.* olmayan uygulama: açık UYARI yazılır, TAM yazılmaz, hiçbir şey koşmaz ve kök seçime sızmaz; kökteki değişiklik yine seçilir',
    kos: async (m) => {
      const kok = kokKur()
      const yalniz = await yerelKos(m, kok, 'apps/bos/y.ts\0', '')
      dogru(/Uyarı: apps\/bos içinde 1 dosya değişti ama apps\/bos\/vitest\.config\.\* YOK/.test(yalniz.yazilan), `uyarı: ${yalniz.yazilan}`)
      dogru(yalniz.yazilan.includes('Koşacak test yok') && !/TAM: /.test(yalniz.yazilan), `çıktı: ${yalniz.yazilan}`)
      esit([yalniz.kokKosulan, yalniz.uygulamaKosulan, yalniz.acilanlar, yalniz.sonuc.cikisKodu], [[], [], [], 0], 'hiçbir şey koşmaz, oturum açılmaz, çıkış 0')
      const karisik = await yerelKos(m, kok, 'apps/bos/y.ts\0docs/a.md\0', '')
      dogru(karisik.yazilan.includes('Uyarı: apps/bos'), 'karışıkta da uyarı')
      esit(karisik.kokKosulan, [[T_BELGE]], 'kökteki değişiklik yine seçilir')
    },
  },
  {
    ad: 'izlenmeyen YENİ uygulama test dosyası değişen sayılır (harita `apps`i bilmese de yok sayılmaz) ve seçilir',
    kos: async (m) => {
      const kok = kokKur()
      const s = await yerelKos(m, kok, '', 'apps/site/lib/yeni.test.ts\0')
      dogru(!s.yazilan.includes('yok sayıldı'), `yok sayılmamalı: ${s.yazilan}`)
      esit(s.uygulamaKosulan.map((u) => u.dosyalar), [['lib/okur.test.ts', 'lib/yeni.test.ts']], 'yeni test seçilir')
    },
  },
  {
    ad: '--kuru: uygulama seçimi apps/<ad>/ önekiyle LİSTELENİR, hiçbir şey koşmaz',
    kos: async (m) => {
      const kok = kokKur()
      const s = await yerelKos(m, kok, 'apps/site/lib/x.ts\0', '', { argv: ['--yerel', '--kuru'] })
      dogru(s.yazilan.includes('  apps/site/lib/okur.test.ts\n') && s.yazilan.includes('  apps/site/lib/x.test.ts\n'), `liste: ${s.yazilan}`)
      esit([s.kokKosulan, s.uygulamaKosulan], [[], []], 'koşmaz')
      esit(s.sonuc.cikisKodu, 0, 'çıkış 0')
    },
  },
  {
    ad: '`related` kurulamazsa o uygulamanın TÜM testleri koşar (dosya süzgeci YOK) ve sebep yazılır; kök bölümü etkilenmez',
    kos: async (m) => {
      const kok = kokKur()
      const s = await yerelKos(m, kok, 'docs/a.md\0apps/site/lib/x.ts\0', '', { oturum: { ilgiliHata: true } })
      dogru(s.yazilan.includes('TAM UYGULAMA: vitest related hesaplanamadı (grafik kurulamadı)'), `sebep: ${s.yazilan}`)
      dogru(s.yazilan.includes('TÜM testleri koşar (4 test dosyası'), `sayı: ${s.yazilan}`)
      esit(s.uygulamaKosulan, [{ dizin: 'apps/site', paket: '@venthub/site', dosyalar: null }], 'süzgeçsiz koşu')
      esit(s.kokKosulan, [[T_BELGE]], 'kök seçimi bozulmadı')
    },
  },
  {
    ad: 'uygulama oturumu açılamazsa o uygulamanın TÜM testleri koşar (seçim sessizce boş kalmaz); kök yine seçilir',
    kos: async (m) => {
      const kok = kokKur()
      const s = await yerelKos(m, kok, 'docs/a.md\0apps/site/lib/x.ts\0', '', { oturum: { appHata: true } })
      dogru(s.yazilan.includes('TAM UYGULAMA: uygulama seçimi hesaplanamadı (oturum açılamadı)'), `sebep: ${s.yazilan}`)
      esit(s.uygulamaKosulan.map((u) => u.dosyalar), [null], 'süzgeçsiz koşu')
      esit(s.kokKosulan, [[T_BELGE]], 'kök yine seçilir')
    },
  },
  {
    ad: 'kök kolu hata verse bile (bozuk harita) uygulama seçimi YİNE koşar',
    kos: async (m) => {
      const kok = kokKur()
      yaz(kok, 'scripts/ci/test-haritasi.json', '{ bozuk')
      const s = await yerelKos(m, kok, 'docs/a.md\0apps/site/lib/x.ts\0', '')
      dogru(/TAM: seçim hesaplanamadı/.test(s.yazilan), `kök hatası görünür: ${s.yazilan}`)
      esit(s.uygulamaKosulan.map((u) => u.dosyalar), [['lib/okur.test.ts', 'lib/x.test.ts']], 'uygulama yine koşar')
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

describe('INV-CI-SECIM-3 · B. senaryolar: gerçek modül için her senaryo yeşil', () => {
  it.each(SENARYOLAR.map((s) => [s.ad, s] as const))('%s', async (_ad, senaryo) => {
    await senaryo.kos(M)
  })
})

// ─── (C) SABOTAJ ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

type Sabotaj = { ad: string; eski: string; yeni: string }

const FS_TARAMA_KAPALI: Sabotaj = {
  ad: 'dosya sistemi taraması kaynakta kapalı (FS_OKUMA_DESENI hiçbir şeyle eşleşmez)',
  eski: 'const FS_OKUMA_DESENI = /readdirSync|readFileSync|readFile\\(|import\\.meta\\.glob|\\?raw|globSync/;',
  yeni: 'const FS_OKUMA_DESENI = /(?!)/;',
}

const SABOTAJLAR: Sabotaj[] = [
  FS_TARAMA_KAPALI,
  { ad: 'dosya sistemini okuyan testler seçime EKLENMEZ', eski: 'if (!secilen.has(t)) fsYeni += 1;\n      secilen.add(t);', yeni: 'if (!secilen.has(t)) fsYeni += 1;' },
  { ad: 'kaynağı okunamayan test OKUMUYOR sayılır (güvenli taraf bozulur)', eski: 'okunamayan += 1;\n      }', yeni: 'okunamayan += 1;\n        okuyor = false;\n      }' },
  { ad: 'tarama işlevi verilmezse test OKUMUYOR sayılır', eski: "let okuyor = true;\n    if (typeof fsOkuyorMu === 'function') {", yeni: "let okuyor = false;\n    if (typeof fsOkuyorMu === 'function') {" },
  { ad: 'küresel girdi daralır: package.json', eski: "Object.freeze(['package.json', 'tsconfig*.json', 'vitest*'])", yeni: "Object.freeze(['tsconfig*.json', 'vitest*'])" },
  { ad: 'küresel girdi daralır: tsconfig*.json', eski: "Object.freeze(['package.json', 'tsconfig*.json', 'vitest*'])", yeni: "Object.freeze(['package.json', 'vitest*'])" },
  { ad: 'küresel girdi daralır: vitest*', eski: "Object.freeze(['package.json', 'tsconfig*.json', 'vitest*'])", yeni: "Object.freeze(['package.json', 'tsconfig*.json'])" },
  { ad: 'silinmiş kod dosyası denetimi kalkar', eski: 'dosyaVarMi(y) === false) {\n      return uygulamaTam(', yeni: 'false) {\n      return uygulamaTam(' },
  {
    ad: '`related` hatası tam yerine boş sonuç sayılır',
    eski: 'return uygulamaTam([`vitest related hesaplanamadı (${hataMetni(e)}): güvenli tarafta uygulamanın tüm testleri`], testDosyalari);',
    yeni: 'sonuc = [];',
  },
  {
    ad: 'geçersiz `related` sonucu tam yerine boş sayılır',
    eski: "if (!dizgeDizisiMi(sonuc)) return uygulamaTam(['vitest related sonucu yok ya da geçersiz: güvenli tarafta uygulamanın tüm testleri'], testDosyalari);",
    yeni: 'if (!dizgeDizisiMi(sonuc)) sonuc = [];',
  },
  { ad: '`related` sonucu seçime eklenmez', eski: 'if (!secilen.has(bulunan)) yeni += 1;\n        secilen.add(bulunan);', yeni: 'if (!secilen.has(bulunan)) yeni += 1;' },
  { ad: 'değişen test dosyası seçilmez', eski: 'for (const y of degisenTestler) secilen.add(y);', yeni: 'for (const y of degisenTestler) void y;' },
  { ad: 'uygulamanın listesinde olmayan test dosyası seçilir', eski: 'const degisenTestler = tekil.filter((y) => liste.has(y));', yeni: 'const degisenTestler = tekil.filter((y) => TEST_DESENI.test(y));' },
  { ad: 'vitest.config.* olmayan uygulama için uyarı düşer (sessiz geçilir)', eski: 'for (const [ad, sayi] of ayarsiz) {', yeni: 'for (const [ad, sayi] of []) {' },
  { ad: 'vitest.config.* olmayan uygulamanın yolu kök seçime sızar', eski: 'else ayarsiz.set(ayrik.ad, ayarsiz.get(ayrik.ad) + 1);', yeni: 'else geriKalan.push(ham);' },
  { ad: '`apps/<dosya>` (uygulama olmayan) uygulama sayılır', eski: 'parcalar.length < 3', yeni: 'parcalar.length < 2' },
  { ad: 'uygulama ayarı: vitest.config.* hiçbir dizinde tanınmaz', eski: 'const UYGULAMA_AYAR_DESENI = /^vitest\\.config\\.[cm]?[jt]s$/;', yeni: 'const UYGULAMA_AYAR_DESENI = /^$/;' },
  { ad: 'uygulama komutunun cwd\'si uygulama dizini değil kök olur', eski: 'const cwd = path.join(kok, uygulama.dizin);', yeni: 'const cwd = kok;' },
  { ad: 'CI kolu da apps yollarını ayırır', eski: '    if (arg.yerel) {\n      uygulamaPlani = uygulamaDegisenleriniAyir(', yeni: '    if (true) {\n      uygulamaPlani = uygulamaDegisenleriniAyir(' },
  { ad: 'apps yolları kök seçimden ayrılmaz', eski: 'degisen = uygulamaPlani.geriKalan;', yeni: 'void uygulamaPlani;' },
  { ad: 'kökte değişiklik yokken de kök seçimi yapılır (TAM yazar)', eski: 'if (!arg.yerel || degisen.length > 0) {', yeni: 'if (true) {' },
  { ad: 'izlenmeyen yeni uygulama dosyası "bilinmeyen kök" diye yok sayılır', eski: 'kokler.add(UYGULAMA_KOKU);', yeni: 'void 0;' },
  {
    ad: 'çıkış kodu en kötüsü değil, son bölümün kodudur',
    eski: 'for (const u of uygulamalar) kod = Math.max(kod, uygulamaBitir(u, arg, kosucular.uygulamaKos, kok, yaz));',
    yeni: 'for (const u of uygulamalar) kod = uygulamaBitir(u, arg, kosucular.uygulamaKos, kok, yaz);',
  },
  { ad: 'TAM uygulama dosya süzgeciyle koşar (tüm testler yerine liste)', eski: 'return arg.kuru ? 0 : uygulamaKos(kok, u, null);', yeni: 'return arg.kuru ? 0 : uygulamaKos(kok, u, s.secilen);' },
  {
    ad: 'uygulama oturumu hatası tam yerine boş seçim sayılır',
    eski: 'sonuc = uygulamaTam([`uygulama seçimi hesaplanamadı (${hataMetni(e)}): güvenli tarafta uygulamanın tüm testleri`], testler);',
    yeni: "sonuc = { tam: false, secilen: [], neden: ['boş'] };",
  },
]

function sabotajliModul(sabotaj: Sabotaj, dizin: string, sira: number): Modul {
  const parca = KAYNAK.split(sabotaj.eski)
  if (parca.length !== 2) throw new Error(`sabotaj noktası kaynakta TAM BİR KEZ bulunmalı (${parca.length - 1} kez): ${sabotaj.ad}`)
  const hedef = path.join(dizin, `test-sec-uygulama-sabotaj-${sira}.cjs`)
  writeFileSync(hedef, parca.join(sabotaj.yeni), 'utf8')
  return createRequire(hedef)(hedef) as Modul
}

describe('INV-CI-SECIM-3 · C. sabotaj: seçicinin kaynağına konan her tek hata en az bir senaryoyu KIRMIZIYA çevirir', () => {
  const dizin = mkdtempSync(path.join(tmpdir(), 'ci-secim-uygulama-sabotaj-'))
  GECICILER.push(dizin)
  it.each(SABOTAJLAR.map((s, i) => [s.ad, s, i] as const))('%s', async (_ad, sabotaj, sira) => {
    const kopya = sabotajliModul(sabotaj, dizin, sira)
    const hatalar = await senaryoHatalari(kopya)
    expect(hatalar.length, `sabotaj HİÇBİR senaryoyu kırmızıya çevirmedi: "${sabotaj.ad}" — bu karar testle korunmuyor`).toBeGreaterThan(0)
  })
})
