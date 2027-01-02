import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { gorselAdresi } from '@/lib/panel/gorseller/bicim'
import { GORSEL_SECIM, kayitCoz } from '@/lib/panel/gorseller/okuma'

/**
 * Ürün kartı fotoğraf okuması (URN-404 önizleme; URN-423 Görseller sekmesi). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı ve
 * yazma yok; sorgu `.eq('tenant_id', kiraciId)` ve `.eq('model_id', modelId)` açık süzgeçlidir (kural 12). Tek bir ürünün BÜTÜN görselleri `sira`, sonra `id`
 * sırasıyla okunur (özet bandı ilk sekizini gösterir, Görseller sekmesi hepsini); seçim ve satır çözücüsü Görseller ekranıyla AYNIDIR (`GORSEL_SECIM`,
 * `kayitCoz`: canlıda `authenticated`'a açık kolonlar, `kaynak` iç kolon okunmaz). Adres çözücüsü de ortaktır (`gorselAdresi`: kırp, `guvenliAdres`, yalnız
 * https); ikinci bir çözücü yazılmaz. Adresi çözülemeyen görsel listelenmez. Hata ayrıntısı hiçbir yere yazılmaz: çağırana yalnız `yetkisiz` (42501) ya da
 * `olculemedi` gider; "görsel yok" (`bos`) ile "okunamadı" ayrıdır.
 */

/**
 * Tek sorguda istenen en çok satır (PostgREST tavanı 1000, sessiz keser). Yanıt bu sayıya varırsa kesilmiş olabilir ve `olculemedi` sayılır:
 * bir modelin bu kadar görseli beklenmez, eksik liste doğru gibi gösterilmez.
 */
export const KART_GORSEL_TAVANI = 1000

export interface KartGorseli {
  adres: string
  altTr: string | null
  altEn: string | null
}

export type KartGorselOkuma = { durum: 'tamam'; gorseller: readonly KartGorseli[] } | { durum: 'bos' } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/** Ham satırlar → kart görselleri (saf). Satır şekli bozuksa `null` (yarım liste yok); adresi çözülemeyen satır atlanır. */
export function kartGorselleriniCoz(ham: unknown): readonly KartGorseli[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: KartGorseli[] = []
  for (const h of ham as unknown[]) {
    const kayit = kayitCoz(h)
    if (kayit === null) return null
    const adres = gorselAdresi(kayit.yol)
    if (adres === null) continue
    sonuc.push({ adres, altTr: kayit.altTr?.trim() ? kayit.altTr : null, altEn: kayit.altEn?.trim() ? kayit.altEn : null })
  }
  return sonuc
}

/** `kiraciId` null ise (belirteçte kiracı yok) hiçbir sorgu atılmaz, `yetkisiz` döner. */
export async function kartGorselleriniOku(supabase: SupabaseClient<Database>, kiraciId: string | null, modelId: string): Promise<KartGorselOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const yanit = await supabase
      .from('katalog_model_gorsel')
      .select(GORSEL_SECIM)
      .eq('tenant_id', kiraciId)
      .eq('model_id', modelId)
      .order('sira', { ascending: true })
      .order('id', { ascending: true })
      .limit(KART_GORSEL_TAVANI)
    if (yanit.error) return yanit.error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    if (Array.isArray(yanit.data) && yanit.data.length >= KART_GORSEL_TAVANI) return { durum: 'olculemedi' }
    const gorseller = kartGorselleriniCoz(yanit.data)
    if (gorseller === null) return { durum: 'olculemedi' }
    return gorseller.length === 0 ? { durum: 'bos' } : { durum: 'tamam', gorseller }
  } catch {
    return { durum: 'olculemedi' }
  }
}
