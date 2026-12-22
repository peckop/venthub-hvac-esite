import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { YAYINDA, listeOku, secim } from './sorgu'
import {
  EGRI_KADEME_KOLONLARI,
  KADEME_KOLONLARI,
  SES_KADEME_KOLONLARI,
  type KatalogEgriKademesi,
  type KatalogModelKademe,
  type KatalogSesKademesi,
} from './tipler'

/**
 * Bir serinin modellerinin P-Q eğrisi DOLU kademeleri TEK sorguda (URN-278, seri sayfası "Fan performansı"): model başına ayrı okuma yerine
 * `model_id in (…)`. Yalnız model, kademe_no, iki dilin etiketi ve `egri_pq`; eğrisi boş satır gelmez. Sıra `(model_id, kademe_no)`. Boş
 * kimlik listesi sorgu atmadan boş liste verir.
 */
export async function seriEgriKademeleri(supabase: SupabaseClient<Database>, modelIdleri: readonly string[]): Promise<KatalogEgriKademesi[]> {
  if (modelIdleri.length === 0) return []
  return listeOku(
    'katalog_model_kademe',
    supabase
      .from('katalog_model_kademe')
      .select(secim(EGRI_KADEME_KOLONLARI))
      .in('model_id', [...modelIdleri])
      .eq('durum', YAYINDA)
      .not('egri_pq', 'is', null)
      .order('model_id')
      .order('kademe_no'),
  )
}

/**
 * Bir serinin modellerinin Lp değeri DOLU kademeleri TEK sorguda (URN-260, seri sayfası ses tablosu): model başına ayrı okuma (61 modelli
 * seride 61 eşzamanlı sorgu) yerine `model_id in (…)`. Yalnız model, kademe_no, iki dilin etiketi ve `ses_lp_dba`; `ses_lp_dba` boş satır
 * gelmez (tabloya girmez). Sıra `(model_id, kademe_no)`. Boş kimlik listesi sorgu atmadan boş liste verir.
 */
export async function seriSesKademeleri(supabase: SupabaseClient<Database>, modelIdleri: readonly string[]): Promise<KatalogSesKademesi[]> {
  if (modelIdleri.length === 0) return []
  return listeOku(
    'katalog_model_kademe',
    supabase
      .from('katalog_model_kademe')
      .select(secim(SES_KADEME_KOLONLARI))
      .in('model_id', [...modelIdleri])
      .eq('durum', YAYINDA)
      .not('ses_lp_dba', 'is', null)
      .order('model_id')
      .order('kademe_no'),
  )
}

/**
 * Bir modelin yayındaki hız kademeleri (ses ve eğri verisi), `kademe_no` sırasıyla (modelde `(model_id, kademe_no)` tekildir,
 * sıra kararlıdır). Ürün sayfası okur; liste ve kart görünümünde ağır eğriler yoktur. Hiç kademesi olmayan model için boş
 * liste (hata değil: her modelin kademe verisi yoktur). Boş model kimliği sorgu atmadan boş liste verir.
 *
 * Çocuk okumadır: sonuç ebeveyn modelin kimliğine bağlıdır, yükleyici onu `etiket.kademe(…, modelId)` ile etiketler (`yukleyici.ts`).
 */
export async function modelKademeleri(supabase: SupabaseClient<Database>, modelId: string): Promise<KatalogModelKademe[]> {
  if (modelId === '') return []
  return listeOku(
    'katalog_model_kademe',
    supabase.from('katalog_model_kademe').select(secim(KADEME_KOLONLARI)).eq('model_id', modelId).eq('durum', YAYINDA).order('kademe_no'),
  )
}
