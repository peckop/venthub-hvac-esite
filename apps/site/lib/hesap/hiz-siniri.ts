/**
 * Hesabım yazma hız sınırı kapısı (STS-28). Sunucu eylemleri yazmadan ÖNCE çağırır; sayaç DB'de (`hesap_hiz_siniri_kontrol`,
 * paylaşımlı `rate_limits` deposu üzerinde `bump_rate_limit`). Bellek içi sayaç kullanılmaz: çok örnekli kurulumda örnekler
 * arasında paylaşılmaz (quote-request-guest ile aynı ders).
 *
 * İLKELER:
 *  - FAIL-CLOSED: yalnız DB'nin AÇIK `true` cevabı izindir. Sayaç düşerse, ağ koparsa, RPC yoksa ya da cevap beklenmedik biçimde
 *    gelirse sonuç RET'tir ve yazma yapılmaz (quote-request-guest: "korumasız yazmaktansa isteği reddetmek doğrudur").
 *  - Kimlik ve sayaç anahtarı DB'de `auth.uid()`'den gelir; RPC argüman almaz, çağıran anahtar ya da limit veremez.
 *  - DI (kural 2): ilk parametre `supabase`; modül düzeyinde istemci yok. Hata MESAJI ve ham kodu sonuca girmez, hiçbir yolda
 *    konsola yazılmaz (ortak.ts ilkeleri).
 *  - Sonuç birleşimi: `{ tur: 'tamam' }` izin; ret her zaman `HesapHatasi` (`sinir_asildi` = sayaç doldu, ağ/yetki/veri = ölçülemedi).
 *
 * SIRA: sunucu eylemlerine bağlamak migration UYGULANDIKTAN sonradır. RPC canlıda yokken çağrı `veri_hatasi` ile reddedilir
 * (fail-closed); yani erken bağlamak hesap yazmalarını durdurur.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { hata, veritabaniHatasi, type HamHata, type HesapHatasi } from './ortak'

/** DB fonksiyonunun adı (migration `hesap_sinir_ve_hiz`). Statik bekçi bu sabitle migration'daki tanımı eşler. */
export const HIZ_SINIRI_RPC = 'hesap_hiz_siniri_kontrol'

interface HizSiniriRpc {
  rpc(ad: typeof HIZ_SINIRI_RPC): PromiseLike<{ data: unknown; error: HamHata | null; status?: number }>
}

/**
 * Hız sınırı sayacını bir artırır ve kararı döner. İzin: `{ tur: 'tamam' }`. Ret: `sinir_asildi` (sayaç doldu) ya da ölçülemedi
 * hatası (`ag_hatasi`, `yetki_yok`, `veri_hatasi`); ret hâlinde çağıran YAZMAZ.
 */
export async function hizSiniriKontrol(supabase: SupabaseClient<Database>): Promise<{ tur: 'tamam' } | HesapHatasi> {
  let yanit: { data: unknown; error: HamHata | null; status?: number }
  try {
    // TEK tür köprüsü: `hesap_hiz_siniri_kontrol` migration uygulanıp src/types/database.types.ts tazelenene kadar üretilmiş tipte
    // yok (emsal: lib/services/katalog/fiyat.ts `vitrin_fiyat`). Tipler gelince bu arayüz ve köprü silinir, çağrı tipten doğrulanır.
    yanit = await (supabase as HizSiniriRpc).rpc(HIZ_SINIRI_RPC)
  } catch {
    return hata('ag_hatasi')
  }
  if (yanit.error) return veritabaniHatasi(yanit.error, yanit.status)
  if (yanit.data === true) return { tur: 'tamam' }
  if (yanit.data === false) return hata('sinir_asildi')
  return hata('veri_hatasi')
}
