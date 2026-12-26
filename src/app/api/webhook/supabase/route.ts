import { revalidatePath, revalidateTag } from 'next/cache'
import { NextRequest, NextResponse } from 'next/server'

import { aileYollari, kategoriYollari } from '@/lib/adres/tazelemeYollari'
import { skuModelYollari } from '@/lib/adres/yayindaModelYollari'
import {
  discoveryTag,
  familyTag,
  HOME_DATA_TAG,
  homeDataTag,
  KESIF_KAYNAK_TABLOLARI,
  type KesifKaynakTablo,
  kesifKaynakTag,
  PRODUCTS_DISCOVERY_TAG,
  variantStockTag,
} from '@/lib/cache/tags'
import { AZAMI_ZINCIR_DERINLIGI } from '@/lib/data/kategoriZinciri'
import { SATIS_KIPI_TAG } from '@/lib/kip/satisKipi'
import { indexNowBildir } from '@/lib/seo/indexnow'
import { supabaseStaticClient as supabase } from '@/lib/supabase/static'
import { imzaDogrula, imzaTekrariMi } from '@/lib/webhook/imza'
import { olayKimligi, olayTuket } from '@/lib/webhook/olayTekil'
// Yalnız `type` import eden saf yardımcı (React/i18n/client bağımlılığı YOK — ölçüldü),
// bu yüzden route handler'da güvenle kullanılır.
import { getLocalizedCategorySlug } from '@/utils/categoryHelpers'

export const dynamic = 'force-dynamic'

// PS-042: products UPDATE'inde keşif (discovery) tag'lerini yalnız bu alanlardan
// biri değiştiyse tetikleriz. old_record yoksa (bkz. hasOldRecord) karşılaştırma
// yapılamaz ve mevcut davranış (her zaman tetikle) korunur.
const PRODUCT_DISCOVERY_SENSITIVE_FIELDS = [
  'status',
  'family_id',
  'category_id',
  'subcategory_id',
  'deleted_at',
] as const

function hasDiscoverySensitiveChange(
  record: Record<string, unknown>,
  oldRecord: Record<string, unknown>
): boolean {
  return PRODUCT_DISCOVERY_SENSITIVE_FIELDS.some((field) => record[field] !== oldRecord[field])
}

/**
 * ALT-460 E1 — KEŞİF KAYNAK-TABLO ETİKETLERİ. Geniş `PRODUCTS_DISCOVERY_TAG` bütün keşif önbelleklerini birlikte
 * yeniden okuturdu; tüketiciler artık yalnız dayandıkları tabloların etiketini taşır (`kesifEtiketleri`, tags.ts) ve bu
 * dal olayın geldiği tablonun etiketini düşürür. Geniş etiket ve kiracı etiketi AYRICA düşmeye devam eder (güvenlik
 * ağı: geniş etikette kalmış tüketici bayatlamaz). Tablo → etiket eşlemesi bekçi testinde tabloyla birlikte doğrulanır.
 */
const KESIF_OLAY_KAYNAGI: Readonly<Record<string, KesifKaynakTablo>> = {
  products: 'products',
  categories: 'categories',
  product_families: 'product_families',
  brands: 'brands',
  product_images: 'product_images',
}

/** Verilen kaynak tabloların GLOBAL etiketini düşürür ve yanıt listesine ekler. */
function kesifKaynaklariniTazele(tablolar: readonly KesifKaynakTablo[], birikim: string[]): void {
  for (const tablo of tablolar) {
    const etiket = kesifKaynakTag(tablo)
    revalidateTag(etiket)
    birikim.push(etiket)
  }
}

interface SupabaseWebhookPayload {
  type: 'INSERT' | 'UPDATE' | 'DELETE'
  table: string
  schema: string
  record: Record<string, unknown> | null
  old_record: Record<string, unknown> | null
}

/** Payload alanını boş olmayan metne indirger; null/undefined/boş/başka tip → undefined. */
function metin(deger: unknown): string | undefined {
  return typeof deger === 'string' && deger.length > 0 ? deger : undefined
}

/**
 * ESKİ DEĞER KAPISI (REC-300 3g-2a, URN-12). Eski adres/kategori yalnız UPDATE'te ve yalnız İKİ görüntü de
 * (record + old_record) varken karşılaştırılabilir. `scripts/webhook_setup.sql` ölçümü: INSERT'te `old_record`
 * NULL, DELETE'te `record` NULL (DELETE'te `activeRecord = old_record` zaten eski değeri tazeler); PS-042 notu:
 * UPDATE'te de `old_record` eksik gelebilir. Eksikse dönüş `undefined` → çağıran YALNIZ yeni değeri tazelemeye
 * devam eder (mevcut davranış, güvenli geri düşüş).
 */
function eskiDeger(
  record: Record<string, unknown> | null,
  oldRecord: Record<string, unknown> | null,
  alan: string
): string | undefined {
  if (!record || !oldRecord) return undefined
  const eski = metin(oldRecord[alan])
  return eski !== undefined && eski !== metin(record[alan]) ? eski : undefined
}

/**
 * T138-VH K6 — SERİ↔MODEL zinciri.
 *
 * `product_families.parent_family_id` (2026-08-21 prod'a uygulandı): `NULL` = seri (landing),
 * `NOT NULL` = model (kart/PDP). Bir MODEL değiştiğinde iki sayfa bayatlar: modelin kendi PDP'si
 * VE üstündeki SERİ landing'i (seri sayfası model kartını basıyor). Bu yürüyüş ikisini de bulur.
 *
 * Hiyerarşi DB'de tek seviyeli garantilenir (`product_families_single_level_guard` tetiği —
 * bkz. 20260821180000_t138_parent_family_id.sql: bir modelin ebeveyni asla model olamaz). Ama bu
 * route DB kısıtına KÖR — guard atlatılırsa (manuel UPDATE, ileride şema değişikliği) sonsuz/aşırı
 * sorguya düşmemek için MAX_FAMILY_CHAIN_HOPS + döngü koruması (seen) savunma katmanı olarak durur.
 * Sınır aşılırsa SESSİZCE KIRPILMAZ: console.error ile loglanır VE çağıranın `truncated` bayrağı
 * üzerinden yanıt gövdesinde (`fanoutTruncated`) ölçülebilir sinyale dönüşür.
 */
const MAX_FAMILY_CHAIN_HOPS = 4

/**
 * Bir ÜST kategorinin çocuk sayfalarını tazelerken okunacak en çok çocuk sayısı (URN-112). Alt kategori sayfası
 * üstün adını ve görünen slug'ını sunucu HTML'ine yazar; üst değişince çocuk sayfaları bayat kalmasın diye tek
 * sorguyla okunur. Ölçüm (doğrulayıcı, canlı DB salt okuma 2026-10-12; bu dosyada yeniden ölçülmedi): toplam 26
 * alt kategori, üst başına en çok 14; sınır bunun yaklaşık yedi katıdır. Okuma `id`'ye göre sıralıdır: sınır
 * aşılırsa hangi çocukların tazeleneceği belirli olur. Aşılırsa SESSİZCE KIRPILMAZ: `fanoutTruncated` yanıtta true olur ve uyarı basılır (kategori
 * sayfaları ISR yedeğiyle en geç 1 saatte yine yenilenir).
 */
const MAX_KATEGORI_COCUK = 100

interface FamilyChainRow {
  id: string
  slug: string | null
  parent_family_id: string | null
}

async function familyRowById(familyId: string | undefined): Promise<FamilyChainRow | null> {
  if (!familyId) return null
  const { data } = await supabase
    .from('product_families')
    .select('id, slug, parent_family_id')
    .eq('id', familyId)
    .single()
  return data ?? null
}

/**
 * `startId`'den başlayıp ebeveyn zincirini (tek seviyeli hiyerarşide: kendisi + varsa serisi)
 * yürür. Slug listesini sırayla (kendi önce) ve tekilleştirilmiş döndürür.
 */
async function walkFamilyChain(
  startId: string | undefined
): Promise<{ slugs: string[]; truncated: boolean }> {
  const slugs: string[] = []
  const seen = new Set<string>()
  let currentId = startId
  let hops = 0
  let truncated = false

  while (currentId) {
    if (hops >= MAX_FAMILY_CHAIN_HOPS) {
      truncated = true
      console.error(
        `[Supabase Webhook] product_families zincir yürüyüşü MAX_FAMILY_CHAIN_HOPS ` +
        `(${MAX_FAMILY_CHAIN_HOPS}) sınırına ulaştı — startId=${startId}, currentId=${currentId}. ` +
        'Tek-seviye guard (product_families_single_level_guard) atlatılmış olabilir; DB kontrol edilmeli.'
      )
      break
    }
    if (seen.has(currentId)) {
      truncated = true
      console.error(`[Supabase Webhook] product_families zincirinde DÖNGÜ tespit edildi — id=${currentId}. Yürüyüş durduruldu.`)
      break
    }
    seen.add(currentId)

    const row = await familyRowById(currentId)
    if (!row) break
    if (row.slug) slugs.push(row.slug)
    currentId = row.parent_family_id ?? undefined
    hops += 1
  }

  return { slugs: [...new Set(slugs)], truncated }
}

/**
 * Bir ailenin (ya da serisinin) sayfa yollarını tazeler ve üretilenleri döndürür. Yollar İKİ şemada ve iki dilde
 * gelir (`aileYollari`, REC-300 Faz 3g): adres şeması bayrağı açılınca sabit `/tr/products/<slug>` yolu yanlış
 * sayfayı vururdu.
 */
function aileYolunuTazele(slug: string): string[] {
  const yollar = aileYollari(slug)
  for (const p of yollar) revalidatePath(p)
  return yollar
}

/**
 * Bir aile id'si için kendi + (varsa) seri sayfasını tazeler (path + familyTag).
 * `products` / `inventory_movements` / `product_prices` / `product_images` dallarının
 * hepsi buradan geçer — böylece "model değişti, serisi bayatladı" boşluğu TEK yerde kapanır.
 */
async function revalidateFamilyChain(
  familyId: string | undefined,
  zatenTazelenen?: readonly string[]
): Promise<{ paths: string[]; tags: string[]; truncated: boolean }> {
  const { slugs, truncated } = await walkFamilyChain(familyId)
  const paths: string[] = []
  const tags: string[] = []

  for (const slug of slugs) {
    // Eski+yeni zincir aynı seriyi paylaşabilir (URN-12): aynı yol/etiket iki kez tazelenmez.
    if (zatenTazelenen?.includes(familyTag(slug))) continue
    paths.push(...aileYolunuTazele(slug))
    revalidateTag(familyTag(slug))
    tags.push(familyTag(slug))
  }

  return { paths, tags, truncated }
}

/** Kategori yolu çözmek için gereken minimum satır (slug + metadata). */
type CategoryRow = { id?: string; slug: string | null; metadata?: unknown; parent_id?: string | null }

/**
 * KATEGORİ YOLLARI — W1 + W2 (render-dalga1 planı).
 *
 * ⚠️ Buradaki iki kusur denetimle ölçüldü ve TR yüzeyini tamamen kör bırakıyordu:
 *
 *  W1 — Yol **kanonik EN slug** ile kuruluyordu (`/tr/category/<en-slug>`). TR sayfası
 *       `metadata.slug.tr` ile prerender edildiği için TR yolu HİÇ geçersiz kılınmıyordu:
 *       kategori değişir, Türkçe vitrin eski hâlinde donar. Artık dil başına doğru slug
 *       `getLocalizedCategorySlug` ile çözülür (CLAUDE.md kural 7 — kanonik EN, görünen
 *       URL dile göre). Kanonik yol da tazelenmeye DEVAM eder: 308 kaynağı olsa bile
 *       prerender edilmiş olabilir, kaldırmak yeni bir delik açardı.
 *       İSTİSNA (URN-7, ölçüm 2026-10-01; SEO-35 B-1): iç içe `/<dil>/category/<üst>/<alt>` yolu önbelleği
 *       olmayan 308'dir; üretilmez. B-1 kararıyla o rota bayrak açıkken de yalnız yönlendirir (içerik çizmez,
 *       sayfa sınıfı ilan etmez), yani yol hiçbir kipte tazelenmez (kapı: INV-TAZELEME-YOL-3).
 *
 *  W2 — 14 `revalidatePath` çağrısının tamamı TEK segmentliydi; `/category/[c]/[s]`
 *       (alt-kategori) hiç tazelenmiyordu. Alt kategori yolu `parent_id` varsa sorulur ama B-1'den beri dalın
 *       adresi (yeni: `/kategori/<alt>`, EN ve bugünkü: `/category/<alt>`) TEK segmenttir ve üst adrese girmez;
 *       dal nesnesi kök nesnesiyle aynı yolu verir, küme tekilleştirir. İç içe `<üst>/<alt>` yolları üretilmez:
 *       iki şemada da yalnız 308'dir, önbelleği yok (URN-7 ölçümü 2026-10-01); bkz. `kategoriYollari`.
 *
 * Yollar tekilleştirilir: iki dilin slug'ı aynı olabilir (çeviri yoksa kanoniğe düşer).
 */
function categoryPathsFor(category: CategoryRow, parent: CategoryRow | null): string[] {
  const canonical = category.slug ?? ''
  const yerel = (c: CategoryRow) => (dil: 'tr' | 'en') => getLocalizedCategorySlug(c, dil) || c.slug || ''

  // İki dil × iki adres şeması (REC-300 Faz 3g): yeni şemanın `/kategori/<kök>/<dal>` yolu da tazelenir.
  const paths = new Set<string>(kategoriYollari(yerel(category), parent ? yerel(parent) : null))

  // Kanonik EN yolu her hâlükârda kalsın (yukarıdaki gerekçe).
  if (canonical) {
    for (const p of kategoriYollari(() => canonical)) paths.add(p)
  }

  return [...paths]
}

/** `categories` satırını id ile çeker (yol çözümü için gereken alanlarla). */
async function categoryRowById(id: string | undefined): Promise<CategoryRow | null> {
  if (!id) return null
  const { data } = await supabase
    .from('categories')
    .select('id, slug, metadata, parent_id')
    .eq('id', id)
    .single()
  return data ?? null
}

type KategoriCozucu = (id: string | undefined) => Promise<CategoryRow | null>

/**
 * İSTEK ÖMRÜNDE önbellekli `categoryRowById` (URN-12). Eski+yeni kategori/alt kategori ağaçları aynı üstü paylaşır;
 * önbelleksiz her biri üstü ayrıca çekerdi (442'lik toplu güncellemede ~900 ek sorgu). Önbellek her POST için
 * YENİDEN kurulur ve istekle ölür: modül düzeyinde paylaşılan önbellek bayatlar ve kiracılar arası sızabilir (kural 12).
 * Bulunamayan satır (`null`) da önbelleğe girer; aynı kimlik ikinci kez DB'ye gitmez.
 */
function istekKategoriCozucu(): KategoriCozucu {
  const onbellek = new Map<string, CategoryRow | null>()
  return async (id) => {
    if (!id) return null
    if (onbellek.has(id)) return onbellek.get(id) ?? null
    const satir = await categoryRowById(id)
    onbellek.set(id, satir)
    return satir
  }
}

/**
 * Bir kategori için tüm yolları (kendi + ebeveyn zinciri) tazeler; tazelenenleri döndürür.
 * `zatenTazelenen` verilirse o listedeki yollar atlanır (URN-12: eski+yeni kategori ağaçları ortak yol
 * üretebilir; aynı yol iki kez tazelenmez ve yanıtta iki kez görünmez). Üst satır `kategoriSatiri` ile çözülür.
 */
async function revalidateCategoryTree(
  category: CategoryRow,
  kategoriSatiri: KategoriCozucu,
  zatenTazelenen?: readonly string[],
  atalarDahil = false
): Promise<string[]> {
  const parent = await kategoriSatiri(category.parent_id ?? undefined)
  const kume = categoryPathsFor(category, parent)
  /**
   * URN-144 (karar 410): ürün/stok değişimi, kategorinin TÜM ata sayfalarının listesini de etkiler (kök sayfası alt
   * ağaçtaki aileleri listeler). Ürünün sütunları karma olabilir (`category_id` orta kademe, `subcategory_id` yaprak):
   * kök kimliği sütunda bulunmayabilir, bu yüzden ata zinciri `parent_id`'den yürünür. Döngü korumalı, derinlik sınırlı.
   * Yalnız ürün/stok dallarında açılır (`atalarDahil`); `categories` dalı kendi kuralını korur. Canlı iki kademede
   * ürünün `category_id` sütunu zaten kök olduğundan küme değişmez (üst yolu `zatenTazelenen` ile süzülür).
   */
  if (atalarDahil) {
    const gorulen = new Set<string>(category.id ? [category.id] : [])
    let ata = parent
    for (let adim = 0; ata && adim < AZAMI_ZINCIR_DERINLIGI; adim++) {
      if (ata.id) {
        if (gorulen.has(ata.id)) break
        gorulen.add(ata.id)
      }
      for (const p of categoryPathsFor(ata, null)) if (!kume.includes(p)) kume.push(p)
      ata = await kategoriSatiri(ata.parent_id ?? undefined)
    }
  }
  const paths = kume.filter((p) => !zatenTazelenen?.includes(p))
  for (const p of paths) revalidatePath(p)
  return paths
}

export async function POST(request: NextRequest) {
  try {
    // ALT-76: imza HAM gövde üzerinden doğrulanır; gövde bir kez okunur, JSON olarak sonra çözülür.
    const hamGovde = await request.text()

    /**
     * FAIL-CLOSED. Eski hâli `if (expectedSecret && ...)` idi: env TANIMSIZSA koşul hiç
     * çalışmıyor ve imza doğrulaması TAMAMEN atlanıyordu — yani yapılandırma eksikliği,
     * kapıyı sıkılaştırmak yerine SESSİZCE açıyordu. Bu, bu hafta iki kez düzeltilen
     * fail-open deseninin aynısı (shipping-webhook replay guard'ı, T025-VH).
     *
     * Env yoksa da 401 dönülür (500 değil): eksik yapılandırma, çağırana sunucunun iç
     * durumunu bildirmemeli. Sebep sunucu tarafında `error` seviyesinde loglanır.
     *
     * ROTASYON PENCERESİ (T031-VH). `_NEXT` ikinci bir GEÇERLİ değer tutar ve yalnız
     * rotasyon sırasında tanımlıdır. Aksi hâlde sırrı değiştirmenin kesintisiz yolu
     * yok: DB tetiği ile Vercel env'i aynı anda değişemez, hangisi önce dönerse diğer
     * taraf 401 alır ve **sayfa yenileme sessizce durur** — vitrin bayatlar, hiçbir
     * alarm çalmaz. İki değerin kabul edildiği pencere bu boşluğu kapatır: yeni değer
     * `_NEXT` olarak eklenir, DB tarafı geçirilir, doğrulanır, sonra ana değişkene
     * taşınıp `_NEXT` silinir. Sıra: secret-exposure-audit §4.1.
     *
     * Pencere iki DEĞERİ genişletir, kapıyı değil: liste boşsa istek yine reddedilir
     * ve listede olmayan değer yine 401 alır (INV-WEBHOOK-1 ikisini de davranışsal
     * olarak ölçer).
     */
    const acceptedSecrets = [
      process.env.SUPABASE_WEBHOOK_SECRET,
      process.env.SUPABASE_WEBHOOK_SECRET_NEXT,
    ].filter((s): s is string => typeof s === 'string' && s.length > 0)

    if (acceptedSecrets.length === 0) {
      console.error(
        '[Supabase Webhook] SUPABASE_WEBHOOK_SECRET tanımsız — istek REDDEDİLDİ. ' +
        'Doğrulanamayan çağrı kabul edilmez; env değişkenini ayarlayın.',
      )
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    /**
     * ALT-76 · HMAC-SHA256 imza + replay koruması (CLAUDE.md kural 11), ZORUNLU.
     * İmza = hex(HMAC-SHA256(secret, `<x-webhook-timestamp>.<ham gövde>`)), sabit zamanlı
     * karşılaştırılır; zaman damgası en çok 5 dakika sapabilir. İmzasız istek 401'dir: eski düz
     * `x-webhook-secret` yolu KAPATILDI (PR 3), çünkü tek gönderen olan handle_supabase_webhook()
     * 20261031230000'den beri yalnız imzalı gönderiyor ve düz başlığı hiç göndermiyor (canlıda
     * ölçüldü 2026-11-05). Açık bırakılan düz yol, imzanın bütün kazancını boşa çıkarırdı.
     */
    const simdiMs = Date.now()
    const zamanSn = request.headers.get('x-webhook-timestamp')
    const imza = request.headers.get('x-webhook-signature')
    const imzaSonucu = imzaDogrula({ secrets: acceptedSecrets, zamanSn, imza, hamGovde, simdiMs })
    if (imzaSonucu !== 'gecerli' || !zamanSn || !imza) {
      console.warn(`Unauthorized Supabase webhook attempt blocked (imza: ${imzaSonucu}).`)
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    // Aynı örnekteki tekrar DB'ye gitmeden kesilir. Doğrulama imzayı küçük harfe çevirir; tekrar
    // anahtarı da AYNI kanonik biçimden alınır (aksi hâlde büyük harfli hex korumayı atlatırdı).
    if (imzaTekrariMi(imza.toLowerCase(), simdiMs)) {
      console.warn('Unauthorized Supabase webhook attempt blocked (imza tekrarı).')
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Gövde YALNIZ kimlik doğrulandıktan sonra çözülür: kimliksiz çağıran ayrıştırma hatasıyla
    // iç durum öğrenemez; doğrulanmış çağırana bozuk JSON 400 döner.
    let payload: SupabaseWebhookPayload
    try {
      payload = JSON.parse(hamGovde) as SupabaseWebhookPayload
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }
    if (payload === null || typeof payload !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }

    /**
     * ALT-76 PR 3 · KALICI tekrar koruması. Bellek içi küme sunucusuz örnekler arasında
     * paylaşılmaz; olay kimliği DB'de (webhook_olaylari) tüketilir. RPC imzayı Vault sırrıyla
     * yeniden doğrular, bu yüzden anon EXECUTE imzasız kimlik yazmaya yaramaz.
     * FAIL-CLOSED: RPC'ye ulaşılamazsa 503 — korumasız işlemek yerine bu olay tazelenmez,
     * sayfa ISR yedeğine (1 saat) kalır.
     */
    if (!olayKimligi(payload)) {
      return NextResponse.json({ error: 'Missing event_id' }, { status: 400 })
    }
    const olay = await olayTuket(supabase, { zamanSn, hamGovde, imza })
    if (olay === 'tekrar' || olay === 'reddedildi') {
      console.warn(`Unauthorized Supabase webhook attempt blocked (olay: ${olay}).`)
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (olay !== 'yeni') {
      return NextResponse.json({ error: 'Service Unavailable' }, { status: 503 })
    }

    console.warn(`[Supabase Webhook] Received ${payload.type} event on table "${payload.table}"`)

    const { table, type, record, old_record } = payload
    const activeRecord = record || old_record

    if (!activeRecord) {
      return NextResponse.json({ revalidated: false, message: 'No record found in payload' })
    }

    const tenantId = activeRecord.tenant_id as string | undefined

    const revalidatedPaths: string[] = []
    const revalidatedTags: string[] = []
    const kategoriSatiri = istekKategoriCozucu()
    // PS-042: products UPDATE'inde alan-bazlı karşılaştırma yapılıp yapılamadığını
    // (old_record var mı) yanıtta raporlamak için.
    let discoveryComparisonSkipped = false
    // T138-VH K6: seri↔model zincir yürüyüşü üst sınırı aştıysa (bkz. walkFamilyChain)
    // burada toplanır ve yanıt gövdesinde görünür olur — sessizce kırpma YOK.
    let fanoutTruncated = false
    // URN-112: üst kategorinin çocuk sorgusu düştüyse mesaj burada tutulur; iş (etiketler, site haritası,
    // IndexNow) bitirilir ve yanıt 500 ile bu hatayı taşır — sessiz "başarılı" yok.
    let kategoriCocukHatasi: string | null = null

    // PS-042: keşif (discovery) tag'leri yalnız keşfi etkileyen değişimde tetiklenir.
    // products UPDATE'inde bu, duyarlı alan (status/family_id/category_id/subcategory_id/
    // deleted_at) karşılaştırmasıyla belirlenir; old_record yoksa karşılaştırma yapılamaz
    // ve mevcut davranış (her zaman tetikle) korunur. Bu karar hem global hem
    // tenant-scoped keşif tag'lerine AYNI şekilde uygulanır — stok-only UPDATE
    // tenant tag'i üzerinden de cache thrash edemez.
    let shouldRevalidateDiscovery = true
    if (table === 'inventory_movements' || table === 'product_prices' || table === 'site_settings') {
      // REC-168: site_settings (satış kipi anahtarı) katalog/keşif verisi DEĞİLDİR — ana sayfa ve keşif
      // önbelleklerini ASLA thrash etmez; yalnız kendi etiketi tazelenir (aşağıdaki `site_settings` dalı).
      // PS-042: fiyat (product_prices) da stok hareketi gibi keşif önbelleğini
      // asla thrash ETMEZ — Recep kararı: fiyat yalnız PDP'de gösterilir,
      // kartlarda gösterilmez. Bkz. table === 'product_prices' bloğu altındaki not.
      shouldRevalidateDiscovery = false
    } else if (table === 'products' && type === 'UPDATE') {
      if (record && old_record) {
        shouldRevalidateDiscovery = hasDiscoverySensitiveChange(record, old_record)
      } else {
        discoveryComparisonSkipped = true
      }
    }

    if (tenantId && shouldRevalidateDiscovery) {
      revalidateTag(homeDataTag(tenantId))
      revalidateTag(discoveryTag(tenantId))
      revalidatedTags.push(homeDataTag(tenantId), discoveryTag(tenantId))
      // ALT-460 E1: kiracı etiketi BU tablonun kaynak etiketiyle düşer. Eşlemesi olmayan tablo (`price_lists` gibi:
      // bugüne dek geniş kiracı etiketini düşürüyordu) TÜM kaynak etiketlerini düşürür; yani davranış daralmaz.
      const kaynakTablo = KESIF_OLAY_KAYNAGI[table]
      for (const tablo of kaynakTablo ? [kaynakTablo] : KESIF_KAYNAK_TABLOLARI) {
        revalidateTag(kesifKaynakTag(tablo, tenantId))
        revalidatedTags.push(kesifKaynakTag(tablo, tenantId))
      }
    }

    // 1. Table: products
    if (table === 'products') {
      /**
       * PDP AİLE KANONİKTİR (`/[lang]/products/[family-slug]`) — ÜRÜN slug'ı değil.
       * Burada eskiden `activeRecord.slug` (ürün slug'ı) tazeleniyordu; prerender edilmiş
       * yol aile slug'ı olduğu için o çağrı VAR OLMAYAN bir yolu geçersiz kılıyordu, yani
       * ürün güncellemesi PDP'yi hiç tazelemiyordu. Sessiz bir kaçaktı; 2026-08-15 denetimi
       * yakaladı. `family_id` payload'da zaten var (`to_jsonb(NEW)`), ek sorgu gerekmez.
       *
       * T138-VH K6: aile MODEL ise (parent_family_id dolu) üstündeki SERİ sayfası da bayatlar —
       * `revalidateFamilyChain` bunu tek sorgu farkıyla (yalnız model ise ek hop) kapsar.
       */
      const { paths: familyChainPaths, tags: familyChainTags, truncated: productFanoutTruncated } =
        await revalidateFamilyChain(activeRecord.family_id as string | undefined)
      revalidatedPaths.push(...familyChainPaths)
      revalidatedTags.push(...familyChainTags)
      if (productFanoutTruncated) fanoutTruncated = true

      /**
       * URN-12: ürün başka aileye taşındıysa ESKİ ailenin (ve varsa serisinin) sayfası da bayatlar — kartı hâlâ
       * basıyordur. `eskiDeger` yalnız UPDATE + iki görüntü varken ve değer değiştiyse döner; yoksa davranış aynı.
       */
      const eskiAileId = eskiDeger(record, old_record, 'family_id')
      if (eskiAileId) {
        const { paths: eskiPaths, tags: eskiTags, truncated: eskiTruncated } =
          await revalidateFamilyChain(eskiAileId, familyChainTags)
        revalidatedPaths.push(...eskiPaths)
        revalidatedTags.push(...eskiTags)
        if (eskiTruncated) fanoutTruncated = true
      }

      /**
       * ALT-16 (REC-300 3g-2): YAYINDAKİ model sayfası. Ürün satırı (ad, fiyat, stok, aktiflik, aile/kategori)
       * değişince o SKU'nun model sayfası (TR + EN) ISR yüzünden 1 saate kadar bayat kalırdı. Yollar
       * `adresUret`'in tek noktasından gelir (`skuModelYollari`, URN-31); burada yol metni YOKTUR. Liste dışı SKU
       * ve boş liste → boş küme: davranış aynı. Çağrı başına en çok 2 SKU (yeni + eski) × 2 dil = 4 ek yol.
       * SKU değiştiyse eski SKU'nun sayfası da bayatlar (`eskiDeger`: yalnız UPDATE + iki görüntü varken).
       */
      const modelSkulari = [metin(activeRecord.sku), eskiDeger(record, old_record, 'sku')].filter(
        (s): s is string => s !== undefined
      )
      const modelYollari = [...new Set(modelSkulari.flatMap((s) => skuModelYollari(s)))]
      for (const p of modelYollari) revalidatePath(p)
      revalidatedPaths.push(...modelYollari)

      if (shouldRevalidateDiscovery) {
        revalidateTag(PRODUCTS_DISCOVERY_TAG)
        revalidateTag(HOME_DATA_TAG)
        revalidatedTags.push(PRODUCTS_DISCOVERY_TAG, HOME_DATA_TAG)
        kesifKaynaklariniTazele(['products'], revalidatedTags)
      }

      /**
       * Kategori + alt kategori: YENİ ve ESKİ `category_id` / `subcategory_id` (URN-12). Eskiden yalnız yeni
       * `category_id` tazeleniyordu: ürün kategoriden çıkınca eski kategori/alt kategori listesi bayat kalıyor,
       * `subcategory_id` hiç tazelenmiyordu. Her kimlik bir kez çözülür; ortak yollar (ör. aynı üst kategori)
       * tekilleştirilir. Alt kategorinin yolları kendi tek segmentli adresini içerir (B-1: dal adresi üste bağlı değil;
       * `revalidateCategoryTree`).
       */
      const kategoriKimlikleri = [
        ...new Set(
          [
            metin(activeRecord.category_id),
            metin(activeRecord.subcategory_id),
            eskiDeger(record, old_record, 'category_id'),
            eskiDeger(record, old_record, 'subcategory_id'),
          ].filter((id): id is string => id !== undefined)
        ),
      ]
      for (const kategoriId of kategoriKimlikleri) {
        const category = await kategoriSatiri(kategoriId)
        if (category) {
          revalidatedPaths.push(...(await revalidateCategoryTree(category, kategoriSatiri, revalidatedPaths, true)))
        }
      }
    }

    // 2. Table: categories
    else if (table === 'categories') {
      // Payload zaten `to_jsonb(NEW)` — `metadata` ve `parent_id` içinde, ek sorgu gerekmez.
      const self: CategoryRow = {
        id: activeRecord.id as string | undefined,
        slug: (activeRecord.slug as string | null) ?? null,
        metadata: activeRecord.metadata,
        parent_id: (activeRecord.parent_id as string | null) ?? null,
      }
      if (self.slug) {
        revalidatedPaths.push(...(await revalidateCategoryTree(self, kategoriSatiri)))
      }

      /**
       * URN-12 — ESKİ YOLLAR. Slug (kanonik ya da `metadata.slug.{tr,en}`) ya da ebeveyn değişince eski adres
       * önbellekte durur: A→B→A dönüşünde önbellekli 308 döngü yapabilir (ana plan m.9, O2). Eski satır payload'daki
       * `old_record`'dan kurulur (`to_jsonb(OLD)`: slug + metadata + parent_id içerir, ek sorgu gerekmez). Yalnız
       * UPDATE'te ve iki görüntü varken çalışır; `old_record` eksikse yalnız yeni yollar tazelenir (güvenli düşüş).
       * Yeni yollarla ortak olanlar tekrar tazelenmez.
       */
      let eskiSelf: CategoryRow | null = null
      if (record && old_record) {
        const eskiSlug = metin(old_record.slug)
        // Yalnız YOL ÜRETEN alanlar karşılaştırılır: kanonik slug, iki dildeki çözülmüş slug
        // (`metadata.slug.tr|en`) ve ebeveyn. Yolla ilgisiz metadata alanı (açıklama, görsel…) değişince eski
        // yol/üst sorgusu açılmaz.
        const yerelSlug = (r: Record<string, unknown>, dil: 'tr' | 'en') =>
          getLocalizedCategorySlug({ slug: metin(r.slug) ?? null, metadata: r.metadata }, dil)
        const degisti =
          eskiSlug !== metin(record.slug) ||
          metin(old_record.parent_id) !== metin(record.parent_id) ||
          yerelSlug(old_record, 'tr') !== yerelSlug(record, 'tr') ||
          yerelSlug(old_record, 'en') !== yerelSlug(record, 'en')
        if (degisti && eskiSlug) {
          eskiSelf = {
            id: self.id,
            slug: eskiSlug,
            metadata: old_record.metadata,
            parent_id: metin(old_record.parent_id) ?? null,
          }
          revalidatedPaths.push(...(await revalidateCategoryTree(eskiSelf, kategoriSatiri, revalidatedPaths)))
        }
      }

      /**
       * W2 TERS YÖNÜ — denetimde HİÇ yoktu: bir ÜST kategorinin slug'ı değişirse çocukların iki segmentli
       * yolları değişiyordu. B-1'den beri çocuğun ADRESİ üstten bağımsızdır (kendi tek segmentli slug'ı); bu dal
       * artık adres değişimi için değil, çocuk sayfaların kırıntısında üstün adı ve bağlantısı yer aldığı için
       * (CategoryLandingView) üst değişince çocuk sayfaları bayat kalmasın diye korunur. Tavan küçük
       * (ölçüm: en fazla 18 satır), tek sorgu yeter.
       *
       * URN-112: alt kategori sayfasının ham HTML'inde üst halka (ad + görünen slug + aktiflik) artık sunucuda
       * yazılıdır (`kategoriSayfasi.tsx`); bu dal bu yüzden her `categories` olayında (INSERT/UPDATE/DELETE) üstün
       * çocuklarını tazelemeye DEVAM eder — ad (name, menu_label, translation_key), slug, metadata.slug ya da
       * is_active değişimi bu satırın ZATEN kapsadığı kümedir; eski ad ayrıca gerekmez (çocuk adresi üstten
       * bağımsız, yol kümesi eski/yeni üstle aynı).
       */
      if (self.id) {
        // URN-112: sorgu HATASI artık yutulmaz (eskiden `data` undefined olunca çocuklar sessizce atlanıyor,
        // yanıt "başarılı" görünüyordu) ve okuma `MAX_KATEGORI_COCUK + 1` ile sınırlıdır (+1 = aşıldığını görmek için).
        const { data: children, error: cocukHatasi } = await supabase
          .from('categories')
          .select('id, slug, metadata, parent_id')
          .eq('parent_id', self.id)
          .order('id', { ascending: true })
          .limit(MAX_KATEGORI_COCUK + 1)
        if (cocukHatasi) {
          // Üstün kendi yolları, etiketler ve site haritası yine tazelenir; hata yanıt sonunda 500 ile bildirilir.
          // ALT-76: yanıta yalnız AŞAMA adı girer (genel mesaj); parent_id ve veritabanı hata metni
          // yalnız sunucu günlüğüne yazılır, çağırana dönmez.
          kategoriCocukHatasi = 'categories çocuk sorgusu düştü'
          console.error(
            `[Supabase Webhook] ${kategoriCocukHatasi} (parent_id=${self.id}): ${cocukHatasi.message}`,
          )
        }
        const cocuklar = children ?? []
        if (cocuklar.length > MAX_KATEGORI_COCUK) {
          fanoutTruncated = true
          console.warn(
            `[Supabase Webhook] categories çocuk sayısı MAX_KATEGORI_COCUK (${MAX_KATEGORI_COCUK}) sınırını aştı — ` +
            `parent_id=${self.id}; ilk ${MAX_KATEGORI_COCUK} çocuk tazelendi.`,
          )
        }
        for (const child of cocuklar.slice(0, MAX_KATEGORI_COCUK)) {
          const childPaths = categoryPathsFor(child, self)
          for (const p of childPaths) revalidatePath(p)
          revalidatedPaths.push(...childPaths)
          // Üstün ESKİ adıyla kurulmuş çocuk yolları da bayatlar (URN-12). B-1'den beri çocuk adresi üstten
          // bağımsızdır, yani küme çoğu durumda yukarıdakiyle aynıdır ve süzgeç onu boş bırakır; davranış değişmedi.
          if (eskiSelf) {
            const eskiChildPaths = categoryPathsFor(child, eskiSelf).filter((p) => !revalidatedPaths.includes(p))
            for (const p of eskiChildPaths) revalidatePath(p)
            revalidatedPaths.push(...eskiChildPaths)
          }
        }

        /**
         * URN-144 (karar 410) — TORUNLAR. Üç kademede KÖK değişince yaprak sayfalarının kırıntısında kökün adı ve
         * bağlantısı da yer alır; yalnız doğrudan çocukları tazelemek yaprakları bayat bırakırdı. Yalnız KÖK satırda
         * (`parent_id` boş) bir halka daha inilir: orta kademenin çocukları yapraktır, yaprağın çocuğu olmaz. İki
         * kademede kökün çocukları yapraktır (çocuk sorgusu boş döner) ve küme DEĞİŞMEZ. Okuma çocuk başına TEK ve
         * küçüktür (bir üstün en çok birkaç çocuğu var); toplam torun sayısı `MAX_KATEGORI_COCUK` ile sınırlıdır.
         * Sorgu hatası çocuk sorgusuyla aynı biçimde yutulmaz: yanıt 500 olur.
         */
        if (self.parent_id === null && cocuklar.length > 0) {
          let torunSayisi = 0
          torunDongusu: for (const child of cocuklar.slice(0, MAX_KATEGORI_COCUK)) {
            if (!child.id) continue
            const { data: torunlar, error: torunHatasi } = await supabase
              .from('categories')
              .select('id, slug, metadata, parent_id')
              .eq('parent_id', child.id)
            if (torunHatasi) {
              kategoriCocukHatasi = 'categories torun sorgusu düştü'
              console.error(
                `[Supabase Webhook] ${kategoriCocukHatasi} (parent_id=${child.id}): ${torunHatasi.message}`,
              )
              continue
            }
            for (const torun of torunlar ?? []) {
              if (torunSayisi >= MAX_KATEGORI_COCUK) {
                fanoutTruncated = true
                break torunDongusu
              }
              torunSayisi++
              const torunYollari = categoryPathsFor(torun, child).filter((p) => !revalidatedPaths.includes(p))
              for (const p of torunYollari) revalidatePath(p)
              revalidatedPaths.push(...torunYollari)
            }
          }
        }
      }

      // Revalidate listing caches since categorization structure changed
      revalidateTag(HOME_DATA_TAG)
      revalidateTag(PRODUCTS_DISCOVERY_TAG)
      revalidatedTags.push(HOME_DATA_TAG, PRODUCTS_DISCOVERY_TAG)
      kesifKaynaklariniTazele(['categories'], revalidatedTags)
    }

    // 3. Table: inventory_movements (Real-time stock movement tracking)
    else if (table === 'inventory_movements') {
      const productId = activeRecord.product_id as string | undefined
      if (productId) {
        const { data: product } = await supabase
          .from('products')
          .select('family_id, category_id')
          .eq('id', productId)
          .single()

        if (product) {
          // Ürün slug'ı DEĞİL aile slug'ı — PDP aile kanoniktir; eskisi var olmayan yolu
          // tazeliyordu (stok hareketi PDP'yi hiç yenilemiyordu). T138-VH K6: aile MODEL ise
          // üstündeki SERİ sayfası da tazelenir (revalidateFamilyChain).
          const { paths: invFamilyPaths, tags: invFamilyTags, truncated: invFanoutTruncated } =
            await revalidateFamilyChain(product.family_id ?? undefined)
          revalidatedPaths.push(...invFamilyPaths)
          revalidatedTags.push(...invFamilyTags)
          if (invFanoutTruncated) fanoutTruncated = true

          // If product is linked to a category, revalidate category path too
          if (product.category_id) {
            const category = await kategoriSatiri(product.category_id)
            if (category) {
              revalidatedPaths.push(...(await revalidateCategoryTree(category, kategoriSatiri, undefined, true)))
            }
          }
        }
      }

      // PS-042: stok hareketi (inventory_movements) artık keşif (home-data/products-discovery)
      // tag'lerini invalide ETMEZ — yalnız izole variantStockTag() invalide edilir, böylece
      // stok hareketi discovery cache'ini thrash etmez.
      revalidateTag(variantStockTag())
      revalidatedTags.push(variantStockTag())
    }

    // 4. Table: product_families (YENİ — PS-042)
    else if (table === 'product_families') {
      const familySlug = activeRecord.slug as string | undefined
      const parentFamilyId = activeRecord.parent_family_id as string | undefined

      // Aile değişikliği keşif listelerini de etkileyebilir (aile bazlı gruplama/filtreleme)
      revalidateTag(HOME_DATA_TAG)
      revalidateTag(PRODUCTS_DISCOVERY_TAG)
      revalidatedTags.push(HOME_DATA_TAG, PRODUCTS_DISCOVERY_TAG)
      kesifKaynaklariniTazele(['product_families'], revalidatedTags)

      if (familySlug) {
        /**
         * PDP YOLU DA TAZELENMELİ. Eskiden yalnız `familyTag` çağrılıyordu ve o tag'i
         * tüketen HİÇBİR `unstable_cache` yok — yani çağrı sessiz bir no-op'tu; aile adı
         * değişince PDP en fazla ISR yedeğiyle (1 saat) güncelleniyordu. PDP verisi
         * `React.cache()` ile sarılı olduğu için etkili olan şey `revalidatePath`'tir.
         */
        revalidatedPaths.push(...aileYolunuTazele(familySlug))

        revalidateTag(familyTag(familySlug))
        revalidatedTags.push(familyTag(familySlug))
      }

      /**
       * T138-VH K6: bu satır MODEL ise (parent_family_id dolu), üstündeki SERİ landing'i de
       * bayatlar — seri sayfası model kartını basıyor. `parent_family_id` payload'da zaten var
       * (`to_jsonb(NEW)`/`to_jsonb(OLD)`), ek okuma gerekmeden ayrım burada yapılır; yalnız
       * ebeveyn VARSA `walkFamilyChain` ile (savunma amaçlı üst-sınırlı) çözülür.
       */
      if (parentFamilyId) {
        const { slugs: seriesSlugs, truncated: seriesFanoutTruncated } =
          await walkFamilyChain(parentFamilyId)
        for (const slug of seriesSlugs) {
          revalidatedPaths.push(...aileYolunuTazele(slug))
          revalidateTag(familyTag(slug))
          revalidatedTags.push(familyTag(slug))
        }
        if (seriesFanoutTruncated) fanoutTruncated = true
      }

      /**
       * URN-12 — ESKİ ADRES. Aile slug'ı değişince eski slug'ın sayfası (ve etiketi) önbellekte kalırdı; A→B→A
       * dönüşünde A'daki önbellekli 308 döngü yapabilir (ana plan m.9, O2). `eskiDeger` yalnız UPDATE'te ve iki
       * görüntü de varken (değişmişse) döner; `old_record` eksikse yalnız yeni slug tazelenir (güvenli düşüş).
       * Model başka seriye taşındıysa ESKİ serinin landing'i de bayatlar (model kartı oradan kalkar).
       */
      const eskiFamilySlug = eskiDeger(record, old_record, 'slug')
      if (eskiFamilySlug) {
        revalidatedPaths.push(...aileYolunuTazele(eskiFamilySlug))
        revalidateTag(familyTag(eskiFamilySlug))
        revalidatedTags.push(familyTag(eskiFamilySlug))
      }
      const eskiParentFamilyId = eskiDeger(record, old_record, 'parent_family_id')
      if (eskiParentFamilyId) {
        const { slugs: eskiSeriesSlugs, truncated: eskiSeriesTruncated } =
          await walkFamilyChain(eskiParentFamilyId)
        for (const slug of eskiSeriesSlugs) {
          if (revalidatedTags.includes(familyTag(slug))) continue
          revalidatedPaths.push(...aileYolunuTazele(slug))
          revalidateTag(familyTag(slug))
          revalidatedTags.push(familyTag(slug))
        }
        if (eskiSeriesTruncated) fanoutTruncated = true
      }
    }

    // 5. Table: product_prices (YENİ — fiyat değişimi → yalnız ilgili ürünün AİLE PDP yolu)
    else if (table === 'product_prices') {
      const productId = activeRecord.product_id as string | undefined
      if (productId) {
        // PDP AİLE kanoniktir (/[lang]/products/[family-slug]), ürün slug'ı değil.
        const { data: product } = await supabase
          .from('products')
          .select('family_id')
          .eq('id', productId)
          .single()

        // T138-VH K6: aile MODEL ise üstündeki SERİ PDP yolu da tazelenir.
        const { paths: priceFamilyPaths, tags: priceFamilyTags, truncated: priceFanoutTruncated } =
          await revalidateFamilyChain(product?.family_id ?? undefined)
        revalidatedPaths.push(...priceFamilyPaths)
        revalidatedTags.push(...priceFamilyTags)
        if (priceFanoutTruncated) fanoutTruncated = true
      }

      // PS-042: fiyat değişimi keşif (home-data/products-discovery) tag'lerini
      // BİLİNÇLİ olarak tetiklemez — Recep kararı: fiyat yalnız PDP'de gösterilir,
      // ürün kartlarında gösterilmez, dolayısıyla keşif önbelleğinin fiyat
      // değişiminde thrash olmasının hiçbir faydası yok. Bu, yukarıdaki
      // shouldRevalidateDiscovery=false ataması ile de garanti altına alınmıştır.
      // Biri "eksik" sanıp buraya revalidateTag(HOME_DATA_TAG) /
      // revalidateTag(PRODUCTS_DISCOVERY_TAG) EKLEMESİN.
    }

    /**
     * 6. Table: product_images (W4 — LANSMAN KRİTİK)
     *
     * Bugün tabloda **0 satır** var; zincir görseller yüklenmeden ÖNCE yerinde olmalı,
     * yoksa T069'da 374 ürünün görseli girilir ve hiçbir sayfa tazelenmez. Doğruluğu
     * canlı veriyle kanıtlanamadığı için sabotajla kanıtlanır (INV-RENDER-2).
     */
    else if (table === 'product_images') {
      const productId = activeRecord.product_id as string | undefined
      if (productId) {
        const { data: product } = await supabase
          .from('products')
          .select('family_id')
          .eq('id', productId)
          .single()

        // T138-VH K6: aile MODEL ise üstündeki SERİ PDP yolu da tazelenir.
        const { paths: imgFamilyPaths, tags: imgFamilyTags, truncated: imgFanoutTruncated } =
          await revalidateFamilyChain(product?.family_id ?? undefined)
        revalidatedPaths.push(...imgFamilyPaths)
        revalidatedTags.push(...imgFamilyTags)
        if (imgFanoutTruncated) fanoutTruncated = true
      }

      // Görsel keşif yüzeyinde GÖRÜNÜR (kart görseli) — fiyattan farklı olarak burada
      // keşif tag'i tetiklenir.
      revalidateTag(PRODUCTS_DISCOVERY_TAG)
      revalidateTag(HOME_DATA_TAG)
      revalidatedTags.push(PRODUCTS_DISCOVERY_TAG, HOME_DATA_TAG)
      kesifKaynaklariniTazele(['product_images'], revalidatedTags)
    }

    /** 7. Table: brands (W4) — markanın tüm ailelerinin PDP yolları + keşif. */
    else if (table === 'brands') {
      const brandId = activeRecord.id as string | undefined
      if (brandId) {
        const { data: families } = await supabase
          .from('product_families')
          .select('slug')
          .eq('brand_id', brandId)
          .is('deleted_at', null)

        for (const f of families ?? []) {
          if (!f.slug) continue
          revalidatedPaths.push(...aileYolunuTazele(f.slug))
          // ALT-460 E2: aile detayı (marka adı dahil) `familyTag` ile önbelleklenir; yol tazelemesi tek başına onu düşürmez.
          revalidateTag(familyTag(f.slug))
          revalidatedTags.push(familyTag(f.slug))
        }
      }

      revalidateTag(PRODUCTS_DISCOVERY_TAG)
      revalidateTag(HOME_DATA_TAG)
      revalidatedTags.push(PRODUCTS_DISCOVERY_TAG, HOME_DATA_TAG)
      kesifKaynaklariniTazele(['brands'], revalidatedTags)
    }

    /**
     * 8. Table: price_lists (W4) — TÜM ailelerin PDP yolları; keşife DOKUNMAZ.
     *
     * ⚠️ FAN-OUT SINIRI: bu dal aile sayısı kadar yol tazeler (ölçüm 2026-08-17: **32 aile**
     * → 64 çağrı; REC-300 Faz 3g'den sonra aile başına 3 benzersiz yol (EN'de iki şema aynı yolu verir) = 96). Katalog birkaç yüz aileye çıkarsa bu dal pahalılaşır ve **tag tabanlı**
     * çözüme geçilmelidir. Sınır cetvele sayıyla yazıldı; sessizce yavaşlamasın.
     *
     * Keşife dokunmama kararı `product_prices` ile aynı gerekçeye dayanır: fiyat yalnız
     * PDP'de gösterilir, kartlarda gösterilmez.
     */
    else if (table === 'price_lists') {
      const { data: families } = await supabase
        .from('product_families')
        .select('slug')
        .is('deleted_at', null)

      for (const f of families ?? []) {
        if (!f.slug) continue
        revalidatedPaths.push(...aileYolunuTazele(f.slug))
        // ALT-460 E2: aile detayı (görünen fiyat dahil) `familyTag` ile önbelleklenir; yol tazelemesi tek başına
        // onu düşürmez, fiyat listesi değişince PDP verisi bayat kalırdı. Keşif etiketlerine yine DOKUNMAZ.
        revalidateTag(familyTag(f.slug))
        revalidatedTags.push(familyTag(f.slug))
      }
    }

    /**
     * 9. Table: site_settings (REC-168) — YALNIZ `satis_kipi` anahtarı tazeler.
     *
     * Tetik zaten `WHEN (key = 'satis_kipi')` ile kurulu (üç tetik: INSERT/UPDATE/DELETE); buradaki `key`
     * kontrolü ikinci emniyet: gelecekte biri tetiği genişletirse `general`/`payment` değişimi mağaza
     * kipini sessizce tazelemez. UPDATE'te ANAHTAR YENİDEN ADLANDIRILMIŞSA eski ad da sayılır
     * (`old_record.key`): "satis_kipi" başka bir adla saklanırsa okuma satırı kaybeder → KAPALI'ya düşmeli.
     * DELETE'te `record` yoktur, `activeRecord = old_record`.
     *
     * NE TAZELER: `SATIS_KIPI_TAG` — `satisKipiOku()` sarmalını okuyan HER sayfa (checkout, ...) bir sonraki
     * istekte yeniden üretilir. Sitemap fiyat/kip bilgisine bağlı olabileceği için `/sitemap.xml` de tazelenir.
     * Keşif/ana sayfa etiketlerine DOKUNMAZ (yukarıdaki `shouldRevalidateDiscovery = false`).
     * Cetvel: rendering-cache-standard.md §3 (`site_settings` satırı).
     */
    else if (table === 'site_settings') {
      const anahtar = activeRecord.key as string | undefined
      const eskiAnahtar = old_record?.key as string | undefined
      if (anahtar === 'satis_kipi' || eskiAnahtar === 'satis_kipi') {
        revalidateTag(SATIS_KIPI_TAG)
        revalidatedTags.push(SATIS_KIPI_TAG)
        revalidatePath('/sitemap.xml')
        revalidatedPaths.push('/sitemap.xml')
      }
    }

    /**
     * W3 — `sitemap.xml` DB'den üretiliyor ama hiçbir dal onu tazelemiyordu: build'de
     * donuyor, yeni ürün/kategori/aile arama motorlarına hiç bildirilmiyordu.
     * Katalog yapısını değiştiren dört tablo için tazelenir.
     */
    if (table === 'products' || table === 'categories' || table === 'product_families' || table === 'product_images') {
      revalidatePath('/sitemap.xml')
      revalidatedPaths.push('/sitemap.xml')
    }

    /**
     * REC-127 — IndexNow: tazelenen yolları arama motoruna ANINDA bildir.
     * Tek çağrı, tek yer: `revalidatedPaths` zaten bu isteğin biriktiricisi, dolayısıyla
     * her dala ayrı ayrı dokunmaya gerek yok (dokunsaydım 14+ çağrı yerinde risk üretirdim).
     * `await` ediliyor ki serverless çalışma zamanı isteği bitirip fetch'i KESMESİN;
     * modül ASLA throw etmez, yani bu satır webhook'un asıl işini (önbellek tazeleme) hiçbir
     * koşulda düşüremez. REC-405: K3-b bayrağı kapalıyken değişecek adresler (ürün/kategori/
     * marka) modülün içinde süzülür; hepsi düşerse istek atılmaz (`atlandi/yayin-oncesi`).
     */
    const indexNow = await indexNowBildir(revalidatedPaths)

    return NextResponse.json({
      // URN-112: çocuk sorgusu düştüyse `revalidated` false ve durum 500 (yapılan tazelemeler `revalidatedPaths`ta).
      revalidated: kategoriCocukHatasi === null,
      ...(kategoriCocukHatasi !== null ? { error: kategoriCocukHatasi } : {}),
      event: { table, type },
      revalidatedPaths,
      revalidatedTags,
      // Bildirimin ne yaptığı yanıtta GÖRÜNÜR: "atlandi/yayin-oncesi" ile "gonderildi" ayrımı
      // (ve kaç yolun süzüldüğü, `dusurulen`)
      // olmadan, çalışmayan bir bildirim çalışıyormuş gibi sessizce durur.
      indexNow,
      // PS-042: products UPDATE'inde old_record yoksa alan-bazlı karşılaştırma yapılamadı —
      // bu durumda mevcut davranış (her zaman keşif tag'i tetikle) korunur.
      discoveryComparisonSkipped,
      // T138-VH K6: seri↔model zincir yürüyüşü MAX_FAMILY_CHAIN_HOPS'u aştıysa (ya da döngü
      // bulduysa) burada true olur — sessizce kırpılmaz, ölçülebilir sinyal.
      fanoutTruncated,
      timestamp: new Date().toISOString()
    }, { status: kategoriCocukHatasi === null ? 200 : 500 })
  } catch (error: unknown) {
    // ALT-76: iç hata metni çağırana dönmez; ayrıntı yalnız sunucu günlüğündedir.
    console.error('[Supabase Webhook Error]:', error)
    return NextResponse.json(
      { error: 'Internal error' },
      { status: 500 }
    )
  }
}
