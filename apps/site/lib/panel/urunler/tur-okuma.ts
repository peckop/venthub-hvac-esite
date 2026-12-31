import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { sinyalle } from '@/lib/panel/liste/sinyal'

/**
 * Ürünler model listesinin Tür sütunu (URN-392; prototip: gerçek tür adı). Model listesinin RPC yanıtında tür alanı bugün YOKTUR (ALT-442 A2); bu okuma sayfadaki
 * serilerin türünü seri kaydından çözer, tıpkı Seri seviyesi gibi (`katalog_aile.kategori_id` → `katalog_kategori`): iki küçük GET, yalnız SAYFADAKİ seri kimlikleri
 * (en çok sayfa boyu kadar), ikisi de `tenant_id` süzgeçli. Yeni veritabanı işlevi ve tüm model okuması yoktur. Servis kalıbı: ilk parametre oturumlu istemci (kural 2).
 * `katalog_kategori` için yönetici okuma politikası yoktur: yayında olmayan kategori görünmez, o seride tür `null` ("—") kalır; hata sayılmaz.
 * Hata ya da bozuk şekil: `olculemedi` (ekran Tür hücresinde "Henüz açık değil" yazar, uydurma ad yazılmaz). Hata ayrıntısı sızmaz.
 */

export interface TurAdi {
  tr: string
  en: string | null
}

/** `kodlar`: seri kimliği → seri kodu (`katalog_aile.kod`); satır adındaki marka ön eki kuralı aile koduna bağlıdır (URN-245, `modelListeAdlari`). */
export type TurOkuma = { durum: 'tamam'; adlar: Readonly<Record<string, TurAdi>>; kodlar: Readonly<Record<string, string>> } | { durum: 'olculemedi' }

const OLCULEMEDI: TurOkuma = { durum: 'olculemedi' }
const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const metinMi = (x: unknown): x is string => typeof x === 'string'
const dolu = (x: unknown): x is string => metinMi(x) && x !== ''
const benzersiz = (dizi: readonly string[]): string[] => [...new Set(dizi)]

/** Seri kimliği → tür adı. Sözlükte olmayan seri: türü yok (ya da kategorisi görünmüyor). */
export async function turAdlariOku(supabase: SupabaseClient<Database>, kiraciId: string | null, seriKimlikleri: ReadonlyArray<string | null>, sinyal?: AbortSignal): Promise<TurOkuma> {
  if (kiraciId === null) return OLCULEMEDI
  const seriler = benzersiz(seriKimlikleri.filter(dolu))
  if (seriler.length === 0) return { durum: 'tamam', adlar: {}, kodlar: {} }
  try {
    const aile = await sinyalle(supabase.from('katalog_aile').select('id, kategori_id, kod').eq('tenant_id', kiraciId).in('id', seriler), sinyal)
    if (aile.error !== null || !Array.isArray(aile.data)) return OLCULEMEDI
    const kategoriOf = new Map<string, string>()
    const kodlar: Record<string, string> = {}
    const aileSatirlari: unknown[] = aile.data
    for (const k of aileSatirlari) {
      if (!nesneMi(k) || !dolu(k.id)) return OLCULEMEDI
      if (dolu(k.kategori_id)) kategoriOf.set(k.id, k.kategori_id)
      if (dolu(k.kod)) kodlar[k.id] = k.kod
    }
    const kategoriler = benzersiz([...kategoriOf.values()])
    if (kategoriler.length === 0) return { durum: 'tamam', adlar: {}, kodlar }
    const kategori = await sinyalle(supabase.from('katalog_kategori').select('id, ad_tr, ad_en').eq('tenant_id', kiraciId).in('id', kategoriler), sinyal)
    if (kategori.error !== null || !Array.isArray(kategori.data)) return OLCULEMEDI
    const adOf = new Map<string, TurAdi>()
    const kategoriSatirlari: unknown[] = kategori.data
    for (const k of kategoriSatirlari) {
      if (!nesneMi(k) || !dolu(k.id) || !dolu(k.ad_tr)) continue
      adOf.set(k.id, { tr: k.ad_tr, en: dolu(k.ad_en) ? k.ad_en : null })
    }
    const adlar: Record<string, TurAdi> = {}
    for (const [seriId, kategoriId] of kategoriOf) {
      const ad = adOf.get(kategoriId)
      if (ad !== undefined) adlar[seriId] = ad
    }
    return { durum: 'tamam', adlar, kodlar }
  } catch {
    return OLCULEMEDI
  }
}
