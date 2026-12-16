import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { YAYINDA, listeOku, secim, slugKolonu, tekilOku } from './sorgu'
import { AILE_KOLONLARI, type KatalogAile } from './tipler'

/**
 * Adres parçasından (slug, dile göre) seriyi (vitrin birimi, `katalog_aile`) bulur. Kategori, marka ve üst aile
 * ilişkileri kimlik olarak gelir; çağıran ilgili servisle çözer. Boş slug sorgu atmaz.
 */
export async function aileGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogAile | null> {
  if (slug === '') return null
  return tekilOku(
    'katalog_aile',
    supabase.from('katalog_aile').select(secim(AILE_KOLONLARI)).eq(slugKolonu(dil), slug).eq('durum', YAYINDA).maybeSingle(),
  )
}

/**
 * Bir kategorinin yayındaki serileri (URN-189 D1): `katalog_aile.kategori_id`, yani serinin BİRİNCİL yerleşimi. İkinci
 * yerleşimler (kategori bağlantıları) burada yoktur. `sira`, sonra `kod` (kiracıda tekil) ile dizilir. Süzgeç yalnız serinin
 * durumuna bakar; kategorinin kendisinin yayında olduğunu çağıran `kategoriGetir` ile bilir. Bağlı seri yoksa boş liste; boş
 * kimlik sorgu atmaz.
 */
export async function kategoriSerileri(supabase: SupabaseClient<Database>, kategoriId: string): Promise<KatalogAile[]> {
  if (kategoriId === '') return []
  return listeOku(
    'katalog_aile',
    supabase.from('katalog_aile').select(secim(AILE_KOLONLARI)).eq('kategori_id', kategoriId).eq('durum', YAYINDA).order('sira').order('kod'),
  )
}
