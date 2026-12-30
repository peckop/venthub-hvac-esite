import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { magazaAyariniOku } from '@/lib/panel/ayar/magaza-okuma'

import type { MarkaOkuma, MarkaSecenegi, SeriBagi, SeriBagOkuma, TurOkuma, TurSecenegi, YeniSeriSecenekleri } from './yeni-seri-tipleri'

/**
 * Panel › Ürün kartı › "+ Yeni seri" bloğunun Tür ve Marka listeleri (URN-409). Servis kalıbı (kural 2): ilk parametre oturumlu istemci, yönetici
 * anahtarı yok, YALNIZ GET. Kiracı kimliği doğrulanmış belirteçten gelir (`kiraciKimligiOku`) ve her sorguda `tenant_id` ile süzülür; yoksa hiçbir
 * sorgu atılmaz. Hata ayrıntısı çağırana gitmez: yalnız `olculemedi` ("okunamadı" ≠ "boş liste"; yarım liste sunulmaz).
 *
 * Tür = canlıda YAYINDA olan YAPRAK kategori (`katalog_kategori_okuma_yayinda` politikası yalnız yayındakini gösterir; `katalog_seri_ekle` yaprak
 * olmayan kategoriyi 23514 ile reddeder). Yaprak = başka bir kategorinin `ust_id`'si olmayan. Marka: `katalog_marka` (yönetici okuma politikası).
 * Okuma 500'lük `.range` sayfalarıyla yapılır (PostgREST 1000'de sessiz keser); tavan (10 sayfa) dolarsa `olculemedi`.
 */

export const YENI_SERI_SAYFA_BOYU = 500
export const YENI_SERI_SAYFA_TAVANI = 10

const OLCULEMEDI = { durum: 'olculemedi' } as const

const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const doluMetin = (x: unknown): x is string => typeof x === 'string' && x !== ''

/** Tüm sayfaları sırayla okur; hata, dizi olmayan yanıt ya da tavan aşımı `null` verir. */
async function tumSatirlar(sayfaOku: (bas: number, son: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<unknown[] | null> {
  const toplam: unknown[] = []
  for (let s = 0; s < YENI_SERI_SAYFA_TAVANI; s += 1) {
    const bas = s * YENI_SERI_SAYFA_BOYU
    const { data, error } = await sayfaOku(bas, bas + YENI_SERI_SAYFA_BOYU - 1)
    if (error || !Array.isArray(data)) return null
    const dizi: unknown[] = data
    toplam.push(...dizi)
    if (dizi.length < YENI_SERI_SAYFA_BOYU) return toplam
  }
  return null
}

export async function turleriOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<TurOkuma> {
  if (kiraciId === null) return OLCULEMEDI
  try {
    const ham = await tumSatirlar((bas, son) =>
      supabase.from('katalog_kategori').select('id, kod, ad_tr, ad_en, ust_id').eq('tenant_id', kiraciId).eq('durum', 'yayinda').order('ad_tr', { ascending: true }).order('id', { ascending: true }).range(bas, son),
    )
    if (ham === null) return OLCULEMEDI
    const ustler = new Set<string>()
    const satirlar: Array<{ id: string; kod: string; adTr: string; adEn: string | null; ustId: string | null }> = []
    for (const h of ham) {
      if (!nesneMi(h) || !doluMetin(h.id) || !doluMetin(h.kod) || !doluMetin(h.ad_tr)) return OLCULEMEDI
      const ustId = doluMetin(h.ust_id) ? h.ust_id : null
      if (ustId !== null) ustler.add(ustId)
      satirlar.push({ id: h.id, kod: h.kod, adTr: h.ad_tr, adEn: doluMetin(h.ad_en) ? h.ad_en : null, ustId })
    }
    const turler: TurSecenegi[] = satirlar.filter((s) => !ustler.has(s.id)).map((s) => ({ deger: s.id, kod: s.kod, ad: s.adTr, adEn: s.adEn }))
    return { durum: 'tamam', turler }
  } catch {
    return OLCULEMEDI
  }
}

export async function markalariOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<MarkaOkuma> {
  if (kiraciId === null) return OLCULEMEDI
  try {
    const ham = await tumSatirlar((bas, son) => supabase.from('katalog_marka').select('id, ad').eq('tenant_id', kiraciId).order('ad', { ascending: true }).order('id', { ascending: true }).range(bas, son))
    if (ham === null) return OLCULEMEDI
    const markalar: MarkaSecenegi[] = []
    for (const h of ham) {
      if (!nesneMi(h) || !doluMetin(h.id) || !doluMetin(h.ad)) return OLCULEMEDI
      markalar.push({ deger: h.id, ad: h.ad })
    }
    return { durum: 'tamam', markalar }
  } catch {
    return OLCULEMEDI
  }
}

/** İki okuma birbirini düşürmez: biri okunamazsa öteki yine gelir. */
export async function yeniSeriSecenekleriniOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<YeniSeriSecenekleri> {
  const [turler, markalar, markaZorunlu] = await Promise.all([turleriOku(supabase, kiraciId), markalariOku(supabase, kiraciId), markaZorunluOku(supabase, kiraciId)])
  return { turler, markalar, markaZorunlu }
}

/** OPS-988: firma ayarı `seri_marka_zorunlu`. Kayıt yok, okunamadı, yetkisiz ya da mantıksal değil → ZORUNLU (`true`); yalnız açık `false` zorunluluğu kaldırır. */
export async function markaZorunluOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<boolean> {
  const okuma = await magazaAyariniOku(supabase, kiraciId)
  return okuma.durum === 'tamam' ? (okuma.ayar.seriMarkaZorunlu ?? true) : true
}

/**
 * Seri → (tür, marka) bağı (URN-430): kayıtlı ürünün Seri seçicisinde seçilen serinin türünü ve markasını kayıttan ÖNCE göstermek için. Kimlikler `katalog_aile.kategori_id` ve
 * `marka_id`'dir; adları `turleriOku` ve `markalariOku` listelerinden çözülür (bu okuma ad taşımaz). Okunamazsa `olculemedi` (özet "okunamadı" yazar, tahmin edilmez).
 */
export async function seriBaglariniOku(supabase: SupabaseClient<Database>, kiraciId: string | null): Promise<SeriBagOkuma> {
  if (kiraciId === null) return OLCULEMEDI
  try {
    const ham = await tumSatirlar((bas, son) =>
      supabase.from('katalog_aile').select('id, marka_id, kategori_id').eq('tenant_id', kiraciId).order('id', { ascending: true }).range(bas, son),
    )
    if (ham === null) return OLCULEMEDI
    const baglar: Record<string, SeriBagi> = {}
    for (const h of ham) {
      if (!nesneMi(h) || !doluMetin(h.id)) return OLCULEMEDI
      baglar[h.id] = { kategoriId: doluMetin(h.kategori_id) ? h.kategori_id : null, markaId: doluMetin(h.marka_id) ? h.marka_id : null }
    }
    return { durum: 'tamam', baglar }
  } catch {
    return OLCULEMEDI
  }
}
