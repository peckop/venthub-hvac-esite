import { describe, expect, it } from 'vitest'

import { carileriOku, kurlariOku, projeleriOku, yerleriOku, yetkilileriOku } from './musteri-okuma'
import { type KayitliIstek, sahteIstemci } from './test-istemcisi'

const KIRACI = '11111111-1111-4111-8111-111111111111'
const CARI = '22222222-2222-4222-8222-222222222222'
const YET = '33333333-3333-4333-8333-333333333333'
const PRJ = '44444444-4444-4444-8444-444444444444'
const YER = '55555555-5555-4555-8555-555555555555'

describe('carileriOku', () => {
  it('kiracıyı ve pasif olmayanı süzer, mali alan İSTEMEZ, bozuk satırı atar', async () => {
    const istekler: KayitliIstek[] = []
    const s = sahteIstemci({ cari: [{ id: CARI, kod: 'C-1', unvan: ' Kaya Mekanik ', para: 'USD', uyari: ' Vadesi geçmiş ' }, { id: 'bozuk', unvan: 'x' }, { id: CARI, unvan: '  ' }] }, istekler)
    expect(await carileriOku(s, KIRACI)).toEqual({ durum: 'tamam', veri: [{ id: CARI, kod: 'C-1', unvan: 'Kaya Mekanik', para: 'USD', uyari: 'Vadesi geçmiş' }] })
    const i = istekler[0]
    expect(i?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(i?.sorgu.searchParams.get('pasif')).toBe('eq.false')
    expect(i?.sorgu.searchParams.get('limit')).toBe('500')
    for (const yasak of ['vergi_no', 'vergi_dairesi', 'fatura', '*']) expect(i?.sorgu.searchParams.get('select') ?? '').not.toContain(yasak)
  })

  it('para kodu geçersizse TRY; uyarı boşsa null', async () => {
    const s = sahteIstemci({ cari: [{ id: CARI, kod: null, unvan: 'A', para: 'tl', uyari: '' }] })
    expect(await carileriOku(s, KIRACI)).toEqual({ durum: 'tamam', veri: [{ id: CARI, kod: '', unvan: 'A', para: 'TRY', uyari: null }] })
  })

  it('kiracısız ağa çıkmaz (yetkisiz); 42501 yetkisiz; başka hata ve ağ kopması ölçülemedi', async () => {
    const istekler: KayitliIstek[] = []
    expect(await carileriOku(sahteIstemci({}, istekler), null)).toEqual({ durum: 'yetkisiz' })
    expect(await carileriOku(sahteIstemci({}, istekler), 'x')).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
    expect(await carileriOku(sahteIstemci({ cari: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await carileriOku(sahteIstemci({ cari: { kod: 'XX000', durum: 500 } }), KIRACI)).toEqual({ durum: 'olculemedi' })
    expect(await carileriOku(sahteIstemci({}, [], true), KIRACI)).toEqual({ durum: 'olculemedi' })
  })

  it('kayıtlı cari yoksa tamam ve boş liste (olculemedi değil)', async () => {
    expect(await carileriOku(sahteIstemci({ cari: [] }), KIRACI)).toEqual({ durum: 'tamam', veri: [] })
  })
})

describe('yetkilileriOku', () => {
  it('cariye ve kiracıya göre süzer; birincil önce sıralanır; adsız yetkili atılır', async () => {
    const istekler: KayitliIstek[] = []
    const s = sahteIstemci({ cari_yetkili: [{ id: YET, ad: ' Ayşe Kaya ', unvan: 'Satınalma', birincil: true }, { id: YET, ad: null, unvan: 'x', birincil: false }] }, istekler)
    expect(await yetkilileriOku(s, KIRACI, CARI)).toEqual({ durum: 'tamam', veri: [{ id: YET, ad: 'Ayşe Kaya', unvan: 'Satınalma', birincil: true }] })
    const i = istekler[0]
    expect(i?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(i?.sorgu.searchParams.get('cari_id')).toBe(`eq.${CARI}`)
    expect(i?.sorgu.searchParams.get('order')).toBe('birincil.desc,ad.asc')
    for (const yasak of ['tel', 'eposta', '*']) expect(i?.sorgu.searchParams.get('select') ?? '').not.toContain(yasak)
  })

  it('geçersiz cari kimliği ağa çıkmadan boş döner; hata durumları ayrı', async () => {
    const istekler: KayitliIstek[] = []
    expect(await yetkilileriOku(sahteIstemci({}, istekler), KIRACI, 'x')).toEqual({ durum: 'tamam', veri: [] })
    expect(await yetkilileriOku(sahteIstemci({}, istekler), KIRACI, undefined)).toEqual({ durum: 'tamam', veri: [] })
    expect(istekler).toHaveLength(0)
    expect(await yetkilileriOku(sahteIstemci({}, istekler), null, CARI)).toEqual({ durum: 'yetkisiz' })
    expect(await yetkilileriOku(sahteIstemci({ cari_yetkili: { kod: '42501' } }), KIRACI, CARI)).toEqual({ durum: 'yetkisiz' })
    expect(await yetkilileriOku(sahteIstemci({}, [], true), KIRACI, CARI)).toEqual({ durum: 'olculemedi' })
  })
})

describe('projeleriOku', () => {
  it('kiracıyı süzer, adsız kaydı atar', async () => {
    const istekler: KayitliIstek[] = []
    const s = sahteIstemci({ proje: [{ id: PRJ, kod: 'PRJ-2', ad: 'Fabrika A' }, { id: PRJ, kod: 'x', ad: '' }] }, istekler)
    expect(await projeleriOku(s, KIRACI)).toEqual({ durum: 'tamam', veri: [{ id: PRJ, kod: 'PRJ-2', ad: 'Fabrika A' }] })
    expect(istekler[0]?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
  })
  it('yetkisiz ve ölçülemedi ayrı', async () => {
    expect(await projeleriOku(sahteIstemci({ proje: { kod: '42501' } }), KIRACI)).toEqual({ durum: 'yetkisiz' })
    expect(await projeleriOku(sahteIstemci({}, [], true), KIRACI)).toEqual({ durum: 'olculemedi' })
  })
})

describe('yerleriOku', () => {
  it('proje yoksa kiracının yerleri; proje varsa YALNIZ proje_yer bağlı yerler', async () => {
    const istekler: KayitliIstek[] = []
    const s = sahteIstemci({ yer: [{ id: YER, kod: 'Y-1', ad: 'Depo' }], proje_yer: [{ yer_id: YER }] }, istekler)
    expect(await yerleriOku(s, KIRACI, null)).toEqual({ durum: 'tamam', veri: [{ id: YER, kod: 'Y-1', ad: 'Depo' }] })
    expect(istekler.map((i) => i.yol)).toEqual(['yer'])
    istekler.length = 0
    expect(await yerleriOku(s, KIRACI, PRJ)).toEqual({ durum: 'tamam', veri: [{ id: YER, kod: 'Y-1', ad: 'Depo' }] })
    expect(istekler.map((i) => i.yol)).toEqual(['proje_yer', 'yer'])
    expect(istekler[0]?.sorgu.searchParams.get('proje_id')).toBe(`eq.${PRJ}`)
    expect(istekler[1]?.sorgu.searchParams.get('id')).toBe(`in.(${YER})`)
  })

  it('projeye bağlı yer yoksa yer okunmadan boş; geçersiz proje kimliği boş; hata durumları', async () => {
    const istekler: KayitliIstek[] = []
    expect(await yerleriOku(sahteIstemci({ proje_yer: [] }, istekler), KIRACI, PRJ)).toEqual({ durum: 'tamam', veri: [] })
    expect(istekler.map((i) => i.yol)).toEqual(['proje_yer'])
    expect(await yerleriOku(sahteIstemci({}, istekler), KIRACI, 'x')).toEqual({ durum: 'tamam', veri: [] })
    expect(await yerleriOku(sahteIstemci({ proje_yer: { kod: '42501' } }), KIRACI, PRJ)).toEqual({ durum: 'yetkisiz' })
    expect(await yerleriOku(sahteIstemci({ yer: { kod: 'XX000', durum: 500 } }), KIRACI, null)).toEqual({ durum: 'olculemedi' })
    expect(await yerleriOku(sahteIstemci({}, [], true), KIRACI, null)).toEqual({ durum: 'olculemedi' })
  })
})

describe('kurlariOku', () => {
  it('her para için ilk (en yeni) geçerli satırı alır; base TRY ve effective_date<=bugün süzülür; spread okunmaz', async () => {
    const istekler: KayitliIstek[] = []
    const s = sahteIstemci({ currency_rates: [{ quote_ccy: 'USD', rate: '43.25', effective_date: '2026-12-31', fetched_at: 'a' }, { quote_ccy: 'USD', rate: 40, effective_date: '2026-12-30', fetched_at: 'a' }, { quote_ccy: 'EUR', rate: 0, effective_date: '2026-12-31', fetched_at: 'a' }, { quote_ccy: 'EUR', rate: 51.5, effective_date: '2026-12-29', fetched_at: 'a' }] }, istekler)
    expect(await kurlariOku(s, KIRACI, '2026-12-31')).toEqual({ durum: 'tamam', veri: { USD: 43.25, EUR: 51.5 } })
    const i = istekler[0]
    expect(i?.sorgu.searchParams.get('tenant_id')).toBe(`eq.${KIRACI}`)
    expect(i?.sorgu.searchParams.get('base_ccy')).toBe('eq.TRY')
    expect(i?.sorgu.searchParams.get('effective_date')).toBe('lte.2026-12-31')
    expect(i?.sorgu.searchParams.get('select') ?? '').not.toContain('spread')
  })

  it('kuru olmayan para null; geçersiz bugün/kiracı ağa çıkmaz; hata durumları', async () => {
    expect(await kurlariOku(sahteIstemci({ currency_rates: [] }), KIRACI, '2026-12-31')).toEqual({ durum: 'tamam', veri: { USD: null, EUR: null } })
    const istekler: KayitliIstek[] = []
    expect(await kurlariOku(sahteIstemci({}, istekler), KIRACI, '31.12.2026')).toEqual({ durum: 'olculemedi' })
    expect(await kurlariOku(sahteIstemci({}, istekler), null, '2026-12-31')).toEqual({ durum: 'yetkisiz' })
    expect(istekler).toHaveLength(0)
    expect(await kurlariOku(sahteIstemci({ currency_rates: { kod: '42501' } }), KIRACI, '2026-12-31')).toEqual({ durum: 'yetkisiz' })
    expect(await kurlariOku(sahteIstemci({}, [], true), KIRACI, '2026-12-31')).toEqual({ durum: 'olculemedi' })
  })
})
