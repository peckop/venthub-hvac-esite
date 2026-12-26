/**
 * Cache tag SSOT (F5-B W1.2 / PS-042)
 *
 * Next.js `unstable_cache`/`revalidateTag` tag string'leri için tek merkez.
 * Bu dosya davranışı DEĞİŞTİRMEZ — src/app/api/webhook/supabase/route.ts,
 * src/app/[lang]/page.tsx ve src/app/[lang]/products/page.tsx içinde daha önce
 * dağınık olarak literal string olarak kullanılan tag adlarını AYNEN sabitler.
 *
 * Yeni eklenenler (variantStockTag, familyTag): stok hareketi (inventory_movements)
 * keşif (discovery) tag'lerini artık thrash etmesin diye izole bir tag alanı sağlar.
 */

/** Ana sayfa (home) veri önbelleği — global tag. */
export const HOME_DATA_TAG = 'home-data'

/** Ürün/kategori keşif (discovery) listeleme önbelleği — global tag. */
export const PRODUCTS_DISCOVERY_TAG = 'products-discovery'

/** Ana sayfa veri önbelleği — tenant'a özel tag. */
export function homeDataTag(tenantId?: string): string {
  return tenantId ? `home-data-${tenantId}` : HOME_DATA_TAG
}

/** Ürün/kategori keşif (discovery) önbelleği — tenant'a özel tag. */
export function discoveryTag(tenantId?: string): string {
  return tenantId ? `products-discovery-${tenantId}` : PRODUCTS_DISCOVERY_TAG
}

/**
 * KEŞİF KAYNAK-TABLO ETİKETLERİ (ALT-460 E1, eski site Supabase okuma azaltma).
 *
 * `PRODUCTS_DISCOVERY_TAG` geniş etikettir: webhook beş tablodan birinde bile onu düşürür ve onu taşıyan HER önbellek
 * (kategori ağacı, sayımlar, aile listeleri, marka özetleri, sayaçlar) yeniden okunurdu. Bu etiketler aynı kümeyi
 * KAYNAK TABLOYA böler: bir önbellek yalnız verinin GERÇEKTEN dayandığı tabloların etiketini taşır, webhook da
 * olayın geldiği tablonun etiketini düşürür. Geniş etiket ve kiracı etiketi webhook'ta olduğu gibi düşmeye devam eder
 * (güvenlik ağı: onları taşıyan bir tüketici hiçbir zaman bayatlamaz); yeni tüketici bu etiketlere BAĞLANMAZ.
 *
 * Tüketici ↔ tablo eşlemesi ve bekçi: `src/lib/cache/__tests__/kesifEtiketEslemesi.test.ts` (INV-KESIF-ETIKET-1).
 * Şüphede tüketici GENİŞ etiketle kalır; bekçi o kararı da tabloya yazdırır.
 */
export const KESIF_KAYNAK_TABLOLARI = [
  'categories',
  'products',
  'product_families',
  'brands',
  'product_images',
] as const

export type KesifKaynakTablo = (typeof KESIF_KAYNAK_TABLOLARI)[number]

const KESIF_KAYNAK_ETIKETI: Record<KesifKaynakTablo, string> = {
  categories: 'discovery-src-categories',
  products: 'discovery-src-products',
  product_families: 'discovery-src-families',
  brands: 'discovery-src-brands',
  product_images: 'discovery-src-images',
}

/** Bir kaynak tablonun keşif etiketi; `tenantId` verilirse kiracıya özel biçimi (kural 12). */
export function kesifKaynakTag(tablo: KesifKaynakTablo, tenantId?: string): string {
  const temel = KESIF_KAYNAK_ETIKETI[tablo]
  return tenantId ? `${temel}-${tenantId}` : temel
}

/** Bir önbelleğin etiket dizisi: dayandığı her tablo için global + kiracı etiketi. */
export function kesifEtiketleri(tenantId: string, tablolar: readonly KesifKaynakTablo[]): string[] {
  return tablolar.flatMap((tablo) => [kesifKaynakTag(tablo), kesifKaynakTag(tablo, tenantId)])
}

/**
 * Ürün ailesi (product_families) sayfa/veri önbelleği — slug'a özel tag.
 * YENİ (PS-042): aile değişikliklerini izole invalide etmek için.
 */
export function familyTag(slug: string): string {
  return `product-family-${slug}`
}

/**
 * Stok hareketi (inventory_movements) kaynaklı önbellek etkisi — keşif
 * (home-data / products-discovery) tag'lerinden İZOLE.
 * YENİ (PS-042): stok hareketi artık keşif cache'ini thrash etmesin diye
 * ayrı bir tag alanına yönlendirilir.
 */
export function variantStockTag(): string {
  return 'variant-stock'
}
