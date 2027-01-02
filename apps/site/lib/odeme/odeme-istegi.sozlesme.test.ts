// @vitest-environment node
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

import { beforeEach, describe, expect, it } from 'vitest'

import {
  anahtarFarki,
  ODEME_ADRES_ALANLARI,
  ODEME_ISTEGI_ALANLARI,
  ODEME_ISTEGI_ESKI_ADLAR,
  ODEME_KALEM_ALANLARI,
  ODEME_MUSTERI_ALANLARI,
  ODEME_SONUC_DURUMLARI as KOK_ODEME_SONUC_DURUMLARI,
} from '../../../../src/lib/sozlesme/edgeSozlesmeleri'
import { kokIcAktarmalar } from '../hesap/mimari-bekci'
import {
  ODEME_HATA_ANAHTARLARI,
  ODEME_SONUC_DURUMLARI,
  odemeIstegiKur,
  type OdemeHataKodu,
  type OdemeIstegiGirdisi,
  type OdemeIstegiSonucu,
  type OdemeSonucDurumu,
  type YasalOnaylar,
} from './odeme-istegi'

/**
 * INV-SOZLESME-ODEME-3 (yeni site) · ödeme sözleşmesi, İSTEMCİ ayağı (STS-7 PR-1, ALT-126 devamı).
 *
 * Eski ayak: src/views/checkout/buildPaymentRequest.sozlesme.test.ts. Bu dosya yeni sitenin `lib/odeme/odeme-istegi.ts`
 * çıktısını AYNI ortak şemaya (src/lib/sozlesme/edgeSozlesmeleri.ts) bağlar. Üretim kodu kök src'yi import ETMEZ (Next
 * kök dışı içe alma riski); bağ yalnız burada, testte kurulur. Edge ayağı: src/__tests__/conformance/sozlesme-odeme.test.ts.
 *
 * DİKİŞLER (kararlaştırılmış): (1) `odemeIstegiKur` genel arayüzü; (2) çıktı anahtarlarının ortak şemayla eşitliği;
 * (3) kapı sırası: satış kipi, sonra sepet/tutar korumaları. Beklenen DEĞERLER kodun formülünden değil, elle çözülmüş
 * örneklerden gelir (2 x 150 = 300; kuruş toleransı 299,99 geçer, 299,98 geçmez).
 */

const SIMDI = new Date('2026-12-11T09:30:00.000Z')
const DAMGA = '2026-12-11T09:30:00.000Z'

const GIRDI: OdemeIstegiGirdisi = {
  kip: { acik: true },
  tutar: 300,
  kalemler: [{ urunId: 'p1', ad: 'Ürün', adet: 2, birimFiyat: 150, gorselUrl: 'https://example.com/x.webp' }],
  musteri: { tamAd: 'Ali', eposta: 'ali@example.com', telefon: '+905000000000' },
  teslimatAdresi: { tamAdres: 'A', sehir: 'İstanbul', ilce: 'Kadıköy', postaKodu: '34000' },
  faturaAdresi: null,
  faturaAdresiTeslimatlaAyni: true,
  kullaniciId: 'u1',
  faturaTuru: 'individual',
  faturaBilgisi: {},
  yasalOnaylar: { kvkk: true, mesafeliSatis: true, onBilgilendirme: true, siparisOnayi: true },
  kuponKodu: 'KOD10',
  simdi: SIMDI,
}

const TEMIZ = { eksik: [], fazla: [] }

/** Hazır sonuçtan gövdeyi alır; başka bir tür gelirse testi anlamlı mesajla düşürür. */
function govdeAl(sonuc: OdemeIstegiSonucu) {
  if (sonuc.tur !== 'hazir') throw new Error(`hazır gövde beklendi, gelen: ${JSON.stringify(sonuc)}`)
  return sonuc.govde
}

const kur = (ek: Partial<OdemeIstegiGirdisi> = {}) => odemeIstegiKur({ ...GIRDI, ...ek })

describe('INV-SOZLESME-ODEME-3 (yeni site) · gövde ortak şemaya birebir uyar', () => {
  // Her testte taze gövde: kurucu bozulursa tek bir toplama hatası yerine testler tek tek kırmızı görünür.
  let govde: ReturnType<typeof govdeAl>
  beforeEach(() => {
    govde = govdeAl(kur())
  })

  it('üst düzey alanlar = ODEME_ISTEGI_ALANLARI', () => {
    expect(anahtarFarki(Object.keys(govde), ODEME_ISTEGI_ALANLARI)).toEqual(TEMIZ)
  })

  it('eski adlar (customer, shipping, shipping_address, billing, billing_address) gövdede YOK', () => {
    const var_ = ODEME_ISTEGI_ESKI_ADLAR.filter((ad) => ad in govde)
    expect(var_).toEqual([])
  })

  it('sepet kalemi, müşteri ve iki adres alanları = şema', () => {
    expect(anahtarFarki(Object.keys(govde.cartItems[0] ?? {}), ODEME_KALEM_ALANLARI)).toEqual(TEMIZ)
    expect(anahtarFarki(Object.keys(govde.customerInfo), ODEME_MUSTERI_ALANLARI)).toEqual(TEMIZ)
    expect(anahtarFarki(Object.keys(govde.shippingAddress), ODEME_ADRES_ALANLARI)).toEqual(TEMIZ)
    expect(anahtarFarki(Object.keys(govde.billingAddress), ODEME_ADRES_ALANLARI)).toEqual(TEMIZ)
  })

  it('fatura adresi ayrı verildiğinde de iki adres alanları = şema', () => {
    const ayri = govdeAl(
      kur({
        faturaAdresiTeslimatlaAyni: false,
        faturaAdresi: { tamAdres: 'B', sehir: 'Ankara', ilce: 'Çankaya', postaKodu: '06000' },
      }),
    )
    expect(anahtarFarki(Object.keys(ayri.billingAddress), ODEME_ADRES_ALANLARI)).toEqual(TEMIZ)
  })

  it('her ödeme sonucu durumu şemadakiyle aynı (success, needs_review, failure, pending)', () => {
    expect(anahtarFarki(ODEME_SONUC_DURUMLARI, KOK_ODEME_SONUC_DURUMLARI)).toEqual(TEMIZ)
    // Derleme anı bağı: iki yönde atanabilirlik (tsc ölçer; çalışma anı karşılığı yukarıdaki eşitlik).
    const ileri: OdemeSonucDurumu[] = [...KOK_ODEME_SONUC_DURUMLARI]
    const geri: (typeof KOK_ODEME_SONUC_DURUMLARI)[number][] = [...ODEME_SONUC_DURUMLARI]
    expect(ileri).toEqual(geri)
  })

  it('sabotaj: gövdeden alan düşerse, fazladan alan eklenirse ya da eski adla gönderilirse ölçüt KIRMIZI', () => {
    const eksikGovdeAnahtarlari = Object.keys(govde).filter((a) => a !== 'couponCode')
    expect(anahtarFarki(eksikGovdeAnahtarlari, ODEME_ISTEGI_ALANLARI).eksik).toEqual(['couponCode'])
    expect(anahtarFarki([...Object.keys(govde), 'discountCode'], ODEME_ISTEGI_ALANLARI).fazla).toEqual(['discountCode'])
    const eskiAdli = { ...govde, shipping_address: govde.shippingAddress }
    expect(anahtarFarki(Object.keys(eskiAdli), ODEME_ISTEGI_ALANLARI).fazla).toEqual(['shipping_address'])
    expect(ODEME_ISTEGI_ESKI_ADLAR.filter((ad) => ad in eskiAdli)).toEqual(['shipping_address'])
    // Kalem düzeyi: fiyat alanı düşerse eksik görünür.
    const fiyatsizKalemAnahtarlari = Object.keys(govde.cartItems[0] ?? {}).filter((a) => a !== 'price')
    expect(anahtarFarki(fiyatsizKalemAnahtarlari, ODEME_KALEM_ALANLARI).eksik).toEqual(['price'])
  })
})

describe('odemeIstegiKur · değerler elle çözülmüş örnekle', () => {
  it('2 x 150 = 300: gövde alanları ve onay damgaları', () => {
    const govde = govdeAl(kur())
    expect(govde.amount).toBe(300)
    expect(govde.cartItems).toEqual([
      { product_id: 'p1', quantity: 2, price: 150, product_name: 'Ürün', product_image_url: 'https://example.com/x.webp' },
    ])
    expect(govde.customerInfo).toEqual({ name: 'Ali', email: 'ali@example.com', phone: '+905000000000' })
    expect(govde.shippingAddress).toEqual({
      fullAddress: 'A',
      city: 'İstanbul',
      district: 'Kadıköy',
      postalCode: '34000',
      address_type: 'shipping',
    })
    // Fatura adresi teslimatla aynı: aynı içerik, yalnız address_type 'billing'.
    expect(govde.billingAddress).toEqual({ ...govde.shippingAddress, address_type: 'billing' })
    expect(govde.user_id).toBe('u1')
    expect(govde.invoiceType).toBe('individual')
    expect(govde.invoiceInfo).toEqual({ type: 'individual' })
    expect(govde.shippingMethod).toBe('standard')
    expect(govde.couponCode).toBe('KOD10')
    expect(govde.legalConsents).toEqual({
      kvkk: { accepted: true, ts: DAMGA },
      distanceSales: { accepted: true, ts: DAMGA },
      preInfo: { accepted: true, ts: DAMGA },
      orderConfirm: { accepted: true, ts: DAMGA },
      marketing: { accepted: false, ts: null },
    })
  })

  it('pazarlama onayı verilirse damgalanır; zorunlu onaylar accepted:true yazılır', () => {
    const govde = govdeAl(
      kur({ yasalOnaylar: { kvkk: true, mesafeliSatis: true, onBilgilendirme: true, siparisOnayi: true, pazarlama: true } }),
    )
    expect(govde.legalConsents.marketing).toEqual({ accepted: true, ts: DAMGA })
    expect(govde.legalConsents.distanceSales).toEqual({ accepted: true, ts: DAMGA })
  })

  it('pazarlama izni zorunlu değil: verilmezse istek yine kurulur ve marketing accepted:false, ts:null', () => {
    const govde = govdeAl(kur({ yasalOnaylar: { kvkk: true, mesafeliSatis: true, onBilgilendirme: true, siparisOnayi: true } }))
    expect(govde.legalConsents.marketing).toEqual({ accepted: false, ts: null })
  })
})

describe('odemeIstegiKur · zorunlu yasal onaylar (OPS-715, STS-26): eksikse istek KURULMAZ', () => {
  const TAM: YasalOnaylar = { kvkk: true, mesafeliSatis: true, onBilgilendirme: true, siparisOnayi: true }

  it.each<[keyof YasalOnaylar, string]>([
    ['kvkk', 'kvkk'],
    ['mesafeliSatis', 'mesafeliSatis'],
    ['onBilgilendirme', 'onBilgilendirme'],
    ['siparisOnayi', 'siparisOnayi'],
  ])('%s false ise LEGAL_CONSENT_MISSING ve eksik listesinde yalnız o onay', (alan, beklenen) => {
    expect(kur({ yasalOnaylar: { ...TAM, [alan]: false } })).toEqual({
      tur: 'hata',
      kod: 'LEGAL_CONSENT_MISSING',
      sozlukAnahtari: 'odeme.hata.yasal_onay_eksik',
      eksikOnaylar: [beklenen],
    })
  })

  it('birden çok eksik onay sabit sırayla listelenir', () => {
    expect(kur({ yasalOnaylar: { kvkk: false, mesafeliSatis: true, onBilgilendirme: false, siparisOnayi: false } })).toEqual({
      tur: 'hata',
      kod: 'LEGAL_CONSENT_MISSING',
      sozlukAnahtari: 'odeme.hata.yasal_onay_eksik',
      eksikOnaylar: ['kvkk', 'onBilgilendirme', 'siparisOnayi'],
    })
  })

  it('YALNIZ boolean true onay sayılır: "true" dizgesi, 1, undefined ve null eksiktir', () => {
    const bozuk = { ...TAM, kvkk: 'true', mesafeliSatis: 1, onBilgilendirme: undefined, siparisOnayi: null } as unknown as YasalOnaylar
    const sonuc = kur({ yasalOnaylar: bozuk })
    expect(sonuc).toEqual({
      tur: 'hata',
      kod: 'LEGAL_CONSENT_MISSING',
      sozlukAnahtari: 'odeme.hata.yasal_onay_eksik',
      eksikOnaylar: ['kvkk', 'mesafeliSatis', 'onBilgilendirme', 'siparisOnayi'],
    })
  })

  it('kalıtılan (prototip) onay sayılmaz: boş nesne kapıdan geçmez', () => {
    const kalitimli = Object.create({ kvkk: true, mesafeliSatis: true, onBilgilendirme: true, siparisOnayi: true }) as YasalOnaylar
    const sonuc = kur({ yasalOnaylar: kalitimli })
    expect(sonuc.tur).toBe('hata')
    expect(sonuc.tur === 'hata' && sonuc.kod === 'LEGAL_CONSENT_MISSING' ? sonuc.eksikOnaylar : []).toEqual([
      'kvkk',
      'mesafeliSatis',
      'onBilgilendirme',
      'siparisOnayi',
    ])
  })

  it.each<[string, unknown]>([
    ['"true" dizgesi', 'true'],
    ['"on" dizgesi', 'on'],
    ['"false" dizgesi', 'false'],
    ['1', 1],
  ])('pazarlama izni yalnız boolean true ile kabul: %s kabul DEĞİL (accepted:false, ts:null)', (_ad, deger) => {
    const govde = govdeAl(kur({ yasalOnaylar: { ...TAM, pazarlama: deger } as unknown as YasalOnaylar }))
    expect(govde.legalConsents.marketing).toEqual({ accepted: false, ts: null })
  })

  it('pazarlama izninin eksikliği reddetmez', () => {
    expect(kur({ yasalOnaylar: { ...TAM, pazarlama: false } }).tur).toBe('hazir')
  })

  it('satış kipi kapalıysa önce kip kararı döner (onay denetimi kipten sonra)', () => {
    expect(kur({ kip: { acik: false, neden: 'anahtar-kapali' }, yasalOnaylar: { ...TAM, kvkk: false } })).toEqual({
      tur: 'kapali',
      neden: 'anahtar-kapali',
    })
  })

  it('fatura adresi ayrıysa ve eşitleme kapalıysa fatura adresi kullanılır', () => {
    const govde = govdeAl(
      kur({
        faturaAdresiTeslimatlaAyni: false,
        faturaAdresi: { tamAdres: 'B', sehir: 'Ankara', ilce: 'Çankaya', postaKodu: '06000' },
      }),
    )
    expect(govde.billingAddress).toEqual({
      fullAddress: 'B',
      city: 'Ankara',
      district: 'Çankaya',
      postalCode: '06000',
      address_type: 'billing',
    })
    expect(govde.shippingAddress.city).toBe('İstanbul')
  })

  it('adres yoksa alanlar boş dize olur (sunucu 400 ile reddeder; istemci uydurma değer yazmaz)', () => {
    const govde = govdeAl(kur({ teslimatAdresi: null, faturaAdresiTeslimatlaAyni: false, faturaAdresi: null }))
    expect(govde.shippingAddress).toEqual({ fullAddress: '', city: '', district: '', postalCode: '', address_type: 'shipping' })
    expect(govde.billingAddress).toEqual({ fullAddress: '', city: '', district: '', postalCode: '', address_type: 'billing' })
  })

  it('müşteri adı: tam ad yoksa ad ve soyad birleştirilir; ikisi de yoksa boş dize', () => {
    const adSoyad = govdeAl(kur({ musteri: { ad: 'Veli', soyad: 'Kaya', eposta: 'v@example.com', telefon: '+90' } }))
    expect(adSoyad.customerInfo.name).toBe('Veli Kaya')
    const adsiz = govdeAl(kur({ musteri: { eposta: 'v@example.com', telefon: '+90' } }))
    expect(adsiz.customerInfo.name).toBe('')
  })

  it('STS-106: kupon kodu null, boş ya da undefined ise couponCode HER ZAMAN null (anahtar düşmez, boş dize gitmez)', () => {
    for (const kuponKodu of [null, '', undefined]) {
      const govde = govdeAl(kur({ kuponKodu }))
      expect('couponCode' in govde).toBe(true)
      expect(govde.couponCode).toBeNull()
    }
  })

  it('kullanıcı ve kupon yoksa null; teslimat yöntemi verilirse aynen taşınır; fatura bilgisi tür ile birleşir', () => {
    const govde = govdeAl(
      kur({
        kullaniciId: undefined,
        kuponKodu: undefined,
        teslimatYontemi: 'express',
        faturaTuru: 'corporate',
        faturaBilgisi: { companyName: 'Acme', vkn: '1234567890', taxOffice: 'XYZ' },
      }),
    )
    expect(govde.user_id).toBeNull()
    expect(govde.couponCode).toBeNull()
    expect(govde.shippingMethod).toBe('express')
    expect(govde.invoiceType).toBe('corporate')
    expect(govde.invoiceInfo).toEqual({ companyName: 'Acme', vkn: '1234567890', taxOffice: 'XYZ', type: 'corporate' })
  })

  it('görsel: yalnız tam https adresi taşınır; http, yol, boş ya da başka şema null olur', () => {
    const gorsel = (gorselUrl: string | null | undefined) =>
      govdeAl(kur({ kalemler: [{ urunId: 'p1', ad: 'Ürün', adet: 2, birimFiyat: 150, gorselUrl }] })).cartItems[0]?.product_image_url
    expect(gorsel('https://example.com/a.png')).toBe('https://example.com/a.png')
    expect(gorsel('http://example.com/a.png')).toBeNull()
    expect(gorsel('product-images/a.png')).toBeNull()
    expect(gorsel('javascript:alert(1)')).toBeNull()
    expect(gorsel('')).toBeNull()
    expect(gorsel(null)).toBeNull()
    expect(gorsel(undefined)).toBeNull()
  })
})

describe('odemeIstegiKur · tutar ve fiyat otoritesi (checkout-payment cetveli, W4b)', () => {
  it('tutar çağıranın verdiği (sunucuca doğrulanmış) değerdir: istemci kalem toplamından yeniden hesaplayıp EZMEZ', () => {
    // 330 = 300 kalem + 30 kargo/ek ücret: büyütme yönü serbest ve değer aynen taşınır.
    const govde = govdeAl(kur({ tutar: 330 }))
    expect(govde.amount).toBe(330)
    expect(govde.cartItems[0]?.price).toBe(150)
  })

  it('kalem fiyatı YALNIZ doğrulanmış birimFiyat\'tan gelir: ham ürün fiyatı alanları okunmaz', () => {
    const hamAlanli = { urunId: 'p1', ad: 'Ürün', adet: 2, fiyat: 999, price: 999 } as unknown as OdemeIstegiGirdisi['kalemler'][number]
    const sonuc = kur({ kalemler: [hamAlanli] })
    expect(sonuc).toEqual({
      tur: 'hata',
      kod: 'CART_ITEM_PRICE_MISSING',
      sozlukAnahtari: ODEME_HATA_ANAHTARLARI.CART_ITEM_PRICE_MISSING,
      urunIdleri: ['p1'],
    })
  })

  it.each([
    ['tanımsız', undefined],
    ['null', null],
    ['sıfır', 0],
    ['negatif', -5],
    ['NaN', Number.NaN],
    ['sonsuz', Number.POSITIVE_INFINITY],
  ])('fiyatsız kalem (%s): istek KURULMAZ, hata hangi ürünlerin fiyatsız olduğunu söyler', (_ad, birimFiyat) => {
    const sonuc = kur({
      tutar: 500,
      kalemler: [
        { urunId: 'p1', ad: 'Fiyatlı', adet: 1, birimFiyat: 100 },
        { urunId: 'p2', ad: 'Fiyatsız 1', adet: 1, birimFiyat },
        { urunId: 'p3', ad: 'Fiyatsız 2', adet: 1, birimFiyat },
      ],
    })
    expect(sonuc).toEqual({
      tur: 'hata',
      kod: 'CART_ITEM_PRICE_MISSING',
      sozlukAnahtari: ODEME_HATA_ANAHTARLARI.CART_ITEM_PRICE_MISSING,
      urunIdleri: ['p2', 'p3'],
    })
    expect(sonuc).not.toHaveProperty('govde')
  })

  it('tutar kalem toplamının ALTINA inemez: 299,98 < 300 hata; 299,99 (1 kuruş tolerans) ve 300 geçer', () => {
    expect(kur({ tutar: 299.98 })).toEqual({
      tur: 'hata',
      kod: 'PAYMENT_AMOUNT_MISMATCH',
      sozlukAnahtari: ODEME_HATA_ANAHTARLARI.PAYMENT_AMOUNT_MISMATCH,
    })
    expect(kur({ tutar: 299.99 }).tur).toBe('hazir')
    expect(kur({ tutar: 300 }).tur).toBe('hazir')
  })

  it('birden çok kalemde toplam çözülmüş örnekle: 2 x 150 + 3 x 99,5 = 598,5', () => {
    const kalemler = [
      { urunId: 'p1', ad: 'A', adet: 2, birimFiyat: 150 },
      { urunId: 'p2', ad: 'B', adet: 3, birimFiyat: 99.5 },
    ]
    expect(kur({ kalemler, tutar: 598.5 }).tur).toBe('hazir')
    expect(kur({ kalemler, tutar: 598 }).tur).toBe('hata')
  })

  it.each([
    ['sıfır', 0],
    ['negatif', -1],
    ['NaN', Number.NaN],
    ['sonsuz', Number.POSITIVE_INFINITY],
  ])('geçersiz tutar (%s): istek KURULMAZ', (_ad, tutar) => {
    expect(kur({ tutar })).toEqual({ tur: 'hata', kod: 'AMOUNT_INVALID', sozlukAnahtari: ODEME_HATA_ANAHTARLARI.AMOUNT_INVALID })
  })

  it('boş sepet: istek KURULMAZ', () => {
    expect(kur({ kalemler: [] })).toEqual({ tur: 'hata', kod: 'CART_EMPTY', sozlukAnahtari: ODEME_HATA_ANAHTARLARI.CART_EMPTY })
  })

  // Her satır KENDİ kuralını ve kendinden SONRAKİ tüm kuralları birlikte çiğner; beklenen hata sıradaki ilk kapıdır.
  const KAPI_SIRASI: Array<{ ad: string; ek: Partial<OdemeIstegiGirdisi>; kod: OdemeHataKodu; urunIdleri?: string[] }> = [
    { ad: 'tutar geçersiz + sepet boş: önce tutar', ek: { tutar: 0, kalemler: [] }, kod: 'AMOUNT_INVALID' },
    { ad: 'tutar geçerli + sepet boş: boş sepet', ek: { tutar: 300, kalemler: [] }, kod: 'CART_EMPTY' },
    {
      ad: 'adet geçersiz + fiyatsız + tutar yetersiz: önce adet',
      ek: { tutar: 10, kalemler: [{ urunId: 'p1', ad: 'A', adet: 0 }] },
      kod: 'ITEM_QUANTITY_INVALID',
      urunIdleri: ['p1'],
    },
    {
      ad: 'fiyatsız + tutar yetersiz: önce fiyat',
      ek: { tutar: 10, kalemler: [{ urunId: 'p1', ad: 'A', adet: 1 }] },
      kod: 'CART_ITEM_PRICE_MISSING',
      urunIdleri: ['p1'],
    },
    {
      ad: 'yalnız tutar yetersiz: tutar uyuşmazlığı',
      ek: { tutar: 10, kalemler: [{ urunId: 'p1', ad: 'A', adet: 1, birimFiyat: 150 }] },
      kod: 'PAYMENT_AMOUNT_MISMATCH',
    },
  ]

  it.each(KAPI_SIRASI)('kapı sırası sabit: $ad', ({ ek, kod, urunIdleri }) => {
    const temel = { tur: 'hata', kod, sozlukAnahtari: ODEME_HATA_ANAHTARLARI[kod] }
    expect(kur(ek)).toEqual(urunIdleri === undefined ? temel : { ...temel, urunIdleri })
  })

  it.each([
    ['sıfır', 0],
    ['negatif', -2],
    ['kesirli', 1.5],
    ['NaN', Number.NaN],
  ])('geçersiz adet (%s): istek KURULMAZ (negatif adet kalem toplamını küçültüp tutar korumasını zayıflatırdı)', (_ad, adet) => {
    const sonuc = kur({ kalemler: [{ urunId: 'p1', ad: 'Ürün', adet, birimFiyat: 150 }] })
    expect(sonuc).toEqual({
      tur: 'hata',
      kod: 'ITEM_QUANTITY_INVALID',
      sozlukAnahtari: ODEME_HATA_ANAHTARLARI.ITEM_QUANTITY_INVALID,
      urunIdleri: ['p1'],
    })
  })
})

describe('odemeIstegiKur · satış kipi kapalıyken istek ÜRETİLMEZ (fail-closed)', () => {
  it('anahtar kapalı: kapalı sonuç, gövde yok', () => {
    const sonuc = kur({ kip: { acik: false, neden: 'anahtar-kapali' } })
    expect(sonuc).toEqual({ tur: 'kapali', neden: 'anahtar-kapali' })
    expect(sonuc).not.toHaveProperty('govde')
  })

  it('anahtar açık ama satıcı bilgisi eksik: neden ve eksik alanlar taşınır, gövde yok', () => {
    const sonuc = kur({ kip: { acik: false, neden: 'satici-bilgisi-eksik', eksikAlanlar: ['vergiNo', 'mersis'] } })
    expect(sonuc).toEqual({ tur: 'kapali', neden: 'satici-bilgisi-eksik', eksikAlanlar: ['vergiNo', 'mersis'] })
  })

  it.each([
    ['dize "true"', { acik: 'true' }],
    ['sayı 1', { acik: 1 }],
    ['acik yok', {}],
    ['null', null],
    ['tanımsız', undefined],
  ])('okunamayan ya da bozuk kip (%s) KAPALI sayılır: yalnız boolean true açar', (_ad, kip) => {
    const sonuc = kur({ kip: kip as unknown as OdemeIstegiGirdisi['kip'] })
    expect(sonuc).toEqual({ tur: 'kapali', neden: 'anahtar-kapali' })
  })

  it('kapı sırası: kip kapalıysa sepet hatası görünmez, istek yine üretilmez', () => {
    const sonuc = kur({ kip: { acik: false, neden: 'anahtar-kapali' }, kalemler: [] })
    expect(sonuc.tur).toBe('kapali')
  })

  it('kip açıkken hazır gövde üretilir (kapı yalnız kapalıyı keser)', () => {
    expect(kur({ kip: { acik: true } }).tur).toBe('hazir')
  })
})

describe('odeme-istegi.ts · mimari karar: üretim kodu kök src\'yi içe aktarmaz', () => {
  const yol = fileURLToPath(new URL('./odeme-istegi.ts', import.meta.url))
  const KOK_SRC = '../../../../src/lib/sozlesme/edgeSozlesmeleri'

  // Bekçi artık ../hesap/mimari-bekci.ts'te ortaktır (yol çözer; dinamik import, require, yan etkili import ve `from` ile yolun
  // ayrı satıra düştüğü biçimi de yakalar). Eski satır tabanlı kalıp bunların hiçbirini görmüyordu.
  it('gerçek dosyada kök src içe aktarması yok', () => {
    expect(kokIcAktarmalar(fs.readFileSync(yol, 'utf8'), yol)).toEqual([])
  })

  it('sabotaj: her biçimden kök src içe aktarması eklenirse bekçi KIRMIZI; yorumdaki ve @/ takma adlı satır yanlış alarm vermez (CRLF dahil)', () => {
    const bozukBicimler = [
      `import x from '${KOK_SRC}'`,
      `import x from\n  '${KOK_SRC}'`,
      `import '${KOK_SRC}'`,
      `const m = await import('${KOK_SRC}')`,
      `const m = require('${KOK_SRC}')`,
    ]
    for (const bozuk of bozukBicimler) expect(kokIcAktarmalar(bozuk, yol)).toEqual([KOK_SRC])
    const temiz = `import y from '@/lib/dil'\r\n// from '../../src/yorum'\r\n`
    expect(kokIcAktarmalar(temiz, yol)).toEqual([])
    expect(kokIcAktarmalar(`import x from '${KOK_SRC}'\r\n${temiz}`, yol)).toEqual([KOK_SRC])
  })
})

describe('OdemeKarari tipi · kökteki src/lib/kip/odemeKapisi.ts ile aynı biçim', () => {
  // Tip yalnız burada KOPYADIR (üretim kodu kök src'yi içe aktaramaz). Bağ, kökteki tanımın ve buradakinin YAZIM olarak aynı
  // olmasıyla ölçülür (tsc kök config/legal'i bu programa çekmesin diye metin okuması; derleme anı bağı yerine geçer).
  const KOK_METNI = fs.readFileSync(fileURLToPath(new URL('../../../../src/lib/kip/odemeKapisi.ts', import.meta.url)), 'utf8')
  const BU_METNI = fs.readFileSync(fileURLToPath(new URL('./odeme-istegi.ts', import.meta.url)), 'utf8')
  const tipBlogu = (metin: string) => {
    const blok = /export type OdemeKarari =([\s\S]*?)\r?\n\s*\r?\n/.exec(metin)?.[1]
    if (blok === undefined) throw new Error('OdemeKarari tanımı bulunamadı')
    return blok.replace(/\s+/g, ' ').trim()
  }

  it('birleşim üyeleri yazım olarak aynı (açık, anahtar-kapali, satici-bilgisi-eksik + eksikAlanlar)', () => {
    expect(tipBlogu(BU_METNI)).toBe(tipBlogu(KOK_METNI))
    // Elle yazılmış beklenti: tipin iki ucunda da bu üç üye var (tablo kendisiyle sınanmaz).
    expect(tipBlogu(KOK_METNI)).toBe(
      "| { acik: true } | { acik: false; neden: 'anahtar-kapali' } | { acik: false; neden: 'satici-bilgisi-eksik'; eksikAlanlar: string[] }",
    )
  })

  it('kapalı neden değerleri: kökteki `neden` yazımları = burada OdemeKapaliNedeni', () => {
    const kokNedenler = [...tipBlogu(KOK_METNI).matchAll(/neden: '([a-z-]+)'/g)].map((m) => m[1])
    const buNedenler = /export type OdemeKapaliNedeni = ([^\r\n]+)/.exec(BU_METNI)?.[1]?.match(/'([a-z-]+)'/g)?.map((m) => m.replace(/'/g, ''))
    expect(buNedenler).toEqual(kokNedenler)
  })

  it('sabotaj: kökte yeni bir üye ya da neden eklenirse ölçüt KIRMIZI', () => {
    const bozukKok = KOK_METNI.replace("| { acik: false; neden: 'anahtar-kapali' }", "| { acik: false; neden: 'anahtar-kapali' }\n  | { acik: false; neden: 'bakim' }")
    expect(bozukKok).not.toBe(KOK_METNI)
    expect(tipBlogu(bozukKok)).not.toBe(tipBlogu(BU_METNI))
  })
})

describe('ODEME_HATA_ANAHTARLARI · sözlük anahtarları elle sabit (tablo kendisiyle sınanmaz)', () => {
  it('her hata kodunun anahtarı yazılı değerle aynı', () => {
    expect(ODEME_HATA_ANAHTARLARI).toEqual({
      CART_ITEM_PRICE_MISSING: 'odeme.hata.kalem_fiyati_yok',
      PAYMENT_AMOUNT_MISMATCH: 'odeme.hata.tutar_uyusmuyor',
      CART_EMPTY: 'odeme.hata.sepet_bos',
      AMOUNT_INVALID: 'odeme.hata.tutar_gecersiz',
      ITEM_QUANTITY_INVALID: 'odeme.hata.adet_gecersiz',
      LEGAL_CONSENT_MISSING: 'odeme.hata.yasal_onay_eksik',
    })
  })
})
