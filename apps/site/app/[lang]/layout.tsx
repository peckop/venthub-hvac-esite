import { Archivo, Onest, Roboto_Condensed, Schibsted_Grotesk } from 'next/font/google'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { DILLER, dilMi } from '@/lib/dil'
import '../globals.css'

/**
 * Kök düzen (ALT-261 iskelet): `<html lang>` dil önekinden gelir. Dil öneki dışındaki ilk parça 404'tür;
 * öneksiz adresin yönlendirmesi `proxy.ts` işidir (Dalga 0 parça C), burada değil.
 */
export function generateStaticParams() {
  return DILLER.map((lang) => ({ lang }))
}

export const dynamicParams = false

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
  variable: '--yazi-roboto-condensed',
})
const YAZI_SINIFLARI = [onest.variable, schibsted.variable, archivo.variable, robotoCondensed.variable].join(' ')

export default async function KokDuzen({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params
  if (!dilMi(lang)) notFound()
  return (
    <html lang={lang} className={YAZI_SINIFLARI}>
      <body>{children}</body>
    </html>
  )
}
