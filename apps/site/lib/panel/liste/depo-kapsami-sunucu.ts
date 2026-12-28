import { depoKapsami } from '@/components/ds/listing/depo-kapsami-saf'
import { kiraciKimligiBelirtecten } from '@/lib/panel/urunler/kiraci'
import { dogrulanmisKimlik, type KimlikIstemcisi } from '@/lib/yetki/oturum'

/**
 * Liste tercihlerinin tarayıcı deposu kapsamını SUNUCUDA kurar (ALT-478, TSR-299): panel düzeni (`app/[lang]/(panel)/panel/layout.tsx`) çağırır, sonucu istemci
 * sağlayıcıya (`DepoKapsamiSaglayici`) verir; ekranlar `ListeSayfasi`'nda aynı kapsamı devralır.
 *
 * Kimlik kaynağı TEK doğrulamadır (`dogrulanmisKimlik`: `getUser` + imzalı belirteç `sub` eşleşmesi): kullanıcı kimliği `id`, kiracı kimliği YALNIZ belirteçteki
 * `app_metadata.tenant_id` (UUID biçimi doğrulanır; kural 12, `raw_user_meta_data` hiçbir koldan okunmaz). Adresten, çerezden, depodan ya da istemciden kimlik okunmaz;
 * e-posta ve ad kapsama GİRMEZ (yalnız iki UUID). Oturum yoksa, belirteç doğrulanamazsa ya da kiracı yoksa `null` (kapalı karar): kayıt kimliği listesi hiç yazılmaz.
 */
export async function panelDepoKapsami(supabase: KimlikIstemcisi): Promise<string | null> {
  const kimlik = await dogrulanmisKimlik(supabase)
  if (kimlik === null) return null
  return depoKapsami({ kullaniciId: kimlik.id, kiraciId: kiraciKimligiBelirtecten(kimlik.app_metadata) })
}
