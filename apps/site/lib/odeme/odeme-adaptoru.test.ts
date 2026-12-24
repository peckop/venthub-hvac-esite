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
  it('kullanıcı JWT’li invoke ile order-validate çağırır ve tel kalemlerini eşler', async () => {
    const s = TAMAM_ISTEMCI()
    const sonuc = await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)
    expect(s.cagrilar).toEqual(['order-validate'])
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

  it('invoke hata döndürürse SEPET_DOGRULAMA_BASARISIZ; hata ayrıntısı sonuca girmez', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: null, error: { message: 'ali@example.com 401', name: 'FunctionsHttpError' } }),
    })
    const sonuc = await sunucuSepetiDogrula(s.istemci, ACIK, KALEMLER)
    expect(sonuc).toEqual({ tur: 'hata', kod: 'SEPET_DOGRULAMA_BASARISIZ', sozlukAnahtari: 'odeme.hata.sepet_dogrulama_basarisiz' })
    expect(JSON.stringify(sonuc)).not.toContain('ali@example.com')
  })

  it('invoke fırlatırsa (ağ yok) ODEME_AG_HATASI; mesaj sızmaz', async () => {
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
        data: dogrulamaYaniti({ mismatches: [{ product_id: 'p1', had: 140, expected: 150, price_list_id: null }] }),
        error: null,
      }),
      'iyzico-payment': async () => ({ data: odemeYaniti(), error: null }),
    })
    const sonuc = await odemeGonder(s.istemci, ACIK, GIRDI)
    expect(sonuc).toMatchObject({ tur: 'hata', kod: 'PRICE_MISMATCH', urunIdleri: ['p1'] })
    expect(s.cagrilar).toEqual(['order-validate'])
  })

  it('stock_issues doluysa iyzico-payment çağrılmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({
        data: dogrulamaYaniti({ stock_issues: [{ product_id: 'p1', requested: 2, available: 0 }] }),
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

  it('iyzico-payment invoke hatası: ODEME_ISTEGI_BASARISIZ, ayrıntı sızmaz', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => ({ data: null, error: { message: 'AMOUNT_MISMATCH ali@example.com' } }),
    })
    const sonuc = await odemeGonder(s.istemci, ACIK, GIRDI)
    expect(sonuc).toEqual({ tur: 'hata', kod: 'ODEME_ISTEGI_BASARISIZ', sozlukAnahtari: 'odeme.hata.istek_basarisiz' })
  })

  it('iyzico-payment fırlatırsa (ağ yok) ODEME_AG_HATASI', async () => {
    const s = sahteIstemci({
      'order-validate': async () => ({ data: dogrulamaYaniti(), error: null }),
      'iyzico-payment': async () => {
        throw new Error('fetch failed')
      },
    })
    expect(await odemeGonder(s.istemci, ACIK, GIRDI)).toMatchObject({ tur: 'hata', kod: 'ODEME_AG_HATASI' })
  })

  it.each([
    ['data yok', { data: null }],
    ['data nesne değil', { data: 'x' }],
    ['status success değil', odemeYaniti({ status: 'failure' })],
    ['orderId yok', odemeYaniti({ orderId: undefined })],
    ['orderId boş', odemeYaniti({ orderId: '' })],
    ['hiçbir yönlendirme alanı yok', odemeYaniti({ checkoutFormContent: undefined, paymentPageUrl: undefined, token: undefined })],
    ['paymentPageUrl http (https değil)', odemeYaniti({ paymentPageUrl: 'http://pay.example.com/x' })],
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
    })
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
    })
  })
})
