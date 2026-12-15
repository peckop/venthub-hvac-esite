import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { YAYINDA, listeOku, secim } from './sorgu'
import { AILE_UYGULAMA_KOLONLARI, UYGULAMA_ALANI_KOLONLARI, type KatalogUygulamaAlani } from './tipler'

/** Yayındaki tüm uygulama alanları; `sira`, sonra `kod` (kiracıda tekil) ile dizilir. */
export async function uygulamaAlanlari(supabase: SupabaseClient<Database>): Promise<KatalogUygulamaAlani[]> {
  return listeOku(
    'uygulama_alani',
    supabase.from('uygulama_alani').select(secim(UYGULAMA_ALANI_KOLONLARI)).eq('durum', YAYINDA).order('sira').order('kod'),
  )
}

/**
 * Bir serinin yayındaki uygulama alanları. İki adım: önce serinin yayındaki bağlantıları, sonra o alanların yayındaki
 * satırları (bağlantı yayında olsa da alan taslaksa gösterilmez). Bağlantı yoksa alan tablosuna sorgu atılmaz.
 */
export async function aileUygulamaAlanlari(supabase: SupabaseClient<Database>, aileId: string): Promise<KatalogUygulamaAlani[]> {
  const baglantilar = await listeOku(
    'katalog_aile_uygulama',
    supabase.from('katalog_aile_uygulama').select(secim(AILE_UYGULAMA_KOLONLARI)).eq('aile_id', aileId).eq('durum', YAYINDA),
  )
  if (baglantilar.length === 0) return []

  return listeOku(
    'uygulama_alani',
    supabase
      .from('uygulama_alani')
      .select(secim(UYGULAMA_ALANI_KOLONLARI))
      .in('id', baglantilar.map((baglanti) => baglanti.alan_id))
      .eq('durum', YAYINDA)
      .order('sira')
      .order('kod'),
  )
}
