import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import { YAYINDA, listeOku, secim } from './sorgu'
import {
  AILE_KOLONLARI,
  AILE_UYGULAMA_KOLONLARI,
  BOLUM_KALEMI_KOLONLARI,
  MAHAL_KOLONLARI,
  MAHAL_PARCA_KOLONLARI,
  UYGULAMA_BOLUMU_KOLONLARI,
  type KatalogAile,
  type KatalogAileUygulama,
  type KatalogBolumKalemi,
  type KatalogMahal,
  type KatalogMahalParcasi,
  type KatalogUygulamaBolumu,
} from './tipler'

/**
 * Ana sayfa mahal seçimi okumaları (URN-212 D3): mahal (bina ve mekân), mahalin parçaları, uygulama bölümleri, bölüm kalemleri, seri
 * etiketleri (`katalog_aile_uygulama`) ve tüm yayındaki seriler. Hepsi yayındaki satırı okur (`durum = 'yayinda'`, RLS'e ek savunma), iç
 * kolon okumaz (`tipler.ts` izin listeleri) ve hatayı yutmaz.
 *
 * SAYFALAMA: PostgREST tek istekte 1000 satırda SESSİZCE keser (bkz. `aile.ts`). Bu tablolar bugün küçüktür (en büyüğü seri etiketi, 16 Aralık
 * ölçümü: 174 satır) ama büyür; kesilmiş bir liste sessizce eksik mahal verirdi. Her okuma `SAYFA_BOYUTU` aralıklarıyla, benzersiz son
 * anahtar (`id`) dahil TAM sırayla taranır (sıra eşitliği sayfa arasında satır atlatmaz ya da tekrarlatmaz). Bir sayfa düşerse okuma düşer
 * (yarım liste dönmez). Döngü her serviste YAZILIDIR (ortak yardımcı yok): `guvenlik.test.ts` her from() zincirinin doğrudan `listeOku('tablo', supabase.from('tablo')...)`
 * içinde olmasını ister (yeniden deneme tek yerde, URN-199).
 */
const SAYFA_BOYUTU = 500

/** Yayındaki mahaller (bina ve mekân), `kod` sırasıyla. Sekme sırası tabloda yoktur (`sira` kolonu yok): çağıran sıralar. */
export async function mahalListesi(supabase: SupabaseClient<Database>): Promise<KatalogMahal[]> {
  const hepsi: KatalogMahal[] = []
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'uygulama_mahal',
      supabase.from('uygulama_mahal').select(secim(MAHAL_KOLONLARI)).eq('durum', YAYINDA).order('kod').order('id').range(bas, bas + SAYFA_BOYUTU - 1),
    )
    hepsi.push(...sayfa)
    if (sayfa.length < SAYFA_BOYUTU) return hepsi
  }
}

/** Yayındaki mahal parçaları: mahal, sıra, kimlik. Hangi mahalin hangi bölümü olduğunu çağıran gruplar. */
export async function mahalParcalari(supabase: SupabaseClient<Database>): Promise<KatalogMahalParcasi[]> {
  const hepsi: KatalogMahalParcasi[] = []
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'uygulama_mahal_parca',
      supabase
          .from('uygulama_mahal_parca')
          .select(secim(MAHAL_PARCA_KOLONLARI))
          .eq('durum', YAYINDA)
          .order('mahal_id')
          .order('sira')
          .order('id')
          .range(bas, bas + SAYFA_BOYUTU - 1),
    )
    hepsi.push(...sayfa)
    if (sayfa.length < SAYFA_BOYUTU) return hepsi
  }
}

/** Yayındaki uygulama bölümleri, alan, sıra ve kimlik sırasıyla. */
export async function uygulamaBolumleri(supabase: SupabaseClient<Database>): Promise<KatalogUygulamaBolumu[]> {
  const hepsi: KatalogUygulamaBolumu[] = []
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'uygulama_bolumu',
      supabase
          .from('uygulama_bolumu')
          .select(secim(UYGULAMA_BOLUMU_KOLONLARI))
          .eq('durum', YAYINDA)
          .order('alan_id')
          .order('sira')
          .order('id')
          .range(bas, bas + SAYFA_BOYUTU - 1),
    )
    hepsi.push(...sayfa)
    if (sayfa.length < SAYFA_BOYUTU) return hepsi
  }
}

/** Yayındaki bölüm kalemleri (elle eklenen ve `haric` çıkarılan seriler), bölüm, sıra ve kimlik sırasıyla. */
export async function bolumKalemleri(supabase: SupabaseClient<Database>): Promise<KatalogBolumKalemi[]> {
  const hepsi: KatalogBolumKalemi[] = []
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'uygulama_bolum_kalemi',
      supabase
          .from('uygulama_bolum_kalemi')
          .select(secim(BOLUM_KALEMI_KOLONLARI))
          .eq('durum', YAYINDA)
          .order('bolum_id')
          .order('sira')
          .order('id')
          .range(bas, bas + SAYFA_BOYUTU - 1),
    )
    hepsi.push(...sayfa)
    if (sayfa.length < SAYFA_BOYUTU) return hepsi
  }
}

/** Yayındaki tüm seri etiketleri (seri ↔ uygulama alanı), kimlik sırasıyla. Alan satırı yayında olmasa da etiket okunur: çağıran alan listesiyle eşler. */
export async function aileUygulamaEtiketleri(supabase: SupabaseClient<Database>): Promise<KatalogAileUygulama[]> {
  const hepsi: KatalogAileUygulama[] = []
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'katalog_aile_uygulama',
      supabase.from('katalog_aile_uygulama').select(secim(AILE_UYGULAMA_KOLONLARI)).eq('durum', YAYINDA).order('id').range(bas, bas + SAYFA_BOYUTU - 1),
    )
    hepsi.push(...sayfa)
    if (sayfa.length < SAYFA_BOYUTU) return hepsi
  }
}

/**
 * Yayındaki TÜM seriler (`sira`, `kod`, `id` sırasıyla): mahal bölümlerinin seri kümeleri etiketten ve kategori kodundan kurulur, kategori
 * başına okuma (`kategoriSerileri`) otuz kategoride otuz istek olurdu. Serinin kendi sayfa süzgeci (adı bu dilde var mı) çağırandadır.
 */
export async function yayindakiSeriler(supabase: SupabaseClient<Database>): Promise<KatalogAile[]> {
  const hepsi: KatalogAile[] = []
  for (let bas = 0; ; bas += SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'katalog_aile',
      supabase.from('katalog_aile').select(secim(AILE_KOLONLARI)).eq('durum', YAYINDA).order('sira').order('kod').order('id').range(bas, bas + SAYFA_BOYUTU - 1),
    )
    hepsi.push(...sayfa)
    if (sayfa.length < SAYFA_BOYUTU) return hepsi
  }
}
