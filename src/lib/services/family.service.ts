import type { SupabaseClient } from '@supabase/supabase-js'

import type { Database } from '../../types/database.types'
import type { DbCategory } from '../../types/db-rows'
import type { FamilyListItem } from '../../types/ui-models'
import { aileSlugBirlestir } from '../../utils/aileSlugBirlestir'

// F5-B W2.x — Aile (product_families) servis katmanı.
// Vitrin listeleri varyant satırı değil AİLE satırı tüketir (PS-041);
// veri kaynağı DB tarafındaki iki RPC'dir (20260812_f5b_family_rpcs.sql).

export interface GetFamiliesParams {
  categoryIds?: string[]
  searchQuery?: string
  brand?: string
  /** RPC tarafında 96'ya kadar kırpılır. */
  limit?: number
  offset?: number
}

export interface FamiliesPage {
  items: FamilyListItem[]
  /** Sayfalama toplamı (window count) — filtre setine göre toplam aile sayısı. */
  total: number
}

/**
 * `get_product_families_enriched` ÇAĞRILARI SÜREÇ İÇİNDE SIRAYA ALINIR (REC-300 onarımı, ALTYAPI ölçümü 2026-09-29).
 *
 * NİÇİN: RPC ağır (çağrı başı ~14.185 tampon; tek başına 77 ms). Next build'i statik sayfaları (24 kategori × 2 dil
 * + ürünler + aile parametreleri + site haritası ≈ 52 çağrı) EŞZAMANLI üretir; anon rolün 3 sn
 * `statement_timeout`'una eşzamanlı yük altında düşer → `getAllFamilySlugs` hata verir, eskiden `.catch`
 * bunu yutup ürünsüz site haritası üretiyordu (INV-SITEMAP-HATA-1'den önce). Süreç başına aynı anda TEK
 * çağrı: sıra bekleyen çağrı DB'ye hiç gitmediği için timeout SAYAÇ İSTEMEZ; çağrı SAYISI değişmez,
 * yalnız tepe eşzamanlılık düşer (build işçisi sayısı kadar).
 * Kural 12 (önbellek anahtarında lang+tenant) bilerek dokunulmadı: sayaç düşürmek için anahtar bozulmaz.
 */
export const FAMILY_RPC_ESZAMANLI = 1
let calisanRpc = 0
const bekleyenRpc: Array<() => void> = []

async function rpcSlotuAl(): Promise<void> {
  if (calisanRpc < FAMILY_RPC_ESZAMANLI) {
    calisanRpc++
    return
  }
  // Slot BİRAKAN çağrıdan devredilir (calisanRpc değişmez) — arada başka çağrı araya giremez.
  await new Promise<void>((devral) => bekleyenRpc.push(devral))
}

function rpcSlotunuBirak(): void {
  const siradaki = bekleyenRpc.shift()
  if (siradaki) siradaki()
  else calisanRpc--
}

/**
 * Aile RPC'lerinin (`get_product_families_enriched`, `get_family_detail`) TEK ortak sıra kapısı.
 * İki RPC AYNI sayacı paylaşır (iki ayrı sayaç değil): derlemede tepe eşzamanlılık toplamda
 * `FAMILY_RPC_ESZAMANLI` olur. `get_family_detail` ölçümü (2026-09-29): tek çağrı 25 ms / 2.208 tampon;
 * kırmızı CI koşusunda 57014 `getCachedFamilyDetail`'de düştü — detay RPC'si semaforsuzdu (REC-300).
 */
async function aileRpcSirali<T>(cagri: () => PromiseLike<T>): Promise<T> {
  await rpcSlotuAl()
  try {
    return await cagri()
  } finally {
    rpcSlotunuBirak() // hata/iptal da slotu bırakır: kuyruk kilitlenmez
  }
}

/**
 * Markanın AKTİF ÜRÜNÜ OLAN aile sayısı (OPS-51: marka sayfası/site haritası "ürünsüz marka" kararının tek girdisi).
 *
 * KAYNAK `getFamiliesEnriched` ile AYNI RPC ve AYNI süzgeç (`brands.name ilike`, aile → `products.status='active'`
 * ve `deleted_at is null` iç birleşimi): marka sayfasının vitrininde kart olarak görünen her şey bu sayıdadır, yani
 * "sayı 0" = sayfada gösterilecek ürün yok. `limit 1`: yalnız `total_count` (pencere sayımı, limitten ÖNCE hesaplanır)
 * okunur, kapak görseli/ad çevirisi sorgusu açılmaz.
 *
 * HATA YUTULMAZ: RPC hatası FIRLATILIR (boş/sıfır sayıya ÇEVRİLMEZ). Sıfır "ürünsüz" kararı demektir ve o karar
 * noindex + site haritası dışı yazar; geçici bir DB hatasının sessizce "0 ürün" olması ürünlü markayı dizinden düşürürdü.
 * Aynı sıra kapısından (`aileRpcSirali`) geçer: derlemede tepe eşzamanlılık değişmez.
 */
export async function getBrandFamilyCount(
  supabase: SupabaseClient<Database>,
  brandName: string
): Promise<number> {
  const { data, error } = await aileRpcSirali(() =>
    supabase.rpc('get_product_families_enriched', {
      p_limit: 1,
      p_offset: 0,
      p_brand: brandName,
    })
  )
  if (error) throw error
  const satirlar = data ?? []
  if (satirlar.length === 0) return 0
  const toplam = Number(satirlar[0]?.total_count)
  // Satır var ama sayım okunamadı → "0" DEĞİL, hata (aynı gerekçe: yanlış ürünsüz kararı yazılmaz).
  if (!Number.isFinite(toplam) || toplam < 1) {
    throw new Error(`getBrandFamilyCount: ${brandName} için total_count okunamadı`)
  }
  return toplam
}

/**
 * Marka sayfasındaki DB'den türeyen özet cümlenin ham girdisi (URN-79).
 * Dilden BAĞIMSIZ ham veri taşır; ad çözümü render anında yapılır (`familyName`, `getCategoryDisplayName`) —
 * `unstable_cache` içeriği dile bağımlı olmasın (aynı gerekçe: `FamilyListItem.name_i18n`, REC-108 plan §6.5/B2).
 */
export interface BrandCatalogSummary {
  /** Markanın AKTİF ÜRÜNÜ OLAN aile sayısı (RPC pencere sayımı; `getBrandFamilyCount` ile aynı değer). */
  total: number
  /** İlk `BRAND_CATALOG_FAMILY_LIMIT` aile (RPC sırasıyla): ad + ad çevirileri. */
  families: Array<{ name: string; name_i18n: { tr?: string | null; en?: string | null } | null }>
  /** Ailelerin bağlı olduğu AKTİF kategoriler (alt kategori varsa o, yoksa ana kategori), ilk görünme sırasıyla, tekil. */
  categories: Array<{
    name: string
    slug: string
    menu_label: string | null
    translation_key: string | null
  }>
  /**
   * Markanın AKTİF model (ürün) sayısı = ailelerin `variant_count` toplamı (RPC aktif ürün sayar). YALNIZ liste tam
   * geldiyse (`items.length === total`) toplanır; sayfa kesilmişse toplam eksik olurdu → `null` (bilinmiyor; çağıran
   * sayıyı hiç basmaz, eksik sayı yazmaz). Alan yoksa da "bilinmiyor" demektir.
   */
  models?: number | null
}

/** RPC tarafında 96'ya kırpılır (`GetFamiliesParams.limit`); özet bu sınırın altında kalır. */
export const BRAND_CATALOG_FAMILY_LIMIT = 96

/**
 * Markanın sitedeki ürün aileleri ve kategorileri (URN-79: marka sayfası metni DB'den türer, üretici övgüsünden değil).
 *
 * KAYNAK `getFamiliesEnriched` (= marka sayfasının vitrininde kart olarak görünen aileler) + `categories` tablosundan
 * yalnız o ailelerin kategori satırları. Aileler `products.status='active'` iç birleşimiyle süzülür (RPC), kategori
 * `is_active` ile süzülür: pasif kategori adı metne girmez (sayfası olmayan kategori anılmaz).
 * Aile yoksa hiç kategori sorgusu atılmaz. HATA YUTULMAZ (RPC/sorgu hatası FIRLATILIR); "özet yok" kararını çağıran verir.
 * Cache: çağıran (`markaSayfasi.tsx`) `PRODUCTS_DISCOVERY_TAG` ile sarar — `product_families`, `products`, `brands` ve
 * `categories` değişimi webhook'ta bu etiketi zaten tazeler (rendering-cache-standard.md §3).
 */
export async function getBrandCatalogSummary(
  supabase: SupabaseClient<Database>,
  brandName: string
): Promise<BrandCatalogSummary> {
  const { items, total } = await getFamiliesEnriched(supabase, { brand: brandName, limit: BRAND_CATALOG_FAMILY_LIMIT })
  if (items.length === 0) return { total: 0, families: [], categories: [], models: 0 }

  const kategoriIdleri = [
    ...new Set(items.map((i) => i.subcategory_id ?? i.category_id).filter((id): id is string => !!id)),
  ]
  let categories: BrandCatalogSummary['categories'] = []
  if (kategoriIdleri.length > 0) {
    const { data, error } = await supabase
      .from('categories')
      .select('id,name,slug,menu_label,translation_key')
      .in('id', kategoriIdleri)
      .eq('is_active', true)
    if (error) throw error
    const satirById = new Map((data ?? []).map((r) => [r.id, r]))
    // İlk görünme sırası korunur (aile sırası); aktif olmayan ya da okunamayan kategori atlanır.
    categories = kategoriIdleri.flatMap((id) => {
      const r = satirById.get(id)
      return r ? [{ name: r.name, slug: r.slug, menu_label: r.menu_label, translation_key: r.translation_key }] : []
    })
  }

  const modelSayisi = items.reduce((toplam, i) => toplam + Number(i.variant_count), 0)
  return {
    total,
    families: items.map((i) => ({ name: i.name, name_i18n: i.name_i18n ?? null })),
    categories,
    models: items.length === total && Number.isInteger(modelSayisi) && modelSayisi >= 0 ? modelSayisi : null,
  }
}

export async function getFamiliesEnriched(
  supabase: SupabaseClient<Database>,
  params: GetFamiliesParams = {}
): Promise<FamiliesPage> {
  const { data, error } = await aileRpcSirali(() =>
    supabase.rpc('get_product_families_enriched', {
      p_category_ids: params.categoryIds,
      p_limit: params.limit ?? 24,
      p_offset: params.offset ?? 0,
      p_search_query: params.searchQuery,
      p_brand: params.brand,
    })
  )

  if (error) throw error
  const items = (data ?? []) as FamilyListItem[]

  // REC-206 / karar 42: liste RPC'si `f.description` jsonb'sini OLDUĞU GİBİ döndürüyor
  // (bloklar_tr, maddeler_tr dahil). Bu liste 'use client' bileşenlere (CategoryGridView,
  // FamilyCard, BrandDetailPage) gider ve sayfa verisine gömülür. Canlı ölçüm: /tr/products
  // HTML'inde `bloklar_tr` 37 kez; 47 ailenin description'ı 71.233 karakter, bunun yalnız
  // 11.855'i tr/en. Detay yolu (parseFamilyDetail) ile AYNI daraltma burada da uygulanır.
  for (const item of items) item.description = asLocalizedText(item.description)

  // REC-108: liste RPC'si de ham `f.name` döndürüyor. Dönen id kümesi için ad çevirileri
  // TEK sorguyla çekilip gömülür; hiç satır yoksa hiç sorgu atılmaz. Çeviri BURADA
  // ÇÖZÜLMEZ — sayfa verisi `unstable_cache` içinde tutuluyor ve çözüm burada yapılsaydı
  // önbellek içeriği dile bağımlı olurdu (plan §6.5/B2).
  if (items.length > 0) {
    const { data: cevirRows, error: cevirError } = await supabase
      .from('product_families')
      .select('id,name_i18n')
      .in(
        'id',
        items.map((i) => i.id)
      )

    if (cevirError) throw cevirError
    const cevirById = new Map((cevirRows ?? []).map((r) => [r.id, asAdCevirisi(r.name_i18n)]))
    for (const item of items) item.name_i18n = cevirById.get(item.id) ?? null
  }

  return { items, total: items[0]?.total_count ?? 0 }
}

/** get_family_detail RPC'sinin 'variants' eleman modeli. */
export interface FamilyVariant {
  id: string
  sku: string
  name: string
  /**
   * REC-110: varyant adı çevirileri (`products.name_i18n`). RPC bunu DÖNDÜRMEZ
   * (`'name', p.name` — ham kolon); `getFamilyDetail` id kümesi için tek ek sorguyla
   * gömer. Aile tarafıyla AYNI desen: alan yalnız TAŞINIR, çözümü render anında
   * `getProductDisplayName(variant, family, lang)` yapar.
   */
  name_i18n?: { tr?: string | null; en?: string | null } | null
  slug: string | null
  model_code: string | null
  price: number | null
  stock_qty: number | null
  technical_specs: Record<string, string | number | boolean | null> | null
  /** Dil çözülmüş açıklama (varyant → aile fallback'i RPC'de). */
  description: string | null
  images: { path: string; alt: string | null; sort_order: number }[]
}

export interface FamilyDetail {
  family: {
    id: string
    name: string
    /**
     * REC-108: aile adı çevirileri. RPC bunu DÖNDÜRMEZ (`'name', f.name` — ham kolon);
     * `getFamilyDetail` aşağıda tek ek sorguyla gömer. Alan yalnız TAŞINIR, çözümü
     * render anında `familyName()` yapar (plan §6.5/B2).
     */
    name_i18n?: { tr?: string | null; en?: string | null } | null
    slug: string
    series_code: string | null
    description: { tr?: string | null; en?: string | null } | null
    brand_name: string | null
    category_id: string | null
    subcategory_id: string | null
    meta_title: { tr?: string | null; en?: string | null } | null
    meta_description: { tr?: string | null; en?: string | null } | null
    /**
     * Breadcrumb kategori basamağı için TAM kategori satırı — `category_id`'nin yanında
     * bilerek durur. `getSeriesLanding` bunu K7'de zaten yapıyordu; MODEL dalı yapmıyordu,
     * yani iki dal asimetrikti: seri sayfası kategori ADINI çözebiliyor, ürün sayfası
     * çözemiyordu. Ad çözümü (`getCategoryDisplayName`) id ile değil SATIRLA çalışır
     * (translation_key/menu_label/name orada) — id taşımak yetmez.
     * RPC yalnız id döndürür; satırlar burada tek ek sorguyla gömülür.
     */
    category: DbCategory | null
    subcategory: DbCategory | null
  }
  variants: FamilyVariant[]
  /**
   * W4b: gösterilen fiyatların KDV semantiği. Bireysel/anon brüt (KDV dahil), bayi/kurumsal
   * net görür — etiket buna göre çizilir. RPC kök düzeyinde döndürür; alan taşınmazsa PDP
   * fiyatının KDV durumu hakkında hiçbir bilgi kalmaz (regresyon).
   */
  price_tax_included: boolean | null
}

/**
 * RPC Json dönüşünü FamilyDetail'e daraltan runtime guard.
 * Şema RPC tarafında bizim kontrolümüzde (jsonb_build_object) — burada yalnız
 * sözleşmenin iskeletini (family objesi + variants dizisi) doğrularız.
 */
function parseFamilyDetail(data: unknown): FamilyDetail | null {
  if (typeof data !== 'object' || data === null) return null
  const obj = data as Record<string, unknown>
  const family = obj.family
  const variants = obj.variants
  if (typeof family !== 'object' || family === null || !Array.isArray(variants)) return null
  const taxIncluded = typeof obj.price_tax_included === 'boolean' ? obj.price_tax_included : null
  // Metin alanları vitrin sözleşmesine indirilir (yalnız tr/en) — bu nesne istemci
  // bileşenine serileştirilir; depo anahtarları (bloklar_tr, maddeler_tr) sayfaya gömülmez.
  const aile = family as Record<string, unknown>
  const vitrinAilesi = {
    ...aile,
    description: asLocalizedText(aile.description),
    meta_title: asLocalizedText(aile.meta_title),
    meta_description: asLocalizedText(aile.meta_description),
  }
  return { family: vitrinAilesi, variants, price_tax_included: taxIncluded } as FamilyDetail
}

export async function getFamilyDetail(
  supabase: SupabaseClient<Database>,
  slug: string,
  lang: string
): Promise<FamilyDetail | null> {
  const { data, error } = await aileRpcSirali(() =>
    supabase.rpc('get_family_detail', {
      p_slug: slug,
      p_lang: lang,
    })
  )

  if (error) throw error
  const detail = parseFamilyDetail(data)
  if (!detail) return null

  // Kategori SATIRLARINI göm — `getSeriesLanding` ile BİREBİR aynı desen (aşağıda). RPC yalnız
  // id döndürüyor; ad çözümü (`getCategoryDisplayName`) satır ister. İkisi tek sorguda çekilir;
  // hiçbiri yoksa hiç sorgu atılmaz.
  const categoryIds = [detail.family.category_id, detail.family.subcategory_id].filter(
    (id): id is string => !!id
  )
  let categoryById = new Map<string, DbCategory>()
  if (categoryIds.length > 0) {
    const { data: categoryRows, error: categoryError } = await supabase
      .from('categories')
      .select('*')
      .in('id', categoryIds)
      .returns<DbCategory[]>()

    if (categoryError) throw categoryError
    categoryById = new Map((categoryRows ?? []).map((c) => [c.id, c]))
  }

  detail.family.category = detail.family.category_id
    ? (categoryById.get(detail.family.category_id) ?? null)
    : null
  detail.family.subcategory = detail.family.subcategory_id
    ? (categoryById.get(detail.family.subcategory_id) ?? null)
    : null

  // REC-108: AD ÇEVİRİLERİ. RPC ham `f.name` döndürüyor; `name_i18n` kolonu DB'de dolu
  // ama RPC'de hiç referansı yok. RPC'yi yeniden tanımlamak yerine (dönüş tipi değişince
  // `drop` gerekir ve önceki migration'ların eklediği alanların elle taşınması riski
  // doğar — bkz. plan §3) alan burada gömülür: kategori satırlarıyla BİREBİR aynı desen.
  detail.family.name_i18n = await getAileAdCevirisi(supabase, detail.family.id)

  // REC-110: VARYANT AD ÇEVİRİLERİ — aile adıyla birebir aynı gerekçe ve desen. RPC ham
  // `p.name` döndürüyor; `products.name_i18n` (20260901155000) tek `in` sorgusuyla gömülür.
  // Varyant yoksa hiç sorgu atılmaz.
  if (detail.variants.length > 0) {
    const cevirById = await getVaryantAdCevirileri(
      supabase,
      detail.variants.map((v) => v.id)
    )
    for (const v of detail.variants) v.name_i18n = cevirById.get(v.id) ?? null
  }

  return detail
}

/** `products.name_i18n` — varyant id kümesi için (PDP yolu). Tek sorgu, harita döner. */
async function getVaryantAdCevirileri(
  supabase: SupabaseClient<Database>,
  ids: string[]
): Promise<Map<string, { tr?: string | null; en?: string | null } | null>> {
  const { data, error } = await supabase
    .from('products')
    .select('id, name_i18n')
    .in('id', ids)

  if (error) throw error
  return new Map((data ?? []).map((r) => [r.id, asAdCevirisi(r.name_i18n)]))
}

/** `product_families.name_i18n` — tek aile için (PDP yolu). Satır yoksa `null`. */
async function getAileAdCevirisi(
  supabase: SupabaseClient<Database>,
  familyId: string
): Promise<{ tr?: string | null; en?: string | null } | null> {
  const { data, error } = await supabase
    .from('product_families')
    .select('name_i18n')
    .eq('id', familyId)
    .maybeSingle()

  if (error) throw error
  return asAdCevirisi(data?.name_i18n)
}

/**
 * `name_i18n` JSONB'sini daraltan runtime guard. `Json` tipi her şey olabilir; dizi ya
 * da skaler gelirse `null` döneriz — `familyName()` o zaman ham ada düşer (güvenli).
 */
function asAdCevirisi(deger: unknown): { tr?: string | null; en?: string | null } | null {
  if (typeof deger !== 'object' || deger === null || Array.isArray(deger)) return null
  const obj = deger as Record<string, unknown>
  const tr = typeof obj.tr === 'string' ? obj.tr : null
  const en = typeof obj.en === 'string' ? obj.en : null
  if (tr === null && en === null) return null
  return { tr, en }
}

/**
 * T138-VH K1 — SERİ LANDING modeli.
 *
 * `product_families.parent_family_id` (20260821180000) hiyerarşiyi TEK seviye tutar:
 * `NULL` = **seri** (landing sayfası), `NOT NULL` = **model** (vitrin kartı).
 * Seri satırının doğrudan varyantı YOKTUR — bu yüzden `get_product_families_enriched`
 * onu inner-join ile eler ve `get_family_detail` boş `variants` döndürür. Yani seri
 * slug'ı bugün PDP zincirinde "ürün bulunamadı" kutusuna düşer (soft-404, HTTP 200).
 * Bu fonksiyon o boşluğu doldurur: seri + altındaki MODEL kartları.
 *
 * Kart modeli KASITLI olarak `FamilyListItem` — vitrin kartı (`FamilyCard`) ile birebir
 * aynı sözleşme; seri sayfası kendi kart tipini icat etmez.
 *
 * Cetvel: docs/standards/product-schema-standard.md §11.5 (MODEL KATMANI).
 */
export interface SeriesLanding {
  series: {
    id: string
    name: string
    /** REC-108: ad cevirileri — TASINIR, cozumu render aninda familyName() yapar. */
    name_i18n?: { tr?: string | null; en?: string | null } | null
    slug: string
    series_code: string | null
    description: { tr?: string | null; en?: string | null } | null
    brand_name: string | null
    category_id: string | null
    subcategory_id: string | null
    /**
     * T138-VH K7 — breadcrumb + JSON-LD hiyerarşisi için gömülü kategori/alt kategori.
     * `category_id`/`subcategory_id` YALNIZ id taşır; görünen ad (`getCategoryDisplayName`)
     * ve görünen slug (`getLocalizedCategorySlug`) tam `DbCategory` satırı ister — bu yüzden
     * ayrı bir sorguyla (aşağıda) doldurulur. İkisi de yoksa `null` (breadcrumb kısalır,
     * kırılmaz — CategoryLandingView/CategorySeriesView'daki "parentVm yoksa basamak yok"
     * kuralıyla aynı desen).
     */
    category: DbCategory | null
    subcategory: DbCategory | null
  }
  /** Seri altındaki modeller — aktif varyantı olmayan model listeye GİRMEZ (RPC ile aynı kural). */
  models: FamilyListItem[]
}

/** PostgREST gömülü tekil ilişkiyi sürüme göre nesne veya tek elemanlı dizi olarak verir. */
function embeddedBrandName(brands: { name: string } | { name: string }[] | null): string | null {
  if (!brands) return null
  return Array.isArray(brands) ? (brands[0]?.name ?? null) : brands.name
}

/**
 * jsonb metin alanını VİTRİN SÖZLEŞMESİNE indirir: yalnız `tr` ve `en` dizeleri kalır.
 *
 * NİÇİN AYIKLIYOR, YALNIZ TİP DEĞİL (REC-206 / karar 42, 2026-09-17 canlı ölçüm):
 * `product_families.description` vitrinde gösterilen `tr`/`en`'in yanında içerik hattının
 * DEPODA tuttuğu `bloklar_tr` ve `maddeler_tr` anahtarlarını da taşıyor. Bu anahtarlar
 * hiçbir bileşende çizilmiyor, ama eski hâl yalnız TİPİ daraltıyordu — nesnenin kendisi
 * istemci bileşenine olduğu gibi gidiyor ve sayfa verisine gömülüyordu. Ölçüm: 16 ailenin
 * blok metnindeki iç editör notları ("kaynakta yok — blok bilinçli olarak boş bırakıldı")
 * müşteri ekranında 0, sayfanın HTML'inde gömülü veride VAR (jet-serisi TR sayfası 77 geçiş).
 * Kaynağı açan herkes ve betik okuyan tarayıcılar görüyordu; ayrıca sayfa ağırlığı boşa şişiyordu.
 * Blok render'ı (REC-164) geldiğinde o bileşen kendi alanını AÇIKÇA ister.
 */
function asLocalizedText(value: unknown): { tr?: string | null; en?: string | null } | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const kaynak = value as Record<string, unknown>
  const dize = (v: unknown): string | null | undefined =>
    typeof v === 'string' ? v : v === null ? null : undefined
  const sonuc: { tr?: string | null; en?: string | null } = {}
  const tr = dize(kaynak.tr)
  const en = dize(kaynak.en)
  if (tr !== undefined) sonuc.tr = tr
  if (en !== undefined) sonuc.en = en
  return sonuc
}

/**
 * Seri slug'ını landing verisine çevirir. Slug bir seri DEĞİLSE (model, ya da hiç yoksa)
 * `null` döner — çağıran o zaman kendi zincirine devam eder.
 *
 * Modeli olmayan seri de `null` döndürür: içi boş bir landing sayfası SEO çöpüdür ve
 * "seri kabuğu yaratıldı ama modelleri bağlanmadı" hatasını GÖRÜNÜR kılmak gerekir
 * (sessiz-boş sınıfı — 404 verir, 200 vermez).
 */
export async function getSeriesLanding(
  supabase: SupabaseClient<Database>,
  slug: string
): Promise<SeriesLanding | null> {
  const { data: series, error } = await supabase
    .from('product_families')
    .select(
      'id,name,name_i18n,slug,series_code,description,category_id,subcategory_id,parent_family_id,brands(name)'
    )
    .eq('slug', slug)
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle()

  if (error) throw error
  // Satır yok → bu slug bir aile değil. Satır var ama parent DOLU → o bir MODEL:
  // model normal PDP zincirine aittir, landing'e değil.
  if (!series || series.parent_family_id !== null) return null

  const { data: modelRows, error: modelError } = await supabase
    .from('product_families')
    .select(
      'id,name,name_i18n,slug,series_code,description,category_id,subcategory_id,brands(name),products!inner(sku,product_images(path,sort_order))'
    )
    .eq('parent_family_id', series.id)
    .is('deleted_at', null)
    // Aktif varyantı olmayan model gizlenir — `get_product_families_enriched`'in
    // inner-join kuralının PostgREST karşılığı; iki yüzey aynı kuralı uygular.
    .eq('products.status', 'active')
    .is('products.deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  if (modelError) throw modelError

  const rows = modelRows ?? []
  const models: FamilyListItem[] = rows.map((m) => {
    // Kapak kuralı RPC ile aynı: sku sırasına göre ilk aktif varyantın ilk görseli.
    const variants = [...m.products].sort((a, b) => (a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0))
    const coverPath =
      variants
        .flatMap((v) => [...v.product_images].sort((x, y) => x.sort_order - y.sort_order))
        .map((img) => img.path)[0] ?? null

    return {
      id: m.id,
      name: m.name,
      name_i18n: asAdCevirisi(m.name_i18n),
      slug: m.slug,
      series_code: m.series_code,
      description: asLocalizedText(m.description),
      brand_name: embeddedBrandName(m.brands),
      category_id: m.category_id,
      subcategory_id: m.subcategory_id,
      cover_image_path: coverPath,
      variant_count: variants.length,
      // FamilyCard fiyat BASMAZ (PS-042, Recep kararı 2026-08-15) — buradan fiyat
      // sızdırmak, motor fiyatı (display_price) yerine ham kolonu göstermek olurdu.
      min_price: null,
      total_count: rows.length,
    }
  })

  if (models.length === 0) return null

  // T138-VH K7: breadcrumb kategori basamağı için tam kategori satırı (ad + görünen slug).
  // `category_id`/`subcategory_id` zaten seride var — ayrı sorgu ikisini BİRLİKTE çeker
  // (tek round-trip; hiçbiri yoksa hiç sorgu atılmaz).
  const categoryIds = [series.category_id, series.subcategory_id].filter(
    (id): id is string => !!id
  )
  let categoryById = new Map<string, DbCategory>()
  if (categoryIds.length > 0) {
    const { data: categoryRows, error: categoryError } = await supabase
      .from('categories')
      .select('*')
      .in('id', categoryIds)
      .returns<DbCategory[]>()

    if (categoryError) throw categoryError
    categoryById = new Map((categoryRows ?? []).map((c) => [c.id, c]))
  }

  return {
    series: {
      id: series.id,
      name: series.name,
      name_i18n: asAdCevirisi(series.name_i18n),
      slug: series.slug,
      series_code: series.series_code,
      description: asLocalizedText(series.description),
      brand_name: embeddedBrandName(series.brands),
      category_id: series.category_id,
      subcategory_id: series.subcategory_id,
      category: series.category_id ? (categoryById.get(series.category_id) ?? null) : null,
      subcategory: series.subcategory_id
        ? (categoryById.get(series.subcategory_id) ?? null)
        : null,
    },
    models,
  }
}

/**
 * Seri (parent_family_id IS NULL **ve** en az bir modeli olan) slug'ları.
 *
 * Bunlar liste RPC'sinden GELMEZ: RPC aktif varyantı olmayan aileyi eler, seri satırının
 * ise doğrudan varyantı yoktur. Ayrı çekilmezse seri landing sayfaları ne sitemap'te
 * ne `generateStaticParams`'ta olur — sessiz boşluk.
 */
export async function getSeriesSlugs(supabase: SupabaseClient<Database>): Promise<{ slug: string }[]> {
  const { data: children, error } = await supabase
    .from('product_families')
    .select('parent_family_id')
    .not('parent_family_id', 'is', null)
    .is('deleted_at', null)

  if (error) throw error

  const parentIds = [
    ...new Set((children ?? []).map((c) => c.parent_family_id).filter((v): v is string => !!v)),
  ]
  if (parentIds.length === 0) return []

  const { data: parents, error: parentError } = await supabase
    .from('product_families')
    .select('slug')
    .in('id', parentIds)
    .is('deleted_at', null)

  if (parentError) throw parentError
  return (parents ?? []).map((p) => ({ slug: p.slug }))
}

/**
 * Süzgeçsiz aile listesinin TAMAMI (RPC sırasıyla). SESSİZ KIRPMA YASAK: tek sayfa yerine total'e ulaşana kadar
 * SAYFALAYARAK tüketilir. (Ölçüm 2026-08-21: sabit limit 96 + total yok sayımı; model katmanıyla aile sayısı
 * 96'yı aşınca sitemap ve generateStaticParams sessizce kesilirdi — T138 ön-koşulu, render-dalga1 §W5.
 * Bekçi: INV-FAMILY-SLUGS-1.) Eksik kalırsa FIRLATIR: eksik liste önbelleğe de yazılmaz.
 */
export async function getTumAileler(
  supabase: SupabaseClient<Database>
): Promise<FamilyListItem[]> {
  const PAGE = 96
  const MAX_PAGES = 50 // 4800 aile tavanı — sonsuz döngü emniyeti
  const aileler: FamilyListItem[] = []
  let offset = 0
  let total = 0
  for (let page = 0; page < MAX_PAGES; page++) {
    const { items, total: t } = await getFamiliesEnriched(supabase, { limit: PAGE, offset })
    total = t
    aileler.push(...items)
    offset += items.length
    if (items.length < PAGE || aileler.length >= total) break
  }
  if (total > 0 && aileler.length < total) {
    // Fail-visible: eksik liste sitemap/SSG'de sessiz boşluk demektir.
    throw new Error(
      'getAllFamilySlugs: ' + aileler.length + '/' + total +
        ' aile alinabildi (sayfalama tavani ' + MAX_PAGES * PAGE + ')'
    )
  }
  return aileler
}

/**
 * Sitemap/statik üretim için aile slug listesi — boş aile (aktif varyantsız)
 * RPC tarafından zaten gizlenir; ayrı bir sorgu tutmamak için liste RPC'si kullanılır.
 * T138 K1: SERİ slug'ları RPC'de görünmediği için ayrıca eklenir (bkz. `getSeriesSlugs`).
 * Derleme içinde paylaşılan önbellekli karşılığı: `lib/data/aileListesi.ts` `getCachedAileSlugListesi` (URN-246).
 */
export async function getAllFamilySlugs(
  supabase: SupabaseClient<Database>
): Promise<{ slug: string }[]> {
  const aileler = await getTumAileler(supabase)
  return aileSlugBirlestir(aileler, await getSeriesSlugs(supabase))
}

/** Site haritasına girecek bir MODEL: ailesinin slug'ı, SKU'su ve kendi `updated_at`'i (REC-300 3e-2). */
export interface FamilyModelSitemapRow {
  aileSlug: string
  sku: string
  updatedAt: string | null
}

export interface FamilySitemapData {
  /** aile slug'ı → ailenin ve aktif varyantlarının en son `updated_at`'i (REC-454). */
  aileTarihleri: Map<string, string>
  /** Aktif + silinmemiş modeller (arşiv/pasif model YOK); sıra: aile sırası, sonra sorgu sırası. */
  modeller: FamilyModelSitemapRow[]
}

/**
 * Site haritası verisi: aile `lastmod`'u (REC-454) + aktif model listesi (REC-300 3e-2), TEK sorgudan.
 *
 * `aileTarihleri`: aile slug'ı → ailenin ve AKTİF varyantlarının en son `updated_at`'i. Sayfada görünen
 * veri (aile metni, model satırları) bu iki tablodan gelir.
 *
 * NİÇİN: harita her üretimde `new Date()` yazıyordu → 87 adresin 61'i her gün "bugün değişti".
 * Google lastmod'u yalnız tutarlı biçimde doğruysa kullanır; her gün her şeyi değişmiş ilan eden
 * haritada tarihi yok sayar (yeni rehber yazısının gerçek tarihi de kaybolur). 2026-09-30 ölçümü:
 * bu iki sütun gerçek değişikliği gösteriyor (47 aile, tarihler 08-27…09-26 arasına yayılmış,
 * toplu günlük yazımla oynamıyor).
 *
 * `modeller`: aynı sorgunun `products` ilişkisinden (sku eklendi; İKİNCİ SORGU YOK). Model `lastModified`'ı
 * modelin kendi `updated_at`'idir. SINIR (OPS hükmü 2026-10-02): aynı değerli toplu UPDATE de `updated_at`'i
 * kaydırır (tetik değere bakmaz); bilinçli kabul — bkz. rendering-cache-standard.md.
 *
 * Aktif varyantı olmayan aile haritada zaten yok; seri slug'larının kendi varyantı olmadığı için
 * `aileTarihleri`nde YOKTUR → çağıran lastmod YAZMAZ (uydurma tarih yok). Hata FIRLATILIR (yutulmaz).
 */
export async function getFamilySitemapData(
  supabase: SupabaseClient<Database>
): Promise<FamilySitemapData> {
  const { data, error } = await supabase
    .from('product_families')
    .select('slug, updated_at, products(sku, updated_at, status, deleted_at)')
    .is('deleted_at', null)
    .range(0, 4999)
  if (error) throw error
  const aileTarihleri = new Map<string, string>()
  const modeller: FamilyModelSitemapRow[] = []
  for (const aile of data ?? []) {
    const aktif = (aile.products ?? []).filter((p) => p.status === 'active' && p.deleted_at === null)
    if (!aile.slug || aktif.length === 0) continue
    const enSon = [aile.updated_at, ...aktif.map((p) => p.updated_at)]
      .filter((t): t is string => typeof t === 'string')
      .reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a), '1970-01-01T00:00:00Z')
    aileTarihleri.set(aile.slug, enSon)
    for (const p of aktif) {
      if (!p.sku) continue
      modeller.push({
        aileSlug: aile.slug,
        sku: p.sku,
        updatedAt: typeof p.updated_at === 'string' ? p.updated_at : null,
      })
    }
  }
  return { aileTarihleri, modeller }
}
