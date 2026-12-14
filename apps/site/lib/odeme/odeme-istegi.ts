/**
 * Ödeme isteği kurucusu, İSTEMCİ ayağı (STS-7 PR-1; eski karşılığı src/views/checkout/buildPaymentRequest.ts).
 *
 * NE YAPAR: sepet kalemleri, müşteri, adresler ve onaylardan `iyzico-payment` uç gövdesini kurar. SAF fonksiyondur:
 * ağ yok, DB yok, saat dışarıdan verilebilir; satış kipi de PARAMETRE olarak girer (okuyan taraf RSC/yükleyicidir).
 *
 * SÖZLEŞME: gövde anahtarları ortak şemaya (src/lib/sozlesme/edgeSozlesmeleri.ts) bağlıdır. Bu dosya kök src'yi import ETMEZ
 * (Next kök dışı içe alma riski); bağ testtedir (odeme-istegi.sozlesme.test.ts, INV-SOZLESME-ODEME-3). Tel biçimindeki
 * anahtar adları (`cartItems`, `product_id`...) Edge ile aynıdır ve ÇEVRİLMEZ; Türkçe adlar yalnız girdi tarafındadır.
 *
 * TUTAR OTORİTESİ (docs/standards/checkout-payment-standard.md, W4b): istemci tahsil edilecek tutarı HESAPLAMAZ. `tutar`
 * çağıranın sunucudan doğrulattığı toplamdır (`order-validate`); `iyzico-payment` sepeti yeniden fiyatlar ve sapmada
 * AMOUNT_MISMATCH döner. Buradaki korumalar yalnız sunucuya hatalı istek gitmesini önler: fiyatı olmayan kalem ödemeye
 * HİÇ girmez (sessizce atlanmaz), tutar kalem toplamının altına inemez (eksik tahsilat), sepet/adet/tutar geçersizse
 * istek kurulmaz. Kalem fiyatı ham ürün fiyatından DEĞİL, yalnız doğrulanmış `birimFiyat`tan gelir.
 *
 * SATIŞ KİPİ (docs/standards/satis-kipi-gecis-standard.md §3, FAIL-CLOSED): yalnız `kip.acik === true` istek üretir. Dize
 * "true", sayı 1, eksik alan, null ve tanımsız KAPALI sayılır. Kapı en başta durur: kip kapalıyken sepet hatası bile görünmez.
 *
 * KULLANICI METNİ: bu modül i18n'e erişmez; hatalar makine kodu ve sözlük ANAHTARI taşır (metin Dalga 3 / I18N).
 */

/** `iyzico-callback` sonuç durumları (JSON `status` ve yönlendirmede `?status=`). `needs_review` iptal sebebi SAYILMAZ. */
export const ODEME_SONUC_DURUMLARI = ['success', 'needs_review', 'failure', 'pending'] as const
export type OdemeSonucDurumu = (typeof ODEME_SONUC_DURUMLARI)[number]

/** Ödeme adımı kararı (okuyan taraf: kip + satıcı bilgisi). Kök `odemeKarari` çıktısıyla aynı biçim; burada yalnız tip. */
export type OdemeKarari =
  | { acik: true }
  | { acik: false; neden: 'anahtar-kapali' }
  | { acik: false; neden: 'satici-bilgisi-eksik'; eksikAlanlar: string[] }

export type OdemeKapaliNedeni = 'anahtar-kapali' | 'satici-bilgisi-eksik'

export type OdemeHataKodu =
  | 'CART_ITEM_PRICE_MISSING'
  | 'PAYMENT_AMOUNT_MISMATCH'
  | 'CART_EMPTY'
  | 'AMOUNT_INVALID'
  | 'ITEM_QUANTITY_INVALID'
  | 'LEGAL_CONSENT_MISSING'

/** Hata kodu → kullanıcıya gösterilecek metnin SÖZLÜK ANAHTARI. Metin burada yazılmaz (Dalga 3 / I18N ekler). */
export const ODEME_HATA_ANAHTARLARI: Record<OdemeHataKodu, string> = {
  CART_ITEM_PRICE_MISSING: 'odeme.hata.kalem_fiyati_yok',
  PAYMENT_AMOUNT_MISMATCH: 'odeme.hata.tutar_uyusmuyor',
  CART_EMPTY: 'odeme.hata.sepet_bos',
  AMOUNT_INVALID: 'odeme.hata.tutar_gecersiz',
  ITEM_QUANTITY_INVALID: 'odeme.hata.adet_gecersiz',
  LEGAL_CONSENT_MISSING: 'odeme.hata.yasal_onay_eksik',
}

/**
 * Ödemeden önce ZORUNLU yasal onaylar, sabit sırayla (OPS-715, Recep onayı 14 Aralık: eksikse istek kurulmaz).
 * Pazarlama izni zorunlu değildir ve listede yoktur.
 */
export const ZORUNLU_YASAL_ONAYLAR = ['kvkk', 'mesafeliSatis', 'onBilgilendirme', 'siparisOnayi'] as const
export type ZorunluYasalOnay = (typeof ZORUNLU_YASAL_ONAYLAR)[number]

export type FaturaTuru = 'individual' | 'corporate'

/** Veritabanına JSON olarak AYNEN yazılan fatura bilgisi: anahtar adları eski sözleşmeyle aynıdır, çevrilmez. */
export type FaturaBilgisi = Partial<{ tckn: string; companyName: string; vkn: string; taxOffice: string; eInvoice: boolean }>

export interface OdemeKalemi {
  urunId: string
  ad: string
  adet: number
  /** Sunucunun doğruladığı birim fiyat. Yoksa kalem fiyatlanamaz: ödeme kurulmaz. */
  birimFiyat?: number | null
  /** Çözülmüş TAM adres (http/https). Depolama yolu çözümü çağıranındır; başka biçim null gider. */
  gorselUrl?: string | null
}

export interface OdemeMusterisi {
  tamAd?: string
  ad?: string
  soyad?: string
  eposta: string
  telefon: string
}

export interface OdemeAdresi {
  tamAdres?: string
  sehir: string
  ilce: string
  postaKodu?: string | null
}

export interface YasalOnaylar {
  kvkk: boolean
  mesafeliSatis: boolean
  onBilgilendirme: boolean
  siparisOnayi: boolean
  pazarlama?: boolean
}

export interface OdemeIstegiGirdisi {
  /** Satış kipi kararı; okuma çağıranın işidir (bu modülde DB okuması yoktur). */
  kip: OdemeKarari
  /** Sunucuca doğrulanmış toplam (TL). İstemci hesabı DEĞİL. */
  tutar: number
  kalemler: OdemeKalemi[]
  musteri: OdemeMusterisi
  teslimatAdresi: OdemeAdresi | null
  faturaAdresi: OdemeAdresi | null
  faturaAdresiTeslimatlaAyni: boolean
  kullaniciId?: string | null
  faturaTuru: FaturaTuru
  faturaBilgisi: FaturaBilgisi
  yasalOnaylar: YasalOnaylar
  teslimatYontemi?: string | null
  kuponKodu?: string | null
  /** Onay damgası saati; verilmezse şimdi. Testte sabitlemek için. */
  simdi?: Date
}

// Tel biçimi tipleri `type` takma adıdır (interface değil): `functions.invoke` gövdesi `Record<string, any>` ister ve yalnız
// takma adlı nesne tipleri örtük dizin imzası taşır.
export type OdemeKalemGovdesi = {
  product_id: string
  quantity: number
  price: number
  product_name: string
  product_image_url: string | null
}

export type OdemeAdresGovdesi = {
  fullAddress: string
  city: string
  district: string
  postalCode: string
  address_type: 'shipping' | 'billing'
}

type OnayGovdesi = {
  accepted: boolean
  ts: string | null
}

/** `iyzico-payment` istek gövdesi. Anahtarlar ODEME_ISTEGI_ALANLARI ile birebir aynı olmak zorundadır (testle bağlı). */
export type OdemeIstegiGovdesi = {
  amount: number
  cartItems: OdemeKalemGovdesi[]
  customerInfo: { name: string; email: string; phone: string }
  shippingAddress: OdemeAdresGovdesi
  billingAddress: OdemeAdresGovdesi
  user_id: string | null
  invoiceType: FaturaTuru
  invoiceInfo: FaturaBilgisi & { type: FaturaTuru }
  legalConsents: {
    kvkk: OnayGovdesi
    distanceSales: OnayGovdesi
    preInfo: OnayGovdesi
    orderConfirm: OnayGovdesi
    marketing: OnayGovdesi
  }
  shippingMethod: string
  couponCode: string | null
}

export type OdemeIstegiSonucu =
  | { tur: 'hazir'; govde: OdemeIstegiGovdesi }
  | { tur: 'kapali'; neden: 'anahtar-kapali' }
  | { tur: 'kapali'; neden: 'satici-bilgisi-eksik'; eksikAlanlar: string[] }
  | { tur: 'hata'; kod: Exclude<OdemeHataKodu, 'LEGAL_CONSENT_MISSING'>; sozlukAnahtari: string; urunIdleri?: string[] }
  | { tur: 'hata'; kod: 'LEGAL_CONSENT_MISSING'; sozlukAnahtari: string; eksikOnaylar: ZorunluYasalOnay[] }

/** Kuruş toleransı: kargo/ek ücret tutarı BÜYÜTEBİLİR, küçültme yönü tehlikelidir (eski davranış, 1 kuruş pay). */
const TUTAR_TOLERANSI = 0.01

/** Ödemeye girebilecek fiyat: sonlu ve pozitif. 0 eski dönemde "fiyat yok"un maskesiydi (W4b). */
function odenebilirFiyatMi(deger: number | null | undefined): deger is number {
  return typeof deger === 'number' && Number.isFinite(deger) && deger > 0
}

function gecerliAdetMi(adet: number): boolean {
  return Number.isInteger(adet) && adet >= 1
}

function hata(kod: Exclude<OdemeHataKodu, 'LEGAL_CONSENT_MISSING'>, urunIdleri?: string[]): OdemeIstegiSonucu {
  const temel = { tur: 'hata' as const, kod, sozlukAnahtari: ODEME_HATA_ANAHTARLARI[kod] }
  return urunIdleri === undefined ? temel : { ...temel, urunIdleri }
}

/** Kip kapalıysa kapalı sonuç; YALNIZ boolean true açar (bozuk/eksik girdi KAPALI). */
function kapaliSonuc(kip: OdemeKarari | null | undefined): OdemeIstegiSonucu | null {
  if (kip?.acik === true) return null
  if (kip?.acik === false && kip.neden === 'satici-bilgisi-eksik' && Array.isArray(kip.eksikAlanlar)) {
    return { tur: 'kapali', neden: 'satici-bilgisi-eksik', eksikAlanlar: [...kip.eksikAlanlar] }
  }
  return { tur: 'kapali', neden: 'anahtar-kapali' }
}

function adresGovdesi(adres: OdemeAdresi | null, tur: 'shipping' | 'billing'): OdemeAdresGovdesi {
  return {
    fullAddress: adres?.tamAdres ?? '',
    city: adres?.sehir ?? '',
    district: adres?.ilce ?? '',
    postalCode: adres?.postaKodu ?? '',
    address_type: tur,
  }
}

function gorselUrlu(gorselUrl: string | null | undefined): string | null {
  return typeof gorselUrl === 'string' && /^https:\/\//.test(gorselUrl) ? gorselUrl : null
}

export function odemeIstegiKur(girdi: OdemeIstegiGirdisi): OdemeIstegiSonucu {
  const kapali = kapaliSonuc(girdi.kip)
  if (kapali) return kapali

  // Onaylar BİR KEZ okunup normalize edilir: yalnız nesnenin KENDİ alanındaki boolean true sayılır (kalıtılan özellik,
  // "true" dizgesi, 1, undefined, null eksiktir). Kapı da gövde de bu yerel nesneden üretilir (iki okuma ayrışamaz).
  const hamOnaylar: unknown = girdi.yasalOnaylar
  const kabulMu = (alan: keyof YasalOnaylar): boolean =>
    typeof hamOnaylar === 'object' && hamOnaylar !== null && Object.hasOwn(hamOnaylar, alan) && Reflect.get(hamOnaylar, alan) === true
  const onaylar = {
    kvkk: kabulMu('kvkk'),
    mesafeliSatis: kabulMu('mesafeliSatis'),
    onBilgilendirme: kabulMu('onBilgilendirme'),
    siparisOnayi: kabulMu('siparisOnayi'),
    pazarlama: kabulMu('pazarlama'),
  }
  const eksikOnaylar = ZORUNLU_YASAL_ONAYLAR.filter((alan) => !onaylar[alan])
  if (eksikOnaylar.length > 0) {
    return {
      tur: 'hata',
      kod: 'LEGAL_CONSENT_MISSING',
      sozlukAnahtari: ODEME_HATA_ANAHTARLARI.LEGAL_CONSENT_MISSING,
      eksikOnaylar,
    }
  }

  if (!Number.isFinite(girdi.tutar) || girdi.tutar <= 0) return hata('AMOUNT_INVALID')
  if (girdi.kalemler.length === 0) return hata('CART_EMPTY')

  const gecersizAdetli = girdi.kalemler.filter((k) => !gecerliAdetMi(k.adet)).map((k) => k.urunId)
  if (gecersizAdetli.length > 0) return hata('ITEM_QUANTITY_INVALID', gecersizAdetli)

  // Fiyatı olan kalem gövdeye girer, olmayan toplanır. Fiyatsız kalem varsa ödeme HİÇ kurulmaz: kalemi sessizce düşürmek,
  // müşterinin gördüğü sepetle çekilen tutarı ayrıştırırdı.
  const kalemler: OdemeKalemGovdesi[] = []
  const fiyatsiz: string[] = []
  for (const kalem of girdi.kalemler) {
    if (!odenebilirFiyatMi(kalem.birimFiyat)) {
      fiyatsiz.push(kalem.urunId)
      continue
    }
    kalemler.push({
      product_id: kalem.urunId,
      quantity: kalem.adet,
      price: kalem.birimFiyat,
      product_name: kalem.ad,
      product_image_url: gorselUrlu(kalem.gorselUrl),
    })
  }
  if (fiyatsiz.length > 0) return hata('CART_ITEM_PRICE_MISSING', fiyatsiz)

  const kalemToplami = kalemler.reduce((toplam, k) => toplam + k.price * k.quantity, 0)
  if (girdi.tutar + TUTAR_TOLERANSI < kalemToplami) return hata('PAYMENT_AMOUNT_MISMATCH')

  const teslimat = adresGovdesi(girdi.teslimatAdresi, 'shipping')
  const fatura: OdemeAdresGovdesi = girdi.faturaAdresiTeslimatlaAyni
    ? { ...teslimat, address_type: 'billing' }
    : adresGovdesi(girdi.faturaAdresi, 'billing')

  const musteriAdi = girdi.musteri.tamAd || `${girdi.musteri.ad ?? ''} ${girdi.musteri.soyad ?? ''}`.trim()

  const damga = (girdi.simdi ?? new Date()).toISOString()
  const onay = (kabul: boolean): OnayGovdesi => ({ accepted: kabul, ts: damga })

  return {
    tur: 'hazir',
    govde: {
      amount: girdi.tutar,
      cartItems: kalemler,
      customerInfo: { name: musteriAdi, email: girdi.musteri.eposta, phone: girdi.musteri.telefon },
      shippingAddress: teslimat,
      billingAddress: fatura,
      user_id: girdi.kullaniciId || null,
      invoiceType: girdi.faturaTuru,
      invoiceInfo: { ...girdi.faturaBilgisi, type: girdi.faturaTuru },
      legalConsents: {
        kvkk: onay(onaylar.kvkk),
        distanceSales: onay(onaylar.mesafeliSatis),
        preInfo: onay(onaylar.onBilgilendirme),
        orderConfirm: onay(onaylar.siparisOnayi),
        // Pazarlama isteğe bağlıdır: verilmediyse damga atılmaz (kabul yoksa zaman da yoktur).
        marketing: { accepted: onaylar.pazarlama, ts: onaylar.pazarlama ? damga : null },
      },
      shippingMethod: girdi.teslimatYontemi || 'standard',
      couponCode: girdi.kuponKodu || null,
    },
  }
}
