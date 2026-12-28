import { dogrulanmisKimlik, type KimlikIstemcisi } from '@/lib/yetki/oturum'
import { sahipAlan } from '@/lib/yetki/sahip-alan'

/**
 * Kiracı kimliği (UL-50): YALNIZ doğrulanmış oturum belirtecindeki `app_metadata.tenant_id`'den (kural 12; kullanıcının yazabildiği
 * meta alanı hiçbir koldan okunmaz). RPC aynı değeri belirteçten karşılaştırır (uyuşmazsa 42501). Değer adrese yazılmaz; yalnız panel düzeni (ALT-478) sütun tercihi anahtarının ön eki olarak istemciye iletir (kimlik bilgisi değil, yalnız ayrıştırma).
 * Oturum yok, belirteç doğrulanamadı ya da kiracı yoksa `null`: çağıran RPC'yi ÇAĞIRMAZ ve durumu "yetkisiz" gösterir.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function kiraciKimligiBelirtecten(appMetadata: unknown): string | null {
  const deger = sahipAlan(appMetadata, 'tenant_id')
  return typeof deger === 'string' && UUID.test(deger) ? deger : null
}

export async function kiraciKimligiOku(supabase: KimlikIstemcisi): Promise<string | null> {
  const kimlik = await dogrulanmisKimlik(supabase)
  return kimlik === null ? null : kiraciKimligiBelirtecten(kimlik.app_metadata)
}
