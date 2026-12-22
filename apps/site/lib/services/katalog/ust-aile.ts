import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { YAYINDA, listeOku, secim, slugKolonu, tekilOku } from './sorgu'
import { AILE_KOLONLARI, UST_AILE_KOLONLARI, type KatalogAile, type KatalogUstAile } from './tipler'

/**
 * Adres parçasından (slug, dile göre) üst aileyi (çok serili ürün hattı sayfası, `katalog_ust_aile`) bulur. Üst ailenin adı
 * TEK kolondur (`ad`, hat adı: Lineo, Punto; dile göre çevrilen ad yoktur); slug ise dile göre iki kolondur. Markası kimlik
 * olarak gelir; çağıran ilgili servisle çözer. Boş slug sorgu atmaz.
 */
export async function ustAileGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogUstAile | null> {
  if (slug === '') return null
  return tekilOku(
    'katalog_ust_aile',
    supabase.from('katalog_ust_aile').select(secim(UST_AILE_KOLONLARI)).eq(slugKolonu(dil), slug).eq('durum', YAYINDA).maybeSingle(),
  )
}

/**
 * Üst aileyi KİMLİKLE (`katalog_aile.ust_aile_id`) okur (URN-260: seri sayfasının kırıntısı ve "Bu ürün X serisinden" bölümü adı ve
 * adresi buradan alır; slug ile okuyan `ustAileGetir` seri sayfasında kimliği bilir, slug'ı bilmez). Tek satır, `ustAileGetir` ile
 * aynı kolonlar; yayında olmayan üst aile `null` döner (kimliği sayfaya sızmaz). Boş kimlik sorgu atmaz.
 */
export async function ustAileKimlikleGetir(supabase: SupabaseClient<Database>, ustAileId: string): Promise<KatalogUstAile | null> {
  if (ustAileId === '') return null
  return tekilOku(
    'katalog_ust_aile',
    supabase.from('katalog_ust_aile').select(secim(UST_AILE_KOLONLARI)).eq('id', ustAileId).eq('durum', YAYINDA).maybeSingle(),
  )
}

/**
 * Bir üst ailenin yayındaki serileri (`katalog_aile.ust_aile_id`); `sira`, sonra `kod` (kiracıda tekil) ile dizilir.
 * Süzgeç yalnız serinin durumuna bakar; üst ailenin kendisinin yayında olup olmadığını çağıran `ustAileGetir` ile bilir
 * (yayında olmayan üst ailenin kimliği vitrine hiç gelmez). Bağlı seri yoksa boş liste; boş kimlik sorgu atmaz.
 */
export async function ustAileSerileri(supabase: SupabaseClient<Database>, ustAileId: string): Promise<KatalogAile[]> {
  if (ustAileId === '') return []
  return listeOku(
    'katalog_aile',
    supabase.from('katalog_aile').select(secim(AILE_KOLONLARI)).eq('ust_aile_id', ustAileId).eq('durum', YAYINDA).order('sira').order('kod'),
  )
}
