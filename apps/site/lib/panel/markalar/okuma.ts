import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Markalar okuma katmanı (URN-375; şartname KI-2, prototip KatalogIcerik.dc.html 58 ve 72-73). Servis kalıbı: ilk parametre oturumlu
 * istemci (kural 2), yönetici anahtarı yok, yazma yok. Okuma yetkisi `katalog_marka_okuma_yonetici` ve katalog_aile yönetici politikalarındadır
 * (#3685); kiracı süzgeci politikadadır.
 *
 * Prototipte marka çipi: katalogda serisi (modeli) olan her marka bir çip; seçili = sitede görünür. Görünürlük kaynağı
 * `katalog_marka.durum`'dur (`yayinda` = görünür; taslak/arşiv = gizli). Ayrı bir "gizli kimlikler" kaydı bu dilimde yoktur (yazma dilimi ister).
 * Hata ayrıntısı (mesaj) log'a YAZILMAZ; çağırana yalnız `yetkisiz` (42501) ya da `olculemedi` gider: "kayıt yok" ile "okunamadı" ayrıdır.
 */

export interface MarkaSecenegi {
  id: string
  ad: string
  /** `durum === 'yayinda'`: çip seçili, marka sitede görünür. */
  gorunur: boolean
}

export type MarkaOkuma = { durum: 'tamam'; markalar: readonly MarkaSecenegi[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const yetkisizMi = (hata: unknown): boolean => nesneMi(hata) && hata.code === '42501'

/** Ayrıştırılamayan marka satırı bütün okumayı `olculemedi` yapar (yarım liste göstermeyiz). */
export function markalariCoz(markaHam: unknown, aileHam: unknown): readonly MarkaSecenegi[] | null {
  if (!Array.isArray(markaHam) || !Array.isArray(aileHam)) return null
  const serili = new Set<string>()
  for (const a of aileHam as unknown[]) {
    if (!nesneMi(a) || !metinMi(a.marka_id) || a.marka_id === '') return null
    serili.add(a.marka_id)
  }
  const sonuc: MarkaSecenegi[] = []
  for (const m of markaHam as unknown[]) {
    if (!nesneMi(m) || !metinMi(m.id) || m.id === '' || !metinMi(m.ad) || m.ad === '' || !metinMi(m.durum)) return null
    if (!serili.has(m.id)) continue
    sonuc.push({ id: m.id, ad: m.ad, gorunur: m.durum === 'yayinda' })
  }
  return sonuc
}

export async function markalariOku(supabase: SupabaseClient<Database>): Promise<MarkaOkuma> {
  try {
    const [marka, aile] = await Promise.all([
      supabase.from('katalog_marka').select('id, ad, durum').order('sira', { ascending: true }).order('ad', { ascending: true }),
      supabase.from('katalog_aile').select('marka_id'),
    ])
    if (yetkisizMi(marka.error) || yetkisizMi(aile.error)) return { durum: 'yetkisiz' }
    if (marka.error || aile.error) return { durum: 'olculemedi' }
    const markalar = markalariCoz(marka.data, aile.data)
    return markalar === null ? { durum: 'olculemedi' } : { durum: 'tamam', markalar }
  } catch {
    return { durum: 'olculemedi' }
  }
}
