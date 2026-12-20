import { MetadataRoute } from 'next'

import { ADRES_SEMASI_K3B, EN_YAYIN } from '../config/features'
import { yasalDizinDisi } from '../config/legal'
import { SITE_URL } from '../config/siteUrl'
import { sitemapModelMi } from '../config/yayindaModeller'
import { HVAC_BRANDS } from '../data/brands'
import { rotaDiliYoluOku } from '../lib/adres/rotaDiliTablo'
import { bilgiMerkeziSiteHaritasi } from '../lib/bilgiMerkezi/siteHaritasi'
import { getCachedAileSlugListesi } from '../lib/data/aileListesi'
import { siteHaritasiAlternates } from '../lib/seo/enYayinKurali'
import { urunsuzMarkaSluglari } from '../lib/seo/markaUrunDurumu'
import { getCategories } from '../lib/services/category.service'
import { type FamilySitemapData, getAllFamilySlugs, getBrandFamilyCount, getFamilySitemapData } from '../lib/services/family.service'
import { supabaseStaticClient } from '../lib/supabase/static'
import { getLocalizedCategorySlug } from '../utils/categoryHelpers'
import { DEFAULT_TENANT_ID } from '../utils/tenantConstants'
import { adresDili, adresRotalari, kategoriArgumanlari } from '../utils/yuzeyAdresleri'

/**
 * W3 (render-dalga1) — YEDEK TAZELEME YOLU.
 *
 * Sitemap DB'den üretiliyor ama hiçbir webhook dalı onu tazelemiyordu: build'de donuyor,
 * yeni ürün/kategori/aile arama motorlarına hiç bildirilmiyordu. Webhook artık
 * `revalidatePath('/sitemap.xml')` çağırıyor; bu beyan İKİNCİ hattır — webhook düşerse
 * (secret rotasyonu, ağ hatası, 401) sitemap en fazla bu süre kadar bayat kalır.
 *
 * 6 saat: katalog günde birkaç kez değişiyor; daha kısası boşuna DB yükü, daha uzunu
 * webhook arızasında fark edilmeyecek kadar bayat.
 */
export const revalidate = 21600

/** Arama dizinine girebilen yasal sayfalar (haritaya yalnız `yasalDizinDisi()` false iken yazılır; bkz. `staticRoutesList`). */
const YASAL_HARITA_ROTALARI = ['/legal/kvkk', '/legal/gizlilik-politikasi', '/legal/cerez-politikasi']

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_URL
  /**
   * REC-204 — site haritasına HANGİ dillerin yazılacağı.
   *
   * `EN_YAYIN` kapalıyken `/en/…` adresleri site haritasından TAMAMEN çıkar: Google'a
   * "bunları tara" diye bir talep gitmez. Sayfalar çalışmaya devam eder (bkz. bayrağın
   * kendi gerekçesi, `src/config/features.ts`).
   *
   * `alternates.languages` blokları da AYNI BAYRAĞA BAĞLI (REC-300 Faz 3e-3, OPS hükmü 2026-09-29):
   * kapalıyken satırda `alternates` alanı hiç çıkmaz (Google'a dizine kapalı `/en` eşi
   * gösterilmez, sayfaların `<link rel=alternate>`i de aynı kuralla kalkar — `enYayinKurali.ts`);
   * açılınca bugünkü çıktı BİREBİR geri gelir. Bayrağın eski "BİLİNEN SINIR" maddesi bununla kalktı.
   */
  const locales = EN_YAYIN ? ['tr', 'en'] : ['tr']

  // Fetch all categories, product families and per-category product counts.
  //
  // HATA YUTULMAZ (REC-300 onarımı, OPS 2026-09-29): önceki `.catch(() => [])` build anındaki TEK geçici DB
  // hatasını boş listeye çeviriyordu → ürünsüz/kategorisiz harita üretilir, Google'a o gider (CI koşusu
  // 36548708171: kategori 24, ürün 0 ölçüldü). Artık hata build'i KIRAR; yeniden deneme ile örtülmez —
  // Vercel önceki başarılı yayını tutar, bozuk harita canlıya çıkmaz. Servisler zaten `throw` eder.
  //
  // TEK İSTİSNA — SAHTE VERİTABANLI CI BUILD'İ: `ci.yml` `Build (blocking)` adımı `dummy.supabase.co` ile
  // (ağ yok) koşar ve rotaların ağsız ortamda da ÜRETİLEBİLMESİ zorunludur (bkz. `urunlerSayfasi.tsx`
  // "HATA YOLU"; ilk denemede bu PR o build'i kırdı — koşu 36553735279). Sahte adreste veri hiç gelmez;
  // orada boş liste ile devam edilir ve uyarı basılır. Gerçek adreste (Vercel, e2e-smoke gerçek-env build'i)
  // katı kural geçerlidir.
  // BİREBİR eşitlik (OPS şartı): boş, tanımsız, yanlış yazılmış ya da `xdummy.supabase.co` gibi kaçak adres
  // gevşek kola GİRMEZ — yanlış yapılandırılmış canlı ortam sessizce ürünsüz haritaya düşmesin.
  const veritabaniSahte = process.env.NEXT_PUBLIC_SUPABASE_URL === 'https://dummy.supabase.co'
  // URN-246: YALNIZ derlemede aile slug'ları paylaşılan önbellekten (ön üretimle aynı okuma). Çalışma anında harita
  // eskisi gibi DB'den okur: webhook düşerse harita tazeliği 6 saatte kalır, 24 saate uzamaz.
  const aileSluglari = () =>
    process.env.NEXT_PHASE === 'phase-production-build'
      ? getCachedAileSlugListesi('tr', DEFAULT_TENANT_ID)
      : getAllFamilySlugs(supabaseStaticClient)
  const [categories, familySlugs, { aileTarihleri, modeller }, countRes] = await Promise.all([
    veritabaniSahte ? getCategories(supabaseStaticClient).catch(() => []) : getCategories(supabaseStaticClient),
    veritabaniSahte ? aileSluglari().catch(() => []) : aileSluglari(),
    // REC-454: aile lastmod'u = ailenin + aktif varyantlarının en son `updated_at`'i. Hata yutulmaz
    // (aynı katı kural); sahte veritabanında boş harita → lastmod hiç yazılmaz.
    // REC-300 3e-2: aynı sorgu aktif model listesini de döner (ikinci sorgu YOK); bayrak kapalıyken kullanılmaz.
    veritabaniSahte
      ? getFamilySitemapData(supabaseStaticClient).catch(
          (): FamilySitemapData => ({ aileTarihleri: new Map<string, string>(), modeller: [] }),
        )
      : getFamilySitemapData(supabaseStaticClient),
    // Supabase builder reject ETMEZ; hata {error} alanında döner — aşağıda AÇIKÇA fırlatılır.
    supabaseStaticClient.rpc('get_category_counts'),
  ])
  if (veritabaniSahte) {
    console.warn('[sitemap] sahte veritabanı (dummy.supabase.co): kategori/aile satırları OLMADAN üretildi — yalnız CI derlemesi için')
  } else {
    if (countRes.error) throw new Error(`sitemap: get_category_counts başarısız — ${countRes.error.message}`)
    // Hata olmadan BOŞ dönmek de ürünsüz haritadır (canlıda 24 kategori / 47 aile var; sıfır = veri kaybı).
    if (categories.length === 0 || familySlugs.length === 0) {
      throw new Error(
        `sitemap: boş katalog (kategori ${categories.length}, aile ${familySlugs.length}) — ürünsüz harita üretilmez`,
      )
    }
  }

  // Nav (CategoryContext) ile tutarlılık: yalnız ÜRÜNÜ OLAN kategoriler sitemap'e yazılır.
  // Boş iskele kategoriler (gelecekteki ürün ailesi için bilinçli oluşturulmuş) DB'de kalır
  // ama arama motorlarına sunulmaz.
  const categoryCountMap = new Map<string, number>()
  for (const row of countRes.data ?? []) {
    categoryCountMap.set(row.category_id, row.product_count ?? 0)
  }
  const categoriesWithProducts = categories.filter((cat) => (categoryCountMap.get(cat.id) ?? 0) > 0)
  // NOT (REC-205): `categoriesById` ve `subCategoriesWithProducts` yalnız iki seviyeli adres
  // üretimi için vardı; o blok kaldırıldığı için ikisi de gereksizleşti. Alt kategoriler
  // `categoriesWithProducts` içinde zaten yer alıyor ve tek seviyeli adresle ilan ediliyor.

  // 1. Static Routes
  const staticRoutesList = [
    '',
    '/products',
    '/brands',
    '/contact',
    '/about',
    // `/destek/merkez` ÇIKTI (karar 92): adres 308 verir; Bilgi Merkezi aşağıda kendi bloğunda
    // (bölüm adı dile göre değiştiği için bu ortak listeye giremez).
    // Ürün Seçici (karar K17): hesaplama araçlarının tek kalıcı girişi. Dört aracın
    // KENDİ adresleri sitemap'te YOK ve bu kasıtlı — arama motoruna verilen kapı tek
    // olsun; araçlar bu sayfadan bulunur.
    '/urun-secici',
    // `/cart` YOK (PR-1, bot karnesi 2026-09-24): sepet X-Robots noindex taşır; dizine
    // kapalı adresi site haritasında ilan etmek Search Console'da "gönderildi ama noindex"
    // hatası üretir.
    // Yasal sayfalar (KVKK, gizlilik, çerez) AYNI KURALLA: taslakken `noindex, follow` basarlar (URN-97,
    // `yasalDizinDisi`), bu yüzden haritada YOK (URN-140, GEO-SEO SEO-61: üçü canlı haritada duruyordu). Hukukçu teyidi ve
    // satıcı bilgileri tamamlanınca `yasalDizinDisi()` false olur ve satırlar kendiliğinden geri gelir (sayfanın robots'u
    // ile harita AYNI işlevden okur; ayrışamaz). EN karşılıkları aynı listeden `locales` ile üretildiği için aynı kurala bağlı.
    ...(yasalDizinDisi() ? [] : YASAL_HARITA_ROTALARI),
  ]

  // REC-300 Faz 3e-1: TÜM ürün/kategori/marka/aile adresleri `adresUret` katmanından (`yuzeyAdresleri`) gelir;
  // bayrak (`ADRES_SEMASI_K3B`) kapalıyken çıktı eski kodla bayt bayt aynıdır (INV-SITEMAP-ADRES-1, altın veri).
  // Adres her dil için ayrı üretilir: hem satırın `url`i hem hreflang eşi aynı üreticiden çıkar.
  const dilYolu = (lang: string) => adresRotalari(adresDili(lang))

  // Ürün listesi şemaya duyarlıdır (`/products` ↔ `/urunler`); diğer statik sayfalar şemadan bağımsız.
  // Statik sayfalar dilde GÖRÜNEN adresle ilan edilir (rota dili, OPS-52): kanonik = sitemap adresi
  // (canonical-url-standard); ikisi de aynı `rotaDiliYoluOku` tablosundan çıkar. Anahtar kapalıyken
  // `rotaDiliYoluOku` rotayı AYNEN döndürür → bugünkü `/${lang}${route}`.
  const statikYol = (lang: string, route: string): string =>
    route === '/products'
      ? dilYolu(lang).products()
      : route === '/brands'
        ? dilYolu(lang).brands() // marka listesi şemaya duyarlı (URN-85): TR `/tr/markalar` ↔ EN `/en/brands`
        : `/${lang}${rotaDiliYoluOku(route, lang)}`

  const staticRoutes: MetadataRoute.Sitemap = locales.flatMap((lang) =>
    staticRoutesList.map((route) => ({
      url: `${baseUrl}${statikYol(lang, route)}`,
      // lastmod YOK (REC-454): bu sayfaların güvenilir değişiklik tarihi yok. Eskiden `new Date()`
      // yazılıyordu = her üretimde "bugün değişti" → Google haritanın tarihlerine güvenmeyi bırakır.
      // Uydurma tarih yerine alan hiç yazılmaz (Google: lastmod isteğe bağlıdır).
      priority: route === '' ? 1.0 : 0.8,
      ...siteHaritasiAlternates({
        tr: `${baseUrl}${statikYol('tr', route)}`,
        en: `${baseUrl}${statikYol('en', route)}`,
      }),
    }))
  )

  // 2. Category Routes (URL'ler dile göre yerelleştirilmiş slug ile üretilir; boş kategoriler hariç)
  // Kategori adresi ÜST'ü bilerek istenir ama kanonik adres kök de alt de TEK segmenttir (SEO-35 B-1: dal → `/kategori/<dal>`);
  // kapalıyken yine tek slug (`/category/<slug>`).
  const kategoriById = new Map(categories.map((c) => [c.id, c]))
  const kategoriYolu = (cat: (typeof categories)[number], lang: string): string => {
    const ust = cat.parent_id ? kategoriById.get(cat.parent_id) : undefined
    const slug = getLocalizedCategorySlug(cat, lang)
    const k = kategoriArgumanlari(slug, {
      slug,
      ustSlug: ust ? getLocalizedCategorySlug(ust, lang) : null,
    })
    return dilYolu(lang).category(k.slug, k.subSlug)
  }
  const categoryRoutes: MetadataRoute.Sitemap = locales.flatMap((lang) =>
    categoriesWithProducts.map((cat) => ({
      url: `${baseUrl}${kategoriYolu(cat, lang)}`,
      // Tarihsiz satırda `new Date()` yedeği KALDIRILDI (REC-454) — tarih yoksa alan yazılmaz.
      ...(cat.updated_at ? { lastModified: new Date(cat.updated_at) } : {}),
      priority: 0.7,
      ...siteHaritasiAlternates({
        tr: `${baseUrl}${kategoriYolu(cat, 'tr')}`,
        en: `${baseUrl}${kategoriYolu(cat, 'en')}`,
      }),
    }))
  )

  // 2b. KALDIRILDI (REC-205, 2026-09-07) — alt kategoriler için İKİNCİ, iki seviyeli adres
  // üretiliyordu: `/[lang]/category/[üst]/[alt]`. Ama yukarıdaki 2. blok (`categoryRoutes`)
  // `categoriesWithProducts` üzerinden ZATEN üst ve alt kategorilerin HEPSİNİ tek seviyeli
  // adresle ekliyor. Sonuç: aynı sayfa site haritasında iki kez, iki farklı adresle
  // (TR: 23 tek seviyeli + 17 iki seviyeli → 17 × 2 dil = 34 çift adres) ve her iki sayfa
  // da kendini kanonik ilan ediyordu.
  //
  // Google bunu ölçtü ve iki seviyeli olanı ELEDİ (GSC: "Kopya, Google kullanıcıdan farklı
  // bir standart sayfa seçti" → /tr/category/fanlar/endustriyel-tavan-vantilatorleri).
  // Haklıydı: iki seviyeli varyantta `og:url` ve `CollectionPage` yapısal verisi yoktu.
  //
  // Kanonik artık TEK SEVİYELİ; iki seviyeli adres 301 ile oraya gider (o rota yalnız
  // yönlendirme yapar). Site haritası kanonik olmayan adresi İLAN ETMEZ.

  // 3. Brand Routes
  // OPS-51: ürünsüz marka (DB'de aktif ürünü 0; şu an flexiva) sitemap DIŞI — sayfası noindex,follow basar (markaSayfasi.tsx);
  // dizine kapalı bir adresi haritada ilan etmek çelişkidir. Marka listesinde ve ana sayfa bandında logoyla kalır.
  // Karar sayfayla AYNI yardımcıdan (`markaUrunDurumu.ts`) ve harita üretildiği ANDA DB'den türer: ürün girince marka
  // satırı kendiliğinden haritaya girer (statik bayrak YOK). DB okunamazsa karar FIRLATIR (harita üretilmez; hata yutulmaz,
  // sahte-veritabanlı CI derlemesi hariç — yardımcının HATA YOLU).
  const urunsuzMarkalar = await urunsuzMarkaSluglari(HVAC_BRANDS, (ad) => getBrandFamilyCount(supabaseStaticClient, ad))
  const brandRoutes: MetadataRoute.Sitemap = locales.flatMap((lang) =>
    HVAC_BRANDS.filter((brand) => !urunsuzMarkalar.has(brand.slug)).map((brand) => ({
      url: `${baseUrl}${dilYolu(lang).brand(brand.slug)}`,
      // lastmod YOK (REC-454): marka listesi kod sabiti, sayfanın değişiklik tarihi tutulmuyor.
      priority: 0.6,
      ...siteHaritasiAlternates({
        tr: `${baseUrl}${dilYolu('tr').brand(brand.slug)}`,
        en: `${baseUrl}${dilYolu('en').brand(brand.slug)}`,
      }),
    }))
  )

  // 4. Product Routes — F5-B W2.2: AİLE tabanlı (32 aile × 2 dil).
  // Varyant URL'i sitemap'e ASLA girmez; varyant `?sku=` ile aynı aile sayfasında
  // seçilir ve kanonik adres daima aile slug'ıdır.
  const productRoutes: MetadataRoute.Sitemap = locales.flatMap((lang) =>
    familySlugs
      .filter((f) => !!f.slug)
      .map((f) => ({
        url: `${baseUrl}${dilYolu(lang).product(f.slug)}`,
        // REC-454: gerçek değişiklik tarihi (aile + aktif varyantlar). Seri slug'ı haritada yok → alan yazılmaz.
        ...(aileTarihleri.has(f.slug) ? { lastModified: new Date(aileTarihleri.get(f.slug) as string) } : {}),
        priority: 0.9,
        ...siteHaritasiAlternates({
          tr: `${baseUrl}${dilYolu('tr').product(f.slug)}`,
          en: `${baseUrl}${dilYolu('en').product(f.slug)}`,
        }),
      }))
  )

  // 4b. Model Routes — REC-300 Faz 3e-2: her aktif model kendi adresine sahip (`/tr/urun/<aile>-p-<sku>`,
  // `/en/products/<aile>-p-<sku>`). YALNIZ `ADRES_SEMASI_K3B` AÇIKKEN: kapalıyken model adresi `?sku=`
  // sorgusudur (aile sayfasının kopyası) ve haritaya girmez; kapalı çıktı bayt bayt aynıdır (INV-SITEMAP-MODEL-1).
  // `lastModified` = modelin kendi `updated_at`'i; yoksa alan yazılmaz (uydurma tarih yok, REC-454).
  const modelRoutes: MetadataRoute.Sitemap = ADRES_SEMASI_K3B
    ? locales.flatMap((lang) =>
        // URN-31: yalnız yayındaki listedeki TEMEL modeller (sürüm kanoniği temele gider; liste dışı modelin sayfası
        // yok). Boş liste = sıfır satır. DB'deki aktiflik süzgeci serviste, liste süzgeci burada.
        modeller.filter((m) => sitemapModelMi(m.sku)).map((m) => ({
          url: `${baseUrl}${dilYolu(lang).product(m.aileSlug, m.sku)}`,
          ...(m.updatedAt ? { lastModified: new Date(m.updatedAt) } : {}),
          priority: 0.8,
          ...siteHaritasiAlternates({
            tr: `${baseUrl}${dilYolu('tr').product(m.aileSlug, m.sku)}`,
            en: `${baseUrl}${dilYolu('en').product(m.aileSlug, m.sku)}`,
          }),
        })),
      )
    : []

  // `subCategoryRoutes` KALDIRILDI (REC-205) — alt kategoriler `categoryRoutes` içinde
  // zaten tek seviyeli kanonik adresleriyle var; ikinci kez eklemek çift yayın demekti.
  return [
    ...staticRoutes,
    ...bilgiMerkeziSiteHaritasi(baseUrl),
    ...categoryRoutes,
    ...brandRoutes,
    ...productRoutes,
    ...modelRoutes,
  ]
}
