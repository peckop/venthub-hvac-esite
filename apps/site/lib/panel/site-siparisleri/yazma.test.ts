import { describe, expect, it } from 'vitest'

import { sahteYazmaIstemcisi } from '../yazma-ortak/test-istemcisi'
import { siparisGecisiYaz } from './yazma'

const ID = '44444444-4444-4444-8444-444444444444'
const DAMGA = '2026-12-25T10:00:00.5+00:00'
const YENI = '2026-12-25T10:05:00.1+00:00'
const TAMAM = { data: { id: ID, updated_at: YENI }, error: null }
const istek = (ek: Record<string, unknown> = {}) => ({ oturumRolu: 'admin' as const, siparisId: ID, hedef: 'processing', neden: 'Ödeme doğrulandı', beklenen: DAMGA, ...ek })

describe('siparisGecisiYaz: RPC adı ve bağımsız değişkenler', () => {
  it.each([
    ['processing', 'siparis_hazirlaniyor'],
    ['delivered', 'siparis_teslim_edildi'],
    ['cancelled', 'siparis_iptal_odenmemis'],
  ])('%s → %s; ekranın okuduğu updated_at HAM metni p_beklenen_guncelleme olur', async (hedef, ad) => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await siparisGecisiYaz(istemci, istek({ hedef }))).toEqual({ ok: true, guncelleme: YENI })
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]).toEqual({ ad: ad, bagimsiz: { p_order_id: ID, p_neden: 'Ödeme doğrulandı', p_beklenen_guncelleme: DAMGA } })
  })
})

describe('siparisGecisiYaz: RPC çağrılmayan yollar (çağrı sayısı 0)', () => {
  it.each([['moderator'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s yetkisiz', async (rol) => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await siparisGecisiYaz(istemci, istek({ oturumRolu: rol }))).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(cagrilar).toHaveLength(0)
  })

  it.each([['confirmed'], ['shipped'], ['refunded'], [''], [null], ['toString']])('kapalı ya da bilinmeyen hedef %s', async (hedef) => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await siparisGecisiYaz(istemci, istek({ hedef }))).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { hedef: 'gecersiz' } } })
    expect(cagrilar).toHaveLength(0)
  })

  it.each([[''], ['   '], ['\n\t'], [null], [undefined]])('boş ya da yok neden %j', async (neden) => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    const s = await siparisGecisiYaz(istemci, istek({ neden }))
    expect(s.ok).toBe(false)
    expect(s.ok === false && s.hata.kod).toBe('dogrulama')
    expect(cagrilar).toHaveLength(0)
  })

  it('kimlik ya da beklenen damga biçimsizse', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await siparisGecisiYaz(istemci, istek({ siparisId: 'x' }))).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(await siparisGecisiYaz(istemci, istek({ beklenen: undefined }))).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(cagrilar).toHaveLength(0)
  })
})

describe('siparisGecisiYaz: hata yolları', () => {
  it.each([
    ['42501', 'yetkisiz'],
    ['P0002', 'yok'],
    ['P0409', 'eski'],
    ['P0422', 'gecis'],
    ['22023', 'kayit-yapilamadi'],
    ['', 'ag'],
  ])('%s → %s', async (code, kod) => {
    const { istemci } = sahteYazmaIstemcisi({ data: null, error: { code, message: 'ham ileti' } })
    const s = await siparisGecisiYaz(istemci, istek())
    expect(s.ok === false && s.hata.kod).toBe(kod)
    expect(JSON.stringify(s)).not.toContain('ham ileti')
  })

  it('ağ kopması', async () => {
    const { istemci } = sahteYazmaIstemcisi(new Error('ECONNRESET'))
    expect(await siparisGecisiYaz(istemci, istek())).toEqual({ ok: false, hata: { kod: 'ag' } })
  })
})
