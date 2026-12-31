import type { Database } from '@db/database.types'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Panel › Teklifler › Yeni teklif: ürün arama (STS-169; prototip TB-7 hızlı ürün ekleme). Servis kalıbı: ilk parametre oturumlu istemci (kural 2), yönetici anahtarı yok.
 * Okuma RLS altındadır; kiracı ayrıca açıkça süzülür (kural 12). Seçilen sütunlar AÇIKTIR (`*` yok): alış fiyatı ve maliyet sütunları bu yoldan istemciye ASLA çıkmaz
 * (satış rolü teklifte yalnız satış fiyatını görür). Silinmiş ve arşivli ürün gelmez (işlev de aynısını reddeder). Hata metni ya da SQL istemciye gitmez, yalnız kod.
 *
 * FİYAT KAYNAĞI (karar OPS 12-31): `products.price` KULLANILMAZ. Liste fiyatı `product_prices`'tan gelir (KDV hariç NET, TRY): `net_price`; aktif satır, aktif ve süresi geçmemiş fiyat listesi,
 * geçerlilik penceresi bugünü kapsıyor. Birden çok aday varsa SEÇİM (canlı `display_price()` işleviyle aynı sıra): önce herkese açık liste (`user_type = 'individual'`), sonra en yeni
 * `valid_from`. Segment listeleri (bayi vb.) cariye bağlı segment bilgisi şemada olmadığı için seçilmez. Bulunamazsa fiyat `null` (satır "fiyat yok" uyarısı taşır, 0 yazılmaz).
 * Cariye özel fiyat tablosu şemada YOKTUR (rapor: veri tarafı eksik). Belge parasına çeviri ekranda kurla yapılır (`kur.ts`).
 */
export const URUN_ARAMA_SINIRI = 12
const EN_AZ = 2
const EN_COK = 60

export interface UrunOnerisi {
  readonly id: string
  readonly ad: string
  readonly kod: string
  readonly marka: string
  /** KDV hariç net TRY liste fiyatı; liste fiyatı yoksa `null`. */
  readonly fiyat: number | null
  readonly kdv: number
  readonly stok: number | null
}

export type UrunAramaSonucu = { readonly ok: true; readonly urunler: readonly UrunOnerisi[] } | { readonly ok: false; readonly kod: 'yetkisiz' | 'okunamadi' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Arama yazısını PostgREST süzgeç dilinden arındırır: ayraç ve joker karakterleri atılır, boşluklar tek boşluk olur. */
export function aramaYazisi(ham: unknown): string | null {
  if (typeof ham !== 'string') return null
  const t = ham.replace(/[%_*,()\\"'`]/g, ' ').replace(/\s+/g, ' ').trim()
  return t.length < EN_AZ || t.length > EN_COK ? null : t
}

const sayiMi = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export interface FiyatListesi {
  readonly id: string
  readonly userType: string | null
}
export interface FiyatSatiri {
  readonly productId: string
  readonly priceListId: string
  readonly net: number | null
  readonly validFrom: string | null
  readonly validUntil: string | null
}

const zaman = (v: string | null): number | null => {
  if (v === null) return null
  const t = Date.parse(v)
  return Number.isNaN(t) ? null : t
}

/** Ürün için TRY net liste fiyatı: pencere bugünü kapsayan, net fiyatı pozitif adaylardan önce herkese açık liste, sonra en yeni `valid_from`. Yoksa `null`. */
export function listeFiyatiSec(satirlar: readonly FiyatSatiri[], listeler: readonly FiyatListesi[], simdi: Date): number | null {
  const t = simdi.getTime()
  const tur = new Map(listeler.map((l) => [l.id, l.userType] as const))
  const adaylar = satirlar.filter((s) => {
    if (!tur.has(s.priceListId) || s.net === null || !(s.net > 0)) return false
    const bas = zaman(s.validFrom)
    const bit = zaman(s.validUntil)
    return (bas === null || bas <= t) && (bit === null || bit >= t)
  })
  if (adaylar.length === 0) return null
  const sirala = (s: FiyatSatiri): [number, number] => [tur.get(s.priceListId) === 'individual' ? 0 : 1, -(zaman(s.validFrom) ?? 0)]
  const [ilk] = [...adaylar].sort((a, b) => {
    const x = sirala(a)
    const y = sirala(b)
    return x[0] - y[0] || x[1] - y[1]
  })
  return ilk === undefined ? null : ilk.net
}

export async function urunAra(supabase: SupabaseClient<Database>, kiraciId: string | null, ham: unknown, simdi: Date = new Date()): Promise<UrunAramaSonucu> {
  const q = aramaYazisi(ham)
  if (kiraciId === null || !UUID.test(kiraciId)) return { ok: false, kod: 'yetkisiz' }
  if (q === null) return { ok: true, urunler: [] }
  try {
    const { data, error } = await supabase
      .from('products')
      .select('id, name, sku, brand, tax_rate, stock_qty')
      .eq('tenant_id', kiraciId)
      .is('deleted_at', null)
      .neq('status', 'archived')
      .or(`name.ilike.%${q}%,sku.ilike.%${q}%,brand.ilike.%${q}%`)
      .order('name', { ascending: true })
      .limit(URUN_ARAMA_SINIRI)
    if (error) return { ok: false, kod: error.code === '42501' ? 'yetkisiz' : 'okunamadi' }
    const ham0 = (data ?? []).filter((s) => typeof s.id === 'string' && UUID.test(s.id) && typeof s.name === 'string')
    const fiyatlar = await fiyatlariOku(supabase, kiraciId, ham0.map((s) => s.id), simdi)
    if (fiyatlar === 'yetkisiz') return { ok: false, kod: 'yetkisiz' }
    if (fiyatlar === null) return { ok: false, kod: 'okunamadi' }
    const urunler: UrunOnerisi[] = ham0.map((s) => ({
      id: s.id,
      ad: s.name,
      kod: typeof s.sku === 'string' ? s.sku : '',
      marka: typeof s.brand === 'string' ? s.brand : '',
      fiyat: fiyatlar.get(s.id) ?? null,
      kdv: sayiMi(s.tax_rate) ? s.tax_rate : 20,
      stok: sayiMi(s.stock_qty) ? s.stock_qty : null,
    }))
    return { ok: true, urunler }
  } catch {
    return { ok: false, kod: 'okunamadi' }
  }
}

export type FiyatYenilemeOkuma = { readonly ok: true; readonly fiyatlar: Readonly<Record<string, number>> } | { readonly ok: false; readonly kod: 'yetkisiz' | 'okunamadi' }

/** Bir tekliften en çok bu kadar farklı ürün sorulur (taslak kalem sınırı; `taslak-yazma.ts` ile aynı sayı, üçüncü kopya değil: sınır aşılırsa RPC de reddeder). */
export const FIYAT_YENILEME_EN_COK = 50

/**
 * "Fiyatları listeden yenile" için okuma (STS-172): ürün kimlikleri → güncel TRY net liste fiyatı, `urunAra` ile AYNI seçim kuralıyla (`fiyatlariOku`). YALNIZ okur, yazma yoktur.
 * Girdi `unknown` gibi doğrulanır: dizi değilse, kimlik UUID değilse ya da sayı sınırı aşılırsa `okunamadi` (sorgu atılmaz). Fiyatı bulunamayan ürün sonuçta YOKTUR (çağıran mevcut fiyatı korur).
 * Silinmiş/arşivli ürün sorgudan çıkarılır (fiyatları okunmaz). Hata metni ya da SQL istemciye gitmez, yalnız kod.
 */
export async function urunFiyatlariniOku(supabase: SupabaseClient<Database>, kiraciId: string | null, ham: unknown, simdi: Date = new Date()): Promise<FiyatYenilemeOkuma> {
  if (kiraciId === null || !UUID.test(kiraciId)) return { ok: false, kod: 'yetkisiz' }
  if (!Array.isArray(ham) || ham.length > FIYAT_YENILEME_EN_COK) return { ok: false, kod: 'okunamadi' }
  const idler: string[] = []
  for (const x of ham as readonly unknown[]) {
    if (typeof x !== 'string' || !UUID.test(x)) return { ok: false, kod: 'okunamadi' }
    if (!idler.includes(x)) idler.push(x)
  }
  if (idler.length === 0) return { ok: true, fiyatlar: {} }
  try {
    const urun = await supabase.from('products').select('id').eq('tenant_id', kiraciId).is('deleted_at', null).neq('status', 'archived').in('id', idler)
    if (urun.error) return { ok: false, kod: urun.error.code === '42501' ? 'yetkisiz' : 'okunamadi' }
    const gecerli = (urun.data ?? []).map((s) => s.id).filter((id): id is string => typeof id === 'string' && UUID.test(id))
    const fiyatlar = await fiyatlariOku(supabase, kiraciId, gecerli, simdi)
    if (fiyatlar === 'yetkisiz') return { ok: false, kod: 'yetkisiz' }
    if (fiyatlar === null) return { ok: false, kod: 'okunamadi' }
    return { ok: true, fiyatlar: Object.fromEntries(fiyatlar) }
  } catch {
    return { ok: false, kod: 'okunamadi' }
  }
}

/** Ürün kimliği → TRY net liste fiyatı. Okuma düşerse `null` (arama "okunamadı" der; sahte 0 yazılmaz). */
async function fiyatlariOku(supabase: SupabaseClient<Database>, kiraciId: string, urunler: readonly string[], simdi: Date): Promise<Map<string, number> | 'yetkisiz' | null> {
  const sonuc = new Map<string, number>()
  if (urunler.length === 0) return sonuc
  const liste = await supabase.from('price_lists').select('id, user_type').eq('tenant_id', kiraciId).eq('is_active', true).or(`effective_to.is.null,effective_to.gte.${simdi.toISOString()}`).or(`effective_from.is.null,effective_from.lte.${simdi.toISOString()}`)
  if (liste.error) return liste.error.code === '42501' ? 'yetkisiz' : null
  const listeler: FiyatListesi[] = (liste.data ?? []).map((l) => ({ id: l.id, userType: l.user_type }))
  if (listeler.length === 0) return sonuc
  const yanit = await supabase
    .from('product_prices')
    .select('product_id, price_list_id, net_price, valid_from, valid_until')
    .eq('tenant_id', kiraciId)
    .eq('is_active', true)
    .eq('currency', 'TRY')
    .in('product_id', [...urunler])
    .in('price_list_id', listeler.map((l) => l.id))
  if (yanit.error) return yanit.error.code === '42501' ? 'yetkisiz' : null
  const satirlar: FiyatSatiri[] = (yanit.data ?? []).map((p) => ({ productId: p.product_id, priceListId: p.price_list_id, net: sayiMi(p.net_price) ? p.net_price : null, validFrom: p.valid_from, validUntil: p.valid_until }))
  for (const id of urunler) {
    const f = listeFiyatiSec(satirlar.filter((s) => s.productId === id), listeler, simdi)
    if (f !== null) sonuc.set(id, f)
  }
  return sonuc
}
