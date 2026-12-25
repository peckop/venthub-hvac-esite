import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Ürün kartı komşu gezinmesi (URN-404; UK-18). Prototip "listenin sırasına göre, yoksa tüm katalog sırası" der; liste sırası bu sitede kartta bilinmez
 * (liste durumu adreste ve oturumda tutulmaz), bu yüzden SKU sırasındaki önceki ve sonraki ürün okunur (liste varsayılan sıralaması da SKU'dur).
 * Servis kalıbı: ilk parametre oturumlu istemci (kural 2); iki sorgu da `.eq('tenant_id', kiraciId)` süzgeçlidir; yazma yok.
 * Okunamayan komşu çizimi bozmaz: iki yön de bağımsızdır, hata `null` (komşu yok gibi) döner ve ayrıntı yazılmaz.
 */

export interface KomsuUrun {
  sku: string
  ad: string
}

export interface KartKomsulari {
  onceki: KomsuUrun | null
  sonraki: KomsuUrun | null
}

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

function komsuCoz(ham: unknown, dil: 'tr' | 'en'): KomsuUrun | null {
  if (!Array.isArray(ham) || ham.length === 0) return null
  const k: unknown = ham[0]
  if (!nesneMi(k) || typeof k.sku !== 'string' || k.sku === '') return null
  const tr = typeof k.ad_tr === 'string' && k.ad_tr.trim() !== '' ? k.ad_tr : null
  const en = typeof k.ad_en === 'string' && k.ad_en.trim() !== '' ? k.ad_en : null
  return { sku: k.sku, ad: (dil === 'en' ? (en ?? tr) : tr) ?? k.sku }
}

export async function komsulariOku(supabase: SupabaseClient<Database>, kiraciId: string | null, sku: string, dil: 'tr' | 'en'): Promise<KartKomsulari> {
  const yok: KartKomsulari = { onceki: null, sonraki: null }
  if (kiraciId === null) return yok
  try {
    const [onceki, sonraki] = await Promise.all([
      supabase.from('katalog_model').select('sku, ad_tr, ad_en').eq('tenant_id', kiraciId).lt('sku', sku).order('sku', { ascending: false }).limit(1),
      supabase.from('katalog_model').select('sku, ad_tr, ad_en').eq('tenant_id', kiraciId).gt('sku', sku).order('sku', { ascending: true }).limit(1),
    ])
    return { onceki: onceki.error ? null : komsuCoz(onceki.data, dil), sonraki: sonraki.error ? null : komsuCoz(sonraki.data, dil) }
  } catch {
    return yok
  }
}
