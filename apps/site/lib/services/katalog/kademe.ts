import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { YAYINDA, listeSonucu, secim } from './sorgu'
import { KADEME_KOLONLARI, type KatalogModelKademe } from './tipler'

/**
 * Bir modelin yayındaki hız kademeleri (ses ve eğri verisi), `kademe_no` sırasıyla (modelde `(model_id, kademe_no)` tekildir,
 * sıra kararlıdır). Ürün sayfası okur; liste ve kart görünümünde ağır eğriler yoktur. Hiç kademesi olmayan model için boş
 * liste (hata değil: her modelin kademe verisi yoktur). Boş model kimliği sorgu atmadan boş liste verir.
 *
 * Çocuk okumadır: sonuç ebeveyn modelin kimliğine bağlıdır, yükleyici onu `etiket.kademe(…, modelId)` ile etiketler (`yukleyici.ts`).
 */
export async function modelKademeleri(supabase: SupabaseClient<Database>, modelId: string): Promise<KatalogModelKademe[]> {
  if (modelId === '') return []
  const yanit = await supabase
    .from('katalog_model_kademe')
    .select(secim(KADEME_KOLONLARI))
    .eq('model_id', modelId)
    .eq('durum', YAYINDA)
    .order('kademe_no')
  return listeSonucu('katalog_model_kademe', yanit)
}
