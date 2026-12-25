import type { Dil } from '@/lib/dil'

/**
 * İngilizce gösterimde ana birimin yanına parantez içinde ABD birimi (prototip `katalog.js` `ekBirim`, `assets/veri/birim.json`):
 * debi m³/h → CFM (×0,588578, tam sayı), basınç Pa → in. wg (×0,00401463, iki ondalık). Veri katalog biriminde kalır; dönüşüm yalnız gösterimdir.
 * Türkçede ek birim yoktur. Çarpanlar tanımdan: 1 CFM = 1,699011 m³/h; 1 in. wg = 249,089 Pa (NIST SP 811).
 */
const EK_BIRIMLER = {
  debi: { carpan: 0.588578, ondalik: 0, ad: 'CFM' },
  basinc: { carpan: 0.00401463, ondalik: 2, ad: 'in. wg' },
} as const

export type EkBirimNiceligi = keyof typeof EK_BIRIMLER

/** "(453 CFM)" / "(2.13 in. wg)"; Türkçede, sayı olmayan ya da sonsuz değerde `null`. */
export function ekBirimYaz(nicelik: EkBirimNiceligi, deger: number | null | undefined, dil: Dil): string | null {
  if (dil !== 'en' || typeof deger !== 'number' || !Number.isFinite(deger)) return null
  const b = EK_BIRIMLER[nicelik]
  const sayi = new Intl.NumberFormat('en-GB', { maximumFractionDigits: b.ondalik }).format(deger * b.carpan)
  return `(${sayi} ${b.ad})`
}
