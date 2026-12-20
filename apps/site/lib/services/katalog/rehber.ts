import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { YAYINDA, listeOku, secim } from './sorgu'
import { REHBER_AILE_KOLONLARI, REHBER_KOLONLARI, type KatalogRehber, type KatalogRehberAile } from './tipler'

/**
 * Bilgi Merkezi yazı kartı okumaları (URN-212 D4): yayındaki rehber yazıları (`icerik_yazi`, `tur = 'rehber'`) ve yazı ↔ seri bağları
 * (`icerik_yazi_aile`, kart fotoğrafı için). Yalnız yayındaki satırı ve yalnız izinli kolonları okur; gövde, SSS ve iç kolon `kaynak` okunmaz.
 * Sayfalama ve hata kuralı `mahal.ts` ile aynıdır (PostgREST 1000'de sessizce keser; yarım liste dönmez).
 */
const SAYFA_BOYUTU = 500

/** Yayındaki rehber yazılarının kart alanları, `kod` sırasıyla. */
export async function rehberler(supabase: SupabaseClient<Database>): Promise<KatalogRehber[]> {
  const hepsi: KatalogRehber[] = []
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'icerik_yazi',
      supabase
        .from('icerik_yazi')
        .select(secim(REHBER_KOLONLARI))
        .eq('durum', YAYINDA)
        .eq('tur', 'rehber')
        .order('kod')
        .order('id')
        .range(bas, bas + SAYFA_BOYUTU - 1),
    )
    hepsi.push(...sayfa)
    if (sayfa.length < SAYFA_BOYUTU) return hepsi
  }
}

/** Yayındaki yazı ↔ seri bağları, yazı, sıra ve kimlik sırasıyla. */
export async function rehberAileBaglari(supabase: SupabaseClient<Database>): Promise<KatalogRehberAile[]> {
  const hepsi: KatalogRehberAile[] = []
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'icerik_yazi_aile',
      supabase
        .from('icerik_yazi_aile')
        .select(secim(REHBER_AILE_KOLONLARI))
        .eq('durum', YAYINDA)
        .order('yazi_id')
        .order('sira')
        .order('id')
        .range(bas, bas + SAYFA_BOYUTU - 1),
    )
    hepsi.push(...sayfa)
    if (sayfa.length < SAYFA_BOYUTU) return hepsi
  }
}
