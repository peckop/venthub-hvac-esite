import { describe, expect, it } from 'vitest'

import { sahteYazmaIstemcisi } from '../yazma-ortak/test-istemcisi'
import { IADE_ACIK_HEDEFLER, iadeGecisiYaz } from './yazma'

const ID = '55555555-5555-4555-8555-555555555555'
const DAMGA = '2026-12-25T10:00:00.5+00:00'
const YENI = '2026-12-25T10:05:00.1+00:00'
const TAMAM = { data: { id: ID, status: 'approved', updated_at: YENI }, error: null }
const istek = (ek: Record<string, unknown> = {}) => ({ oturumRolu: 'super_admin' as const, iadeId: ID, hedef: 'approved', neden: 'Talep uygun bulundu', beklenen: DAMGA, ...ek })

describe('iadeGecisiYaz: çağrı', () => {
  it.each(IADE_ACIK_HEDEFLER)('%s: iade_gecis adlı bağımsız değişkenlerle gider', async (hedef) => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await iadeGecisiYaz(istemci, istek({ hedef }))).toEqual({ ok: true, guncelleme: YENI })
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]).toEqual({ ad: 'iade_gecis', bagimsiz: { p_id: ID, p_hedef: hedef, p_neden: 'Talep uygun bulundu', p_beklenen_guncelleme: DAMGA } })
  })

  it('açık hedef kümesi dosyadaki haritayla aynı: refunded yok (received -> refunded panelden KAPALI)', () => {
    expect([...IADE_ACIK_HEDEFLER].sort()).toEqual(['approved', 'cancelled', 'in_transit', 'received', 'rejected'])
  })
})

describe('iadeGecisiYaz: RPC çağrılmayan yollar', () => {
  it.each([['moderator'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s yetkisiz', async (rol) => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await iadeGecisiYaz(istemci, istek({ oturumRolu: rol }))).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(cagrilar).toHaveLength(0)
  })

  it.each([['refunded'], ['requested'], ['completed'], [''], [null], ['constructor']])('kapalı ya da bilinmeyen hedef %s', async (hedef) => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await iadeGecisiYaz(istemci, istek({ hedef }))).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { hedef: 'gecersiz' } } })
    expect(cagrilar).toHaveLength(0)
  })

  it.each([[''], ['  '], [null], ['ab']])('boş ya da kısa neden %j', async (neden) => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    const s = await iadeGecisiYaz(istemci, istek({ neden }))
    expect(s.ok === false && s.hata.kod).toBe('dogrulama')
    expect(cagrilar).toHaveLength(0)
  })

  it('biçimsiz kimlik ya da damga', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await iadeGecisiYaz(istemci, istek({ iadeId: '1' }))).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(await iadeGecisiYaz(istemci, istek({ beklenen: '' }))).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(cagrilar).toHaveLength(0)
  })
})

describe('iadeGecisiYaz: hata yolları', () => {
  it.each([
    ['42501', 'yetkisiz'],
    ['P0002', 'yok'],
    ['P0409', 'eski'],
    ['P0422', 'gecis'],
    ['22023', 'kayit-yapilamadi'],
    ['', 'ag'],
  ])('%s → %s', async (code, kod) => {
    const { istemci } = sahteYazmaIstemcisi({ data: null, error: { code, message: 'ham ileti' } })
    const s = await iadeGecisiYaz(istemci, istek())
    expect(s.ok === false && s.hata.kod).toBe(kod)
    expect(JSON.stringify(s)).not.toContain('ham ileti')
  })

  it('ağ kopması', async () => {
    const { istemci } = sahteYazmaIstemcisi(new Error('ECONNRESET'))
    expect(await iadeGecisiYaz(istemci, istek())).toEqual({ ok: false, hata: { kod: 'ag' } })
  })
})
