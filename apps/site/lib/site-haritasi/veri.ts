import { cache } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { DILLER } from '@/lib/dil'
import { katalogOnbellegi } from '@/lib/services/katalog/onbellek'
import { YAYINDA, listeOku, secim } from '@/lib/services/katalog/sorgu'
import { supabaseOkumaIstemcisi } from '@/lib/supabase/okuma'
import { etiket } from '@/lib/tazeleme/etiket'
import { VITRIN_KIRACI_ID } from '@/lib/tazeleme/kiraci'

/**
 * Site haritasının seri okuması (URN-242): yayındaki her seri, adı, adresi ve GÖMÜLÜ yayındaki model kimlikleri (modeli olmayan seri
 * haritaya girmez; sayı dizi uzunluğudur, `lib/services/katalog/aile.ts` `kategoriModelSayilari` ile aynı yol). Kategori ağacı ayrı
 * okumadır (`kategoriAgaciYukle`). Cetvel: rendering-cache-standard.md §1; etiketler `liste(aile)` (seri olayı) ve `liste(urun)`
 * (model olayı: sayıya girer).
 */
export const SITE_HARITASI_SERI_KOLONLARI = [
  'id',
  'kod',
  'kategori_id',
  'ad_tr',
  'ad_en',
  'kisa_ad_tr',
  'kisa_ad_en',
  'kisa_ad_kayit:seri_kaydi->kisaAd',
  'slug_tr',
  'slug_en',
  'katalog_model(id)',
] as const

/** PostgREST tek istekte 1000 satırdan fazlasını sessizce keser; sayfalı okunur. */
const SAYFA_BOYUTU = 500

export async function siteHaritasiSerileri(supabase: SupabaseClient<Database>) {
  const oku = (bas: number) =>
    listeOku(
      'katalog_aile',
      supabase
        .from('katalog_aile')
        .select(secim(SITE_HARITASI_SERI_KOLONLARI))
        .eq('durum', YAYINDA)
        .eq('katalog_model.durum', YAYINDA)
        .order('sira')
        .order('kod')
        .order('id')
        .range(bas, bas + SAYFA_BOYUTU - 1),
    )
  const seriler: Awaited<ReturnType<typeof oku>> = []
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const sayfa = await oku(bas)
    seriler.push(...sayfa)
    if (sayfa.length < SAYFA_BOYUTU) return seriler
  }
}

export type SiteHaritasiSerisi = Awaited<ReturnType<typeof siteHaritasiSerileri>>[number]

export const siteHaritasiSerileriYukle = cache(async () =>
  katalogOnbellegi({
    ad: 'site-haritasi-serileri',
    kiraciId: VITRIN_KIRACI_ID,
    diller: DILLER,
    girdiler: [],
    etiketler: (kiraciId, dil) => [etiket.liste(kiraciId, dil, 'aile'), etiket.liste(kiraciId, dil, 'urun')],
    oku: () => siteHaritasiSerileri(supabaseOkumaIstemcisi()),
  }),
)
