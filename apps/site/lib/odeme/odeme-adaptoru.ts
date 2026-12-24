/**
 * Ödeme adaptörü, İSTEMCİ ayağı (STS-77): `order-validate` ile sepeti sunucuya doğrulatır, `iyzico-payment` ile ödeme başlatır.
 * Eski karşılıkları: src/lib/order.ts (validateServerCart) ve src/views/checkout. İstek gövdesini `odemeIstegiKur` kurar
 * (odeme-istegi.ts); bu dosya yalnız ağ sınırıdır: çağır, cevabı tipli çöz, hatayı makine koduna çevir.
 *
 * SATIŞ KİPİ (docs/standards/satis-kipi-gecis-standard.md §3, FAIL-CLOSED): kapı her iki işlevin İLK satırıdır; yalnız
 * `kip.acik === true` ağa çıkar. Dize "true", sayı 1, null ve eksik alan KAPALI sayılır; kapalıyken `invoke` hiç çağrılmaz.
 *
 * TUTAR OTORİTESİ (docs/standards/checkout-payment-standard.md): istemci tutar HESAPLAMAZ. Kalem fiyatları ve ödenecek genel
 * toplam `order-validate` cevabından gelir. Kargolu genel toplam alanı bugünkü Edge cevabında YOKTUR (tek toplam `totals.subtotal`,
 * kargosuz); alan adı `GENEL_TOPLAM_ALANI` sabitindedir ve ayrı Edge işinde kesinleşir. Cevapta yoksa `genelToplam` null olur ve
 * `odemeGonder` açık hata verir (alt toplam ya da kendi hesabımız asla yerine konmaz).
 *
 * KİMLİK: `functions.invoke` oturumun kullanıcı JWT'sini kendisi ekler (anon anahtar order-validate'te 401 verir).
 *
 * HATALAR: sonuç birleşimi döner (fırlatılmaz); hata mesajı ve ayrıntısı sonuca ASLA girmez. Kullanıcı metni yok: makine kodu ve
 * sözlük ANAHTARI (anahtarların metni Dalga 3 / I18N işidir). Bu modül kök src'yi ve modül düzeyinde istemciyi içe almaz (DI).
 */
import {
  ODEME_HATA_ANAHTARLARI,
  odemeIstegiKur,
  type OdemeIstegiGirdisi,
  type OdemeIstegiSonucu,
  type OdemeKalemi,
  type OdemeKarari,
} from './odeme-istegi'

/** Adaptörün `supabase` istemcisinden kullandığı tek yüz: gerçek `SupabaseClient` bu yüze yapısal olarak uyar, test sahtesi de. */
export interface OdemeIstemcisi {
  functions: {
    invoke(ad: string, secenek: { body: Record<string, unknown> }): Promise<{ data: unknown; error: unknown }>
  }
}

/** `totals` içinde okunan, kargolu genel toplamı taşıması BEKLENEN alan (bugün Edge'de yok; ayrı Edge PR'ında kesinleşir). */
const GENEL_TOPLAM_ALANI = 'grand_total'

export type OdemeAdaptorHataKodu =
  | 'ORDER_VALIDATE_EMPTY_RESPONSE'
  | 'ORDER_VALIDATE_INVALID_RESPONSE'
  | 'SEPET_DOGRULAMA_BASARISIZ'
  | 'CART_EMPTY'
  | 'CART_SERVER_MISMATCH'
  | 'PRICE_MISMATCH'
  | 'STOCK_ISSUE'
  | 'SERVER_GRAND_TOTAL_MISSING'
  | 'ODEME_ISTEGI_BASARISIZ'
  | 'PAYMENT_RESPONSE_INVALID'
  | 'ODEME_AG_HATASI'

/** Adaptör hata kodu → sözlük ANAHTARI. Metin burada yazılmaz. `CART_EMPTY` odeme-istegi.ts anahtarını paylaşır. */
export const ODEME_ADAPTOR_HATA_ANAHTARLARI: Record<OdemeAdaptorHataKodu, string> = {
  ORDER_VALIDATE_EMPTY_RESPONSE: 'odeme.hata.sunucu_yaniti_bos',
  ORDER_VALIDATE_INVALID_RESPONSE: 'odeme.hata.sunucu_yaniti_gecersiz',
  SEPET_DOGRULAMA_BASARISIZ: 'odeme.hata.sepet_dogrulama_basarisiz',
  CART_EMPTY: ODEME_HATA_ANAHTARLARI.CART_EMPTY,
  CART_SERVER_MISMATCH: 'odeme.hata.sepet_uyusmuyor',
  PRICE_MISMATCH: 'odeme.hata.fiyat_degisti',
  STOCK_ISSUE: 'odeme.hata.stok_yetersiz',
  SERVER_GRAND_TOTAL_MISSING: 'odeme.hata.sunucu_toplami_yok',
  ODEME_ISTEGI_BASARISIZ: 'odeme.hata.istek_basarisiz',
  PAYMENT_RESPONSE_INVALID: 'odeme.hata.odeme_yaniti_gecersiz',
  ODEME_AG_HATASI: 'odeme.hata.ag',
}

export type OdemeKapaliSonucu =
  | { tur: 'kapali'; neden: 'anahtar-kapali' }
  | { tur: 'kapali'; neden: 'satici-bilgisi-eksik'; eksikAlanlar: string[] }

export interface OdemeAdaptorHatasi {
  tur: 'hata'
  kod: OdemeAdaptorHataKodu
  sozlukAnahtari: string
  /** PRICE_MISMATCH ve STOCK_ISSUE için etkilenen ürünler. */
  urunIdleri?: string[]
}

/** Doğrulamaya girecek istemci sepeti: fiyat YOK (fiyat yalnız sunucudan gelir). */
export type SepetKalemi = Omit<OdemeKalemi, 'birimFiyat'>

export interface FiyatUyusmazligi {
  urunId: string
  /** Sunucunun hesapladığı birim fiyat. */
  beklenenFiyat: number
}

export interface StokSorunu {
  urunId: string
  istenen: number
  mevcut: number
}

export interface DogrulanmisSepet {
  tur: 'tamam'
  /** Fiyatı sunucudan gelen kalemler (ad ve görsel istemci sepetinden, kimlik eşleşmesiyle). */
  kalemler: OdemeKalemi[]
  /** `totals.subtotal`: kargosuz ürün toplamı. */
  altToplam: number
  /** Kargolu ödenecek toplam; cevapta yoksa null (bkz. GENEL_TOPLAM_ALANI). */
  genelToplam: number | null
  uyusmazliklar: FiyatUyusmazligi[]
  stokSorunlari: StokSorunu[]
}

export type SepetDogrulamaSonucu = OdemeKapaliSonucu | OdemeAdaptorHatasi | DogrulanmisSepet

/** `odemeGonder` girdisi: `odemeIstegiKur` girdisinden kip, tutar ve fiyatlı kalemler çıkar; fiyatsız sepet girer. */
export type OdemeGonderGirdisi = Omit<OdemeIstegiGirdisi, 'kip' | 'tutar' | 'kalemler'> & { kalemler: SepetKalemi[] }

export interface OdemeBaslatildi {
  tur: 'tamam'
  orderId: string
  paymentPageUrl: string | null
  checkoutFormContent: string | null
  token: string | null
}

export type OdemeGonderSonucu =
  | OdemeKapaliSonucu
  | OdemeAdaptorHatasi
  | Extract<OdemeIstegiSonucu, { tur: 'hata' }>
  | OdemeBaslatildi

function hata(kod: OdemeAdaptorHataKodu, urunIdleri?: string[]): OdemeAdaptorHatasi {
  const temel: OdemeAdaptorHatasi = { tur: 'hata', kod, sozlukAnahtari: ODEME_ADAPTOR_HATA_ANAHTARLARI[kod] }
  return urunIdleri === undefined ? temel : { ...temel, urunIdleri }
}

/** Kip kapalıysa kapalı sonuç, açıksa null. YALNIZ boolean `true` açar; bozuk/eksik girdi KAPALI (fail-closed). */
function kapaliSonuc(kip: OdemeKarari | null | undefined): OdemeKapaliSonucu | null {
  if (kip?.acik === true) return null
  if (kip?.acik === false && kip.neden === 'satici-bilgisi-eksik' && Array.isArray(kip.eksikAlanlar)) {
    return { tur: 'kapali', neden: 'satici-bilgisi-eksik', eksikAlanlar: [...kip.eksikAlanlar] }
  }
  return { tur: 'kapali', neden: 'anahtar-kapali' }
}

function kayitMi(deger: unknown): deger is Record<string, unknown> {
  return typeof deger === 'object' && deger !== null && !Array.isArray(deger)
}

function sonluSayiMi(deger: unknown): deger is number {
  return typeof deger === 'number' && Number.isFinite(deger)
}

type Cagri = { tur: 'tamam'; data: unknown } | { tur: 'ag' } | { tur: 'reddedildi' }

/** `invoke` çağrısı: fırlatma = ağ; dönen `error` = reddedildi. Hata nesnesi içeriği HİÇ okunmaz (kişisel veri sızmasın). */
async function cagir(supabase: OdemeIstemcisi, ad: string, body: Record<string, unknown>): Promise<Cagri> {
  try {
    const { data, error } = await supabase.functions.invoke(ad, { body })
    if (error !== null && error !== undefined) return { tur: 'reddedildi' }
    return { tur: 'tamam', data }
  } catch {
    return { tur: 'ag' }
  }
}

interface HamKalem {
  urunId: string
  adet: number
  birimFiyat: number
}

function kalemleriCoz(ham: unknown[]): HamKalem[] | null {
  const kalemler: HamKalem[] = []
  for (const oge of ham) {
    if (!kayitMi(oge)) return null
    const { product_id: urunId, quantity: adet, unit_price: birimFiyat } = oge
    if (typeof urunId !== 'string' || urunId === '' || !sonluSayiMi(adet) || !sonluSayiMi(birimFiyat)) return null
    kalemler.push({ urunId, adet, birimFiyat })
  }
  return kalemler
}

function uyusmazliklariCoz(ham: unknown): FiyatUyusmazligi[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: FiyatUyusmazligi[] = []
  for (const oge of ham) {
    if (!kayitMi(oge) || typeof oge.product_id !== 'string' || !sonluSayiMi(oge.expected)) return null
    sonuc.push({ urunId: oge.product_id, beklenenFiyat: oge.expected })
  }
  return sonuc
}

function stokSorunlariniCoz(ham: unknown): StokSorunu[] | null {
  if (!Array.isArray(ham)) return null
  const sonuc: StokSorunu[] = []
  for (const oge of ham) {
    if (!kayitMi(oge) || typeof oge.product_id !== 'string' || !sonluSayiMi(oge.requested) || !sonluSayiMi(oge.available)) return null
    sonuc.push({ urunId: oge.product_id, istenen: oge.requested, mevcut: oge.available })
  }
  return sonuc
}

/**
 * Sepeti sunucuya doğrulatır (`order-validate`). Sunucu sepeti kendi veritabanından okur; istemci sepeti yalnız ad/görsel
 * eşlemesi ve tutarlılık denetimi içindir: kimlik ve adet kümeleri uyuşmuyorsa CART_SERVER_MISMATCH (müşterinin gördüğü sepetle
 * ödenecek sepet ayrışamaz). `stock_issues` yoksa (eski cevap) boş sayılır; `mismatches` zorunludur.
 */
export async function sunucuSepetiDogrula(
  supabase: OdemeIstemcisi,
  kip: OdemeKarari,
  kalemler: SepetKalemi[],
): Promise<SepetDogrulamaSonucu> {
  const kapali = kapaliSonuc(kip)
  if (kapali) return kapali

  const cagri = await cagir(supabase, 'order-validate', {})
  if (cagri.tur === 'ag') return hata('ODEME_AG_HATASI')
  if (cagri.tur === 'reddedildi') return hata('SEPET_DOGRULAMA_BASARISIZ')

  const { data } = cagri
  if (!kayitMi(data) || !Array.isArray(data.items)) return hata('ORDER_VALIDATE_EMPTY_RESPONSE')

  const sunucuKalemleri = kalemleriCoz(data.items)
  const uyusmazliklar = uyusmazliklariCoz(data.mismatches)
  const stokSorunlari = data.stock_issues === undefined ? [] : stokSorunlariniCoz(data.stock_issues)
  const toplamlar = data.totals
  if (sunucuKalemleri === null || uyusmazliklar === null || stokSorunlari === null || !kayitMi(toplamlar) || !sonluSayiMi(toplamlar.subtotal)) {
    return hata('ORDER_VALIDATE_INVALID_RESPONSE')
  }
  if (sunucuKalemleri.length === 0) return hata('CART_EMPTY')

  const istemciKalemleri = new Map(kalemler.map((k) => [k.urunId, k]))
  const kimlikliMi =
    sunucuKalemleri.length === kalemler.length &&
    sunucuKalemleri.every((s) => istemciKalemleri.get(s.urunId)?.adet === s.adet)
  if (!kimlikliMi) return hata('CART_SERVER_MISMATCH')

  const fiyatli: OdemeKalemi[] = []
  for (const sunucu of sunucuKalemleri) {
    const istemci = istemciKalemleri.get(sunucu.urunId)
    if (istemci === undefined) return hata('CART_SERVER_MISMATCH')
    fiyatli.push({ urunId: sunucu.urunId, ad: istemci.ad, adet: sunucu.adet, birimFiyat: sunucu.birimFiyat, gorselUrl: istemci.gorselUrl ?? null })
  }

  const genel = toplamlar[GENEL_TOPLAM_ALANI]
  return {
    tur: 'tamam',
    kalemler: fiyatli,
    altToplam: toplamlar.subtotal,
    genelToplam: sonluSayiMi(genel) ? genel : null,
    uyusmazliklar,
    stokSorunlari,
  }
}

function dizgeyiCoz(deger: unknown): string | null | undefined {
  if (deger === undefined || deger === null) return null
  return typeof deger === 'string' ? deger : undefined
}

/** `iyzico-payment` başarı cevabı: `{ data: { status: 'success', orderId, paymentPageUrl?, checkoutFormContent?, token? } }`. */
function odemeYanitiniCoz(ham: unknown): OdemeBaslatildi | null {
  if (!kayitMi(ham) || !kayitMi(ham.data)) return null
  const { status, orderId } = ham.data
  if (status !== 'success' || typeof orderId !== 'string' || orderId === '') return null
  const paymentPageUrl = dizgeyiCoz(ham.data.paymentPageUrl)
  const checkoutFormContent = dizgeyiCoz(ham.data.checkoutFormContent)
  const token = dizgeyiCoz(ham.data.token)
  if (paymentPageUrl === undefined || checkoutFormContent === undefined || token === undefined) return null
  // Yönlendirme adresi yalnız https olabilir (açık yönlendirme ve şemasız adres reddedilir).
  if (paymentPageUrl !== null && !/^https:\/\//.test(paymentPageUrl)) return null
  if (paymentPageUrl === null && checkoutFormContent === null && token === null) return null
  return { tur: 'tamam', orderId, paymentPageUrl, checkoutFormContent, token }
}

/**
 * Ödemeyi başlatır: kapı, sepet doğrulaması (order-validate), sonra istek kurma ve `iyzico-payment`. Fiyat uyuşmazlığı ya da stok
 * sorunu varsa istek KURULMAZ; sunucu genel toplamı yoksa açık hata verir. Tahsilatı başlatma kararı yalnız sunucu cevabına dayanır.
 */
export async function odemeGonder(
  supabase: OdemeIstemcisi,
  kip: OdemeKarari,
  girdi: OdemeGonderGirdisi,
): Promise<OdemeGonderSonucu> {
  const kapali = kapaliSonuc(kip)
  if (kapali) return kapali

  const sepet = await sunucuSepetiDogrula(supabase, kip, girdi.kalemler)
  if (sepet.tur !== 'tamam') return sepet

  if (sepet.uyusmazliklar.length > 0) return hata('PRICE_MISMATCH', sepet.uyusmazliklar.map((u) => u.urunId))
  if (sepet.stokSorunlari.length > 0) return hata('STOCK_ISSUE', sepet.stokSorunlari.map((s) => s.urunId))
  if (sepet.genelToplam === null) return hata('SERVER_GRAND_TOTAL_MISSING')

  const istek = odemeIstegiKur({ ...girdi, kip, tutar: sepet.genelToplam, kalemler: sepet.kalemler })
  if (istek.tur !== 'hazir') return istek

  const cagri = await cagir(supabase, 'iyzico-payment', istek.govde)
  if (cagri.tur === 'ag') return hata('ODEME_AG_HATASI')
  if (cagri.tur === 'reddedildi') return hata('ODEME_ISTEGI_BASARISIZ')

  return odemeYanitiniCoz(cagri.data) ?? hata('PAYMENT_RESPONSE_INVALID')
}
