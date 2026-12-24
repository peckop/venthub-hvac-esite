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
  | 'OTURUM_YOK'
  | 'TUTAR_DEGISTI'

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
  OTURUM_YOK: 'odeme.hata.oturum_yok',
  TUTAR_DEGISTI: 'odeme.hata.tutar_degisti',
}

/** Sunucu hata gövdesinden YALNIZ bu kodlar okunur (iyzico-payment `validationFail` kodları); mesaj ve ayrıntı hiç okunmaz. */
export const IZINLI_SUNUCU_KODLARI = ['AMOUNT_MISMATCH', 'VALIDATION_STOCK', 'VALIDATION_EMPTY_CART', 'VALIDATION_UNAVAILABLE'] as const
export type SunucuKodu = (typeof IZINLI_SUNUCU_KODLARI)[number]

export type OdemeKapaliSonucu =
  | { tur: 'kapali'; neden: 'anahtar-kapali' }
  | { tur: 'kapali'; neden: 'satici-bilgisi-eksik'; eksikAlanlar: string[] }

export interface OdemeAdaptorHatasi {
  tur: 'hata'
  kod: OdemeAdaptorHataKodu
  sozlukAnahtari: string
  /** PRICE_MISMATCH ve STOCK_ISSUE için etkilenen ürünler. */
  urunIdleri?: string[]
  /** true: istek sunucuya ulaşmış olabilir, sonuç BELİRSİZ (ödeme kaydı oluşmuş olabilir; körlemesine yeniden gönderilmez). */
  belirsiz?: true
  /** Sunucunun döndürdüğü HTTP durumu (varsa). */
  httpDurum?: number
  /** Yalnız IZINLI_SUNUCU_KODLARI listesinden bir kod. */
  sunucuKodu?: SunucuKodu
  /** TUTAR_DEGISTI: sunucunun güncel genel toplamı (kullanıcıya yeniden onaylatılır). */
  yeniToplam?: number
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
export type OdemeGonderGirdisi = Omit<OdemeIstegiGirdisi, 'kip' | 'tutar' | 'kalemler'> & {
  kalemler: SepetKalemi[]
  /**
   * Kullanıcının ekranda GÖRÜP onayladığı genel toplam (yalnız karşılaştırma için; tahsil edilen tutar DEĞİL). Sunucu toplamı
   * bundan 0,01'den fazla saparsa TUTAR_DEGISTI döner ve ödeme başlatılmaz.
   */
  gorulenToplam: number
}

/**
 * ÇİFT GÖNDERİM KİLİDİ ÇAĞIRANIN SÖZLEŞMESİDİR: adaptör tekilleştirme ya da idempotency anahtarı taşımaz; art arda iki `odemeGonder`
 * çağrısı iki ayrı ödeme isteği üretir. Çağıran düğmeyi/akışı kilitler; `belirsiz: true` hatadan sonra körlemesine yeniden denemez.
 */
export interface OdemeBaslatildi {
  tur: 'tamam'
  orderId: string
  /** Yalnız https ve kullanıcı bilgisiz adres. İzinli host listesi Edge ve CSP işidir; burada host denetlenmez. */
  paymentPageUrl: string | null
  /** SAĞLAYICININ ham HTML'i: temizlenmez; yalnız ödeme sağlayıcı yüzeyine (yalıtılmış çerçeve) verilir, sayfa DOM'una basılmaz. */
  checkoutFormContent: string | null
  token: string | null
  /** Sunucunun doğruladığı ve ödemeye gönderilen genel toplam (TL). */
  amount: number
}

export type OdemeGonderSonucu =
  | OdemeKapaliSonucu
  | OdemeAdaptorHatasi
  | Extract<OdemeIstegiSonucu, { tur: 'hata' }>
  | OdemeBaslatildi

function hata(kod: OdemeAdaptorHataKodu, ekler: Omit<OdemeAdaptorHatasi, 'tur' | 'kod' | 'sozlukAnahtari'> = {}): OdemeAdaptorHatasi {
  return { tur: 'hata', kod, sozlukAnahtari: ODEME_ADAPTOR_HATA_ANAHTARLARI[kod], ...ekler }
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

type CagriHatasi =
  | { tur: 'ag' }
  | { tur: 'oturum' }
  | { tur: 'reddedildi'; durum?: number; sunucuKodu?: SunucuKodu }
type Cagri = { tur: 'tamam'; data: unknown } | CagriHatasi

/**
 * `invoke` dönen `error` değerini sınıflar. supabase-js ağ hatasında FIRLATMAZ, `{ data: null, error }` döner:
 * `FunctionsFetchError` = ağ/belirsiz; `FunctionsHttpError` = sunucu non-2xx (durum `error.context.status`); 401 = oturum yok.
 * Yalnız `name`, `context.status` ve izin listesindeki `code` okunur; `message` ve `details` HİÇ okunmaz (kişisel veri sızmasın).
 */
function cagriHatasiniSinifla(error: unknown): CagriHatasi {
  if (!kayitMi(error)) return { tur: 'reddedildi' }
  if (error.name === 'FunctionsFetchError') return { tur: 'ag' }
  if (error.name !== 'FunctionsHttpError') return { tur: 'reddedildi' }
  const durum = kayitMi(error.context) && sonluSayiMi(error.context.status) ? error.context.status : undefined
  if (durum === 401) return { tur: 'oturum' }
  const sunucuKodu = IZINLI_SUNUCU_KODLARI.find((kod) => kod === error.code)
  return {
    tur: 'reddedildi',
    ...(durum === undefined ? {} : { durum }),
    ...(sunucuKodu === undefined ? {} : { sunucuKodu }),
  }
}

/** `invoke` çağrısı: fırlatma = ağ; dönen `error` sınıflanır (bkz. cagriHatasiniSinifla). */
async function cagir(supabase: OdemeIstemcisi, ad: string, body: Record<string, unknown>): Promise<Cagri> {
  try {
    const { data, error } = await supabase.functions.invoke(ad, { body })
    if (error !== null && error !== undefined) return cagriHatasiniSinifla(error)
    return { tur: 'tamam', data }
  } catch {
    return { tur: 'ag' }
  }
}

/** Çağrı hatasını sonuca çevirir. `belirsiz`: istek sunucuya ulaşmış olabilecek yazan çağrıda (ödeme) ağ hatası sonucu belirsizdir. */
function cagriHatasiSonucu(cagri: CagriHatasi, redKodu: OdemeAdaptorHataKodu, belirsiz: boolean): OdemeAdaptorHatasi {
  if (cagri.tur === 'ag') return hata('ODEME_AG_HATASI', belirsiz ? { belirsiz: true } : {})
  if (cagri.tur === 'oturum') return hata('OTURUM_YOK', { httpDurum: 401 })
  return hata(redKodu, {
    ...(cagri.durum === undefined ? {} : { httpDurum: cagri.durum }),
    ...(cagri.sunucuKodu === undefined ? {} : { sunucuKodu: cagri.sunucuKodu }),
  })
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
  if (cagri.tur !== 'tamam') return cagriHatasiSonucu(cagri, 'SEPET_DOGRULAMA_BASARISIZ', false)

  const { data } = cagri
  if (!kayitMi(data) || !Array.isArray(data.items)) return hata('ORDER_VALIDATE_EMPTY_RESPONSE')

  const sunucuKalemleri = kalemleriCoz(data.items)
  const uyusmazliklar = uyusmazliklariCoz(data.mismatches)
  const stokSorunlari = data.stock_issues === undefined ? [] : stokSorunlariniCoz(data.stock_issues)
  const toplamlar = data.totals
  if (sunucuKalemleri === null || uyusmazliklar === null || stokSorunlari === null || !kayitMi(toplamlar) || !sonluSayiMi(toplamlar.subtotal)) {
    return hata('ORDER_VALIDATE_INVALID_RESPONSE')
  }
  // `ok` yalnız iki liste de boşken anlamlıdır: ok !== true iken açıklayan bir sorun listesi yoksa cevap tutarsızdır.
  if (data.ok !== true && uyusmazliklar.length === 0 && stokSorunlari.length === 0) return hata('ORDER_VALIDATE_INVALID_RESPONSE')
  if (sunucuKalemleri.length === 0) return hata('CART_EMPTY')

  // Sunucu stok yetmeyince kalem adedini `available`a DÜŞÜRÜR (order-validate); stok sorunlu ürünün adedi bu yüzden eşitlikten
  // hariçtir ve STOCK_ISSUE olarak raporlanır (CART_SERVER_MISMATCH'e dönüşmez).
  const stoklu = new Set(stokSorunlari.map((s) => s.urunId))
  const istemciKalemleri = new Map(kalemler.map((k) => [k.urunId, k]))
  const kimlikliMi =
    sunucuKalemleri.length === kalemler.length &&
    sunucuKalemleri.every((s) => {
      const istemci = istemciKalemleri.get(s.urunId)
      return istemci !== undefined && (stoklu.has(s.urunId) || istemci.adet === s.adet)
    })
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
    // Yalnız sonlu ve POZİTİF sayı geçer (dize, null, 0, negatif = alan yok sayılır; tahsilat tutarı olamaz).
    genelToplam: sonluSayiMi(genel) && genel > 0 ? genel : null,
    uyusmazliklar,
    stokSorunlari,
  }
}

/** Yok, null ve BOŞ dize null sayılır (boş dize "alan var" demek değildir); dize olmayan değer geçersizdir (undefined). */
function dizgeyiCoz(deger: unknown): string | null | undefined {
  if (deger === undefined || deger === null || deger === '') return null
  return typeof deger === 'string' ? deger : undefined
}

/** Yalnız https ve kullanıcı bilgisiz (username/password boş) adres geçer; host denetimi Edge ve CSP işidir, burada yapılmaz. */
function guvenliHttpsAdresi(adres: string): boolean {
  let ayrilmis: URL
  try {
    ayrilmis = new URL(adres)
  } catch {
    return false
  }
  return ayrilmis.protocol === 'https:' && ayrilmis.username === '' && ayrilmis.password === ''
}

/** `iyzico-payment` başarı cevabı: `{ data: { status: 'success', orderId, paymentPageUrl?, checkoutFormContent?, token? } }`. */
function odemeYanitiniCoz(ham: unknown, amount: number): OdemeBaslatildi | null {
  if (!kayitMi(ham) || !kayitMi(ham.data)) return null
  const { status, orderId } = ham.data
  if (status !== 'success' || typeof orderId !== 'string' || orderId === '') return null
  const paymentPageUrl = dizgeyiCoz(ham.data.paymentPageUrl)
  const checkoutFormContent = dizgeyiCoz(ham.data.checkoutFormContent)
  const token = dizgeyiCoz(ham.data.token)
  if (paymentPageUrl === undefined || checkoutFormContent === undefined || token === undefined) return null
  if (paymentPageUrl !== null && !guvenliHttpsAdresi(paymentPageUrl)) return null
  if (paymentPageUrl === null && checkoutFormContent === null && token === null) return null
  return { tur: 'tamam', orderId, paymentPageUrl, checkoutFormContent, token, amount }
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

  if (sepet.uyusmazliklar.length > 0) return hata('PRICE_MISMATCH', { urunIdleri: sepet.uyusmazliklar.map((u) => u.urunId) })
  if (sepet.stokSorunlari.length > 0) return hata('STOCK_ISSUE', { urunIdleri: sepet.stokSorunlari.map((s) => s.urunId) })
  if (sepet.genelToplam === null) return hata('SERVER_GRAND_TOTAL_MISSING')

  // Kullanıcının onayladığı toplam ile sunucunun güncel toplamı ayrışmışsa tahsilat başlamaz; yeni toplam yeniden onaya taşınır.
  // `!(<=)` biçimi NaN ve sonsuz girdiyi de uyuşmazlık sayar.
  const genelToplam = sepet.genelToplam
  if (!(Math.abs(girdi.gorulenToplam - genelToplam) <= 0.01)) return hata('TUTAR_DEGISTI', { yeniToplam: genelToplam })

  const istek = odemeIstegiKur({ ...girdi, kip, tutar: genelToplam, kalemler: sepet.kalemler })
  if (istek.tur !== 'hazir') return istek

  const cagri = await cagir(supabase, 'iyzico-payment', istek.govde)
  if (cagri.tur !== 'tamam') return cagriHatasiSonucu(cagri, 'ODEME_ISTEGI_BASARISIZ', true)

  return odemeYanitiniCoz(cagri.data, genelToplam) ?? hata('PAYMENT_RESPONSE_INVALID', { belirsiz: true })
}
