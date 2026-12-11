import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { modelAdresiniAyir } from '@/lib/katalog/model-adresi'
import { YAYINDA, listeSonucu, secim, slugKolonu, tekilSonucu } from './sorgu'
import {
  MODEL_GORSEL_KOLONLARI,
  MODEL_KOLONLARI,
  MODEL_OZET_KOLONLARI,
  type KatalogModel,
  type KatalogModelGorsel,
  type KatalogModelOzet,
} from './tipler'

/**
 * Bir serinin yayındaki modelleri (liste ve kart görünümü), SKU sırasıyla (modelde `sira` kolonu yoktur; SKU kiracıda
 * tekildir, sıra kararlıdır). Ağır eğriler (hız profili, ısı eğrisi) listede yoktur; ürün sayfası `modelGetir` ile alır.
 * Ailesi olmayan ya da hiç yayında modeli bulunmayan seri için boş liste.
 */
export async function aileModelleri(supabase: SupabaseClient<Database>, aileId: string): Promise<KatalogModelOzet[]> {
  const yanit = await supabase
    .from('katalog_model')
    .select(secim(MODEL_OZET_KOLONLARI))
    .eq('aile_id', aileId)
    .eq('durum', YAYINDA)
    .order('sku')
  return listeSonucu('katalog_model', yanit)
}

/** SKU (kanonik, büyük harf) ile model; ürün sayfası alanlarının tamamı. Boş SKU sorgu atmaz. */
export async function modelGetir(supabase: SupabaseClient<Database>, sku: string): Promise<KatalogModel | null> {
  if (sku === '') return null
  const yanit = await supabase
    .from('katalog_model')
    .select(secim(MODEL_KOLONLARI))
    .eq('sku', sku)
    .eq('durum', YAYINDA)
    .maybeSingle()
  return tekilSonucu('katalog_model', yanit)
}

/**
 * Ürün adresinin son parçasından (`<slug>-p-<sku>`) modeli çözer. Slug tekil DEĞİLDİR (aynı slug iki SKU'da olabilir);
 * model SKU ile seçilir, slug ise o dildeki kanonik adresi doğrular: slug uymuyorsa `null` (yanlış adres sayfa üretmez).
 * Kanonik olmayan parça (büyük harf, ayırıcı yok vb.) sorgu atmadan `null` verir.
 */
export async function modelAdresiylaGetir(supabase: SupabaseClient<Database>, parca: string, dil: Dil): Promise<KatalogModel | null> {
  const ayrik = modelAdresiniAyir(parca)
  if (ayrik === null) return null
  const yanit = await supabase
    .from('katalog_model')
    .select(secim(MODEL_KOLONLARI))
    .eq('sku', ayrik.sku)
    .eq(slugKolonu(dil), ayrik.slug)
    .eq('durum', YAYINDA)
    .maybeSingle()
  return tekilSonucu('katalog_model', yanit)
}

/**
 * Modelin galerisi, `sira` sırasıyla. `foto_turu` korunur: `seri` fotoğrafı model fotoğrafı gibi sunulmaz
 * (M1 yorumu); ayrımı çizen taraf yapar.
 */
export async function modelGorselleri(supabase: SupabaseClient<Database>, modelId: string): Promise<KatalogModelGorsel[]> {
  const yanit = await supabase
    .from('katalog_model_gorsel')
    .select(secim(MODEL_GORSEL_KOLONLARI))
    .eq('model_id', modelId)
    .eq('durum', YAYINDA)
    .order('sira')
    .order('id')
  return listeSonucu('katalog_model_gorsel', yanit)
}
