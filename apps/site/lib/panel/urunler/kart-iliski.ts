import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { ILISKI_TURLERI, iliskiTuruMu, type IliskiTuru } from '@/lib/panel/urun-iliskileri/tipler'

/**
 * Ürün kartı › İlişkiler okuması (URN-404; UK-15, UK-23 (4), EV-8). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı ve yazma yok;
 * her iki sorguda `.eq('tenant_id', kiraciId)` açık süzgeçtir. Tek ürünün GİDEN ilişkileri (`kaynak_model_id` = bu ürün) ve karşı uçların ad/kodu okunur;
 * bütün kiracının ilişki tablosunu tarayan `urun-iliskileri/okuma.ts` kart için ağır olduğundan kullanılmaz. Ayrıştırılamayan HERHANGİ bir satır bütün okumayı
 * `olculemedi` yapar (yarım liste yok); karşı ucu bulunamayan kayıt listelenmez (IM-2). Hata ayrıntısı hiçbir yere yazılmaz.
 */

/** Bir üründen çıkan ilişki üst sınırı: sınıra varılırsa liste kesilmiş olabilir, okuma `olculemedi` olur (sessiz kesme yok). */
export const KART_ILISKI_SINIRI = 100

export interface KartIliskisi {
  kod: string
  adTr: string | null
  adEn: string | null
  tur: IliskiTuru
  sira: number
}

export type KartIliskiOkuma = { durum: 'tamam'; satirlar: readonly KartIliskisi[] } | { durum: 'bos' } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const metinVeyaNull = (x: unknown): string | null => (metinMi(x) && x.trim() !== '' ? x : null)

const turSirasi = (t: IliskiTuru): number => ILISKI_TURLERI.indexOf(t)

/** Ham ilişki ve model satırları → kart satırları (saf). Bozuk satır → `null`. Sıra: tür sırası, `sira`, kod. */
export function kartIliskileriniCoz(iliskiHam: unknown, modelHam: unknown): readonly KartIliskisi[] | null {
  if (!Array.isArray(iliskiHam) || !Array.isArray(modelHam)) return null
  const modeller = new Map<string, { kod: string; adTr: string | null; adEn: string | null }>()
  for (const m of modelHam as unknown[]) {
    if (!nesneMi(m) || !metinMi(m.id) || m.id === '' || !metinMi(m.sku) || m.sku === '') return null
    if (m.ad_tr !== null && m.ad_tr !== undefined && !metinMi(m.ad_tr)) return null
    modeller.set(m.id, { kod: m.sku, adTr: metinVeyaNull(m.ad_tr), adEn: metinVeyaNull(m.ad_en) })
  }
  const sonuc: KartIliskisi[] = []
  for (const k of iliskiHam as unknown[]) {
    if (!nesneMi(k) || !metinMi(k.hedef_model_id) || k.hedef_model_id === '' || !iliskiTuruMu(k.tur)) return null
    if (typeof k.sira !== 'number' || !Number.isFinite(k.sira)) return null
    const hedef = modeller.get(k.hedef_model_id)
    if (hedef === undefined) continue
    sonuc.push({ ...hedef, tur: k.tur, sira: k.sira })
  }
  return sonuc.sort((a, b) => turSirasi(a.tur) - turSirasi(b.tur) || a.sira - b.sira || a.kod.localeCompare(b.kod, 'en'))
}

/**
 * `modelId` ürünün giden ilişkileri. `kiraciId` null ise (belirteçte kiracı yok) hiçbir sorgu atılmaz, `yetkisiz` döner. 42501 → `yetkisiz`;
 * başka hata ve çözülemeyen şekil → `olculemedi`. İlişki yoksa `bos` (model sorgusu atılmaz). Kayıtlar var ama hiçbirinin karşı ucu çözülemezse
 * "kayıt yok" denmez, `olculemedi` sayılır (IM-2 ile aynı kural).
 */
export async function kartIliskileriniOku(supabase: SupabaseClient<Database>, kiraciId: string | null, modelId: string): Promise<KartIliskiOkuma> {
  if (kiraciId === null) return { durum: 'yetkisiz' }
  try {
    const iliski = await supabase
      .from('katalog_model_iliski')
      .select('hedef_model_id, tur, sira')
      .eq('tenant_id', kiraciId)
      .eq('kaynak_model_id', modelId)
      .order('sira', { ascending: true })
      .order('hedef_model_id', { ascending: true })
      .limit(KART_ILISKI_SINIRI)
    if (iliski.error) return iliski.error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    if (!Array.isArray(iliski.data)) return { durum: 'olculemedi' }
    if (iliski.data.length === 0) return { durum: 'bos' }
    if (iliski.data.length >= KART_ILISKI_SINIRI) return { durum: 'olculemedi' }
    const hedefler = [...new Set((iliski.data as unknown[]).map((k) => (nesneMi(k) ? k.hedef_model_id : null)).filter(metinMi))]
    const model = await supabase.from('katalog_model').select('id, sku, ad_tr, ad_en').eq('tenant_id', kiraciId).in('id', hedefler)
    if (model.error) return model.error.code === '42501' ? { durum: 'yetkisiz' } : { durum: 'olculemedi' }
    const satirlar = kartIliskileriniCoz(iliski.data, model.data)
    if (satirlar === null || satirlar.length === 0) return { durum: 'olculemedi' }
    return { durum: 'tamam', satirlar }
  } catch {
    return { durum: 'olculemedi' }
  }
}
