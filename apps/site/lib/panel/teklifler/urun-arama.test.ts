import { describe, expect, it } from 'vitest'

import { aramaYazisi, urunAra, URUN_ARAMA_SINIRI } from './urun-arama'
import { type KayitliIstek, sahteIstemci } from './test-istemcisi'

const KIRACI = '11111111-1111-4111-8111-111111111111'
const URUN = '22222222-2222-4222-8222-222222222222'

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

  it('kiracıyı süzer, silinmiş ve arşivliyi dışlar, maliyet sütunu İSTEMEZ, sınırı uygular', async () => {
    const istekler: KayitliIstek[] = []
    const s = sahteIstemci({ products: [{ id: URUN, name: 'Lineo 60', sku: 'LN-60', brand: 'Venthub', price: 125.5, tax_rate: 20, stock_qty: 4 }] }, istekler)
    const sonuc = await urunAra(s, KIRACI, 'lineo')
    expect(sonuc).toEqual({ ok: true, urunler: [{ id: URUN, ad: 'Lineo 60', kod: 'LN-60', marka: 'Venthub', fiyat: 125.5, kdv: 20, stok: 4 }] })
    const i = istekler[0]
    expect(i?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(i?.sorgu.searchParams.get('deleted_at')).toBe('is.null')
    expect(i?.sorgu.searchParams.get('status')).toBe('neq.archived')
    expect(i?.sorgu.searchParams.get('limit')).toBe(String(URUN_ARAMA_SINIRI))
    const secim = i?.sorgu.searchParams.get('select') ?? ''
    for (const yasak of ['purchase_price', 'cost_in_base', 'last_purchase_cost', 'supplier_name', '*']) expect(secim).not.toContain(yasak)
  })

  it('fiyatı ve KDV’si boş ürünü güvenli varsayılanla taşır; bozuk satırı atar', async () => {
    const s = sahteIstemci({ products: [{ id: URUN, name: 'Fiyatsız', sku: null, brand: null, price: null, tax_rate: null, stock_qty: null }, { id: 'bozuk', name: 'x' }, { id: URUN, name: 5 }] })
    expect(await urunAra(s, KIRACI, 'fiyat')).toEqual({ ok: true, urunler: [{ id: URUN, ad: 'Fiyatsız', kod: '', marka: '', fiyat: null, kdv: 20, stok: null }] })
  })

  it('42501 yetkisiz, diğer hata ve ağ kopması okunamadı; ayrıntı sızmaz', async () => {
    expect(await urunAra(sahteIstemci({ products: { kod: '42501' } }), KIRACI, 'lineo')).toEqual({ ok: false, kod: 'yetkisiz' })
    expect(await urunAra(sahteIstemci({ products: { kod: 'XX000', durum: 500 } }), KIRACI, 'lineo')).toEqual({ ok: false, kod: 'okunamadi' })
    expect(await urunAra(sahteIstemci({}, [], true), KIRACI, 'lineo')).toEqual({ ok: false, kod: 'okunamadi' })
  })
})
