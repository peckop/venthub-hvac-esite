'use client'

import { KarsilastirPaneliUcu } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/karsilastir-ucu'
import type { BantAyari } from './bant-menu'
import { kiyasPaneliMetni } from './kiyas-paneli-metin'

/**
 * Kıyas panelinin gövdesi (URN-327, KP-8): kıyas sayfasının AYNI sunumu (`KarsilastirGovdesi`) ve AYNI veri ucu (`KarsilastirUcu`, panel kipi);
 * ikinci bir kopya yok. Bu dosya `kiyas-paneli.tsx`ten `React.lazy` ile yüklenir: gövde, veri ucu, tablo ve eğri kodu panel ilk açılana kadar
 * sayfanın JS yüküne girmez. Adres değişmez: seçim sayfanın `?m=` parametresinden değil kabuğun kıyas listesinden okunur.
 */
export interface KiyasPaneliIcerikProps {
  bant: BantAyari
  mobil: boolean
  onKapat: () => void
}

export default function KiyasPaneliIcerik({ bant, mobil, onKapat }: KiyasPaneliIcerikProps) {
  const dil = bant.dil === 'EN' ? 'en' : 'tr'
  const metin = kiyasPaneliMetni(bant.metin)
  const urunler = bant.adresler?.urunler ?? `/${dil}`
  return (
    <KarsilastirPaneliUcu
      dil={dil}
      metin={metin}
      adres={bant.adresler?.karsilastir ?? `/${dil}`}
      anasayfaHref={`/${dil}`}
      urunlereGit={{ etiket: `${bant.metin['t.urun-gruplarina-goz-atin'] ?? ''} →`, href: urunler }}
      mobil={mobil}
      onKapat={onKapat}
    />
  )
}
