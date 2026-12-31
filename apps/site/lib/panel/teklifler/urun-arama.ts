import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Teklifler › Yeni teklif: ürün arama (STS-169; prototip TB-7 hızlı ürün ekleme). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok.
 * Okuma RLS altındadır; kiracı ayrıca açıkça süzülür (kural 12). Seçilen sütunlar AÇIKTIR (`*` yok): alış fiyatı ve maliyet sütunları bu yoldan istemciye ASLA çıkmaz
 * (satış rolü teklifte yalnız satış fiyatını görür). Silinmiş ve arşivli ürün gelmez (işlev de aynısını reddeder). Hata metni ya da SQL istemciye gitmez, yalnız kod.
 */
export const URUN_ARAMA_SINIRI = 12
const EN_AZ = 2
const EN_COK = 60

export interface UrunOnerisi {
  readonly id: string
  readonly ad: string
  readonly kod: string
  readonly marka: string
  readonly fiyat: number | null
  readonly kdv: number
  readonly stok: number | null
}

export type UrunAramaSonucu = { readonly ok: true; readonly urunler: readonly UrunOnerisi[] } | { readonly ok: false; readonly kod: 'yetkisiz' | 'okunamadi' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Arama yazısını PostgREST süzgeç dilinden arındırır: ayraç ve joker karakterleri atılır, boşluklar tek boşluk olur. */
export function aramaYazisi(ham: unknown): string | null {
  if (typeof ham !== 'string') return null
  const t = ham.replace(/[%_*,()\\"'`]/g, ' ').replace(/\s+/g, ' ').trim()
  return t.length < EN_AZ || t.length > EN_COK ? null : t
}

const sayiMi = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export async function urunAra(supabase: SupabaseClient<Database>, kiraciId: string | null, ham: unknown): Promise<UrunAramaSonucu> {
  const q = aramaYazisi(ham)
  if (kiraciId === null || !UUID.test(kiraciId)) return { ok: false, kod: 'yetkisiz' }
  if (q === null) return { ok: true, urunler: [] }
  try {
    const { data, error } = await supabase
      .from('products')
      .select('id, name, sku, brand, price, tax_rate, stock_qty')
      .eq('tenant_id', kiraciId)
      .is('deleted_at', null)
      .neq('status', 'archived')
      .or(`name.ilike.%${q}%,sku.ilike.%${q}%,brand.ilike.%${q}%`)
      .order('name', { ascending: true })
      .limit(URUN_ARAMA_SINIRI)
    if (error) return { ok: false, kod: error.code === '42501' ? 'yetkisiz' : 'okunamadi' }
    const urunler: UrunOnerisi[] = []
    for (const s of data ?? []) {
      if (typeof s.id !== 'string' || !UUID.test(s.id) || typeof s.name !== 'string') continue
      urunler.push({ id: s.id, ad: s.name, kod: typeof s.sku === 'string' ? s.sku : '', marka: typeof s.brand === 'string' ? s.brand : '', fiyat: sayiMi(s.price) && s.price > 0 ? s.price : null, kdv: sayiMi(s.tax_rate) ? s.tax_rate : 20, stok: sayiMi(s.stock_qty) ? s.stock_qty : null })
    }
    return { ok: true, urunler }
  } catch {
    return { ok: false, kod: 'okunamadi' }
  }
}
