import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

import { listeOku, secim, tekilOku,YAYINDA } from './sorgu'
import { type KatalogMarka, type KatalogMarkaSerisi,MARKA_KOLONLARI, MARKA_SERI_KOLONLARI } from './tipler'

/** Yayındaki markalar; `sira`, sonra `kod` (kiracıda tekil) ile dizilir. */
export async function markaListesi(supabase: SupabaseClient<Database>): Promise<KatalogMarka[]> {
  return listeOku(
    'katalog_marka',
    supabase.from('katalog_marka').select(secim(MARKA_KOLONLARI)).eq('durum', YAYINDA).order('sira').order('kod'),
  )
}

/** Marka adres parçasından (slug; markada dil ayrımı yok) markayı bulur. Boş slug sorgu atmaz. */
export async function markaGetir(supabase: SupabaseClient<Database>, slug: string): Promise<KatalogMarka | null> {
  if (slug === '') return null
  return tekilOku(
    'katalog_marka',
    supabase.from('katalog_marka').select(secim(MARKA_KOLONLARI)).eq('slug', slug).eq('durum', YAYINDA).maybeSingle(),
  )
}

/** Seri okumasının sayfa boyutu: PostgREST tek istekte en çok 1000 satır verir ve fazlasını sessizce keser; 500 bunun altında kalır (`aile.ts` ile aynı). */
const SERI_SAYFA_BOYUTU = 500

/**
 * Yayındaki serilerin markaya göre okunabilir listesi (URN-202): her seri `marka_id` ve yayındaki model sayısıyla gelir; YAYINDA MODELİ OLMAYAN
 * SERİ GİRMEZ. Marka listesi bu okumadan "ürünü olan markalar" kümesini, marka sayfası kendi serilerini çıkarır (`marka_id` süzgeci çağıranda:
 * toplam seri sayısı yüzlerle sınırlıdır, marka başına sorgu markaların sayısı kadar istek olurdu).
 *
 * TEK SORGU, GÖMÜLÜ KİMLİK: `kategoriModelSayilari` ile aynı kalıp (`katalog_model(id)`, sayıyı dizi uzunluğu verir; gömülü `(count)` anon için
 * 42501). Hem seri hem model YAYINDA olmalıdır: ebeveyn süzgeci seriyi, `katalog_model.durum` gömülü süzgeci modeli eler. Sıra `sira`, `kod`, `id`
 * (kategori sayfasındaki seri sırasıyla aynı; `id` benzersiz son anahtardır, sayfalama satır atlatmaz ya da tekrarlatmaz). Aynı seri iki sayfada
 * görünürse (okuma sırasında ekleme) bir kez sayılır. Veri yoksa boş liste; hata `KatalogOkumaHatasi` (yarım liste dönmez: bir sayfa düşerse okuma düşer).
 * Fiyat ve stok tablolarına dokunmaz.
 */
export async function markaSerileri(supabase: SupabaseClient<Database>): Promise<KatalogMarkaSerisi[]> {
  const seriler: KatalogMarkaSerisi[] = []
  const gorulen = new Set<string>()
  for (let bas = 0; ; bas += SERI_SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'katalog_aile',
      supabase
        .from('katalog_aile')
        .select(secim(MARKA_SERI_KOLONLARI))
        .eq('durum', YAYINDA)
        .eq('katalog_model.durum', YAYINDA)
        .order('sira')
        .order('kod')
        .order('id')
        .range(bas, bas + SERI_SAYFA_BOYUTU - 1),
    )
    for (const { katalog_model: modeller, ...aile } of sayfa) {
      if (gorulen.has(aile.id)) continue
      gorulen.add(aile.id)
      if (modeller.length === 0) continue
      seriler.push({ ...aile, model_sayisi: modeller.length })
    }
    if (sayfa.length < SERI_SAYFA_BOYUTU) return seriler
  }
}
