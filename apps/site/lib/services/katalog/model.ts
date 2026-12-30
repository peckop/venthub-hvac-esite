import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@db/database.types'
import type { Dil } from '@/lib/dil'
import { modelAdresiniAyir } from '@/lib/katalog/model-adresi'
import { paylasimAcikMi, surecArasiOku } from './derleme-paylasim'
import { YAYINDA, listeOku, secim, slugKolonu, tekilOku, tumSatirlariOku } from './sorgu'
import {
  MODEL_ADRES_KOLONLARI,
  MODEL_GORSEL_KOLONLARI,
  MODEL_KOLONLARI,
  MODEL_OZET_KOLONLARI,
  MODEL_SIRA_KOLONLARI,
  type KatalogModelAdresi,
  MODEL_SKU_KOLONLARI,
  MODEL_TEKLIF_SKU_KOLONLARI,
  MODEL_AD_KOLONLARI,
  type KatalogModelAdi,
  type KatalogModel,
  type KatalogModelGorsel,
  type KatalogModelOzet,
} from './tipler'

/**
 * Bir serinin yayındaki modelleri (liste ve kart görünümü), SKU sırasıyla (modelde `sira` kolonu yoktur; SKU kiracıda
 * tekildir, sıra kararlıdır). Ağır eğriler (hız profili, ısı eğrisi) listede yoktur; ürün sayfası `modelGetir` ile alır.
 * Ailesi olmayan ya da hiç yayında modeli bulunmayan seri için boş liste.
 */
export async function aileModelleri(supabase: SupabaseClient<Database>, aileId: string): Promise<KatalogModelOzet[]> {
  return listeOku(
    'katalog_model',
    supabase.from('katalog_model').select(secim(MODEL_OZET_KOLONLARI)).eq('aile_id', aileId).eq('durum', YAYINDA).order('sku'),
  )
}

/**
 * Yayındaki TÜM modellerin özet satırları (`MODEL_OZET_KOLONLARI`: ağır eğriler yok), `sku, id` sırasıyla ve sayfalı (ALT-426: derleme anlık görüntüsü; canlıda
 * 16 Aralık ~1300 satır = 3 istek). `sku` sırası `aileModelleri` sorgusunun sırasının üst kümesidir: aileye göre süzülmüş alt dizi onun sırasını aynen korur.
 * Hata `KatalogOkumaHatasi` (yarım liste dönmez).
 */
export async function tumModellerOzet(supabase: SupabaseClient<Database>): Promise<KatalogModelOzet[]> {
  return tumSatirlariOku((bas, son) =>
    listeOku(
      'katalog_model',
      supabase.from('katalog_model').select(secim(MODEL_OZET_KOLONLARI)).eq('durum', YAYINDA).order('sku').order('id').range(bas, son),
    ),
  )
}

/**
 * Yayındaki TÜM modellerin ürün sayfası satırları (`MODEL_KOLONLARI`: eğriler dahil, AĞIR) (ALT-426). Yalnız derleme anlık görüntüsünün tembel kolu çağırır
 * (model sayfası derlemede üretilmez, URN-248; bu okuma ancak biri `modelGetir`/`modelAdresiylaGetir` yükleyicisini derlemede çağırırsa koşar). Hata `KatalogOkumaHatasi`.
 */
export async function tumModellerTam(supabase: SupabaseClient<Database>): Promise<KatalogModel[]> {
  return tumSatirlariOku((bas, son) =>
    listeOku(
      'katalog_model',
      supabase.from('katalog_model').select(secim(MODEL_KOLONLARI)).eq('durum', YAYINDA).order('sku').order('id').range(bas, son),
    ),
  )
}

/**
 * Yayındaki TÜM modellerin `id, sira` çifti (ALT-490 b): derleme anlık görüntüsü `topluAileModelleri` sıra haritasını bundan türetir (model özeti/tam satırı `sira` taşımaz).
 * Küçük sayfalı okuma (`sku, id` sırası: tam satır okumasıyla aynı). Geçerlilik kuralı çağıranda (`aileModelSiralari` ile aynı). Hata `KatalogOkumaHatasi`.
 */
export async function tumModelSiralari(supabase: SupabaseClient<Database>): Promise<Array<{ id: string; sira: number | null }>> {
  return tumSatirlariOku((bas, son) =>
    listeOku(
      'katalog_model',
      supabase.from('katalog_model').select(secim(MODEL_SIRA_KOLONLARI)).eq('durum', YAYINDA).order('sku').order('id').range(bas, son),
    ),
  )
}

/**
 * Serinin yayındaki modellerinin SIRA değeri (URN-286, SR-45): `katalog_model.sira` (Katalog yazar; 1'den başlayan tam sayı, `null` = sıra yok). Sırası olmayan ya da geçersiz (tam sayı değil, 1'den küçük) model haritada yoktur; hiç sırası olmayan seride boş harita
 * döner ve sayfa debi sırasında kalır. Anahtar model kimliğidir.
 */
export async function aileModelSiralari(supabase: SupabaseClient<Database>, aileId: string): Promise<ReadonlyMap<string, number>> {
  const satirlar = await listeOku(
    'katalog_model',
    supabase.from('katalog_model').select(secim(MODEL_SIRA_KOLONLARI)).eq('aile_id', aileId).eq('durum', YAYINDA).order('sku'),
  )
  const harita = new Map<string, number>()
  for (const s of satirlar) {
    const sira: unknown = s.sira
    if (typeof sira === 'number' && Number.isInteger(sira) && sira >= 1) harita.set(s.id, sira)
  }
  return harita
}

/** Toplu seri okumasının kolonları: özet kolonları + `sira` (özet satırı `sira`sız döner). */
const SERI_TOPLU_KOLONLARI = [...MODEL_OZET_KOLONLARI, 'sira'] as const

/** Toplu seri okumalarının grup boyu (seri sayısı): `in(aile_id)` URL'i kısa kalır; bir tür en çok birkaç düzine seri taşır. */
export const SERI_TOPLU_AZAMI = 50

/**
 * ÇALIŞMA ANI toplu seri modelleri (ALT-460 madde 5, ikinci PR): ürün türü sayfası her seri için ayrı `aileModelleri` ve `aileModelSiralari` okuyordu (soğuk sayfada seri sayısının iki katı istek).
 * Verilen serilerin yayındaki modelleri TEK `in(aile_id)` okumasıyla gelir; her serinin listesi `aileModelleri` ile AYNI sırada (`sku`; `sku` kiracıda tekildir, `id` yalnız sayfa kararlılığı için),
 * `sira` değerleri `aileModelSiralari` ile AYNI kuralla süzülür. Modeli olmayan seri haritada yoktur (çağıran `?? []`). PostgREST 1000'de sessizce keser: 500'lük sayfalar
 * (`topluModelGorselleri` kalıbı). Hata `KatalogOkumaHatasi` (yarım harita dönmez). Çağıran grup boyunu (`SERI_TOPLU_AZAMI`) aşmamalıdır.
 */
export async function topluAileModelleri(
  supabase: SupabaseClient<Database>,
  aileIdleri: readonly string[],
): Promise<{ modeller: Map<string, KatalogModelOzet[]>; siralar: Map<string, Map<string, number>> }> {
  const modeller = new Map<string, KatalogModelOzet[]>()
  const siralar = new Map<string, Map<string, number>>()
  const kimlikler = [...new Set(aileIdleri)].sort()
  if (kimlikler.length === 0) return { modeller, siralar }
  for (let bas = 0; ; bas += FOTOGRAF_SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'katalog_model',
      supabase
        .from('katalog_model')
        .select(secim(SERI_TOPLU_KOLONLARI))
        .in('aile_id', kimlikler)
        .eq('durum', YAYINDA)
        .order('sku')
        .order('id')
        .range(bas, bas + FOTOGRAF_SAYFA_BOYUTU - 1),
    )
    for (const satir of sayfa) {
      const { sira, ...ozet } = satir
      const aile = ozet.aile_id
      modeller.set(aile, [...(modeller.get(aile) ?? []), ozet])
      if (typeof sira === 'number' && Number.isInteger(sira) && sira >= 1) {
        const harita = siralar.get(aile) ?? new Map<string, number>()
        harita.set(ozet.id, sira)
        siralar.set(aile, harita)
      }
    }
    if (sayfa.length < FOTOGRAF_SAYFA_BOYUTU) break
  }
  return { modeller, siralar }
}

/**
 * Verilen SKU'lardan yayında olanlar, TEK toplu okuma (URN-346: ölçü tablosu başka seride duran kardeş modelleri de içerir). Dönmeyen SKU yayında
 * değildir (taslak ya da yok). Boş girdi sorgu atmaz.
 */
export async function yayindakiSkular(supabase: SupabaseClient<Database>, skular: readonly string[]): Promise<string[]> {
  if (skular.length === 0) return []
  const satirlar = await listeOku('katalog_model', supabase.from('katalog_model').select(secim(MODEL_SKU_KOLONLARI)).in('sku', [...skular]).eq('durum', YAYINDA))
  return satirlar.map((s) => s.sku)
}

/**
 * Yayındaki modellerden `teklif_modu = true` olanların SKU'ları, sayfalı ve `sku, id` sırasıyla (STS-103: sepetin satış kipinde teklif listesine ayırdığı kalemler).
 * Kaynak `katalog_model.teklif_modu` (Katalog yazar); değer burada sabit yazılmaz. Hata `KatalogOkumaHatasi` (yarım liste dönmez).
 */
export async function teklifModundakiSkular(supabase: SupabaseClient<Database>): Promise<string[]> {
  const satirlar = await tumSatirlariOku((bas, son) =>
    listeOku(
      'katalog_model',
      supabase.from('katalog_model').select(secim(MODEL_TEKLIF_SKU_KOLONLARI)).eq('durum', YAYINDA).eq('teklif_modu', true).order('sku').order('id').range(bas, son),
    ),
  )
  return satirlar.map((s) => s.sku)
}

/**
 * Verilen SKU'lardan yayında olanlar, adlarıyla, TEK toplu okuma (seri ölçü tablosunun başka seride duran kardeş modelleri: sütun başlığı ad olur, kod değil).
 * Dönmeyen SKU yayında değildir. Boş girdi sorgu atmaz. `yayindakiSkular` ile aynı süzgeç, ek olarak yalnız ad kolonları.
 */
export async function yayindakiModelAdlari(supabase: SupabaseClient<Database>, skular: readonly string[]): Promise<KatalogModelAdi[]> {
  if (skular.length === 0) return []
  return listeOku('katalog_model', supabase.from('katalog_model').select(secim(MODEL_AD_KOLONLARI)).in('sku', [...skular]).eq('durum', YAYINDA).order('sku'))
}

/** SKU (kanonik, büyük harf) ile model; ürün sayfası alanlarının tamamı. Boş SKU sorgu atmaz. */
export async function modelGetir(supabase: SupabaseClient<Database>, sku: string): Promise<KatalogModel | null> {
  if (sku === '') return null
  return tekilOku('katalog_model', supabase.from('katalog_model').select(secim(MODEL_KOLONLARI)).eq('sku', sku).eq('durum', YAYINDA).maybeSingle())
}

/**
 * Ürün adresinin son parçasından (`<slug>-p-<sku>`) modeli çözer. Slug tekil DEĞİLDİR (aynı slug iki SKU'da olabilir);
 * model SKU ile seçilir, slug ise o dildeki kanonik adresi doğrular: slug uymuyorsa `null` (yanlış adres sayfa üretmez).
 * Kanonik olmayan parça (büyük harf, ayırıcı yok vb.) sorgu atmadan `null` verir.
 */
export async function modelAdresiylaGetir(supabase: SupabaseClient<Database>, parca: string, dil: Dil): Promise<KatalogModel | null> {
  const ayrik = modelAdresiniAyir(parca)
  if (ayrik === null) return null
  return tekilOku(
    'katalog_model',
    supabase.from('katalog_model').select(secim(MODEL_KOLONLARI)).eq('sku', ayrik.sku).eq(slugKolonu(dil), ayrik.slug).eq('durum', YAYINDA).maybeSingle(),
  )
}

/**
 * Modelin galerisi, `sira` sırasıyla. `foto_turu` korunur: `seri` fotoğrafı model fotoğrafı gibi sunulmaz
 * (M1 yorumu); ayrımı çizen taraf yapar.
 */
export async function modelGorselleri(supabase: SupabaseClient<Database>, modelId: string): Promise<KatalogModelGorsel[]> {
  return listeOku(
    'katalog_model_gorsel',
    supabase.from('katalog_model_gorsel').select(secim(MODEL_GORSEL_KOLONLARI)).eq('model_id', modelId).eq('durum', YAYINDA).order('sira').order('id'),
  )
}

/**
 * ÇALIŞMA ANI toplu galeri okuması (ALT-460 madde 5): verilen modellerin yayındaki galeri satırları TEK `in(model_id)` okumasıyla (model başına ayrı okuma yerine),
 * model kimliğine göre gruplu ve her grup `modelGorselleri` ile AYNI sırada (`sira, id`). Kimliği olmayan ya da galerisi olmayan model haritada yoktur (çağıran `?? []`).
 * Boş girdi sorgu atmaz. PostgREST 1000'de sessizce keser: okuma 500'lük sayfalarla ve tekil `id` sırasıyla yapılır (`tumModelGorselleri` ile aynı kalıp), kayıp olmaz.
 * Hata `KatalogOkumaHatasi` (yarım harita dönmez). Çağıran grup boyunu (`GALERI_TOPLU_AZAMI`) aşmamalıdır: URL uzunluğu ve önbellek etiket sayısı sınırı.
 */
export async function topluModelGorselleri(supabase: SupabaseClient<Database>, modelIdleri: readonly string[]): Promise<Map<string, KatalogModelGorsel[]>> {
  const harita = new Map<string, KatalogModelGorsel[]>()
  const kimlikler = [...new Set(modelIdleri)].sort()
  if (kimlikler.length === 0) return harita
  for (let bas = 0; ; bas += FOTOGRAF_SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'katalog_model_gorsel',
      supabase
        .from('katalog_model_gorsel')
        .select(secim(MODEL_GORSEL_KOLONLARI))
        .in('model_id', kimlikler)
        .eq('durum', YAYINDA)
        .order('id')
        .range(bas, bas + FOTOGRAF_SAYFA_BOYUTU - 1),
    )
    for (const gorsel of sayfa) harita.set(gorsel.model_id, [...(harita.get(gorsel.model_id) ?? []), gorsel])
    if (sayfa.length < FOTOGRAF_SAYFA_BOYUTU) break
  }
  for (const [kimlik, satirlar] of harita) harita.set(kimlik, [...satirlar].sort((a, b) => a.sira - b.sira || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)))
  return harita
}

/** Toplu galeri okumasının grup boyu (model sayısı): etiket sayısı (model başına iki dil) + geniş etiketler Next'in 128 etiket sınırının altında kalır. */
export const GALERI_TOPLU_AZAMI = 50

/**
 * Yayındaki TÜM galeri satırları (ham, `id` sırasıyla, 500'lük sayfalar). ALT-490: derlemede üç okuyucu (`tumModelGorselleri`, `seriGorselYollari`, `fotografliModeller`) her işçi
 * süreçte AYNI tabloyu ayrı süzgeçlerle yeniden okuyordu; paylaşım AÇIKKEN (yalnız `next build`) bu okuma süreçler arası bir kez yapılır ve ikisi bellekten türetilir.
 * Paylaşım kapalıyken (çalışma anı, dev, test) `surecArasiOku` doğrudan okur; `seriGorselYollari` ve `fotografliModeller` kendi dar sorgusunu AYNEN yapar.
 */
async function tumGorselSatirlari(supabase: SupabaseClient<Database>): Promise<KatalogModelGorsel[]> {
  return surecArasiOku('model-gorsel-tum', async () => {
    const satirlar: KatalogModelGorsel[] = []
    for (let bas = 0; ; bas += FOTOGRAF_SAYFA_BOYUTU) {
      const sayfa = await listeOku(
        'katalog_model_gorsel',
        supabase
          .from('katalog_model_gorsel')
          .select(secim(MODEL_GORSEL_KOLONLARI))
          .eq('durum', YAYINDA)
          .order('id')
          .range(bas, bas + FOTOGRAF_SAYFA_BOYUTU - 1),
      )
      satirlar.push(...sayfa)
      if (sayfa.length < FOTOGRAF_SAYFA_BOYUTU) break
    }
    return satirlar
  })
}

/**
 * DERLEME toplu okuması (ALT-361): yayındaki TÜM galeri satırları, model kimliğine göre gruplu ve her grup `sira, id` sırasıyla (`modelGorselleri` ile
 * aynı sıra). Derlemede model başına ayrı okuma yerine bir kez ve sayfalı okunur (canlıda 16 Aralık: ~450 model, 1126 satır; istek sayısı model
 * sayısıyla ARTMAZ, satır sayısıyla 500'lük sayfa kadar artar). PostgREST 1000'de sessizce keser: sayfa 500 ve `id` sırası (tekil) kayıp
 * bırakmaz. Hata `KatalogOkumaHatasi` (yarım harita dönmez: bir sayfa düşerse okuma düşer). Yalnız yükleyicinin derleme kolu çağırır.
 */
export async function tumModelGorselleri(supabase: SupabaseClient<Database>): Promise<Map<string, KatalogModelGorsel[]>> {
  const harita = new Map<string, KatalogModelGorsel[]>()
  for (const gorsel of await tumGorselSatirlari(supabase)) harita.set(gorsel.model_id, [...(harita.get(gorsel.model_id) ?? []), gorsel])
  for (const [kimlik, satirlar] of harita) harita.set(kimlik, [...satirlar].sort((a, b) => a.sira - b.sira || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)))
  return harita
}

/**
 * SİTE HARİTASI okuması (kart ALT-385): yayındaki TÜM modellerin adres kolonları (SKU ve iki dilin slug'ı), tek sayfalı okumayla (model başına sorgu yok).
 *
 * KESİLME KORUMASI: PostgREST tek istekte `db-max-rows` kadar satır verir ve fazlasını SESSİZCE keser; kesen sınır 500'ün altına da inebilir. Bu yüzden
 * "sayfa doluysa devam" kuralı kullanılmaz (sınır küçülünce erken biterdi): okuma BOŞ sayfaya kadar sürer ve her sayfada gelen satır sayısı kadar
 * ilerler (`bas += sayfa.length`), yani sunucu sınırı ne olursa olsun hiçbir satır atlanmaz. Sıra tam ve benzersizdir (`sku`, `id`). Aynı satır iki
 * sayfada görünürse (okuma sırasında ekleme) bir kez döner. Hata `KatalogOkumaHatasi` (yarım liste dönmez: bir sayfa düşerse bütün okuma düşer).
 * Bedel: bir ek, boş sayfa isteği.
 */
export async function yayindakiModelAdresleri(supabase: SupabaseClient<Database>): Promise<KatalogModelAdresi[]> {
  const hepsi: KatalogModelAdresi[] = []
  const gorulen = new Set<string>()
  for (let bas = 0; ; ) {
    const sayfa = await listeOku(
      'katalog_model',
      supabase
        .from('katalog_model')
        .select(secim(MODEL_ADRES_KOLONLARI))
        .eq('durum', YAYINDA)
        .order('sku')
        .order('id')
        .range(bas, bas + FOTOGRAF_SAYFA_BOYUTU - 1),
    )
    if (sayfa.length === 0) return hepsi
    for (const model of sayfa) {
      if (gorulen.has(model.id)) continue
      gorulen.add(model.id)
      hepsi.push(model)
    }
    bas += sayfa.length
  }
}

/** Fotoğraf okumasının sayfa boyutu: PostgREST 1000'de SESSİZCE keser (bkz. `aile.ts` sayım okuması); 500 o sınırın altında kalır. */
const FOTOGRAF_SAYFA_BOYUTU = 500

/**
 * Seri türündeki galeri satırlarının model kimliği ve yolu (URN-245). Aktarım, modele özel fotoğrafların çoğunu `seri` olarak yazar ve dosyayı
 * o modelin SKU'su ile adlandırır (`.../VRT-30134.webp`); prototip bunları modelin kendi fotoğrafı sayar (`seritSec` `fV`). Ayrımı yapan taraf
 * (şerit seçimi) SKU'yu bilir, burada eşleme yoktur. Yayında, yolu dolu satırlar; `fotografliModeller` ile aynı tarama ve sayfa boyu.
 * Hata `KatalogOkumaHatasi` (yarım liste dönmez).
 */
export async function seriGorselYollari(supabase: SupabaseClient<Database>): Promise<Array<Pick<KatalogModelGorsel, 'model_id' | 'yol'>>> {
  const satirlar: Array<Pick<KatalogModelGorsel, 'model_id' | 'yol'>> = []
  // ALT-490: derlemede (paylaşım açık) tüm galeri satırları süreçler arası bir kez okunur, seri türü bellekten süzülür (sıra aynı: `id`).
  if (paylasimAcikMi()) {
    for (const gorsel of await tumGorselSatirlari(supabase)) if (gorsel.foto_turu === 'seri' && gorsel.yol.trim() !== '') satirlar.push({ model_id: gorsel.model_id, yol: gorsel.yol.trim() })
    return satirlar
  }
  for (let bas = 0; ; bas += FOTOGRAF_SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'katalog_model_gorsel',
      supabase
        .from('katalog_model_gorsel')
        .select(secim(MODEL_GORSEL_KOLONLARI))
        .eq('durum', YAYINDA)
        .eq('foto_turu', 'seri')
        .order('id')
        .range(bas, bas + FOTOGRAF_SAYFA_BOYUTU - 1),
    )
    for (const gorsel of sayfa) if (gorsel.yol.trim() !== '') satirlar.push({ model_id: gorsel.model_id, yol: gorsel.yol.trim() })
    if (sayfa.length < FOTOGRAF_SAYFA_BOYUTU) break
  }
  return satirlar
}

/**
 * Model fotoğrafı (`foto_turu = 'model'`, yolu dolu, yayında) olan modellerin kimlikleri (URN-212: ana sayfa şerit seçimi
 * "fotoğraflı seri ve model önce" kuralı için, prototip `seritSec` `fV`). Seri fotoğrafı model fotoğrafı sayılmaz (galeri
 * sunumundaki ayrımla aynı: `modelGorselleri`). TEK tablo ve yalnız anon'a açık galeri kolonları; model başına ayrı okuma
 * yerine tüm galeri `id` sırasıyla `FOTOGRAF_SAYFA_BOYUTU` aralıklarıyla taranır (canlıda 16 Aralık: 447 modelde 1126 satır).
 * Sonuç sıralı ve tekildir (önbellek girdisi bayt bayt kararlı). Yayında olmayan modelin fotoğrafı da listede görünebilir;
 * çağıran yalnız yayındaki modellerin kimliğini sorar. Hata `KatalogOkumaHatasi` (yarım liste dönmez: bir sayfa düşerse okuma düşer).
 */
export async function fotografliModeller(supabase: SupabaseClient<Database>): Promise<string[]> {
  const kimlikler = new Set<string>()
  // ALT-490: derlemede (paylaşım açık) tüm galeri satırları süreçler arası bir kez okunur, model türü bellekten süzülür.
  if (paylasimAcikMi()) {
    for (const gorsel of await tumGorselSatirlari(supabase)) if (gorsel.foto_turu === 'model' && gorsel.yol.trim() !== '') kimlikler.add(gorsel.model_id)
    return [...kimlikler].sort()
  }
  for (let bas = 0; ; bas += FOTOGRAF_SAYFA_BOYUTU) {
    const sayfa = await listeOku(
      'katalog_model_gorsel',
      supabase
        .from('katalog_model_gorsel')
        .select(secim(MODEL_GORSEL_KOLONLARI))
        .eq('durum', YAYINDA)
        .eq('foto_turu', 'model')
        .order('id')
        .range(bas, bas + FOTOGRAF_SAYFA_BOYUTU - 1),
    )
    for (const gorsel of sayfa) if (gorsel.yol.trim() !== '') kimlikler.add(gorsel.model_id)
    if (sayfa.length < FOTOGRAF_SAYFA_BOYUTU) break
  }
  return [...kimlikler].sort()
}
