import { dogrulanmisKimlik, type KimlikIstemcisi } from '@/lib/yetki/oturum'
import { type Rol, rolOku } from '@/lib/yetki/roller'

/**
 * Çağıranın oturum rolü: YALNIZ imzası doğrulanmış belirteçteki `app_metadata.user_role` (kural 12; `user_profiles.role` ve kullanıcının yazabildiği meta alanı
 * hiçbir koldan okunmaz). Oturum yoksa ya da doğrulama düşerse `null` (kapalı karar). `panelKapisi()` rol döndürmez; bu yardımcı kapıdan SONRA çağrılır.
 */
export async function oturumRolu(supabase: KimlikIstemcisi): Promise<Rol | null> {
  return rolOku(await dogrulanmisKimlik(supabase))
}
