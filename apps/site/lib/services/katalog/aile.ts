import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { YAYINDA, secim, slugKolonu, tekilSonucu } from './sorgu'
import { AILE_KOLONLARI, type KatalogAile } from './tipler'

/**
 * Adres parçasından (slug, dile göre) seriyi (vitrin birimi, `katalog_aile`) bulur. Kategori, marka ve üst aile
 * ilişkileri kimlik olarak gelir; çağıran ilgili servisle çözer. Boş slug sorgu atmaz.
 */
export async function aileGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogAile | null> {
  if (slug === '') return null
  const yanit = await supabase
    .from('katalog_aile')
    .select(secim(AILE_KOLONLARI))
    .eq(slugKolonu(dil), slug)
    .eq('durum', YAYINDA)
    .maybeSingle()
  return tekilSonucu('katalog_aile', yanit)
}
