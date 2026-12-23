// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * INV-YENI-SITE-ANASAYFA-1 (URN-212): ana sayfanın KAYNAK kuralları. Davranış testi (`anasayfa-sayfa.test.tsx`) çıktıyı ölçer; bu kapı
 * çıktıda görünmeyen ama sessizce bozulan sözleşmeleri kaynaktan ölçer (tam derleme yerelde koşulmaz). `kaynak-bekcisi.test.ts`
 * `lib/katalog/sayfa/` altındaki `anasayfa*.ts` dosyalarını zaten tarar (istemci yok, dinamikleştiren API yok, fiyat yok, elle adres
 * yok); bu dosya sayfayı ve `_bilesen` dosyalarını kapsar:
 *  1. Sayfa ve sunucu bölümleri RSC'dir (`'use client'` yok); tek istemci ucu `urun-seridi`dir.
 *  2. Sayfa yalnız `default` ve `revalidate = 86400` dışa verir; dinamikleştiren API, fiyat yükleyicisi, elle adres yoktur.
 *  3. JSX'te çıplak metin yok (kural 7: görünen her şey sözlükten).
 *  4. Tür güvenliği (kural 3): gevşek tip ve tip susturma yorumu yok.
 *  5. Telefon kipi (`data-olcu`, `OlcuBaglam`) KABUKTAN gelir: sayfa kendi ölçü sağlayıcısını kurmaz (URN-212 ikinci tur).
 *  6. Şerit kartı gerçek `<a href>` verir (`ProductCard href`); `onAc` ile gezinme yoktur.
 *  7. Açılış ekranı sayfada sunucu bileşeninde TEK kez bağlanır, metni `acilisMetniDilden`den gelir.
 *  Her dedektör hem iyi hem kötü fikstürle sınanır. Gevşek tip fikstürleri parça parça birleştirilir: bu dosyanın kendisi
 *  yasak kalıbı düz yazmasın (yazım kapısı ham metne bakar).
 */
const BURASI = path.dirname(fileURLToPath(import.meta.url))
const SITE = path.resolve(BURASI, '..', '..', '..')
const VITRIN = path.join(SITE, 'app', '[lang]', '(vitrin)')

function yorumsuz(metin: string): string {
  return metin.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}
const okuHam = (...parcalar: string[]): string => readFileSync(path.join(...parcalar), 'utf8').replace(/\r\n/g, '\n')
const oku = (...parcalar: string[]): string => yorumsuz(okuHam(...parcalar))

const istemciMi = (kod: string): boolean => /^\s*['"]use client['"]/m.test(kod)
const DINAMIK = [/\bfrom\s+['"]next\/headers['"]/, /\b(?:cookies|headers|draftMode|connection)\s*\(/, /\bsearchParams\b/, /\buseSearchParams\b/, /['"]force-dynamic['"]/, /\brevalidate\s*=\s*0\b/, /@\/lib\/supabase\/sunucu/, /\bsupabaseSunucuIstemcisi\b/]
const dinamikApiler = (kod: string): string[] => DINAMIK.filter((d) => d.test(kod)).map((d) => d.source)
const fiyatYuklemesi = (kod: string): boolean => /\b(?:vitrinFiyatlariYukle|modelFiyatiYukle|vitrinFiyatlari)\b|services\/katalog\/fiyat/.test(kod)
const elleAdres = (kod: string): string[] => [...kod.matchAll(/['"`](\/(?:tr|en)\/[^'"`]*|[^'"`]*-p-[^'"`]*)['"`]/g)].map((m) => m[1] ?? '')
const jsxCiplakMetin = (kod: string): string[] => [...kod.matchAll(/>([^<>{}]*[A-Za-zÇĞİÖŞÜçğıöşü][^<>{}]*)</g)].map((m) => m[1] ?? '')

/** Gevşek tip kalıpları (yorumsuz kaynak): gevşek tür ataması, gevşek dönüştürme, ikili dönüştürme. */
const GEVSEK = [
  new RegExp(String.raw`:\s*` + 'any' + String.raw`\b`),
  new RegExp(String.raw`\bas\s+` + 'any' + String.raw`\b`),
  new RegExp(String.raw`\bas\s+` + 'unknown' + String.raw`\s+as\b`),
]
const SUSTURMA = new RegExp('@ts-(?:' + 'expect-error|ignore|nocheck' + ')')
const gevsekTip = (kod: string): string[] => GEVSEK.filter((d) => d.test(kod)).map((d) => d.source)

function disaAktarimlar(kod: string): string[] {
  const adlar = [...kod.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1] ?? '')
  if (/^export\s+default\b/m.test(kod)) adlar.push('default')
  return adlar
}

describe('dedektör fikstürleri (bozuk dedektör temiz çıktı vermesin)', () => {
  it('istemci, dinamik API, fiyat, elle adres', () => {
    expect(istemciMi("'use client'\nexport const a = 1")).toBe(true)
    expect(istemciMi('export const a = 1')).toBe(false)
    expect(dinamikApiler("import { cookies } from 'next/headers'")).not.toEqual([])
    expect(dinamikApiler('export const revalidate = 86400')).toEqual([])
    expect(fiyatYuklemesi("import { modelFiyatiYukle } from '@/lib/services/katalog/yukleyici'")).toBe(true)
    expect(fiyatYuklemesi("import { aileModelleriYukle } from '@/lib/services/katalog/yukleyici'")).toBe(false)
    expect(elleAdres("const a = '/tr/urunler'")).toEqual(['/tr/urunler'])
    expect(elleAdres("const a = 'x-p-y'")).toEqual(['x-p-y'])
    expect(elleAdres('const a = `/${dil}/${bolum}`')).toEqual([])
  })

  it('JSX çıplak metin, gevşek tip, dışa aktarım', () => {
    expect(jsxCiplakMetin('<h1>Merhaba</h1>')).toEqual(['Merhaba'])
    expect(jsxCiplakMetin('<h1>{metin.baslik}</h1>')).toEqual([])
    expect(gevsekTip('const a' + ': ' + 'any' + ' = 1')).not.toEqual([])
    expect(gevsekTip('const a = b ' + ['as', 'unknown', 'as'].join(' ') + ' C')).not.toEqual([])
    expect(gevsekTip('const a' + ': ' + 'unknown' + ' = 1')).toEqual([])
    expect(SUSTURMA.test('// @ts-' + 'expect-error\nconst a = 1')).toBe(true)
    expect(SUSTURMA.test('// normal yorum')).toBe(false)
    expect(disaAktarimlar('export const revalidate = 1\nexport default async function S() {}').sort()).toEqual(['default', 'revalidate'])
  })
})

const DOSYALAR = [
  { ad: 'page.tsx', yol: [VITRIN, 'page.tsx'] },
  { ad: '_bilesen/anasayfa-bolumleri.tsx', yol: [VITRIN, '_bilesen', 'anasayfa-bolumleri.tsx'] },
  { ad: '_bilesen/urun-seridi.tsx', yol: [VITRIN, '_bilesen', 'urun-seridi.tsx'] },
  { ad: '_bilesen/mahal-secici.tsx', yol: [VITRIN, '_bilesen', 'mahal-secici.tsx'] },
  { ad: '_bilesen/rehber-bolumu.tsx', yol: [VITRIN, '_bilesen', 'rehber-bolumu.tsx'] },
] as const
const KAYNAK = Object.fromEntries(DOSYALAR.map((d) => [d.ad, { kod: oku(...d.yol), ham: okuHam(...d.yol) }]))
const kod = (ad: (typeof DOSYALAR)[number]['ad']): string => KAYNAK[ad]?.kod ?? ''

describe('INV-YENI-SITE-ANASAYFA-1: kaynak sözleşmeleri', () => {
  it('enstrüman: dosyalar bulundu ve boş değil', () => {
    for (const d of DOSYALAR) expect(kod(d.ad).length, d.ad).toBeGreaterThan(200)
  })

  it('sayfa ve sunucu bölümleri RSC; istemci uçları yalnız şerit, mahal seçici ve rehber bölümüdür', () => {
    expect(istemciMi(kod('_bilesen/rehber-bolumu.tsx'))).toBe(true)
    expect(istemciMi(kod('page.tsx'))).toBe(false)
    expect(istemciMi(kod('_bilesen/anasayfa-bolumleri.tsx'))).toBe(false)
    expect(istemciMi(kod('_bilesen/urun-seridi.tsx'))).toBe(true)
    expect(istemciMi(kod('_bilesen/mahal-secici.tsx'))).toBe(true)
    const istemciDosyalari = readdirSync(path.join(VITRIN, '_bilesen')).filter((ad) => /\.tsx?$/.test(ad) && istemciMi(oku(VITRIN, '_bilesen', ad)))
    expect(istemciDosyalari).toEqual(['mahal-secici.tsx', 'rehber-bolumu.tsx', 'urun-seridi.tsx'])
  })

  it('mahal seçimi tarayıcıdadır: useSyncExternalStore + pushState, sayfa searchParams okumaz; sunucu anlığı Genel (boş dize)', () => {
    const secici = kod('_bilesen/mahal-secici.tsx')
    expect(secici).toMatch(/useSyncExternalStore\(mahalAbone,\s*mahalOku,\s*SUNUCU_ANLIGI\)/)
    expect(secici).toMatch(/const SUNUCU_ANLIGI = \(\): string => ''/)
    // Seçim ve geri tuşu `mahal-secimi.ts`tedir; bileşen kendi başına adres ya da depo yazmaz.
    expect(secici).not.toMatch(/\b(?:pushState|replaceState|localStorage)\b/)
    const secim = oku(SITE, 'lib', 'katalog', 'sayfa', 'mahal-secimi.ts')
    expect(secim).toMatch(/window\.history\.pushState\(/)
    expect(secim).toMatch(/addEventListener\('popstate'/)
    // Sunucuda çalışsa da patlamaz: pencere yokken Genel.
    expect(secim).toMatch(/typeof window === 'undefined'/)
  })

  it('telefon kipi kabuktan gelir: sayfa ve _bilesen kendi OlcuBaglam sağlayıcısını ya da ölçü kancasını kurmaz', () => {
    const dosyalar = readdirSync(path.join(VITRIN, '_bilesen')).filter((ad) => /\.tsx?$/.test(ad))
    expect(dosyalar).not.toContain('olcu-saglayici.tsx')
    for (const ad of ['page.tsx', ...dosyalar.map((d) => path.join('_bilesen', d))]) {
      const kaynak = oku(VITRIN, ad)
      expect(kaynak, `${ad} OlcuBaglam.Provider`).not.toMatch(/OlcuBaglam\.Provider/)
      expect(kaynak, `${ad} useMobil`).not.toMatch(/\buseMobil\b/)
    }
    // Tüketmek serbest: şerit bağlamı okur (oklar yalnız masaüstünde).
    expect(kod('_bilesen/urun-seridi.tsx')).toMatch(/useContext\(OlcuBaglam\)/)
  })

  it('şerit kartı gerçek bağlantıdır: ProductCard href alır, onAc ile gezinme yok; çözülmeyen adreste boş href', () => {
    const serit = kod('_bilesen/urun-seridi.tsx')
    expect(serit).toMatch(/<ProductCard\b[^>]*\bhref=\{/)
    expect(serit).not.toMatch(/\bonAc\b/)
    // Seri satırı da gerçek adrestir (URN-245): yönlendirici ve `onSeri` yok.
    expect(serit).not.toMatch(/useRouter|\.push\(|\bonSeri:/)
    expect(serit).toMatch(/\{\s*\.\.\.kart\.urun,\s*seriHref\s*\}/)
  })

  it('açılış ekranı sayfada tek kez ve sunucuda bağlanır; metni acilisMetniDilden\'den gelir', () => {
    const sayfa = kod('page.tsx')
    expect(sayfa.match(/<AcilisEkrani\b/g) ?? []).toHaveLength(1)
    expect(sayfa).toMatch(/<AcilisEkrani\s+\{\.\.\.acilisMetniDilden\(lang,\s*veri\.kontrolGrubuAdi\)\}\s*\/>/)
    expect(sayfa).toMatch(/import\s*\{\s*AcilisEkrani\s*\}\s*from\s*'@\/components\/ds\/acilis\/AcilisEkrani'/)
    expect(sayfa).toMatch(/import\s*\{\s*acilisMetniDilden\s*\}\s*from\s*'@\/components\/kabuk\/dilden-metin'/)
    expect(istemciMi(sayfa)).toBe(false)
  })

  it('sayfa yalnız default, generateMetadata ve revalidate dışa verir; revalidate 86400 sabitidir; dynamicParams = false YOK (telefon varyantı, ALT-375)', () => {
    const sayfa = kod('page.tsx')
    // `generateMetadata` (URN-250): sekme başlığı yalnız dile bağlıdır; çerez, başlık, arama parametresi ya da veri okuması yoktur (sayfa statik kalır).
    expect(disaAktarimlar(sayfa).sort()).toEqual(['default', 'generateMetadata', 'revalidate'])
    const metaGovde = sayfa.slice(sayfa.indexOf('export async function generateMetadata'), sayfa.indexOf('export default'))
    expect(metaGovde).toMatch(/title:\s*anaSayfaMetni\(lang\)\.baslik/)
    expect(dinamikApiler(metaGovde), 'generateMetadata dinamikleştiren API').toEqual([])
    expect(metaGovde).not.toMatch(/\bsearchParams\b|\bawait\s+(?!dilParams)|Yukle|supabase/)
    expect(sayfa).toMatch(/^export const revalidate = 86400$/m)
    // `dynamicParams = false` olsaydı proxy'nin içeride yazdığı `/trm` `/enm` (kök düzenin statik listesinde yok) 404 olurdu: CI e2e'de ölçüldü.
    expect(sayfa).not.toMatch(/^export const dynamicParams\b/m)
  })

  it('dinamikleştiren API, fiyat yükleyicisi ve elle adres yok', () => {
    for (const d of DOSYALAR) {
      expect(dinamikApiler(kod(d.ad)), `${d.ad} dinamikleştiren API`).toEqual([])
      expect(fiyatYuklemesi(kod(d.ad)), `${d.ad} fiyat yükleyicisi`).toBe(false)
      expect(elleAdres(kod(d.ad)), `${d.ad} elle adres`).toEqual([])
    }
  })

  it('JSX çıplak metin yok (görünen her metin sözlükten)', () => {
    for (const d of DOSYALAR) expect(jsxCiplakMetin(kod(d.ad)), `${d.ad} çıplak metin`).toEqual([])
  })

  it('gevşek tip ve tip susturma yorumu yok', () => {
    for (const d of DOSYALAR) {
      expect(gevsekTip(kod(d.ad)), `${d.ad} gevşek tip`).toEqual([])
      // Susturma yorumları yorumsuz metinde görünmez: ham kaynakta aranır.
      expect(SUSTURMA.test(KAYNAK[d.ad]?.ham ?? ''), `${d.ad} susturma yorumu`).toBe(false)
    }
  })

  it('istemci uçları sözlüğü ve sunucu metin modülünü içe almaz', () => {
    for (const ad of ['_bilesen/urun-seridi.tsx', '_bilesen/mahal-secici.tsx', '_bilesen/rehber-bolumu.tsx'] as const) expect(kod(ad), ad).not.toMatch(/@\/i18n|anasayfa-metin|dilden-metin/)
  })
})
