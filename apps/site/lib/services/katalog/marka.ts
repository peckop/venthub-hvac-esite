import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { YAYINDA, listeSonucu, secim, tekilSonucu } from './sorgu'
import { MARKA_KOLONLARI, type KatalogMarka } from './tipler'

/** Yayındaki markalar; `sira`, sonra `kod` (kiracıda tekil) ile dizilir. */
export async function markaListesi(supabase: SupabaseClient<Database>): Promise<KatalogMarka[]> {
  const yanit = await supabase
    .from('katalog_marka')
    .select(secim(MARKA_KOLONLARI))
    .eq('durum', YAYINDA)
    .order('sira')
    .order('kod')
  return listeSonucu('katalog_marka', yanit)
}

/** Marka adres parçasından (slug; markada dil ayrımı yok) markayı bulur. Boş slug sorgu atmaz. */
export async function markaGetir(supabase: SupabaseClient<Database>, slug: string): Promise<KatalogMarka | null> {
  if (slug === '') return null
  const yanit = await supabase
    .from('katalog_marka')
    .select(secim(MARKA_KOLONLARI))
    .eq('slug', slug)
    .eq('durum', YAYINDA)
    .maybeSingle()
  return tekilSonucu('katalog_marka', yanit)
}
