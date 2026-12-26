import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Ürün kartı komşu gezinmesi (URN-404; UK-18). Prototip "listenin sırasına göre, yoksa tüm katalog sırası" der; liste sırası bu sitede kartta bilinmez
 * (liste durumu adreste ve oturumda tutulmaz), bu yüzden SKU sırasındaki önceki ve sonraki ürün okunur (liste varsayılan sıralaması da SKU'dur).
 * Servis kalıbı: ilk parametre oturumlu istemci (kural 2); iki sorgu da `.eq('tenant_id', kiraciId)` süzgeçlidir; yazma yok.
 * Okunamayan komşu çizimi bozmaz: iki yön de bağımsızdır, okunamayan yön `okunamadi` listesine girer ("ürün yok" ile karışmaz; çizim o yönü hiç çizmez) ve ayrıntı yazılmaz.
 */

export interface KomsuUrun {
  sku: string
  ad: string
}

export type KomsuYonu = 'onceki' | 'sonraki'

export interface KartKomsulari {
  /** `null` = o yönde ürün YOK (okuma başarılı, kayıt bulunmadı). Okunamayan yön burada da `null`dur: ayrım `okunamadi` ile yapılır. */
  onceki: KomsuUrun | null
  sonraki: KomsuUrun | null
  /** Okuması başarısız (ağ, yetki, bozuk satır) yönler: "ürün yok" DENMEZ, o yön hiç çizilmez. Verilmezse hiçbiri okunamamış sayılmaz. */
  okunamadi?: readonly KomsuYonu[]
}

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

type YonSonucu = { durum: 'var'; komsu: KomsuUrun } | { durum: 'yok' } | { durum: 'olculemedi' }

/** Bir yönün ham yanıtı: boş dizi = ürün yok; ilk satır çözülemezse okunamadı (sessizce "yok" sayılmaz). */
function komsuCoz(ham: unknown, dil: 'tr' | 'en'): YonSonucu {
  if (!Array.isArray(ham)) return { durum: 'olculemedi' }
  if (ham.length === 0) return { durum: 'yok' }
  const k: unknown = ham[0]
  if (!nesneMi(k) || typeof k.sku !== 'string' || k.sku === '') return { durum: 'olculemedi' }
  const tr = typeof k.ad_tr === 'string' && k.ad_tr.trim() !== '' ? k.ad_tr : null
  const en = typeof k.ad_en === 'string' && k.ad_en.trim() !== '' ? k.ad_en : null
  return { durum: 'var', komsu: { sku: k.sku, ad: (dil === 'en' ? (en ?? tr) : tr) ?? k.sku } }
}

const yonuKur = (yanit: { error: unknown; data: unknown }, dil: 'tr' | 'en'): YonSonucu => (yanit.error ? { durum: 'olculemedi' } : komsuCoz(yanit.data, dil))

export async function komsulariOku(supabase: SupabaseClient<Database>, kiraciId: string | null, sku: string, dil: 'tr' | 'en'): Promise<KartKomsulari> {
  const okunamadi: KartKomsulari = { onceki: null, sonraki: null, okunamadi: ['onceki', 'sonraki'] }
  if (kiraciId === null) return okunamadi
  try {
    const [onceki, sonraki] = await Promise.all([
      supabase.from('katalog_model').select('sku, ad_tr, ad_en').eq('tenant_id', kiraciId).lt('sku', sku).order('sku', { ascending: false }).limit(1),
      supabase.from('katalog_model').select('sku, ad_tr, ad_en').eq('tenant_id', kiraciId).gt('sku', sku).order('sku', { ascending: true }).limit(1),
    ])
    const o = yonuKur(onceki, dil)
    const s = yonuKur(sonraki, dil)
    return {
      onceki: o.durum === 'var' ? o.komsu : null,
      sonraki: s.durum === 'var' ? s.komsu : null,
      okunamadi: [...(o.durum === 'olculemedi' ? (['onceki'] as const) : []), ...(s.durum === 'olculemedi' ? (['sonraki'] as const) : [])],
    }
  } catch {
    return okunamadi
  }
}
