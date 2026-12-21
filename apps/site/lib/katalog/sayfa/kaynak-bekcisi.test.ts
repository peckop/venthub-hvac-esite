// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-KATALOG-SAYFA-1 (URN-189 D0): `[bolum]/[slug]` sayfasının KAYNAK kuralları. Davranış testleri
 * (`sayfa.test.tsx`, `cozum.test.ts`) çıktıyı ölçer; bu kapı çıktıda görünmeyen ama sessizce bozulan sözleşmeleri
 * kaynaktan ölçer. Tam derleme yerelde koşulmadığı için (kural: build CI'dadır) `next build` tür denetiminin yakalayacağı
 * sayfa dışa aktarımı kuralı da burada ölçülür.
 *
 *  1. İstemci bileşeni yok (`'use client'`): sayfa RSC'dir (kural 4), katalog kodu sunucudadır.
 *  2. Sayfayı dinamikleştiren API yok: `cookies`, `headers`, `searchParams`, `useSearchParams`, `force-dynamic`, `revalidate = 0`,
 *     çerezli sunucu istemcisi (rendering-cache-standard §1.1: sessizce dinamikleştiren desenler; sayfa statik kalmalı).
 *  3. Fiyat yükleyicisi yok: bu sayfa fiyat göstermez; fiyat çerezli istemciyle okunur ve sayfayı dinamik yapardı.
 *  4. Sayfa yalnız Next'in izin verdiği adları dışa verir; başka dışa aktarım `next build` tür denetiminde düşürür.
 *  5. `dynamicParams` sayfada ve `[lang]` düzeninde dışa verilmez (Next 16.5.1 `every` kuralı: `false` model sayfalarını 404 yapar).
 *  6. Sabit görünen metin yok (kural 7): JSX'te çıplak metin ve beklenmeyen dize yok; görünen her şey sözlükten.
 *  7. Adres parçaları elle yazılmaz: `/tr/`, `/en/`, `-p-` ve bölüm adları (`products`, `applications`, `urunler`,
 *     `uygulama-alanlari`) dize olarak yoktur (tek istisna: `bolum.ts` kimlik anahtarları); birleştirme tek yerdedir.
 *  Her dedektör hem iyi hem kötü fikstürle sınanır: yalnız "temiz çıktı" olsaydı bozuk dedektör de geçerdi.
 */
const BURASI = path.dirname(fileURLToPath(import.meta.url))
const SITE = path.resolve(BURASI, '..', '..', '..')
const SAYFA_YOLU = path.join(SITE, 'app', '[lang]', '(vitrin)', '[bolum]', '[slug]', 'page.tsx')

function yorumsuz(metin: string): string {
  return metin.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

/** CRLF checkout'ta (Windows autocrlf) satır sonu LF'ye çevrilir; `^`/`$` ve satır bölme aynı davranır. */
const oku = (yol: string): string => yorumsuz(readFileSync(yol, 'utf8').replace(/\r\n/g, '\n'))

/** Üretim kaynakları: sayfa ve `lib/katalog/sayfa/` içindeki test olmayan dosyalar. */
const LIB_DOSYALARI = readdirSync(BURASI)
  .filter((ad) => /\.tsx?$/.test(ad) && !/\.test\.tsx?$/.test(ad))
  .sort()
const KAYNAKLAR: ReadonlyArray<{ ad: string; kod: string }> = [
  { ad: 'app/[lang]/(vitrin)/[bolum]/[slug]/page.tsx', kod: oku(SAYFA_YOLU) },
  ...LIB_DOSYALARI.map((ad) => ({ ad: `lib/katalog/sayfa/${ad}`, kod: oku(path.join(BURASI, ad)) })),
]

const istemciMi = (kod: string): boolean => /^\s*['"]use client['"]/m.test(kod)

const DINAMIK_DESENLER: readonly RegExp[] = [
  /\bfrom\s+['"]next\/headers['"]/,
  /\b(?:cookies|headers|draftMode|connection)\s*\(/,
  /\bsearchParams\b/,
  /\buseSearchParams\b/,
  /\bunstable_noStore\b/,
  /['"]force-dynamic['"]/,
  /\brevalidate\s*=\s*0\b/,
  /@\/lib\/supabase\/sunucu/,
  /\bsupabaseSunucuIstemcisi\b/,
]
const dinamikApiler = (kod: string): string[] => DINAMIK_DESENLER.filter((d) => d.test(kod)).map((d) => d.source)

const fiyatYuklemesi = (kod: string): boolean =>
  /\b(?:vitrinFiyatlariYukle|modelFiyatiYukle|vitrinFiyatlari)\b|services\/katalog\/fiyat|from\s+['"]\.\/fiyat['"]/.test(kod)

/** `export const x`, `export function x`, `export async function x`, `export default`; adların listesi. */
function disaAktarimlar(kod: string): string[] {
  const adlar = [...kod.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1] ?? '')
  if (/^export\s+default\b/m.test(kod)) adlar.push('default')
  return adlar
}
const IZINLI_DISA_AKTARIMLAR = ['default', 'generateMetadata', 'generateStaticParams', 'revalidate'] as const

const dynamicParamsVerir = (kod: string): boolean => /^export\s+(?:const|let|var)\s+dynamicParams\b/m.test(kod)

/** Sayfa dosyasında JSX çıplak metin: `>` ile `<` arasında `{` içermeyen ve harf taşıyan parça. */
const jsxCiplakMetin = (kod: string): string[] =>
  [...kod.matchAll(/>([^<>{}]*[A-Za-zÇĞİÖŞÜçğıöşü][^<>{}]*)</g)].map((m) => m[1] ?? '')

/** Dize sabitleri (import ve `from` belirteçleri hariç). */
function dizeSabitleri(kod: string): string[] {
  const importsuz = kod
    .split('\n')
    .filter((satir) => !/^\s*import\b/.test(satir) && !/^\s*}\s*from\b/.test(satir))
    .join('\n')
  return [...importsuz.matchAll(/(['"])((?:\\.|(?!\1).)*)\1/g)].map((m) => m[2] ?? '')
}

const elleAdres = (kod: string): string[] =>
  [...kod.matchAll(/['"`](\/(?:tr|en)\/[^'"`]*|[^'"`]*-p-[^'"`]*)['"`]/g)].map((m) => m[1] ?? '')

const BOLUM_ADLARI_EN = ['products', 'applications', 'brands']
const BOLUM_ADLARI_TR = ['urunler', 'uygulama-alanlari', 'markalar']
const bolumAdiDizesi = (kod: string, adlar: readonly string[]): string[] => dizeSabitleri(kod).filter((d) => adlar.includes(d))

describe('dedektör fikstürleri (bozuk dedektör temiz çıktı vermesin)', () => {
  it('istemci bileşeni', () => {
    expect(istemciMi("'use client'\nexport default function A() { return null }")).toBe(true)
    expect(istemciMi('export default function A() { return null }')).toBe(false)
  })

  it('dinamikleştiren API', () => {
    expect(dinamikApiler("import { cookies } from 'next/headers'\nawait cookies()")).not.toEqual([])
    expect(dinamikApiler('const { q } = await searchParams')).not.toEqual([])
    expect(dinamikApiler("export const dynamic = 'force-dynamic'")).not.toEqual([])
    expect(dinamikApiler('export const revalidate = 0')).not.toEqual([])
    expect(dinamikApiler("import { supabaseSunucuIstemcisi } from '@/lib/supabase/sunucu'")).not.toEqual([])
    expect(dinamikApiler('export const revalidate = 86400\nconst ad = await params')).toEqual([])
  })

  it('fiyat yükleyicisi', () => {
    expect(fiyatYuklemesi("import { modelFiyatiYukle } from '@/lib/services/katalog/yukleyici'")).toBe(true)
    expect(fiyatYuklemesi("import { fiyat } from '@/lib/services/katalog/fiyat'")).toBe(true)
    expect(fiyatYuklemesi("import { kategoriYukle } from '@/lib/services/katalog/yukleyici'")).toBe(false)
  })

  it('dışa aktarım adları', () => {
    const kod = 'export const revalidate = 1\nexport async function generateMetadata() {}\nexport default async function S() {}\nexport const dynamicParams = true'
    expect(disaAktarimlar(kod).sort()).toEqual(['default', 'dynamicParams', 'generateMetadata', 'revalidate'])
    expect(dynamicParamsVerir(kod)).toBe(true)
    expect(dynamicParamsVerir('export const revalidate = 1')).toBe(false)
  })

  it('JSX çıplak metin ve dize sabiti', () => {
    expect(jsxCiplakMetin('<h1>Kategori</h1>')).toEqual(['Kategori'])
    expect(jsxCiplakMetin('<h1><span>{etiket}</span> <span>{ad}</span></h1>')).toEqual([])
    expect(dizeSabitleri("import a from 'x'\nconst b = 'merhaba'")).toEqual(['merhaba'])
  })

  it('elle adres ve bölüm adı', () => {
    expect(elleAdres("const a = '/tr/urunler/x'")).toEqual(['/tr/urunler/x'])
    expect(elleAdres('const a = `/en/products/${slug}`')).toEqual(['/en/products/${slug}'])
    expect(elleAdres("const a = 'x-p-y'")).toEqual(['x-p-y'])
    expect(elleAdres('const a = `/${dil}/${bolum}/${slug}`')).toEqual([])
    expect(bolumAdiDizesi("const a = 'products'", BOLUM_ADLARI_EN)).toEqual(['products'])
    expect(bolumAdiDizesi("const a = 'urunler'", BOLUM_ADLARI_TR)).toEqual(['urunler'])
    expect(bolumAdiDizesi("const a = 'baska'", BOLUM_ADLARI_TR)).toEqual([])
  })
})

describe('INV-YENI-SITE-KATALOG-SAYFA-1: kaynak sözleşmeleri', () => {
  it('enstrüman: sayfa ve lib dosyaları bulundu', () => {
    expect(KAYNAKLAR.length).toBeGreaterThanOrEqual(7)
    expect(KAYNAKLAR.map((k) => k.ad)).toEqual(
      expect.arrayContaining(['app/[lang]/(vitrin)/[bolum]/[slug]/page.tsx', 'lib/katalog/sayfa/cozum.ts', 'lib/katalog/sayfa/bolum.ts']),
    )
    for (const k of KAYNAKLAR) expect(k.kod.length, k.ad).toBeGreaterThan(50)
  })

  it('istemci bileşeni yok', () => {
    for (const k of KAYNAKLAR) expect(istemciMi(k.kod), `${k.ad} 'use client' taşıyor`).toBe(false)
  })

  it('sayfayı dinamikleştiren API yok (sayfa statik/ISR kalır)', () => {
    for (const k of KAYNAKLAR) expect(dinamikApiler(k.kod), `${k.ad} dinamikleştiren API kullanıyor`).toEqual([])
  })

  it('fiyat yükleyicisi içe alınmaz', () => {
    for (const k of KAYNAKLAR) expect(fiyatYuklemesi(k.kod), `${k.ad} fiyat yükleyicisine bağlanmış`).toBe(false)
  })

  it('sayfa yalnız izinli adları dışa verir ve revalidate 86400 sabitidir', () => {
    const kod = KAYNAKLAR[0]?.kod ?? ''
    expect(disaAktarimlar(kod).sort()).toEqual([...IZINLI_DISA_AKTARIMLAR].sort())
    expect(kod).toMatch(/^export const revalidate = 86400$/m)
  })

  it('ne sayfa ne [lang] düzeni dynamicParams dışa verir: model sayfaları ilk istekte üretilir (URN-248)', () => {
    expect(dynamicParamsVerir(KAYNAKLAR[0]?.kod ?? '')).toBe(false)
    expect(dynamicParamsVerir(oku(path.join(SITE, 'app', '[lang]', 'layout.tsx')))).toBe(false)
  })

  it('kayıtlı çizim yalnız sayfa dosyasındadır (lib/katalog/sayfa altında .tsx üretim dosyası yok) ve sayfada sabit metin yok', () => {
    expect(LIB_DOSYALARI.filter((ad) => ad.endsWith('.tsx'))).toEqual([])
    const sayfa = KAYNAKLAR[0]?.kod ?? ''
    expect(jsxCiplakMetin(sayfa), 'JSX çıplak metin').toEqual([])
    // Sayfadaki dize sabitleri: yalnız rota durumu adları; görünen hiçbir metin. Bölge kimliği (`main#icerik`)
    // #3030'dan beri ortak `SayfaKabi` bileşenindedir (liste-bolumleri.tsx), sayfada dize olarak geçmez.
    expect(new Set(dizeSabitleri(sayfa))).toEqual(new Set(['yok', 'yonlen', 'var']))
  })

  it('adres parçaları elle yazılmaz: /tr/, /en/, -p- ve bölüm adları dize olarak yok', () => {
    for (const k of KAYNAKLAR) {
      expect(elleAdres(k.kod), `${k.ad} elle adres taşıyor`).toEqual([])
      expect(bolumAdiDizesi(k.kod, BOLUM_ADLARI_EN), `${k.ad} İngilizce bölüm adı`).toEqual([])
      // Türkçe bölüm adları yalnız `bolum.ts`'te (BolumKimligi anahtarları; tek kaynak lib/rota/kural.ts BOLUMLER).
      const turkce = bolumAdiDizesi(k.kod, BOLUM_ADLARI_TR)
      if (k.ad === 'lib/katalog/sayfa/bolum.ts') expect(turkce.sort()).toEqual(['markalar', 'urunler', 'uygulama-alanlari'])
      else expect(turkce, `${k.ad} Türkçe bölüm adı`).toEqual([])
    }
  })

  it('yol birleştirme tek yerde: yalnız cozum.ts içinde, bir kez', () => {
    const birlestirenler = KAYNAKLAR.map((k) => ({ ad: k.ad, sayi: [...k.kod.matchAll(/`\/\$\{/g)].length })).filter((b) => b.sayi > 0)
    expect(birlestirenler).toEqual([{ ad: 'lib/katalog/sayfa/cozum.ts', sayi: 1 }])
  })
})
