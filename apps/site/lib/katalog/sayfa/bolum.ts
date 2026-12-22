import type { Dil } from '@/lib/dil'
import { BOLUMLER, type BolumKimligi } from '@/lib/rota'

/**
 * `[lang]/(vitrin)/[bolum]/[slug]` rotasının hizmet verdiği üç bölüm: ürünler, uygulama alanları (URN-189 D0) ve markalar (URN-202).
 * Bölüm adları dile göre AYRIDIR ve tek kaynaktan gelir (`lib/rota/kural.ts` BOLUMLER, adres şeması K3); burada
 * elle yazılmaz. Marka LİSTESİ (`/tr/markalar`) tek parçalı kök adrestir ve `[bolum]/page.tsx`in işidir; bu rota yalnız marka SAYFASINI (`/tr/markalar/<marka>`) karşılar. `bilgi-merkezi` bu listede YOKTUR: kökü `[bolum]/page.tsx`, yazı sayfaları `[bolum]/[slug]/page.tsx` içinde `lib/yazi/statik.ts` `yaziBolumuMu` ile ayrılır (URN-204); `sayfaCoz` onun için 404 verir.
 */
export const SAYFA_BOLUMLERI = ['urunler', 'uygulama-alanlari', 'markalar'] as const satisfies readonly BolumKimligi[]

export type SayfaBolumu = (typeof SAYFA_BOLUMLERI)[number]

/**
 * Adresin bölüm parçası bu dilde geçerli bir bölüm adı mı? Geçerliyse bölüm kimliğini, değilse `null` döner.
 * Dil ile eşleşmeyen ad (`tr` + `products`, `en` + `urunler`) geçmez: iki dilin adresleri birbirinin yerine kullanılamaz.
 * Karşılaştırma tam eşitliktir (büyük harf, boşluk, sondaki `/` ve `__proto__` gibi adlar `null`); girdi URL'den gelir.
 */
export function sayfaBolumu(dil: Dil, bolum: string): SayfaBolumu | null {
  for (const kimlik of SAYFA_BOLUMLERI) {
    if (BOLUMLER[kimlik][dil] === bolum) return kimlik
  }
  return null
}
