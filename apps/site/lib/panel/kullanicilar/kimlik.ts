import { kiraciKimligiBelirtecten } from '@/lib/panel/urunler/kiraci'
import { dogrulanmisKimlik, type KimlikIstemcisi } from '@/lib/yetki/oturum'
import { type Rol, rolOku } from '@/lib/yetki/roller'

/**
 * Çağıranın doğrulanmış bilgileri (STS-126): rol, kiracı ve kendi kimliği TEK doğrulamadan (`dogrulanmisKimlik`: `getUser` + imzalı belirteç) gelir. Rol yalnız
 * `app_metadata.user_role`, kiracı yalnız `app_metadata.tenant_id` (kural 12); `user_profiles.role` ve kullanıcı meta alanı hiçbir koldan okunmaz.
 * Oturum yoksa üçü de `null` (kapalı karar).
 */
export interface CagiranBilgisi {
  readonly oturumRolu: Rol | null
  readonly kiraciId: string | null
  readonly benimId: string | null
}

export async function cagiranBilgisi(supabase: KimlikIstemcisi): Promise<CagiranBilgisi> {
  const kimlik = await dogrulanmisKimlik(supabase)
  if (kimlik === null) return { oturumRolu: null, kiraciId: null, benimId: null }
  return { oturumRolu: rolOku(kimlik), kiraciId: kiraciKimligiBelirtecten(kimlik.app_metadata), benimId: kimlik.id }
}
