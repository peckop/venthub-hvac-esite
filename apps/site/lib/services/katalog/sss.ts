import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { YAYINDA, listeSonucu, secim } from './sorgu'
import { SSS_KOLONLARI, type KatalogKategoriSss } from './tipler'

/**
 * Bir kategorinin yayındaki soru-cevapları, `sira` sırasıyla (`(kategori, sira)` tekildir, M2; `id` yalnız ikinci anahtardır).
 * Yayındaki satırda iki dil de doludur (M1 CHECK), ama servis eksik dili Türkçeyle DOLDURMAZ: hangi dilin çizileceği ve eksik metnin
 * ne olacağı çizen tarafın kararıdır. Hiç SSS'i olmayan kategori için boş liste (hata değil); boş kategori kimliği sorgu atmaz.
 *
 * Çocuk okumadır: sonuç ebeveyn kategorinin kimliğine bağlıdır, yükleyici onu `etiket.sss(…, kategoriId)` ile etiketler (`yukleyici.ts`).
 */
export async function kategoriSss(supabase: SupabaseClient<Database>, kategoriId: string): Promise<KatalogKategoriSss[]> {
  if (kategoriId === '') return []
  const yanit = await supabase
    .from('katalog_kategori_sss')
    .select(secim(SSS_KOLONLARI))
    .eq('kategori_id', kategoriId)
    .eq('durum', YAYINDA)
    .order('sira')
    .order('id')
  return listeSonucu('katalog_kategori_sss', yanit)
}
