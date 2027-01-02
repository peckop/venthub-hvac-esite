import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { YAYINDA, listeOku, secim, slugKolonu, tekilOku, tumSatirlariOku } from './sorgu'
import { AILE_LISTE_KOLONLARI, UST_AILE_ICERIK_KOLONLARI, UST_AILE_KOLONLARI, type KatalogAile, type KatalogUstAile } from './tipler'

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
 * Yayındaki TÜM üst aileler (site haritası, kart ALT-385). Hat sayısı onlarla ölçülür; yine de `model.ts`teki kesilme korumasıyla aynı kalıp:
 * boş sayfaya kadar, gelen satır sayısı kadar ilerleyerek okunur (sunucu satır sınırı küçülse de satır atlanmaz). Hata `KatalogOkumaHatasi`.
 */
export async function ustAileListesi(supabase: SupabaseClient<Database>): Promise<KatalogUstAile[]> {
  const hepsi: KatalogUstAile[] = []
  const gorulen = new Set<string>()
  for (let bas = 0; ; ) {
    const sayfa = await listeOku(
      'katalog_ust_aile',
      supabase.from('katalog_ust_aile').select(secim(UST_AILE_KOLONLARI)).eq('durum', YAYINDA).order('kod').order('id').range(bas, bas + 499),
    )
    if (sayfa.length === 0) return hepsi
    for (const satir of sayfa) {
      if (gorulen.has(satir.id)) continue
      gorulen.add(satir.id)
      hepsi.push(satir)
    }
    bas += sayfa.length
  }
}

/**
 * Yayındaki TÜM üst aileler, `kod, id` sırasıyla ve sayfalı (ALT-426: derleme anlık görüntüsü; `icerik` jsonb kolonu DAHİL DEĞİLDİR, ≤ 64 KB, ayrı okumadır).
 * `ustAileListesi` ile aynı kolonlar ve süzgeç; fark: sayfa kuralı (kısa sayfa son sayfadır, boş sayfa isteği yok). Hata `KatalogOkumaHatasi`.
 */
export async function tumUstAileler(supabase: SupabaseClient<Database>): Promise<KatalogUstAile[]> {
  return tumSatirlariOku((bas, son) =>
    listeOku(
      'katalog_ust_aile',
      supabase.from('katalog_ust_aile').select(secim(UST_AILE_KOLONLARI)).eq('durum', YAYINDA).order('kod').order('id').range(bas, son),
    ),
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
 * Üst ailenin sayfa içeriği (`katalog_ust_aile.icerik`, jsonb; KTL-224, URN-333): iddia, seri başına özet, SSS, ses notu ve katalog modu
 * metinleri. AYRI okumadır, `UST_AILE_KOLONLARI`na eklenmez: kolon büyüktür (≤ 64 KB) ve üst aile satırını okuyan her sayfa (adres çözümü,
 * kırıntı, kardeş seriler) onu taşımasın. Yalnız `icerik` seçilir (anon için kolon düzeyi GRANT'i migration'da açıktır); satırın yayında olması
 * ayrıca denetlenir. Değer HAM döner (biçimi çözmek sayfa katmanının `aileIcerigiCoz` işidir); kolon null, kimlik yok ya da üst aile yayında
 * değilse `null`. Boş kimlik sorgu atmaz.
 */
export async function ustAileIcerikGetir(supabase: SupabaseClient<Database>, ustAileId: string): Promise<Json | null> {
  if (ustAileId === '') return null
  const satir: { icerik: Json | null } | null = await tekilOku(
    'katalog_ust_aile',
    supabase.from('katalog_ust_aile').select(secim(UST_AILE_ICERIK_KOLONLARI)).eq('id', ustAileId).eq('durum', YAYINDA).maybeSingle(),
  )
  return satir?.icerik ?? null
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
    supabase.from('katalog_aile').select(secim(AILE_LISTE_KOLONLARI)).eq('ust_aile_id', ustAileId).eq('durum', YAYINDA).order('sira').order('kod'),
  )
}
