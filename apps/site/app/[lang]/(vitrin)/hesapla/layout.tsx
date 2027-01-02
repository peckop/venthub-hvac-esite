import type { ReactNode } from 'react'
import { HesaplaDurumSaglayici } from '../[bolum]/_bilesen/hesapla-durum-kabi'

/**
 * Hesapla araç sayfalarının ortak düzeni (TSR-331): istemci durum kabı burada durur. Araçlar arası geçiş girişten bağlantıyladır ve giriş ekranı (`/tr/hesapla`)
 * bu düzenin dışındadır: girilen değer araçlar arasında taşınmaz (HS3-9, TSR-332).
 */
export default function HesaplaDuzeni({ children }: { children: ReactNode }) {
  return <HesaplaDurumSaglayici>{children}</HesaplaDurumSaglayici>
}
