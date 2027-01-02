import type { Metadata } from 'next'
import { Archivo, Onest, Roboto_Condensed, Schibsted_Grotesk } from 'next/font/google'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { DurumMetniSaglayici } from '@/components/durum/durum-metni'
import { durumMetniDilden } from '@/components/durum/durum-metni-dilden'
import { sozluk } from '@/i18n'
import { DILLER, dilMi, dilParams } from '@/lib/dil'
import { siteKoku } from '@/lib/rota/site-koku'
import '../globals.css'

/**
 * Kök düzen (ALT-261 iskelet): `<html lang>` dil önekinden gelir. Dil öneki dışındaki ilk parça 404'tür;
 * öneksiz adresin yönlendirmesi `proxy.ts` işidir (Dalga 0 parça C), burada değil.
 */
export function generateStaticParams() {
  return DILLER.map((lang) => ({ lang }))
}

// `dynamicParams` BİLEREK dışa verilmez (URN-248): Next yolun etkin değerini tüm katmanların birleşiminden hesaplar; burada
// `false` olsaydı derlemede üretilmeyen model sayfaları 404 olurdu. Dil dışındaki ilk parça aşağıdaki `notFound()` ile,
// tabloda olmayan katalog adresi sayfanın çözümüyle 404 verir.

/**
 * Varsayılan belge başlığı (ALT-273): Next varsayılanında `title` null'dır ve `<title>` basılmaz; axe `document-title`
 * (WCAG 2.4.2) bunu ihlal sayar (INV-YENI-SITE-A11Y-1, ölçüldü). Marka adı sözlükten gelir; sayfa kendi başlığını
 * verdiğinde şablon `<sayfa> | <marka>` üretir (ayraç prototipteki gibi dikey çizgi, URN-252). Sayfa başlıklarının metni sayfa sahiplerinindir (Dalga 1).
 */
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) return {}
  const marka = sozluk(lang)['ds.genel-kapak-ust']
  // `metadataBase` (ALT-372): sayfaların göreli canonical ve hreflang adresleri çıktıda tam adrese çözülür; alan adı tek ortam değerinden.
  return { metadataBase: new URL(siteKoku()), title: { default: marka, template: `%s | ${marka}` } }
}

/**
 * Yazı tipleri (ALT-261 TSR-103): derleme anında Google'dan indirilir, kendi barındırmamızdan sunulur; tarayıcı Google'a
 * gitmez. Türkçe harfler (ğ ş ı İ) `latin-ext` alt kümesindedir. CSS değişkenleri `--yazi-*` adıyla `<html>`e bağlanır;
 * token `--font-*` değişkenlerine bağlayan köprü `app/globals.css` sonundadır. Önyükleme yalnız her sayfada kullanılan
 * iki aile için açık (Onest gövde, Schibsted Grotesk başlık); logo (Archivo) ve panel yazısı (Roboto Condensed) kullanılınca iner.
 */
const onest = Onest({ subsets: ['latin', 'latin-ext'], display: 'swap', variable: '--yazi-onest' })
const schibsted = Schibsted_Grotesk({ subsets: ['latin', 'latin-ext'], display: 'swap', variable: '--yazi-schibsted' })
const archivo = Archivo({ subsets: ['latin', 'latin-ext'], weight: '700', display: 'swap', preload: false, variable: '--yazi-archivo' })
const robotoCondensed = Roboto_Condensed({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  preload: false,
  adjustFontFallback: false, // TSR-348: yedek yüz (Arial tabanlı) oku Onest sembol yüzünden önce çizerdi; prototipte yedek yüz yok
  variable: '--yazi-roboto-condensed',
})
/** Katalog kipi (ds/family/CatalogMode): 400–700 ve genişlik ekseni; yalnız katalog açılınca iner. */
const archivoKatalog = Archivo({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], display: 'swap', preload: false, variable: '--yazi-katalog' })
/**
 * Onest sembol alt kümeleri (TSR-348, #4165 F6): ok (→), onay (✓), üçgen (▸ ▾), matematik işaretleri Google'ın Onest dosyasında
 * `latin`/`latin-ext` dışındaki `symbols` ve `math` alt kümelerindedir. Prototip bütün alt kümeleri yükler; burada yalnız bu ikisi,
 * önyüklemesiz (`preload: false`); tarayıcı `unicode-range` ile yalnız sayfada bu karakterlerden biri çıkınca indirir. Yedek yüz
 * (`adjustFontFallback`) tanımlanmaz. Yığındaki yeri Roboto Condensed'den hemen sonradır (globals.css).
 */
const onestSembol = Onest({ subsets: ['math', 'symbols'], display: 'swap', preload: false, adjustFontFallback: false, variable: '--yazi-onest-sembol' })
const YAZI_SINIFLARI = [onest.variable, onestSembol.variable, schibsted.variable, archivo.variable, robotoCondensed.variable, archivoKatalog.variable].join(' ')

export default async function KokDuzen({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await dilParams(params)
  if (!dilMi(lang)) notFound()
  return (
    <html lang={lang} className={YAZI_SINIFLARI} suppressHydrationWarning>
      <body>
        {/* Hata ve yükleniyor sayfalarının kısa metni (ALT-370): `error.tsx` ve `loading.tsx` sözlüğe ulaşamaz, bağlamdan okur. */}
        <DurumMetniSaglayici metin={durumMetniDilden(lang)}>{children}</DurumMetniSaglayici>
      </body>
    </html>
  )
}
