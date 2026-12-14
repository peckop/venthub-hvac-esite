import type { Dil } from '@/lib/dil'
import { BOLUMLER, type BolumKimligi } from '@/lib/rota'

/**
 * `[lang]/(vitrin)/[bolum]/[slug]` rotasının (URN-189 D0) hizmet verdiği iki bölüm: ürünler ve uygulama alanları.
 * Bölüm adları dile göre AYRIDIR ve tek kaynaktan gelir (`lib/rota/kural.ts` BOLUMLER, adres şeması K3); burada
 * elle yazılmaz. Diğer bölümler (`markalar`, `bilgi-merkezi`) kendi rotalarının işidir; bu rota onlar için 404 verir.
 */
export const SAYFA_BOLUMLERI = ['urunler', 'uygulama-alanlari'] as const satisfies readonly BolumKimligi[]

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
