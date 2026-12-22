import { unstable_cache } from 'next/cache'

import { discoveryTag, PRODUCTS_DISCOVERY_TAG } from '@/lib/cache/tags'
import { getSeriesSlugs, getTumAileler } from '@/lib/services/family.service'
import { supabaseStaticClient } from '@/lib/supabase/static'
import type { FamilyListItem } from '@/types/ui-models'
import { aileSlugBirlestir } from '@/utils/aileSlugBirlestir'

/**
 * KATALOG AİLE LİSTESİ — tek okuma, paylaşılan önbellek (URN-246).
 *
 * NİÇİN: tek `next build` içinde aynı liste kategori sayfaları (kategori × dil), /products (dil), ürün ön üretim
 * parametreleri ve site haritası için AYRI AYRI okunuyordu; ağır RPC eşzamanlı yük altında anon `statement_timeout`'a
 * (57014) düşüyordu. Süzgeçsiz liste `lang` × `tenantId` başına bir kez okunur; kategori süzgeci ve sayfalama bellekte
 * (`listeSayfasi`, RPC'nin `category_id = any OR subcategory_id = any` kuralı ve sırasıyla aynı).
 *
 * Etiketler ve ömür (24 saat) keşif listeleriyle AYNIDIR: webhook tazelemesi değişmez (rendering-cache-standard §3).
 * Hata FIRLATILIR, `unstable_cache` fırlatan okumayı YAZMAZ; yedek davranış çağıranda, önbelleğin DIŞINDA.
 * Anahtar `lang` + `tenantId` içerir (kural 12). Filtresiz liste 2 MB girdi sınırının çok altındadır (ölçüm PR'da).
 * `min_price` HAM önbelleklenir; teklif süzgeci (`listeFiyatiniSuz`) çağıranda, önbelleğin DIŞINDA uygulanır.
 */
const etiketler = (tenantId: string) => [PRODUCTS_DISCOVERY_TAG, discoveryTag(tenantId)]

const derlemede = () => process.env.NEXT_PHASE === 'phase-production-build'

/**
 * Aynı işçi içinde eşzamanlı ilk çağrılar tek okumada birleşir (Next önbelleği bunu yapmaz: her ıskalayan çağrı
 * DB'ye giderdi). YALNIZ derlemede: çalışma anında tazeleme sırasında uçuştaki eski okumaya katılmak bayat veriyi
 * önbelleğe yazdırabilirdi. Birleştirme `unstable_cache`'in İÇİNDEDİR: her çağrı etiketlerini sayfaya yine ekler.
 * Günlük satırı yalnız derlemede ve yalnız gerçek DB okumasında: CI derleme günlüğünde `[katalog-okuma]` sayılır.
 */
function tekUcus<T>(ad: string) {
  const ucanlar = new Map<string, Promise<T>>()
  return (anahtar: string, oku: () => Promise<T>): Promise<T> => {
    if (!derlemede()) return oku()
    const ucan = ucanlar.get(anahtar)
    if (ucan) return ucan
    console.warn(`[katalog-okuma] ${ad} ${anahtar} pid=${process.pid}`)
    const yeni = oku().finally(() => ucanlar.delete(anahtar))
    ucanlar.set(anahtar, yeni)
    return yeni
  }
}

const aileUcusu = tekUcus<FamilyListItem[]>('aile-listesi')
const seriUcusu = tekUcus<{ slug: string }[]>('seri-slug-listesi')

/** Aktif ailelerin TAMAMI (RPC sırasıyla). */
export function getCachedAileListesi(lang: string, tenantId: string): Promise<FamilyListItem[]> {
  return unstable_cache(
    () => aileUcusu(`${lang}:${tenantId}`, () => getTumAileler(supabaseStaticClient)),
    ['aile-listesi', lang, tenantId],
    { tags: etiketler(tenantId), revalidate: 86400 }
  )()
}

function getCachedSeriSlugListesi(lang: string, tenantId: string): Promise<{ slug: string }[]> {
  return unstable_cache(
    () => seriUcusu(`${lang}:${tenantId}`, () => getSeriesSlugs(supabaseStaticClient)),
    ['seri-slug-listesi', lang, tenantId],
    { tags: etiketler(tenantId), revalidate: 86400 }
  )()
}

/** Site haritası ve ön üretim parametreleri için aile + seri slug'ları (`getAllFamilySlugs`'ın önbellekli karşılığı). */
export async function getCachedAileSlugListesi(lang: string, tenantId: string): Promise<{ slug: string }[]> {
  // İKİ ayrı girdi dışta birleştirilir: iç içe `unstable_cache` iç okumayı önbellekten OKUMAZ.
  const [aileler, seriler] = await Promise.all([
    getCachedAileListesi(lang, tenantId),
    getCachedSeriSlugListesi(lang, tenantId),
  ])
  return aileSlugBirlestir(aileler, seriler)
}

/**
 * `get_product_families_enriched(p_category_ids, p_limit, offset 0)` çağrısının bellek eşi: aile `category_id` YA DA
 * `subcategory_id` kümedeyse girer, sıra korunur, `total` (ve satırlardaki `total_count`) süzülen toplamdır.
 * Girdi DEĞİŞTİRİLMEZ.
 */
export function listeSayfasi(
  aileler: ReadonlyArray<FamilyListItem>,
  limit: number,
  categoryIds?: ReadonlyArray<string>
): { items: FamilyListItem[]; total: number } {
  const kume = categoryIds ? new Set(categoryIds) : null
  const suzulen = kume
    ? aileler.filter(
        (a) =>
          (a.category_id !== null && kume.has(a.category_id)) ||
          (a.subcategory_id !== null && kume.has(a.subcategory_id))
      )
    : aileler
  const total = suzulen.length
  return { items: suzulen.slice(0, limit).map((a) => ({ ...a, total_count: total })), total }
}
