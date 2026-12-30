import type { ReactNode } from 'react'
import { HesaplaDurumSaglayici } from '../[bolum]/_bilesen/hesapla-durum-kabi'

/**
 * Hesapla araç sayfalarının ortak düzeni (TSR-331, HS3-9): girilen değerler araç değişince kaybolmasın diye istemci durum kabı burada durur; `hesapla/[arac]`
 * sayfaları arasında geçiş bu düzeni yeniden kurmaz. Giriş ekranı (`/tr/hesapla`) bu düzenin dışındadır.
 */
export default function HesaplaDuzeni({ children }: { children: ReactNode }) {
  return <HesaplaDurumSaglayici>{children}</HesaplaDurumSaglayici>
}
