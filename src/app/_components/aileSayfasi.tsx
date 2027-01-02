import type { Metadata, Route } from 'next'
import { unstable_cache } from 'next/cache'
import { notFound, permanentRedirect } from 'next/navigation'

import { sesEtiketSozlugu } from '@/components/category/sections/silent-fan/sesMetni'
import { ureticiMarkaAdresi } from '@/components/products/ureticiMarkaAdresi'
import { ADRES_SEMASI_K3B } from '@/config/features'
import { SITE_URL } from '@/config/siteUrl'
import { kanonikModelSku } from '@/config/yayindaModeller'
import { aileMetniGecersizKil,type AileMetniGecersizKilma } from '@/data/sessizFan/aileMetinleri'
import { en } from '@/i18n/dictionaries/en'
import { tr } from '@/i18n/dictionaries/tr'
import { getDictValue } from '@/i18n/getDictValue'
import { ilgiliRehberler } from '@/lib/bilgiMerkezi/tersDizin'
import { kesifEtiketleri } from '@/lib/cache/tags'
import { aileKategoriZinciri } from '@/lib/data/kategoriZinciri'
import { getCachedFamilyDetail, getCachedKategoriUstById, preloadFamily } from '@/lib/data/preload'
import type { ProductRouteResolution } from '@/lib/data/productRoute'
import { resolveProductRoute } from '@/lib/data/productRoute'
import { urunRotasiBagimliliklari } from '@/lib/data/urunSegmenti'
import { familyName } from '@/lib/i18n/familyName'
import { storagePathToUrl } from '@/lib/images/productImage'
import { listeFiyatiniSuz, varyantFiyatiniSuz } from '@/lib/pricing/teklifModuSuzgeci'
import { aciklamaKirp } from '@/lib/seo/aciklamaKirp'
import { aileBasligiDebili, aileDebiAraligi, aileTitleDebili } from '@/lib/seo/aileDebiAraligi'
import { hreflangAlani } from '@/lib/seo/enYayinKurali'
import {
  assertNoUuid,
  buildProductGroupJsonLd,
  buildSeriesLandingJsonLd,
  konumYoluJsonLd,
} from '@/lib/seo/jsonld'
import { aileKirintiAdimlari, type KirintiAdimi, kirintiAnaSayfaAdi } from '@/lib/seo/kirinti'
import { getFamiliesEnriched } from '@/lib/services/family.service'
import { supabaseStaticClient } from '@/lib/supabase/static'
import type { FamilyListItem } from '@/types/ui-models'
import { adresUret } from '@/utils/adresUret'
import { getCategoryDisplayName, getLocalizedCategorySlug, kategoriMetniniIndir } from '@/utils/categoryHelpers'
import { aileMetniniIndir, dildekiMetin } from '@/utils/dilMetni'
import { musteriyeGorunurAciklama } from '@/utils/icIngestNotu'
import { getProductDisplayName, getProductModelLabel } from '@/utils/productHelpers'
import { Routes } from '@/utils/routes'
import { DEFAULT_TENANT_ID } from '@/utils/tenantConstants'
import { adresDili } from '@/utils/yuzeyAdresleri'
import SeriesLandingView from '@/views/category/SeriesLandingView'
import IlgiliRehberler from '@/views/knowledge/IlgiliRehberler'

import { ProductDetailPage as PageComponent } from './ProductDetailPageView'

/**
 * AİLE SAYFASI — üst veri + gövde, İKİ rotanın ortak çekirdeği (REC-300 Faz 3b).
 *
 * NİÇİN AYRI MODÜL: bu kod 2026-09-24'e kadar yalnız `app/[lang]/products/[slug]/page.tsx`'in
 * içindeydi. K3-b şeması aynı sayfayı ikinci bir adreste de çizecek (`/tr/urun/<aile>` ve
 * `/tr/urun/<model>-p-<sku>`). Gövdeyi yeni rotaya KOPYALAMAK iki kaynağı ayrıştırırdı —
 * REC-205'te aynı nesne iki farklı sayfadan yayınlanınca Google zayıf olanı eledi. İki rota
 * artık bu modülü çağırır; aralarındaki TEK fark `sunucuSku` (model rotası seçili modeli verir).
 *
 * Taşıma BİREBİR: davranış değişikliği yok (bkz. products/[slug] testleri). Sayfa sınıfı ilanları
 * (`dynamic`, `revalidate`, `generateStaticParams`) rota dosyasında kalır — Next.js onları yalnız
 * rota modülünden okur.
 *
 * F5-B W2.2 — PDP AİLE (product_families) kanoniktir. Eski varyant slug'ları 308 ile aile
 * URL'ine taşınır.
 */

// INV-DIL-DUSUSU-1: başlık/açıklama yalnız sayfanın dilinde; yoksa zincirin sonraki (aynı dildeki)
// halkasına düşer, başka dile düşmez.
const pickLang = dildekiMetin

/**
 * URN-135 (Design D4): Lineo Quiet AİLE sayfasının title / H1 / ilk paragraf / meta metni, DB'ye yazılmadan, slug'a
 * özel geçersiz kılma olarak (`src/data/sessizFan/aileMetinleri.ts`; gerekçe ve silinme koşulu orada). Slug eşleşmezse
 * `null`: bugünkü DB zinciri AYNEN çalışır. Çağıranlar YALNIZ aile rotasında çağırır (`sunucuSku` yok): model sayfasının
 * başlığı ve açıklaması modele aittir, aile tanıtımı değildir. Varyant nesneleri olduğu gibi verilir (bu dosya ham
 * `sku` okumaz: INV-SKU-GORUNMEZ-1).
 *
 * Girdiler sunucuda zaten yüklü canlı varyantlardan gelir (ek sorgu yok); ses sayısı `sesEtiketi`den, model sayısı canlı
 * varyant sayısından. Hesaplanan dizeler istemciye küçük prop olarak geçer; şablonlar istemci demetine girmez.
 */
function lineoAileMetni(
  lang: string,
  family: { slug: string },
  variants: ReadonlyArray<{ sku?: string | null }>,
): AileMetniGecersizKilma | null {
  const dict = lang === 'en' ? en : tr
  return aileMetniGecersizKil(family.slug, lang, {
    varyantlar: variants,
    nModel: variants.length,
    sesSozlugu: sesEtiketSozlugu(dict.categorySilentFan.ses),
  })
}

/**
 * Aile/model sayfasının MUTLAK adresleri (canonical + hreflang + og:url) — REC-300 Faz 3d.
 *
 * KAPALI (bugün): `${SITE_URL}/<dil>${Routes.product(aile)}` — model sayfası yok, `?sku=` kanoniğe girmez.
 * AÇIK (plan §2): aile → `adresUret(aile)`; model rotası (`sunucuSku` verilmiş) → modelin KENDİ adresi
 * (her model kendi kanoniğidir; aile adresini kanonik ilan etmek 442 modeli dizinden düşürürdü).
 * Faz 2 öncesi modelin slug metni aile slug'ıdır (rota modeli SKU'dan çözer).
 */
export function aileSayfasiAdresleri(
  aileSlug: string,
  sunucuSku: string | null = null,
  bayrak: boolean = ADRES_SEMASI_K3B,
): { tr: string; en: string } {
  if (!bayrak) {
    return { tr: `${SITE_URL}/tr${Routes.product(aileSlug)}`, en: `${SITE_URL}/en${Routes.product(aileSlug)}` }
  }
  // URN-31: canonical = `kanonikModelSku` — model kendisi, SÜRÜM temel modelin adresi (URN-27 asgarisi); liste
  // dışı SKU (rota zaten 404 verir) 404 adrese işaret etmesin diye aile adresine düşer.
  const kanonikSku = sunucuSku ? kanonikModelSku(sunucuSku) : null
  const yol = (dil: 'tr' | 'en') =>
    kanonikSku
      ? adresUret({ tur: 'model', aileSlug, sku: kanonikSku }, dil, true)
      : adresUret({ tur: 'aile', slug: aileSlug }, dil, true)
  return { tr: `${SITE_URL}${yol('tr')}`, en: `${SITE_URL}${yol('en')}` }
}

/** Aile sayfasının üst verisi (canonical, hreflang, OG). Hata sayfayı patlatmaz — sabit başlık döner. */
export async function aileSayfasiUstVerisi(
  lang: string,
  slug: string,
  /** Model rotasının seçtiği SKU — K3-b açıkken kanonik o modelin adresi olur. */
  sunucuSku: string | null = null,
): Promise<Metadata> {
  preloadFamily(slug, lang)

  try {
    const detail = await getCachedFamilyDetail(slug, lang)

    if (detail) {
      const { family, variants } = detail
      // ?sku= canonical'a GİRMEZ — aile URL'i tek kanonik adrestir.
      //
      // DİL ÖNEKİ ŞART (T083-VH). Eskiden burası `${SITE_URL}/products/${slug}` idi ve üç şeyi
      // aynı anda bozuyordu: (1) `middleware.ts:86` dil öneksiz her kullanıcı rotasını 307 ile
      // yönlendirdiği için kanonik bir YÖNLENDİRMEYİ gösteriyordu, (2) yönlendirmenin hedefi
      // `Accept-Language`'a göre seçildiğinden kanonik ZİYARETÇİYE GÖRE değişiyordu,
      // (3) en pahalısı: `/tr/...` ve `/en/...` sayfalarının İKİSİ DE aynı kanoniği bildiriyordu
      // → arama motoru kopya sayıp bir dili indeksten düşürebilirdi. `sitemap.ts` doğruyu
      // bildiriyordu, bu sayfa onu çürütüyordu.
      // Cetvel: docs/standards/canonical-url-standard.md §4 · bekçi: INV-CANONICAL-2.
      //
      // `Routes.product` + dil öneki bileşimi KASITLI: `sitemap.ts` de birebir aynı ifadeyi
      // kullanır, böylece iki yüzey aynı kaynaktan üretilir ve sessizce ayrışamaz.
      // REC-300 Faz 3d: adresler `aileSayfasiAdresleri`'nden — bayrak kapalıyken bu ifadenin AYNISI.
      const { tr: trUrl, en: enUrl } = aileSayfasiAdresleri(family.slug, sunucuSku)
      const canonicalUrl = lang === 'en' ? enUrl : trUrl
      // REC-108: sekme başlığı ve arama sonucu başlığı da dili bilir.
      // URN-135 D4: Lineo Quiet aile sayfası için geçersiz kılma varsa title/description ONDAN gelir (OpenGraph aynı değerler).
      const ozelMetin = sunucuSku ? null : lineoAileMetni(lang, family, variants)
      // URN-149: debi aralığı yalnız şablon-dışı yedek zincirinde ve toplam ≤60 karakter kalırsa title'a girer.
      // Lineo geçersiz kılması ve dolu `meta_title` sabittir (dokunulmaz).
      const title =
        ozelMetin?.title ||
        pickLang(family.meta_title, lang) ||
        aileTitleDebili(familyName(family, lang), aileDebiAraligi(variants, lang))
      // ⭐İÇ INGEST NOTU ARAMA SONUCUNA DA ÇIKAMAZ (canlı olay, 2026-09-05): aile
      // açıklaması bu zincirin İKİNCİ halkası, yani 11/40 ailede Google'a "Avensair 2026
      // fiyat listesinden aktarılan temel ürün (Tier C)." diye açıklama gidebilirdi.
      // Süzgeç null döndürünce zincir bir sonraki halkaya düşer — davranış "açıklama yok"
      // ile aynıdır, uydurma metin ÜRETİLMEZ.
      const description =
        ozelMetin?.meta ||
        aciklamaKirp(pickLang(family.meta_description, lang)) ||
        aciklamaKirp(musteriyeGorunurAciklama(pickLang(family.description, lang))) ||
        // Son çare SEO açıklaması — sözlük yok (RSC metadata), dil koşuluyla çözülür.
        (lang === 'en' ? 'VentHub Product Details' : 'VentHub Ürün Detayı')
      const coverPath = variants.find((v) => v.images.length > 0)?.images[0]?.path

      return {
        title,
        description,
        alternates: {
          canonical: canonicalUrl,
          // `EN_YAYIN` kapalıyken hreflang YOK, yalnız canonical (REC-300 3e-3); açılınca geri gelir.
          ...hreflangAlani({
            languages: {
              tr: trUrl,
              en: enUrl,
              'x-default': trUrl,
            },
          }),
        },
        openGraph: {
          title,
          description,
          url: canonicalUrl,
          siteName: 'VentHub',
          images: [
            {
              url: coverPath ? storagePathToUrl(coverPath) : '/images/og-default.jpg',
              width: 1200,
              height: 630,
            },
          ],
          locale: lang === 'en' ? 'en_US' : 'tr_TR',
          type: 'website',
        },
      }
    }
  } catch (e) {
    console.warn('generateMetadata error for product family:', e)
  }

  return {
    title: 'Ürün Detayı | VentHub',
    description: 'VentHub Endüstriyel Havalandırma Sistemleri Ürün Detayı',
  }
}

/** İlgili aileler: kategoriden okunan aday sayısı (eskiden istemci çağrısındaki `limit: 12`) ve gösterilen kart sayısı. */
export const ILGILI_AILE_ADAY_AZAMI = 12
export const ILGILI_AILE_GOSTERILEN = 4

/**
 * Bir kategorinin vitrin aileleri önbelleği (URN-147). Eskiden `ProductDetailPageView` ('use client') bu listeyi
 * tarayıcıdan çekiyordu: XHR yanıtı teklif modundaki ailenin gerçek `min_price`'ını taşıyordu (INV-FIYAT-SIZINTI-3 yüzeyi).
 * Anahtar `lang` VE `tenantId` içerir (kural 12) ve kategori kimliğiyle sınırlıdır (mevcut aileyi çıkarma önbellekten
 * SONRA yapılır; kategorideki tüm ailelerin sayfaları tek girdiyi paylaşır). Etiketler KEŞİF alanıdır
 * (`PRODUCTS_DISCOVERY_TAG` + kiracı etiketi): webhook aile/ürün/kategori değişiminde bunu zaten tazeler. Hata FIRLATILIR
 * (önbelleğe hata yazılmaz).
 */
export const getCachedKategoriAileleri = (lang: string, tenantId: string, kategoriId: string) => unstable_cache(
  async () => (await getFamiliesEnriched(supabaseStaticClient, { categoryIds: [kategoriId], limit: ILGILI_AILE_ADAY_AZAMI })).items,
  ['pdp-related-families', lang, tenantId, kategoriId],
  { tags: kesifEtiketleri(tenantId, ['product_families', 'brands', 'products', 'product_images']), revalidate: 86400 }
)()

/** Kategorinin vitrin ailelerini okur; okuyamazsa FIRLATIR. Testte enjekte edilir (`AileSayfasi` → `ilgiliAileler`). */
export type IlgiliAileOkuyucu = (kategoriId: string) => Promise<FamilyListItem[]>

/**
 * PDP "İlgili aileler" kartları (URN-147). Kural istemci davranışıyla BİREBİR: alt kategori (yoksa ana kategori) kimliği,
 * 12 aday, mevcut aile hariç, ilk 4. Fiyat sayfanın ana kategorisinin hükmüyle süzülür (`listeFiyatiniSuz`): teklif
 * modunda `min_price` istemciye hiç verilmez. Okunamazsa boş liste + uyarı (sayfa kırılmaz, hata önbelleğe yazılmaz).
 */
export async function ilgiliAileVerisi(
  family: { id: string; subcategory_id?: string | null; category_id?: string | null } | null,
  kategori: { metadata?: unknown } | null,
  oku: IlgiliAileOkuyucu,
): Promise<FamilyListItem[]> {
  const kategoriId = family?.subcategory_id ?? family?.category_id ?? null
  if (!family || !kategoriId) return []
  try {
    const aday = (await oku(kategoriId)).filter((f) => f.id !== family.id).slice(0, ILGILI_AILE_GOSTERILEN)
    // FamilyCard `description` OKUMAZ; ham {tr,en} nesnesi istemciye inerse RSC yükünde EN sayfada TR metin kalır
    // (INV-DIL-DUSUSU-1, e2e/dil-dususu.e2e.ts). Kart için gereksiz alan sunucuda atılır.
    return listeFiyatiniSuz(aday.map((f) => ({ ...f, description: null })), kategori)
  } catch (hata) {
    console.warn(`[aileSayfasi] ilgili aileler okunamadı (${kategoriId}); kartsız çiziliyor`, hata)
    return []
  }
}

export interface AileSayfasiProps {
  lang: string
  slug: string
  /**
   * Model rotasının SUNUCUDA seçtiği SKU (INV-MODEL-SSR-1). Verilirse gövde `?sku=` köprüsüne
   * bakmaz; teknik tablo, başlık, görsel ilk HTML'de o modelden çizilir. Aile rotası vermez.
   */
  sunucuSku?: string | null
  /** Testte enjekte edilen ilgili aile okuyucu; verilmezse önbellekli üretim okuyucusu kullanılır. */
  ilgiliAileler?: IlgiliAileOkuyucu
}

/** Aile sayfası gövdesi — rota kararı + JSON-LD + görünüm. */
export async function AileSayfasi({ lang, slug, sunucuSku = null, ilgiliAileler }: AileSayfasiProps) {
  preloadFamily(slug, lang)

  // T138 K1: zincir kararı `resolveProductRoute`'ta (saf, DI'lı, test edilebilir);
  // sayfa yalnız SONUCU uygular. 'generic' prerender tohumu sorgu yapmadan geçer.
  const resolution: ProductRouteResolution =
    slug === 'generic'
      ? { kind: 'unavailable' }
      : await resolveProductRoute(slug, lang, urunRotasiBagimliliklari())

  // permanentRedirect / notFound birer istisna fırlatır — koşulsuz, en üstte çağrılır.
  if (resolution.kind === 'redirect') permanentRedirect(resolution.to as Route)

  // SERİ → kendi landing'i (HTTP 200). Doğrudan varyantı olmadığı için PDP'ye giremez;
  // K1 öncesinde burada "ürün bulunamadı" kutusu basılıyordu (soft-404: 200 + boş sayfa).
  //
  // T138-VH K7: K1 bu dalda HİÇ JSON-LD basmıyordu (`buildProductGroupJsonLd` yalnız aşağıdaki
  // `family` dalında çağrılıyor, `variants` boş olduğu için seriye hiç girmiyordu — ölçüldü).
  // `ProductGroup` burada UYGUN DEĞİL (seri satılabilir bir ürün değil, model listesi);
  // `buildSeriesLandingJsonLd` CollectionPage + ItemList üretir (gerekçe: jsonld.ts yorumu).
  if (resolution.kind === 'series') {
    const { series, models } = resolution.landing
    const gorunenSeriAdi = familyName(series, lang)
    const description =
      pickLang(series.description, lang) ||
      (lang === 'en'
        ? `${gorunenSeriAdi} models at VentHub`
        : `VentHub'da ${gorunenSeriAdi} modelleri`)
    const seriesJsonLd = buildSeriesLandingJsonLd({
      lang,
      baseUrl: SITE_URL,
      seriesSlug: series.slug,
      name: gorunenSeriAdi,
      description,
      models,
    })

    assertNoUuid(seriesJsonLd)

    return (
      <>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(seriesJsonLd).replace(/</g, '\\u003c').replace(/>/g, '\\u003e') }}
        />
        <SeriesLandingView series={aileMetniniIndir(series, lang)} models={models} lang={lang} />
      </>
    )
  }

  // GERÇEK 404 → ne aktif varyantlı aile, ne seri, ne varyant slug'ı. Varyantsız ve
  // seri OLMAYAN aile de buraya düşer: içi boş bir ürün sayfası 200 dönmemeli.
  if (resolution.kind === 'not-found') notFound()

  // `unavailable` = veri yok DEĞİL, veriye ULAŞILAMADI (ağ/RPC/env). 404 basılmaz —
  // önbelleğe alınabilen kalıcı bir yokluk beyanı olurdu.
  const detail = resolution.kind === 'family' ? resolution.detail : null

  // URN-38 + URN-247: veri yoksa içi boş 200 ("Ürün Bulunamadı") çizilmez — o sayfa önbelleğe girer ve
  // indekslenebilirdi. Hata fırlatılır: sayfa önbelleğe alınmaz, ISR son iyi sayfayı korur.
  // Yalnız 'generic' prerender tohumu muaf (veri okumaz).
  if (!detail && (sunucuSku || slug !== 'generic')) {
    const sayfa = sunucuSku ? 'model' : 'aile'
    throw new Error(`${sayfa} sayfası verisi alınamadı (${slug}, ${sunucuSku ?? '-'}): veriye ulaşılamadı`)
  }

  const family = detail?.family ?? null
  const variants = detail?.variants ?? []

  // Model rotası: istenen SKU bu ailenin aktif varyantı değilse model sayfası AÇILMAZ. Aksi hâlde
  // ailenin ilk modeli, başka bir modelin adresinde çizilirdi (INV-MODEL-SSR-1'in önlediği kusur).
  if (sunucuSku && detail && !variants.some((v) => v.sku === sunucuSku)) notFound()

  // ⭐REC-111: kategori JSON-LD'den ÖNCE çözülür — teklif modu kararı ona bağlı.
  // Eskiden bu satırlar aşağıda, breadcrumb bloğunda duruyordu ve `buildProductGroupJsonLd`
  // kategoriyi hiç görmüyordu; sonuç, vitrin "Teklif Alın" derken schema.org'da gerçek
  // fiyatın yayınlanmasıydı (canlıda 80 adresin 72'si).
  const mainCategory = family?.category ?? null
  const subCategory = family?.subcategory ?? null

  // W3.1: aile bulunamadıysa (not-found) JSON-LD hiç yazılmaz — tanımlanacak bir
  // ürün yok. Biçim `buildProductGroupJsonLd` içinde seçilir (URN-138): tüm varyantı görünür fiyatlı aile
  // ProductGroup + hasVariant[]; teklif kipli / fiyatsız / karışık aile CollectionPage + ItemList (offers HİÇ yazılmaz).
  // Model rotası (`sunucuSku`) AYNI çağrıdan geçer: ayrı bir model JSON-LD'si yok, karar tek yerde.
  // URN-135 D4: görünen ilk paragraf ile yapısal `description` AYNI kaynaktan (görünen = yapısal). Ad (`name`) ve diğer
  // alanlar DEĞİŞMEZ; yalnız açıklama sayfanın dilindeki geçersiz kılınmış paragrafla değişir.
  const ozelMetin = family && !sunucuSku ? lineoAileMetni(lang, family, variants) : null
  const jsonLdAilesi =
    family && ozelMetin
      ? { ...family, description: { ...(family.description ?? {}), [lang === 'en' ? 'en' : 'tr']: ozelMetin.ilkParagraf } }
      : family
  const jsonLd = jsonLdAilesi
    ? buildProductGroupJsonLd({ family: jsonLdAilesi, variants, lang, baseUrl: SITE_URL, mainCategory })
    : null

  if (jsonLd) assertNoUuid(jsonLd)

  // T154-VH bağlama — MODEL dalında BreadcrumbList JSON-LD.
  //
  // Kategori adları SUNUCUDA çözülür. İstemci bağlamı (`useCategories()`) ilk render'da BOŞTUR;
  // görsel kırıntı da oradan kurulunca ham HTML'de kategori/marka bağlantısı yoktu (URN-21, canlıda
  // ölçüldü). Artık görsel kırıntı da bu sunucu zincirini prop olarak alır.
  //
  // Ham `category.name`/slug YAZILMAZ (Mutlak Kural 7): DB'deki ad İngilizce'dir ve TR
  // sayfaya sızar. Sözlük → menu_label → name zinciri `getCategoryDisplayName` içinde.
  const dict = lang === 'en' ? en : tr
  const t = (key: string) => getDictValue(dict, key)

  // URN-144 (karar 410): kategori zinciri `parent_id`'den kurulur; ürün/aile sütunlarının anlamına (kök = category_id)
  // dayanılmaz — göç sonrası sütunlar karma olabilir. Yaprak = en derin satır (alt kategori varsa o, yoksa ana);
  // (`aileKategoriZinciri`: eksik halkalar React.cache'li üst okuyucudan; iki kademede ek okuma yok, hata fırlar).
  const kategoriZinciri = await aileKategoriZinciri(mainCategory, subCategory, (id) => getCachedKategoriUstById(id))
  const zincirAdimlari = kategoriZinciri.map((k) => ({
    ad: getCategoryDisplayName(k, t),
    slug: getLocalizedCategorySlug(k, lang),
  }))

  // Kategori çözülemezse basamak HİÇ eklenmez (zincir kısalır, kırılmaz) — görsel
  // breadcrumb'ın ve CategoryLandingView'ın "parentVm yoksa basamak yok" kuralıyla aynı.
  // Ad boşsa da eklenmez: `buildBreadcrumbJsonLd` boş adda ATAR, ve boş bir basamak
  // zaten makineye hiçbir şey söylemez.
  // REC-108: kırıntı yolunun son basamağı da görünen addır — hem boşluk kontrolü hem
  // basılan değer TEK giriş noktasından gelir, ikisi ayrışamaz.
  const gorunenAileAdi = family ? familyName(family, lang) : ''

  // URN-21: kırıntı zinciri BİR kez kurulur; JSON-LD ve görünür `<nav>` AYNI diziyi tüketir (ayrışamaz).
  // Yol/ad kuralları `aileKirintiAdimlari`'nda (adresler adres üreticisinden, adlar bu sayfada çözülmüş).
  // URN-126: marka basamağı kırıntıda YOK (kategoriden geri giden kullanıcı markanın tüm ürünlerine
  // düşmesin); marka bağlantısı sayfadaki ÜRETİCİ bloğunun işidir ve zincire girdi olarak VERİLMEZ.
  // Adres sunucuda çözülür (marka kataloğu istemci demetine girmesin); çözülemezse `null` → düz metin.
  const markaHref = family ? ureticiMarkaAdresi(family.brand_name, adresDili(lang)) : null
  const seciliModel = sunucuSku ? variants.find((v) => v.sku === sunucuSku) : undefined
  const kirinti: KirintiAdimi[] =
    family && gorunenAileAdi.trim()
      ? aileKirintiAdimlari({
          dil: adresDili(lang),
          anasayfaAdi: kirintiAnaSayfaAdi(t),
          zincir: zincirAdimlari,
          aile: { ad: gorunenAileAdi, slug: family.slug },
          model: seciliModel
            ? { etiket: getProductModelLabel(seciliModel) ?? getProductDisplayName(seciliModel, family, lang) }
            : null,
        })
      : []
  const breadcrumbJsonLd =
    family && kirinti.length >= 2
      ? konumYoluJsonLd({
          lang,
          baseUrl: SITE_URL,
          steps: kirinti,
          // Son halka = sayfanın canonical adresi (aynı kaynak: aileSayfasiAdresleri, model rotasında modelin adresi).
          sayfaAdresi: aileSayfasiAdresleri(family.slug, sunucuSku)[lang === 'en' ? 'en' : 'tr'],
        })
      : null

  if (breadcrumbJsonLd) assertNoUuid(breadcrumbJsonLd)

  // URN-147: ilgili aileler sunucuda okunur ve fiyatı süzülür (eskiden tarayıcıdan çekiliyordu).
  const initialRelatedFamilies = await ilgiliAileVerisi(
    family,
    mainCategory,
    ilgiliAileler ?? ((kategoriId) => getCachedKategoriAileleri(lang, DEFAULT_TENANT_ID, kategoriId)),
  )

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c').replace(/>/g, '\\u003e') }}
        />
      )}
      {breadcrumbJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, '\\u003c').replace(/>/g, '\\u003e') }}
        />
      )}
      {/* W4b: KDV etiketi sabit değil — bireysel/anon brüt, bayi/kurumsal net görür. */}
      {/* INV-DIL-DUSUSU-1 gömülü katman: istemciye yalnız sayfanın dilindeki metin gider. */}
      <PageComponent
        family={family ? {
          ...aileMetniniIndir(family, lang),
          category: family.category ? kategoriMetniniIndir(family.category, lang) : null,
          subcategory: family.subcategory ? kategoriMetniniIndir(family.subcategory, lang) : null,
        } : family}
        // URN-142: gerçek fiyat teklif modunda 'use client' sınırını geçmez (JSON-LD yukarıda süzülmemiş veriyle kuruldu).
        variants={varyantFiyatiniSuz(variants, mainCategory)}
        priceTaxIncluded={detail?.price_tax_included ?? null}
        sunucuSku={sunucuSku}
        kirinti={kirinti}
        markaHref={markaHref}
        gorunenBaslik={
          family
            ? aileBasligiDebili(ozelMetin?.h1 ?? gorunenAileAdi, aileDebiAraligi(variants, lang))
            : (ozelMetin?.h1 ?? null)
        }
        gorunenAciklama={ozelMetin?.ilkParagraf ?? null}
        initialRelatedFamilies={initialRelatedFamilies}
      />
      {/* REC-452 (rehber-yazisi-standard R3.1): aile → o aileye bağlanan rehber. Aile bulunamadıysa
          (unavailable) blok yok; yazı yoksa `IlgiliRehberler` hiçbir şey basmaz. */}
      {family && (
        <IlgiliRehberler
          rehberler={ilgiliRehberler(`vh:aile/${family.slug}`, lang)}
          baslik={t('bilgiMerkezi.ilgiliRehberler')}
        />
      )}
    </>
  )
}
