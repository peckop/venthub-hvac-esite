import { describe, expect, it } from 'vitest'

import { FIYAT_YENILEME_EN_COK, type FiyatListesi, type FiyatSatiri, listeFiyatiSec, aramaYazisi, urunAra, urunFiyatlariniOku, URUN_ARAMA_SINIRI } from './urun-arama'
import { type KayitliIstek, sahteIstemci } from './test-istemcisi'

const KIRACI = '11111111-1111-4111-8111-111111111111'
const URUN = '22222222-2222-4222-8222-222222222222'
const LISTE = '33333333-3333-4333-8333-333333333333'
const SIMDI = new Date('2026-12-31T09:00:00Z')

describe('aramaYazisi', () => {
  it('ayraç ve joker karakterlerini atar, kısa ve uzun yazıyı reddeder', () => {
    expect(aramaYazisi('  lineo  ')).toBe('lineo')
    expect(aramaYazisi('a%b_c,d(e)')).toBe('a b c d e')
    expect(aramaYazisi('a')).toBeNull()
    expect(aramaYazisi('x'.repeat(61))).toBeNull()
    expect(aramaYazisi(5)).toBeNull()
    expect(aramaYazisi('%%')).toBeNull()
  })
})

const L_HERKES: FiyatListesi = { id: 'L1', userType: 'individual' }
const L_BAYI: FiyatListesi = { id: 'L2', userType: 'dealer' }
const satir = (ek: Partial<FiyatSatiri>): FiyatSatiri => ({ productId: 'P', priceListId: 'L1', net: 100, validFrom: null, validUntil: null, ...ek })

describe('listeFiyatiSec: product_prices TRY net liste fiyatı', () => {
  it('aday yoksa null (0 yazılmaz): boş, sıfır/eksi/boş net, bilinmeyen liste', () => {
    expect(listeFiyatiSec([], [L_HERKES], SIMDI)).toBeNull()
    expect(listeFiyatiSec([satir({ net: 0 })], [L_HERKES], SIMDI)).toBeNull()
    expect(listeFiyatiSec([satir({ net: -5 })], [L_HERKES], SIMDI)).toBeNull()
    expect(listeFiyatiSec([satir({ net: null })], [L_HERKES], SIMDI)).toBeNull()
    expect(listeFiyatiSec([satir({ priceListId: 'YOK' })], [L_HERKES], SIMDI)).toBeNull()
  })

  it('geçerlilik penceresi bugünü kapsamalı: gelecekte başlayan ve süresi geçen satır seçilmez', () => {
    expect(listeFiyatiSec([satir({ validFrom: '2027-01-01T00:00:00Z' })], [L_HERKES], SIMDI)).toBeNull()
    expect(listeFiyatiSec([satir({ validUntil: '2026-12-30T00:00:00Z' })], [L_HERKES], SIMDI)).toBeNull()
    expect(listeFiyatiSec([satir({ validFrom: '2026-12-01T00:00:00Z', validUntil: '2027-01-31T00:00:00Z', net: 80 })], [L_HERKES], SIMDI)).toBe(80)
  })

  it('önce herkese açık liste, sonra en yeni başlangıç', () => {
    expect(listeFiyatiSec([satir({ priceListId: 'L2', net: 70 }), satir({ priceListId: 'L1', net: 90 })], [L_HERKES, L_BAYI], SIMDI)).toBe(90)
    expect(listeFiyatiSec([satir({ validFrom: '2026-01-01T00:00:00Z', net: 60 }), satir({ validFrom: '2026-06-01T00:00:00Z', net: 65 })], [L_HERKES], SIMDI)).toBe(65)
    expect(listeFiyatiSec([satir({ priceListId: 'L2', net: 70 })], [L_HERKES, L_BAYI], SIMDI)).toBe(70)
  })
})

describe('urunFiyatlariniOku (STS-172: fiyatları listeden yenile)', () => {
  const DIGER = '44444444-4444-4444-8444-444444444444'
  const fiyatli = { products: [{ id: URUN }, { id: DIGER }], price_lists: [{ id: LISTE, user_type: 'individual' }], product_prices: [{ product_id: URUN, price_list_id: LISTE, net_price: 210.75, valid_from: null, valid_until: null }] }

  it('geçersiz kiracı ya da girdide ağa çıkmaz: kiracısız yetkisiz; dizi olmayan, UUID olmayan ve sınırı aşan girdi okunamadı', async () => {
    const istekler: KayitliIstek[] = []
    const s = sahteIstemci({}, istekler)
    expect(await urunFiyatlariniOku(s, null, [URUN])).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await urunFiyatlariniOku(s, 'x', [URUN])).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await urunFiyatlariniOku(s, KIRACI, URUN)).toEqual({ ok: false, kod: 'okunamadi' })
    expect(await urunFiyatlariniOku(s, KIRACI, ['x'])).toEqual({ ok: false, kod: 'okunamadi' })
    expect(await urunFiyatlariniOku(s, KIRACI, [5])).toEqual({ ok: false, kod: 'okunamadi' })
    expect(await urunFiyatlariniOku(s, KIRACI, Array.from({ length: FIYAT_YENILEME_EN_COK + 1 }, () => URUN))).toEqual({ ok: false, kod: 'okunamadi' })
    expect(istekler).toHaveLength(0)
  })

  it('boş dizi ağa çıkmadan boş harita verir; fiyatı olan ürün haritada, olmayan ürün YOK (0 yazılmaz); tekrarlı kimlik tek sorgu', async () => {
    const istekler: KayitliIstek[] = []
    expect(await urunFiyatlariniOku(sahteIstemci({}, istekler), KIRACI, [])).toEqual({ ok: true, fiyatlar: {} })
    expect(istekler).toHaveLength(0)
    const s = sahteIstemci(fiyatli, istekler)
    expect(await urunFiyatlariniOku(s, KIRACI, [URUN, DIGER, URUN], SIMDI)).toEqual({ ok: true, fiyatlar: { [URUN]: 210.75 } })
    const urun = istekler.find((i) => i.yol === 'products')
    expect(urun?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(urun?.sorgu.searchParams.get('deleted_at')).toBe('is.null')
    expect(urun?.sorgu.searchParams.get('status')).toBe('neq.archived')
    expect(urun?.sorgu.searchParams.get('select')).toBe('id')
    expect(urun?.sorgu.searchParams.get('id')).toBe(`in.(${URUN},${DIGER})`)
    expect(istekler.every((i) => i.yontem === 'GET')).toBe(true)
  })

  it('42501 yetkisiz, diğer hata ve ağ kopması okunamadı; ayrıntı sızmaz', async () => {
    expect(await urunFiyatlariniOku(sahteIstemci({ products: { kod: '42501' } }), KIRACI, [URUN], SIMDI)).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await urunFiyatlariniOku(sahteIstemci({ products: { kod: 'XX000', durum: 500 } }), KIRACI, [URUN], SIMDI)).toEqual({ ok: false, kod: 'okunamadi' })
    expect(await urunFiyatlariniOku(sahteIstemci({}, [], true), KIRACI, [URUN], SIMDI)).toEqual({ ok: false, kod: 'okunamadi' })
    expect(await urunFiyatlariniOku(sahteIstemci({ ...fiyatli, product_prices: { kod: 'XX000', durum: 500 } }), KIRACI, [URUN], SIMDI)).toEqual({ ok: false, kod: 'okunamadi' })
  })
})

describe('urunAra', () => {
  it('kiracısız ya da geçersiz kiracıda ağa çıkmaz ve yetkisiz döner', async () => {
    const istekler: KayitliIstek[] = []
    const s = sahteIstemci({}, istekler)
    expect(await urunAra(s, null, 'lineo')).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await urunAra(s, 'x', 'lineo')).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
  })

  it('kısa yazıda ağa çıkmadan boş liste verir', async () => {
    const istekler: KayitliIstek[] = []
    expect(await urunAra(sahteIstemci({}, istekler), KIRACI, 'a')).toEqual({ ok: true, urunler: [] })
    expect(istekler).toHaveLength(0)
  })

  it('kiracıyı süzer, silinmiş ve arşivliyi dışlar, maliyet ve products.price İSTEMEZ, fiyatı product_prices net_price\'tan alır', async () => {
    const istekler: KayitliIstek[] = []
    const s = sahteIstemci(
      {
        products: [{ id: URUN, name: 'Lineo 60', sku: 'LN-60', brand: 'Venthub', tax_rate: 20, stock_qty: 4 }],
        price_lists: [{ id: LISTE, user_type: 'individual' }],
        product_prices: [{ product_id: URUN, price_list_id: LISTE, net_price: 125.5, valid_from: null, valid_until: null }],
      },
      istekler,
    )
    const sonuc = await urunAra(s, KIRACI, 'lineo', SIMDI)
    expect(sonuc).toEqual({ ok: true, urunler: [{ id: URUN, ad: 'Lineo 60', kod: 'LN-60', marka: 'Venthub', fiyat: 125.5, kdv: 20, stok: 4 }] })
    const urun = istekler.find((i) => i.yol === 'products')
    expect(urun?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(urun?.sorgu.searchParams.get('deleted_at')).toBe('is.null')
    expect(urun?.sorgu.searchParams.get('status')).toBe('neq.archived')
    expect(urun?.sorgu.searchParams.get('limit')).toBe(String(URUN_ARAMA_SINIRI))
    const secim = urun?.sorgu.searchParams.get('select') ?? ''
    for (const yasak of ['purchase_price', 'cost_in_base', 'last_purchase_cost', 'supplier_name', 'price,', '*']) expect(secim).not.toContain(yasak)
    const pp = istekler.find((i) => i.yol === 'product_prices')
    expect(pp?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(pp?.sorgu.searchParams.get('is_active')).toBe('eq.true')
    expect(pp?.sorgu.searchParams.get('currency')).toBe('eq.TRY')
    expect(pp?.sorgu.searchParams.get('select') ?? '').not.toMatch(/gross|base_price|sale_price|\*/)
    const pl = istekler.find((i) => i.yol === 'price_lists')
    expect(pl?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(pl?.sorgu.searchParams.get('is_active')).toBe('eq.true')
  })

  it('liste fiyatı bulunamayan ürün fiyatsız gelir (null, 0 değil); KDV ve stok boşsa güvenli varsayılan; bozuk satır atılır', async () => {
    const s = sahteIstemci({
      products: [{ id: URUN, name: 'Fiyatsız', sku: null, brand: null, tax_rate: null, stock_qty: null }, { id: 'bozuk', name: 'x' }, { id: URUN, name: 5 }],
      price_lists: [{ id: LISTE, user_type: 'individual' }],
      product_prices: [],
    })
    expect(await urunAra(s, KIRACI, 'fiyat', SIMDI)).toEqual({ ok: true, urunler: [{ id: URUN, ad: 'Fiyatsız', kod: '', marka: '', fiyat: null, kdv: 20, stok: null }] })
  })

  it('aktif fiyat listesi yoksa fiyatlar boş gelir ama ürünler listelenir', async () => {
    const s = sahteIstemci({ products: [{ id: URUN, name: 'Lineo', sku: 'L', brand: 'V', tax_rate: 10, stock_qty: 1 }], price_lists: [] })
    expect(await urunAra(s, KIRACI, 'lineo', SIMDI)).toEqual({ ok: true, urunler: [{ id: URUN, ad: 'Lineo', kod: 'L', marka: 'V', fiyat: null, kdv: 10, stok: 1 }] })
  })

  it('42501 yetkisiz (ürün, liste ya da fiyat okumasında), diğer hata ve ağ kopması okunamadı; ayrıntı sızmaz', async () => {
    expect(await urunAra(sahteIstemci({ products: { kod: '42501' } }), KIRACI, 'lineo')).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await urunAra(sahteIstemci({ products: { kod: 'XX000', durum: 500 } }), KIRACI, 'lineo')).toEqual({ ok: false, kod: 'okunamadi' })
    expect(await urunAra(sahteIstemci({}, [], true), KIRACI, 'lineo')).toEqual({ ok: false, kod: 'okunamadi' })
    const urunler = { products: [{ id: URUN, name: 'Lineo', sku: 'L', brand: 'V', tax_rate: 20, stock_qty: 1 }] }
    expect(await urunAra(sahteIstemci({ ...urunler, price_lists: { kod: '42501' } }), KIRACI, 'lineo', SIMDI)).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await urunAra(sahteIstemci({ ...urunler, price_lists: [{ id: LISTE, user_type: 'individual' }], product_prices: { kod: 'XX000', durum: 500 } }), KIRACI, 'lineo', SIMDI)).toEqual({ ok: false, kod: 'okunamadi' })
  })
})
