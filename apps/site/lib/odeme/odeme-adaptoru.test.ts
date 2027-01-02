// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import {
  odemeGonder,
  sunucuSepetiDogrula,
  type OdemeGonderGirdisi,
  type SepetKalemi,
} from './odeme-adaptoru'
import type { OdemeKarari } from './odeme-istegi'

/**
 * Ödeme adaptörü (STS-77): `order-validate` ve `iyzico-payment` Edge uçlarının istemci ayağı. Test seam'i: iki genel işlev
 * (`sunucuSepetiDogrula`, `odemeGonder`) ve istemcinin `functions.invoke` çağrıları. Beklenen değerler elle çözülmüş örneklerdendir
 * (2 x 150 = 300; kargolu genel toplam sunucudan 320 gelir, istemci toplama yapmaz).
 */

interface SahteYanit {
  data: unknown
  error: unknown
}
type YanitUretici = () => Promise<SahteYanit>

function sahteIstemci(yanitlar: Record<string, YanitUretici>) {
  const cagrilar: string[] = []
  const govdeler: Array<Record<string, unknown>> = []
  const invoke = vi.fn(async (ad: string, secenek: { body: Record<string, unknown> }): Promise<SahteYanit> => {
    cagrilar.push(ad)
    govdeler.push(secenek.body)
    const uretici = yanitlar[ad]
    if (uretici === undefined) throw new Error(`beklenmeyen uç: ${ad}`)
    return uretici()
  })
  return { istemci: { functions: { invoke } }, invoke, cagrilar, govdeler }
}

const ACIK: OdemeKarari = { acik: true }
const KAPALI: OdemeKarari = { acik: false, neden: 'anahtar-kapali' }

const KALEMLER: SepetKalemi[] = [{ urunId: 'p1', ad: 'Ürün', adet: 2, gorselUrl: null }]

/** order-validate'in bugünkü gerçek cevabı (supabase/functions/order-validate/index.ts, son Response) + önerilen genel toplam. */
function dogrulamaYaniti(degisiklik: Record<string, unknown> = {}): unknown {
  return {
    ok: true,
    items: [{ product_id: 'p1', quantity: 2, unit_price: 150, price_list_id: 'pl1' }],
    mismatches: [],
    stock_issues: [],
    totals: { subtotal: 300, subtotal_cents: 30000, grand_total: 320 },
    cart_id: 'c1',
    ...degisiklik,
  }
}

function odemeYaniti(degisiklik: Record<string, unknown> = {}): unknown {
  return {
    data: {
      status: 'success',
      orderId: 'o1',
      orderNumber: 'VH-1',
      conversationId: 'cv1',
      checkoutFormContent: '<div>form</div>',
      paymentPageUrl: 'https://pay.example.com/x',
      token: 'tok1',
      amount: 320,
      currency: 'TRY',
      ...degisiklik,
    },
  }
}

const GIRDI: OdemeGonderGirdisi = {
  kalemler: KALEMLER,
  gorulenToplam: 320,
  musteri: { tamAd: 'Ali', eposta: 'ali@example.com', telefon: '+905000000000' },
  teslimatAdresi: { tamAdres: 'A', sehir: 'İstanbul', ilce: 'Kadıköy', postaKodu: '34000' },
  faturaAdresi: null,
  faturaAdresiTeslimatlaAyni: true,
  kullaniciId: 'u1',
  faturaTuru: 'individual',
  faturaBilgisi: { tckn: '11111111111' },
  yasalOnaylar: { kvkk: true, mesafeliSatis: true, onBilgilendirme: true, siparisOnayi: true },
  teslimatYontemi: 'standard',
  kuponKodu: null,
  simdi: new Date('2026-12-24T10:00:00.000Z'),
}

const TAMAM_ISTEMCI = () =>
  sahteIstemci({
    'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
    'iyzico-payment': async () => ({ data: odemeYaniti(), error: null }),
  })

describe('satış kipi kapısı (fail-closed): kapalıyken HİÇ ağ çağrısı yok', () => {
  it('kip kapalı: sunucuSepetiDogrula kapalı döner, invoke 0', async () => {
    const s = TAMAM_ISTEMCI()
    const sonuc = await sunucuSepetiDogrula(s.istemci, KAPALI, KALEMLER)
    expect(sonuc).toEqual({ tur: 'kapali', neden: 'anahtar-kapali' })
    expect(s.invoke).toHaveBeenCalledTimes(0)
  })

  it('kip kapalı: odemeGonder kapalı döner, invoke 0', async () => {
    const s = TAMAM_ISTEMCI()
    const sonuc = await odemeGonder(s.istemci, KAPALI, GIRDI)
    expect(sonuc).toEqual({ tur: 'kapali', neden: 'anahtar-kapali' })
    expect(s.invoke).toHaveBeenCalledTimes(0)
  })

  it('satıcı bilgisi eksik kapalısı eksik alanları taşır, invoke 0', async () => {
    const s = TAMAM_ISTEMCI()
    const kip: OdemeKarari = { acik: false, neden: 'satici-bilgisi-eksik', eksikAlanlar: ['vkn'] }
    expect(await odemeGonder(s.istemci, kip, GIRDI)).toEqual({ tur: 'kapali', neden: 'satici-bilgisi-eksik', eksikAlanlar: ['vkn'] })
    expect(s.invoke).toHaveBeenCalledTimes(0)
  })

  // JSON.parse tip açısından geniş döner: bozuk çalışma zamanı değerleri (tür sistemine uymayan) bu yolla verilir.
  it.each([
    ['dize "true"', '{"acik":"true"}'],
    ['sayı 1', '{"acik":1}'],
    ['null', 'null'],
    ['eksik alan', '{}'],
    ['acik null', '{"acik":null}'],
  ])('bozuk kip (%s) KAPALI sayılır, iki işlev de invoke etmez', async (_ad, ham) => {
    const kip: OdemeKarari = JSON.parse(ham)
    const s = TAMAM_ISTEMCI()
    expect((await sunucuSepetiDogrula(s.istemci, kip, KALEMLER)).tur).toBe('kapali')
    expect((await odemeGonder(s.istemci, kip, GIRDI)).tur).toBe('kapali')
    expect(s.invoke).toHaveBeenCalledTimes(0)
  })
})

describe('sunucuSepetiDogrula: order-validate cevabını lib kalemlerine eşler', () => {
  it('order-validate boş gövdeyle çağrılır (sepet sunucuda oturumdan bulunur) ve tel kalemleri eşlenir', async () => {
    const s = TAMAM_ISTEMCI()
    const sonuc = await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)
    expect(s.cagrilar).toEqual(['order-validate'])
    expect(s.govdeler).toEqual([{}])
    expect(sonuc).toEqual({
      tur: 'tamam',
      kalemler: [{ urunId: 'p1', ad: 'Ürün', adet: 2, birimFiyat: 150, gorselUrl: null }],
      altToplam: 300,
      genelToplam: 320,
      uyusmazliklar: [],
      stokSorunlari: [],
    })
  })

  it('genel toplam alanı cevapta yoksa genelToplam null (alan uydurulmaz, altToplam yerine geçmez)', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti({ totals: { subtotal: 300, subtotal_cents: 30000 } }), error: null }),
    })
    const sonuc = await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)
    expect(sonuc).toMatchObject({ tur: 'tamam', altToplam: 300, genelToplam: null })
  })

  it.each([
    ['dize', '320'],
    ['null', null],
    ['sıfır', 0],
    ['negatif', -5],
    ['sonsuz', Infinity],
  ])('grand_total %s ise genelToplam null (geçerli tahsilat tutarı sayılmaz)', async (_ad, deger) => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti({ totals: { subtotal: 300, grand_total: deger } }), error: null }),
    })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({ tur: 'tamam', genelToplam: null })
  })

  it('gerçek stok biçimi: istenen 2, stokta 1, sunucu adedi 1e düşürdü: STOCK_ISSUE verisi taşınır, CART_SERVER_MISMATCH DEĞİL', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({
        data: dogrulamaYaniti({
          ok: false,
          items: [{ product_id: 'p1', quantity: 1, unit_price: 150, price_list_id: 'pl1' }],
          stock_issues: [{ product_id: 'p1', requested: 2, available: 1 }],
          totals: { subtotal: 150, subtotal_cents: 15000, grand_total: 170 },
        }),
        error: null,
      }),
    })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({
      tur: 'tamam',
      stokSorunlari: [{ urunId: 'p1', istenen: 2, mevcut: 1 }],
    })
  })

  it('ok true değil ve iki liste de boş: tutarsız cevap, ORDER_VALIDATE_INVALID_RESPONSE', async () => {
    const s = sahteIstemci({ 'order-validate': async () => ({ data: dogrulamaYaniti({ ok: false }), error: null }) })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({ tur: 'hata', kod: 'ORDER_VALIDATE_INVALID_RESPONSE' })
  })

  it('ok alanı hiç yoksa ve listeler boşsa da INVALID (ok yalnız true iken güvenilir)', async () => {
    const s = sahteIstemci({ 'order-validate': async () => ({ data: dogrulamaYaniti({ ok: undefined }), error: null }) })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({ tur: 'hata', kod: 'ORDER_VALIDATE_INVALID_RESPONSE' })
  })

  it('mismatches ve stock_issues tel biçiminden eşlenir', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({
        data: dogrulamaYaniti({
          ok: false,
          mismatches: [{ product_id: 'p1', had: 140, expected: 150, price_list_id: 'pl1' }],
          stock_issues: [{ product_id: 'p1', requested: 2, available: 1 }],
        }),
        error: null,
      }),
    })
    const sonuc = await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)
    expect(sonuc).toMatchObject({
      tur: 'tamam',
      uyusmazliklar: [{ urunId: 'p1', beklenenFiyat: 150 }],
      stokSorunlari: [{ urunId: 'p1', istenen: 2, mevcut: 1 }],
    })
  })

  it('boş cevap (null) ORDER_VALIDATE_EMPTY_RESPONSE', async () => {
    const s = sahteIstemci({ 'order-validate': async () => ({ data: null, error: null }) })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({ tur: 'hata', kod: 'ORDER_VALIDATE_EMPTY_RESPONSE' })
  })

  it('items dizisi olmayan cevap ORDER_VALIDATE_EMPTY_RESPONSE', async () => {
    const s = sahteIstemci({ 'order-validate': async () => ({ data: { ok: true }, error: null }) })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({ tur: 'hata', kod: 'ORDER_VALIDATE_EMPTY_RESPONSE' })
  })

  it('sunucu sepeti boş (items []): CART_EMPTY', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti({ items: [], totals: { subtotal: 0 } }), error: null }),
    })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({ tur: 'hata', kod: 'CART_EMPTY' })
  })

  it.each([
    ['kalem alanı bozuk (unit_price dize)', { items: [{ product_id: 'p1', quantity: 2, unit_price: '150', price_list_id: null }] }],
    ['kalem nesne değil', { items: ['p1'] }],
    ['totals eksik', { totals: undefined }],
    ['subtotal sayı değil', { totals: { subtotal: 'x' } }],
    ['mismatches dizi değil', { mismatches: 'yok' }],
  ])('bozuk cevap (%s) ORDER_VALIDATE_INVALID_RESPONSE', async (_ad, degisiklik) => {
    const s = sahteIstemci({ 'order-validate': async () => ({ data: dogrulamaYaniti(degisiklik), error: null }) })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({ tur: 'hata', kod: 'ORDER_VALIDATE_INVALID_RESPONSE' })
  })

  it('sunucu sepeti istemci sepetiyle uyuşmuyor (adet farkı): CART_SERVER_MISMATCH', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({
        data: dogrulamaYaniti({ items: [{ product_id: 'p1', quantity: 3, unit_price: 150, price_list_id: null }] }),
        error: null,
      }),
    })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({ tur: 'hata', kod: 'CART_SERVER_MISMATCH' })
  })

  it('sunucuda istemcinin bilmediği ürün var: CART_SERVER_MISMATCH', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({
        data: dogrulamaYaniti({ items: [{ product_id: 'p9', quantity: 2, unit_price: 150, price_list_id: null }] }),
        error: null,
      }),
    })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({ tur: 'hata', kod: 'CART_SERVER_MISMATCH' })
  })

  // supabase-js ağ hatasında FIRLATMAZ: `{ data: null, error }` döner (FunctionsFetchError / FunctionsHttpError).
  it('FunctionsFetchError (ağ) ODEME_AG_HATASI; belirsiz işareti yok (order-validate salt okur); mesaj sızmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: null, error: { name: 'FunctionsFetchError', message: 'ali@example.com' } }),
    })
    const sonuc = await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)
    expect(sonuc).toEqual({ tur: 'hata', kod: 'ODEME_AG_HATASI', sozlukAnahtari: 'odeme.hata.ag' })
  })

  it('FunctionsHttpError 500: SEPET_DOGRULAMA_BASARISIZ + httpDurum; message/details sızmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({
        data: null,
        error: { name: 'FunctionsHttpError', message: 'ali@example.com', details: 'ali@example.com', context: { status: 500 } },
      }),
    })
    const sonuc = await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)
    expect(sonuc).toEqual({
      tur: 'hata',
      kod: 'SEPET_DOGRULAMA_BASARISIZ',
      sozlukAnahtari: 'odeme.hata.sepet_dogrulama_basarisiz',
      httpDurum: 500,
    })
    expect(JSON.stringify(sonuc)).not.toContain('ali@example.com')
  })

  it('FunctionsHttpError 401: ayrı kod OTURUM_YOK', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: null, error: { name: 'FunctionsHttpError', context: { status: 401 } } }),
    })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toEqual({
      tur: 'hata',
      kod: 'OTURUM_YOK',
      sozlukAnahtari: 'odeme.hata.oturum_yok',
      httpDurum: 401,
    })
  })

  it('tanınmayan hata nesnesi (ad yok) genel red sayılır', async () => {
    const s = sahteIstemci({ 'order-validate': async () => ({ data: null, error: 'bozuk' }) })
    expect(await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)).toMatchObject({ tur: 'hata', kod: 'SEPET_DOGRULAMA_BASARISIZ' })
  })

  it('invoke fırlatırsa (ek senaryo: sahte fırlatır) ODEME_AG_HATASI; mesaj sızmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => {
        throw new Error('fetch failed ali@example.com')
      },
    })
    const sonuc = await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)
    expect(sonuc).toEqual({ tur: 'hata', kod: 'ODEME_AG_HATASI', sozlukAnahtari: 'odeme.hata.ag' })
  })
})

describe('odemeGonder: sıra, tutar otoritesi ve yanıt çözümü', () => {
  it('kip açık: önce order-validate, sonra iyzico-payment; tutar sunucunun genel toplamı, fiyatlar sunucudan', async () => {
    const s = TAMAM_ISTEMCI()
    const sonuc = await odemeGonder(s.istemci, ACIK, GIRDI)
    expect(s.cagrilar).toEqual(['order-validate', 'iyzico-payment'])
    expect(sonuc).toEqual({
      tur: 'tamam',
      orderId: 'o1',
      paymentPageUrl: 'https://pay.example.com/x',
      checkoutFormContent: '<div>form</div>',
      token: 'tok1',
      amount: 320,
    })
    const govde = s.govdeler[1]
    expect(govde?.amount).toBe(320)
    expect(govde?.cartItems).toEqual([
      { product_id: 'p1', quantity: 2, price: 150, product_name: 'Ürün', product_image_url: null },
    ])
  })

  it('genel toplam sunucudan gelmezse açık hata, iyzico-payment çağrılmaz (istemci toplamaz)', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti({ totals: { subtotal: 300, subtotal_cents: 30000 } }), error: null }),
      'iyzico-payment': async () => ({ data: odemeYaniti(), error: null }),
    })
    const sonuc = await odemeGonder(s.istemci, ACIK, GIRDI)
    expect(sonuc).toEqual({ tur: 'hata', kod: 'SERVER_GRAND_TOTAL_MISSING', sozlukAnahtari: 'odeme.hata.sunucu_toplami_yok' })
    expect(s.cagrilar).toEqual(['order-validate'])
  })

  it('mismatches doluysa iyzico-payment çağrılmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({
        data: dogrulamaYaniti({ ok: false, mismatches: [{ product_id: 'p1', had: 140, expected: 150, price_list_id: null }] }),
        error: null,
      }),
      'iyzico-payment': async () => ({ data: odemeYaniti(), error: null }),
    })
    const sonuc = await odemeGonder(s.istemci, ACIK, GIRDI)
    expect(sonuc).toMatchObject({ tur: 'hata', kod: 'PRICE_MISMATCH', urunIdleri: ['p1'] })
    expect(s.cagrilar).toEqual(['order-validate'])
  })

  it('stock_issues doluysa (gerçek biçim: istenen 2, stokta 1, sunucu adedi 1e düşürür) STOCK_ISSUE, iyzico-payment çağrılmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({
        data: dogrulamaYaniti({
          ok: false,
          items: [{ product_id: 'p1', quantity: 1, unit_price: 150, price_list_id: 'pl1' }],
          stock_issues: [{ product_id: 'p1', requested: 2, available: 1 }],
          totals: { subtotal: 150, subtotal_cents: 15000, grand_total: 170 },
        }),
        error: null,
      }),
      'iyzico-payment': async () => ({ data: odemeYaniti(), error: null }),
    })
    const sonuc = await odemeGonder(s.istemci, ACIK, GIRDI)
    expect(sonuc).toMatchObject({ tur: 'hata', kod: 'STOCK_ISSUE', urunIdleri: ['p1'] })
    expect(s.cagrilar).toEqual(['order-validate'])
  })

  it('yasal onay eksikse istek kurulmaz, iyzico-payment çağrılmaz', async () => {
    const s = TAMAM_ISTEMCI()
    const sonuc = await odemeGonder(s.istemci, ACIK, { ...GIRDI, yasalOnaylar: { ...GIRDI.yasalOnaylar, kvkk: false } })
    expect(sonuc).toMatchObject({ tur: 'hata', kod: 'LEGAL_CONSENT_MISSING', eksikOnaylar: ['kvkk'] })
    expect(s.cagrilar).toEqual(['order-validate'])
  })

  it('order-validate boş cevapta ORDER_VALIDATE_EMPTY_RESPONSE taşınır, iyzico-payment çağrılmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: null, error: null }),
      'iyzico-payment': async () => ({ data: odemeYaniti(), error: null }),
    })
    expect(await odemeGonder(s.istemci, ACIK, GIRDI)).toMatchObject({ tur: 'hata', kod: 'ORDER_VALIDATE_EMPTY_RESPONSE' })
    expect(s.cagrilar).toEqual(['order-validate'])
  })

  it('FunctionsHttpError 400 + izinli kod: ODEME_ISTEGI_BASARISIZ, httpDurum ve sunucuKodu taşınır; message/details sızmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => ({
        data: null,
        error: { name: 'FunctionsHttpError', message: 'ali@example.com', details: 'ali@example.com', code: 'AMOUNT_MISMATCH', context: { status: 400 } },
      }),
    })
    const sonuc = await odemeGonder(s.istemci, ACIK, GIRDI)
    expect(sonuc).toEqual({
      tur: 'hata',
      kod: 'ODEME_ISTEGI_BASARISIZ',
      sozlukAnahtari: 'odeme.hata.istek_basarisiz',
      httpDurum: 400,
      sunucuKodu: 'AMOUNT_MISMATCH',
    })
    expect(JSON.stringify(sonuc)).not.toContain('ali@example.com')
  })

  it('izin listesinde olmayan error.code okunmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => ({
        data: null,
        error: { name: 'FunctionsHttpError', code: 'ali@example.com', context: { status: 500 } },
      }),
    })
    const sonuc = await odemeGonder(s.istemci, ACIK, GIRDI)
    expect(sonuc).toEqual({
      tur: 'hata',
      kod: 'ODEME_ISTEGI_BASARISIZ',
      sozlukAnahtari: 'odeme.hata.istek_basarisiz',
      httpDurum: 500,
    })
  })

  it('iyzico-payment 401: OTURUM_YOK', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => ({ data: null, error: { name: 'FunctionsHttpError', context: { status: 401 } } }),
    })
    expect(await odemeGonder(s.istemci, ACIK, GIRDI)).toMatchObject({ tur: 'hata', kod: 'OTURUM_YOK' })
  })

  it('iyzico-payment FunctionsFetchError (ağ): ODEME_AG_HATASI ve sonuç BELİRSİZ işaretli', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => ({ data: null, error: { name: 'FunctionsFetchError', message: 'x' } }),
    })
    expect(await odemeGonder(s.istemci, ACIK, GIRDI)).toEqual({
      tur: 'hata',
      kod: 'ODEME_AG_HATASI',
      sozlukAnahtari: 'odeme.hata.ag',
      belirsiz: true,
    })
  })

  it('iyzico-payment fırlatırsa (ek senaryo) ODEME_AG_HATASI ve belirsiz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => {
        throw new Error('fetch failed')
      },
    })
    expect(await odemeGonder(s.istemci, ACIK, GIRDI)).toMatchObject({ tur: 'hata', kod: 'ODEME_AG_HATASI', belirsiz: true })
  })

  describe('gorulenToplam: kullanıcının onayladığı toplam ile sunucu toplamı', () => {
    it('0,01e kadar sapma kabul (320,01), ödeme gider', async () => {
      const s = TAMAM_ISTEMCI()
      expect((await odemeGonder(s.istemci, ACIK, { ...GIRDI, gorulenToplam: 320.01 })).tur).toBe('tamam')
    })

    it('0,01den fazla sapmada TUTAR_DEGISTI + yeni toplam; iyzico-payment çağrılmaz', async () => {
      const s = TAMAM_ISTEMCI()
      const sonuc = await odemeGonder(s.istemci, ACIK, { ...GIRDI, gorulenToplam: 300 })
      expect(sonuc).toEqual({ tur: 'hata', kod: 'TUTAR_DEGISTI', sozlukAnahtari: 'odeme.hata.tutar_degisti', yeniToplam: 320 })
      expect(s.cagrilar).toEqual(['order-validate'])
    })

    it.each([
      ['NaN', Number.NaN],
      ['sonsuz', Infinity],
    ])('gorulenToplam %s ise TUTAR_DEGISTI (bozuk girdi uyuşmuş sayılmaz)', async (_ad, deger) => {
      const s = TAMAM_ISTEMCI()
      expect(await odemeGonder(s.istemci, ACIK, { ...GIRDI, gorulenToplam: deger })).toMatchObject({ tur: 'hata', kod: 'TUTAR_DEGISTI' })
      expect(s.cagrilar).toEqual(['order-validate'])
    })
  })

  it.each([
    ['dize', '320'],
    ['null', null],
    ['sıfır', 0],
    ['negatif', -5],
  ])('grand_total %s: SERVER_GRAND_TOTAL_MISSING, iyzico-payment çağrılmaz', async (_ad, deger) => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti({ totals: { subtotal: 300, grand_total: deger } }), error: null }),
      'iyzico-payment': async () => ({ data: odemeYaniti(), error: null }),
    })
    expect(await odemeGonder(s.istemci, ACIK, GIRDI)).toMatchObject({ tur: 'hata', kod: 'SERVER_GRAND_TOTAL_MISSING' })
    expect(s.cagrilar).toEqual(['order-validate'])
  })

  it('grand_total kalem toplamının altında (250 < 300): istek kurulmaz (PAYMENT_AMOUNT_MISMATCH), iyzico-payment çağrılmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti({ totals: { subtotal: 300, grand_total: 250 } }), error: null }),
      'iyzico-payment': async () => ({ data: odemeYaniti(), error: null }),
    })
    const sonuc = await odemeGonder(s.istemci, ACIK, { ...GIRDI, gorulenToplam: 250 })
    expect(sonuc).toMatchObject({ tur: 'hata', kod: 'PAYMENT_AMOUNT_MISMATCH' })
    expect(s.cagrilar).toEqual(['order-validate'])
  })

  it('art arda iki odemeGonder iki ayrı ödeme isteği üretir: çift gönderim kilidi adaptörde YOK, çağıranın sözleşmesi', async () => {
    const s = TAMAM_ISTEMCI()
    await odemeGonder(s.istemci, ACIK, GIRDI)
    await odemeGonder(s.istemci, ACIK, GIRDI)
    expect(s.cagrilar).toEqual(['order-validate', 'iyzico-payment', 'order-validate', 'iyzico-payment'])
  })

  it.each([
    ['data yok', { data: null }],
    ['data nesne değil', { data: 'x' }],
    ['status success değil', odemeYaniti({ status: 'failure' })],
    ['orderId yok', odemeYaniti({ orderId: undefined })],
    ['orderId boş', odemeYaniti({ orderId: '' })],
    ['hiçbir yönlendirme alanı yok', odemeYaniti({ checkoutFormContent: undefined, paymentPageUrl: undefined, token: undefined })],
    ['paymentPageUrl http (https değil)', odemeYaniti({ paymentPageUrl: 'http://pay.example.com/x' })],
    ['paymentPageUrl kullanıcı bilgili', odemeYaniti({ paymentPageUrl: 'https://kullanici:parola@pay.example.com/x' })],
    ['paymentPageUrl yalnız kullanıcı adlı', odemeYaniti({ paymentPageUrl: 'https://kullanici@pay.example.com/x' })],
    ['paymentPageUrl ayrıştırılamaz', odemeYaniti({ paymentPageUrl: 'https://' })],
    ['paymentPageUrl şemasız', odemeYaniti({ paymentPageUrl: '//pay.example.com/x' })],
    ['yalnız boş dizeler (hiçbir yönlendirme yok)', odemeYaniti({ checkoutFormContent: '', paymentPageUrl: '', token: '' })],
    ['paymentPageUrl dize değil', odemeYaniti({ paymentPageUrl: 5 })],
    ['token dize değil', odemeYaniti({ token: 7 })],
  ])('bozuk ödeme yanıtı (%s): PAYMENT_RESPONSE_INVALID', async (_ad, yanit) => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => ({ data: yanit, error: null }),
    })
    expect(await odemeGonder(s.istemci, ACIK, GIRDI)).toEqual({
      tur: 'hata',
      kod: 'PAYMENT_RESPONSE_INVALID',
      sozlukAnahtari: 'odeme.hata.odeme_yaniti_gecersiz',
      belirsiz: true,
    })
  })

  it('izinli host listesi adaptörün işi değil: yabancı hostlu https adresi geçer (host denetimi Edge/CSP)', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => ({ data: odemeYaniti({ paymentPageUrl: 'https://baska-host.example.org/odeme' }), error: null }),
    })
    expect(await odemeGonder(s.istemci, ACIK, GIRDI)).toMatchObject({ tur: 'tamam', paymentPageUrl: 'https://baska-host.example.org/odeme' })
  })

  it('boş dize alanları null sayılır; kalan alan yeterliyse başarı', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => ({ data: odemeYaniti({ checkoutFormContent: '', paymentPageUrl: '' }), error: null }),
    })
    expect(await odemeGonder(s.istemci, ACIK, GIRDI)).toMatchObject({ tur: 'tamam', paymentPageUrl: null, checkoutFormContent: null, token: 'tok1' })
  })

  it('yalnız token yeterli bir yönlendirme alanıdır; eksik alanlar null döner', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => ({ data: odemeYaniti({ checkoutFormContent: undefined, paymentPageUrl: undefined }), error: null }),
    })
    expect(await odemeGonder(s.istemci, ACIK, GIRDI)).toEqual({
      tur: 'tamam',
      orderId: 'o1',
      paymentPageUrl: null,
      checkoutFormContent: null,
      token: 'tok1',
      amount: 320,
    })
  })
})
