import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { YAYINDA, listeOku, secim, tekilOku } from './sorgu'
import {
  REHBER_AILE_KOLONLARI,
  REHBER_KOLONLARI,
  YAZI_KOLONLARI,
  YAZI_OZET_KOLONLARI,
  type KatalogRehber,
  type KatalogRehberAile,
  type KatalogYazi,
  type KatalogYaziOzeti,
} from './tipler'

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

/**
 * Bilgi Merkezi liste, bağlantı çözücü ve site haritası için yayındaki rehber yazıları (URN-204): kart alanları + `okuma_dk` + `guncelleme_tarihi`,
 * `kod` sırasıyla, TEK toplu okuma (yazı başına sorgu yok). Gövde taşımaz.
 */
export async function yaziOzetleri(supabase: SupabaseClient<Database>): Promise<KatalogYaziOzeti[]> {
  const hepsi: KatalogYaziOzeti[] = []
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'icerik_yazi',
      supabase
        .from('icerik_yazi')
        .select(secim(YAZI_OZET_KOLONLARI))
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

/** Yayındaki tek rehber yazısı, gövdesiyle (kod ile); yoksa ya da taslaksa `null`. Boş kod sorgu atmaz. */
export async function yaziGetir(supabase: SupabaseClient<Database>, kod: string): Promise<KatalogYazi | null> {
  if (kod === '') return null
  return tekilOku(
    'icerik_yazi',
    supabase.from('icerik_yazi').select(secim(YAZI_KOLONLARI)).eq('kod', kod).eq('durum', YAYINDA).eq('tur', 'rehber').maybeSingle(),
  )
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
