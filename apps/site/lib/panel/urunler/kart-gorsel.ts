import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { gorselAdresi } from '@/lib/panel/gorseller/bicim'

/**
 * Ürün kartı fotoğraf önizlemesi okuması (URN-404; UK-3, OPS kararı: prototipteki ilk ekran fotoğrafı). Servis kalıbı: ilk parametre oturumlu istemci
 * (kural 2), yönetici anahtarı ve yazma yok; sorgu `.eq('tenant_id', kiraciId)` ve `.eq('model_id', modelId)` açık süzgeçlidir. Tek bir ürünün görselleri
 * `sira`, sonra `id` sırasıyla okunur; yalnız canlıda `authenticated`'a açık kolonlar seçilir (`kaynak` iç kolon, okunmaz). Adres çözücüsü Görseller
 * ekranıyla aynıdır (`gorselAdresi`: kırp, `guvenliAdres`, yalnız https); ikinci bir çözücü yazılmaz. Adresi çözülemeyen görsel listelenmez.
 * Hata ayrıntısı hiçbir yere yazılmaz: çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider; "görsel yok" (`bos`) ile "okunamadı" ayrıdır.
 */

/** Okunan en çok görsel sayısı; prototip ilk sekizini küçük görsel şeridinde gösterir. */
export const KART_GORSEL_SINIRI = 8

export interface KartGorseli {
  adres: string
  altTr: string | null
  altEn: string | null
}

export type KartGorselOkuma = { durum: 'tamam'; gorseller: readonly KartGorseli[] } | { durum: 'bos' } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinVeyaNull = (x: unknown): string | null => (typeof x === 'string' && x.trim() !== '' ? x : null)

/** Ham satırlar → kart görselleri (saf). Satır şekli bozuksa `null` (yarım liste yok); adresi çözülemeyen satır atlanır. */
export function kartGorselleriniCoz(ham: unknown): readonly KartGorseli[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: KartGorseli[] = []
  for (const h of ham as unknown[]) {
    if (!nesneMi(h) || typeof h.yol !== 'string') return null
    const adres = gorselAdresi(h.yol)
    if (adres === null) continue
    sonuc.push({ adres, altTr: metinVeyaNull(h.alt_tr), altEn: metinVeyaNull(h.alt_en) })
  }
  return sonuc
}

/** `kiraciId` null ise (belirteçte kiracı yok) hiçbir sorgu atılmaz, `yetkisiz` döner. */
export async function kartGorselleriniOku(supabase: SupabaseClient<Database>, kiraciId: string | null, modelId: string): Promise<KartGorselOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const yanit = await supabase
      .from('katalog_model_gorsel')
      .select('yol, alt_tr, alt_en')
      .eq('tenant_id', kiraciId)
      .eq('model_id', modelId)
      .order('sira', { ascending: true })
      .order('id', { ascending: true })
      .limit(KART_GORSEL_SINIRI)
    if (yanit.error) return yanit.error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    const gorseller = kartGorselleriniCoz(yanit.data)
    if (gorseller === null) return { durum: 'olculemedi' }
    return gorseller.length === 0 ? { durum: 'bos' } : { durum: 'tamam', gorseller }
  } catch {
    return { durum: 'olculemedi' }
  }
}
