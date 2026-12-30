import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { paylasimAcikMi, surecArasiOku } from './derleme-paylasim'
import { YAYINDA, listeOku, secim, slugKolonu, tekilOku, tumSatirlariOku } from './sorgu'
import { KATEGORI_KOLONLARI, type KatalogKategori } from './tipler'

/** Kategori ağacı düğümü (3 kademe, karar 410). Birincil ebeveyn `ust_id`'dir; ikinci yerleşimler (kategori bağlantıları) bu ağaçta yoktur. */
export interface KategoriDugumu extends KatalogKategori {
  cocuklar: KategoriDugumu[]
}

/**
 * Yayındaki tüm kategorileri ağaç olarak verir. Kardeşler `sira`, sonra `kod` ile dizilir (kod kiracıda tekildir).
 * Ebeveyni yayında olmayan (taslak, arşiv ya da okunamayan) kategori ve altındaki dal ağaca GİRMEZ: öksüz dal kök
 * sayılmaz, yoksa taslak bir bölümün çocukları vitrinde başsız görünürdü.
 */
export async function kategoriAgaci(supabase: SupabaseClient<Database>, kiraciId?: string): Promise<KategoriDugumu[]> {
  // `kiraciId` yalnız panel çağıranlarında verilir (URN-397, kural 12: RLS tek koruma olmasın); vitrin çağrıları kiracısız kalır (RLS ve önbellek anahtarı).
  // İki ayrı `listeOku(... supabase.from(...))` çağrısı: guvenlik.test.ts her from() zincirinin doğrudan listeOku içinde olmasını ister.
  // ALT-490: derlemede (paylaşım açık) vitrin ağacı, anlık görüntüyle AYNI kategori satırlarından (`tumKategoriler`: aynı kolonlar, aynı süzgeç, aynı sıra artı `id`) kurulur ve
  // süreçler arası bir kez okunur (her işçi 0,1 MB'ı ayrıca okuyordu). Panel (`kiraciId` verilir) ve çalışma anı kendi sorgusunu AYNEN yapar.
  const satirlar =
    kiraciId === undefined && paylasimAcikMi()
      ? await surecArasiOku('kategori', () => tumKategoriler(supabase))
      : kiraciId === undefined
      ? await listeOku('katalog_kategori', supabase.from('katalog_kategori').select(secim(KATEGORI_KOLONLARI)).eq('durum', YAYINDA).order('kademe').order('sira').order('kod'))
      : await listeOku('katalog_kategori', supabase.from('katalog_kategori').select(secim(KATEGORI_KOLONLARI)).eq('durum', YAYINDA).eq('tenant_id', kiraciId).order('kademe').order('sira').order('kod'))

  const dugumler = new Map<string, KategoriDugumu>()
  for (const satir of satirlar) dugumler.set(satir.id, { ...satir, cocuklar: [] })

  const kokler: KategoriDugumu[] = []
  // Sorgu kademe ve sıraya göre geldiği için her ebeveynin çocukları kendi sırasında eklenir.
  for (const satir of satirlar) {
    const dugum = dugumler.get(satir.id)
    if (dugum === undefined) continue
    if (satir.ust_id === null) {
      kokler.push(dugum)
      continue
    }
    dugumler.get(satir.ust_id)?.cocuklar.push(dugum)
  }
  return kokler
}

/**
 * Yayındaki TÜM kategori satırları (başlık düğümleri dahil), `kademe, sira, kod, id` sırasıyla ve sayfalı (ALT-426: derleme anlık görüntüsü; `kategoriGetir` süzgeçleri bellekte uygulanır).
 * Hata `KatalogOkumaHatasi` (yarım liste dönmez).
 */
export async function tumKategoriler(supabase: SupabaseClient<Database>): Promise<KatalogKategori[]> {
  return tumSatirlariOku((bas, son) =>
    listeOku(
      'katalog_kategori',
      supabase.from('katalog_kategori').select(secim(KATEGORI_KOLONLARI)).eq('durum', YAYINDA).order('kademe').order('sira').order('kod').order('id').range(bas, son),
    ),
  )
}

/**
 * Adres parçasından (slug) kategoriyi bulur; slug dile göre kolon seçer (kanonik kimlik EN, görünen adres dile göre,
 * CLAUDE.md kural 7). Sayfasız başlık düğümleri (`baslik = true`) ve yayında olmayanlar bulunmaz. Boş slug sorgu atmaz.
 */
export async function kategoriGetir(supabase: SupabaseClient<Database>, slug: string, dil: Dil): Promise<KatalogKategori | null> {
  if (slug === '') return null
  return tekilOku(
    'katalog_kategori',
    supabase.from('katalog_kategori').select(secim(KATEGORI_KOLONLARI)).eq(slugKolonu(dil), slug).eq('baslik', false).eq('durum', YAYINDA).maybeSingle(),
  )
}
