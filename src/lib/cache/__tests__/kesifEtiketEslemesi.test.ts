/**
 * INV-KESIF-ETIKET-1 — keşif önbelleklerinin etiket eşlemesi (ALT-460 E1).
 *
 * Geniş `PRODUCTS_DISCOVERY_TAG` her ürün/aile/kategori yazımında bütün keşif önbelleklerini birlikte yeniden okuturdu.
 * Önbellekler artık yalnız dayandıkları KAYNAK TABLOLARIN etiketini taşır (`kesifEtiketleri`, tags.ts) ve webhook olayın
 * geldiği tablonun etiketini düşürür. Bu dosya o sözleşmenin tek kayıt defteridir:
 *
 *  1. TÜKETİCİLER: `src` içindeki keşif etiketi taşıyan HER `unstable_cache` bu tabloda satır ister. Tabloda olmayan
 *     (yeni ya da gizlenmiş) tüketici KIRMIZI verir: kimse eşlemesini yazmadan keşif etiketine bağlanamaz.
 *  2. DAYANAK: her satırın tablo kümesi, tüketicinin okuduğu kaynağın kod okumasıyla gerekçelendirilir (`dayanak`).
 *     Şüphede satır `GENIS` kalır (geniş etiket: webhook'ta her yazımda düşer); daraltmak, kesin çıkarılabilen
 *     bağımlılık demektir.
 *  3. WEBHOOK: tablo → düşen kaynak etiketi eşlemesi `route.kesif-kaynak.test.ts`'te davranış olarak ölçülür.
 *
 * Sabotaj kanıtı (PR gövdesi): bir tüketiciyi buradan silmek ya da kaynağındaki tablo listesini değiştirmek bu dosyayı
 * kırmızı yapar.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'vitest'

import { KESIF_KAYNAK_TABLOLARI, kesifEtiketleri, type KesifKaynakTablo, kesifKaynakTag } from '../tags'

const KOK = process.cwd()
const SRC = join(KOK, 'src')

interface Tuketici {
  dosya: string
  anahtar: string
  tablolar: readonly KesifKaynakTablo[] | 'GENIS'
  /** Kaynak etiketlerine ek olarak taşınan aile etiketi (`familyTag(slug)`; webhook slug'a göre düşürür). */
  aileEtiketi?: boolean
  dayanak: string
}

/**
 * ÖNCE: hepsi `[PRODUCTS_DISCOVERY_TAG, discoveryTag(tenantId)]` (her ürün/aile/kategori/görsel/marka yazımı hepsini düşürürdü).
 * SONRA: `tablolar` sütunu. Dayanak, önbelleğin okuduğu kaynağın kod okumasıdır (ölçüm değil).
 */
const TUKETICILER: readonly Tuketici[] = [
  {
    dosya: 'src/app/_components/kategoriSayfasi.tsx',
    anahtar: 'category-tree',
    tablolar: ['categories'],
    dayanak: '`categories` (id, parent_id, is_active) tek tablo; ürün/aile/görsel/marka yazımı etkilemez.',
  },
  {
    dosya: 'src/app/_components/kategoriSayfasi.tsx',
    anahtar: 'category-counts',
    tablolar: ['categories', 'products'],
    dayanak: '`get_category_counts` yalnız `categories` ve `products` (status, category_id, subcategory_id) okur.',
  },
  {
    dosya: 'src/app/_components/urunlerSayfasi.tsx',
    anahtar: 'products-discovery-categories',
    tablolar: ['categories', 'products'],
    dayanak: '`getCategories` (`categories`) + `get_category_counts` (`categories`, `products`).',
  },
  {
    dosya: 'src/app/_components/kategoriSayfasi.tsx',
    anahtar: 'sessiz-fan-kodlari',
    tablolar: ['product_families', 'products'],
    dayanak: '`getSessizFanCanliKodlari`: aile slug → id (`product_families`), aktif ürün SKU (`products`).',
  },
  {
    dosya: 'src/app/_components/markaSayfasi.tsx',
    anahtar: 'brand-active-product-count',
    tablolar: ['product_families', 'brands', 'products'],
    dayanak: '`get_product_families_enriched` total_count: aile + marka + aktif ürün; görsel/kategori sayıyı değiştirmez.',
  },
  {
    dosya: 'src/app/_components/markaSayfasi.tsx',
    anahtar: 'brand-catalog-summary',
    tablolar: ['product_families', 'brands', 'products', 'categories'],
    dayanak: 'Enriched RPC (aile, marka, ürün) + `categories` adı/aktifliği; kapak görseli özette kullanılmaz.',
  },
  {
    dosya: 'src/app/_components/markaSayfasi.tsx',
    anahtar: 'brand-families',
    tablolar: ['product_families', 'brands', 'products', 'product_images'],
    dayanak: 'Enriched RPC kartları: aile, marka adı, varyant sayısı, kapak görseli (`product_images`).',
  },
  {
    dosya: 'src/app/_components/aileSayfasi.tsx',
    anahtar: 'pdp-related-families',
    tablolar: ['product_families', 'brands', 'products', 'product_images'],
    dayanak: 'Enriched RPC (kategori süzgeçli) kartları: aynı kaynak kümesi (kapak görseli dahil).',
  },
  {
    dosya: 'src/app/_components/siteSayaclari.ts',
    anahtar: 'site-sayaclari',
    tablolar: ['brands', 'product_families', 'products'],
    dayanak: '`brands` + `product_families` + `products` sayımı (hakkimizda-sayac.test.ts).',
  },
  {
    dosya: 'src/lib/data/aileListesi.ts',
    anahtar: 'aile-listesi',
    tablolar: ['product_families', 'brands', 'products', 'product_images'],
    dayanak: '`getTumAileler` = enriched RPC sayfaları (kapak görseli dahil): kartlarla aynı kaynak kümesi.',
  },
  {
    dosya: 'src/lib/data/preload.ts',
    anahtar: 'family-detail',
    tablolar: ['categories'],
    aileEtiketi: true,
    dayanak:
      '`get_family_detail` + gömülü kategori satırları + ad çevirileri: aile, ürün, görsel, marka ve fiyat dayanakları `familyTag(slug)` ile (webhook zinciri, brands ve price_lists dahil), kategori satırı (kırıntı) `categories` kaynak etiketiyle düşer.',
  },
  {
    dosya: 'src/lib/data/aileListesi.ts',
    anahtar: 'seri-slug-listesi',
    tablolar: ['product_families'],
    dayanak: '`getSeriesSlugs` yalnız `product_families` (parent_family_id, slug, deleted_at) okur.',
  },
]

/** Hariç tutulanlar: etiketin kendisini tanımlayan ve düşüren dosyalar (tüketici değildir). */
const ATLANAN = new Set(['src/lib/cache/tags.ts', 'src/app/api/webhook/supabase/route.ts'])

function kaynakDosyalari(dizin: string, cikti: string[] = []): string[] {
  for (const ad of readdirSync(dizin)) {
    if (ad === 'node_modules' || ad === '__tests__') continue
    const yol = join(dizin, ad)
    if (statSync(yol).isDirectory()) kaynakDosyalari(yol, cikti)
    else if (/\.(ts|tsx)$/.test(ad) && !/\.test\.(ts|tsx)$/.test(ad)) cikti.push(yol)
  }
  return cikti
}

interface Bulunan {
  dosya: string
  anahtar: string
  tablolar: readonly string[] | 'GENIS' | 'COZULEMEDI'
  aileEtiketi: boolean
}

const IZ = /kesifEtiketleri\(|PRODUCTS_DISCOVERY_TAG|discoveryTag\(|kesifKaynakTag\(/
// Önbellek anahtar dizisi (`['ad', lang, ...]`) ardından `{ tags: <ifade>, revalidate`.
const SARMAL = /\[\s*'([\w-]+)'(?:\s*,\s*[\w.]+)*\s*\]\s*,\s*\{\s*tags:\s*([\s\S]*?),\s*revalidate/g

function tuketicileriBul(): { bulunanlar: Bulunan[]; eslesmeyenDosyalar: string[] } {
  const bulunanlar: Bulunan[] = []
  const eslesmeyenDosyalar: string[] = []
  for (const yol of kaynakDosyalari(SRC)) {
    const goreli = relative(KOK, yol).split('\\').join('/')
    if (ATLANAN.has(goreli)) continue
    const metin = readFileSync(yol, 'utf8')
    // Yorum satırlarındaki anılar sayılmaz: yalnız kod satırları taranır.
    const kod = metin
      .split('\n')
      .filter((satir) => !/^\s*(\*|\/\/|\/\*)/.test(satir))
      .join('\n')
    if (!IZ.test(kod)) continue
    let eslesen = 0
    for (const m of kod.matchAll(SARMAL)) {
      eslesen += 1
      const ifade = m[2].trim()
      const aileli = /^\[familyTag\(slug\),\s*\.\.\.kesifEtiketleri\(tenantId,\s*\[[^\]]*\]\)\]$/.test(ifade)
      const dar = aileli
        ? ifade.match(/kesifEtiketleri\(tenantId,\s*\[([^\]]*)\]\)/)
        : ifade.match(/^kesifEtiketleri\(tenantId,\s*\[([^\]]*)\]\)$/)
      let tablolar: Bulunan['tablolar']
      if (dar) tablolar = [...dar[1].matchAll(/'(\w+)'/g)].map((x) => x[1])
      else if (/PRODUCTS_DISCOVERY_TAG/.test(ifade)) tablolar = 'GENIS'
      else tablolar = 'COZULEMEDI'
      bulunanlar.push({ dosya: goreli, anahtar: m[1], tablolar, aileEtiketi: aileli })
    }
    // Dosyadaki her `tags:` ifadesi yakalanmalı: yakalanamayan (yardımcıya gizlenmiş) tüketici sessiz geçmesin.
    const tagSayisi = (kod.match(/\btags:/g) ?? []).length
    if (tagSayisi !== eslesen) eslesmeyenDosyalar.push(`${goreli} (tags: ${tagSayisi}, çözülen: ${eslesen})`)
  }
  return { bulunanlar, eslesmeyenDosyalar }
}

const duzles = (t: readonly string[] | string) => (typeof t === 'string' ? t : [...t].sort().join(','))

describe('INV-KESIF-ETIKET-1 · keşif önbelleği tüketici ve kaynak tablo eşlemesi', () => {
  const { bulunanlar, eslesmeyenDosyalar } = tuketicileriBul()

  it('keşif etiketi taşıyan her `tags:` ifadesi çözülür (yardımcıya gizlenmiş tüketici yok)', () => {
    expect(eslesmeyenDosyalar, 'çözülemeyen tags: ifadesi').toEqual([])
    expect(bulunanlar.filter((b) => b.tablolar === 'COZULEMEDI')).toEqual([])
  })

  it('EŞLENMEMİŞ tüketici yok: bulunan her önbellek tabloda satır taşır', () => {
    const kayitli = new Set(TUKETICILER.map((t) => `${t.dosya}::${t.anahtar}`))
    const eslenmemis = bulunanlar.filter((b) => !kayitli.has(`${b.dosya}::${b.anahtar}`)).map((b) => `${b.dosya}::${b.anahtar}`)
    expect(eslenmemis, 'bu tüketiciyi TUKETICILER tablosuna (dayanağıyla) ekle ya da geniş etikette bırak').toEqual([])
  })

  it('tabloda olup kodda bulunamayan (silinmiş ya da yeniden adlandırılmış) satır yok', () => {
    const bulunan = new Set(bulunanlar.map((b) => `${b.dosya}::${b.anahtar}`))
    const yetim = TUKETICILER.filter((t) => !bulunan.has(`${t.dosya}::${t.anahtar}`)).map((t) => `${t.dosya}::${t.anahtar}`)
    expect(yetim).toEqual([])
  })

  it('her tüketicinin KODDAKİ tablo kümesi tablodakiyle birebir aynıdır (sessiz genişleme ya da daralma kırmızı)', () => {
    for (const t of TUKETICILER) {
      const b = bulunanlar.find((x) => x.dosya === t.dosya && x.anahtar === t.anahtar)
      expect(b, `${t.dosya}::${t.anahtar} bulunamadı`).toBeDefined()
      expect(duzles(b!.tablolar), `${t.dosya}::${t.anahtar}`).toBe(duzles(t.tablolar))
      expect(b!.aileEtiketi, `${t.dosya}::${t.anahtar} aile etiketi`).toBe(t.aileEtiketi ?? false)
    }
  })

  it('satır sayısı beklenenle aynı ve her satırın dayanağı yazılı', () => {
    expect(TUKETICILER).toHaveLength(12)
    for (const t of TUKETICILER) expect(t.dayanak.length, `${t.anahtar} dayanağı boş`).toBeGreaterThan(20)
  })

  it('kaynak etiketleri benzersiz; kiracı biçimi `<etiket>-<tenantId>`; `kesifEtiketleri` global ve kiracı etiketi üretir', () => {
    const etiketler = KESIF_KAYNAK_TABLOLARI.map((t) => kesifKaynakTag(t))
    expect(new Set(etiketler).size).toBe(KESIF_KAYNAK_TABLOLARI.length)
    expect(kesifKaynakTag('products', 't1')).toBe(`${kesifKaynakTag('products')}-t1`)
    expect(kesifEtiketleri('t1', ['categories', 'products'])).toEqual([
      kesifKaynakTag('categories'),
      kesifKaynakTag('categories', 't1'),
      kesifKaynakTag('products'),
      kesifKaynakTag('products', 't1'),
    ])
    // Geniş etiketlerle çakışmaz (yalnız kaynak etiketi düşen olay geniş tüketiciyi yanlışlıkla düşürmesin).
    for (const e of etiketler) expect(['products-discovery', 'home-data']).not.toContain(e)
  })
})
