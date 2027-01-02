import { describe, expect, it } from 'vitest'

import { sahteYazmaIstemcisi } from '../yazma-ortak/test-istemcisi'
import { kuponDurdurYaz, kuponGuncelleYaz, kuponOlusturYaz } from './yazma'

const ID = '66666666-6666-4666-8666-666666666666'
const DAMGA = '2026-12-25T10:00:00.123456+00:00'
const YENI = '2026-12-25T10:05:00.654321+00:00'
const TAMAM = { data: { id: ID, code: 'YAZ10', updated_at: YENI }, error: null }
const FORM = { kod: 'yaz10', tur: 'percentage', deger: '10', baslangic: '2026-12-01', bitis: '2026-12-31', sinir: '100', enaz: '200' }
const olustur = (ek: Record<string, unknown> = {}) => ({ oturumRolu: 'admin' as const, form: FORM, neden: 'Yaz kampanyası', ...ek })
const durdur = (ek: Record<string, unknown> = {}) => ({ oturumRolu: 'admin' as const, kuponId: ID, etkin: false, neden: 'Kampanya bitti', beklenen: DAMGA, ...ek })
const guncelle = (ek: Record<string, unknown> = {}) => ({ oturumRolu: 'admin' as const, kuponId: ID, alanlar: { bitis: '2026-12-31' }, neden: 'Süre uzatıldı', beklenen: DAMGA, ...ek })

describe('kuponOlusturYaz', () => {
  it('kupon_olustur adlı bağımsız değişkenlerle çağrılır; kod büyür, tarihler damgaya çevrilir', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await kuponOlusturYaz(istemci, olustur())).toEqual({ ok: true, guncelleme: YENI })
    expect(cagrilar).toEqual([
      {
        ad: 'kupon_olustur',
        bagimsiz: {
          p_kod: 'YAZ10',
          p_tur: 'percentage',
          p_deger: 10,
          p_neden: 'Yaz kampanyası',
          p_baslangic: '2026-12-01T00:00:00+03:00',
          p_bitis: '2026-12-31T23:59:59+03:00',
          p_sinir: 100,
          p_enaz: 200,
        },
      },
    ])
  })

  it('boş isteğe bağlı alanlar null, en az tutar 0 gider', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    await kuponOlusturYaz(istemci, olustur({ form: { ...FORM, baslangic: '', bitis: '', sinir: '', enaz: '' } }))
    expect(cagrilar[0]?.bagimsiz).toMatchObject({ p_baslangic: null, p_bitis: null, p_sinir: null, p_enaz: 0 })
  })

  it.each([['moderator'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s: yetkisiz, çağrı yok', async (rol) => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await kuponOlusturYaz(istemci, olustur({ oturumRolu: rol }))).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(cagrilar).toHaveLength(0)
  })

  it.each([[''], ['  '], [null], ['ab']])('boş ya da kısa neden %j: çağrı yok', async (neden) => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    const s = await kuponOlusturYaz(istemci, olustur({ neden }))
    expect(s.ok === false && s.hata.kod).toBe('dogrulama')
    expect(cagrilar).toHaveLength(0)
  })

  it('geçersiz form alan adlarıyla döner, çağrı yok; form nesne değilse genel doğrulama', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await kuponOlusturYaz(istemci, olustur({ form: { ...FORM, kod: 'a', deger: '0' } }))).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { kod: 'gecersiz', deger: 'gecersiz' } } })
    expect(await kuponOlusturYaz(istemci, olustur({ form: null }))).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: {} } })
    expect(await kuponOlusturYaz(istemci, olustur({ form: { ...FORM, deger: 10 } }))).toMatchObject({ ok: false })
    expect(cagrilar).toHaveLength(0)
  })

  it.each([
    ['23505', 'kod-var'],
    ['42501', 'yetkisiz'],
    ['22023', 'dogrulama'],
    ['P0409', 'eski'],
    ['', 'ag'],
    ['XX000', 'kayit-yapilamadi'],
  ])('RPC hata kodu %s → %s (ham ileti yok)', async (code, kod) => {
    const { istemci } = sahteYazmaIstemcisi({ data: null, error: { code, message: 'ham ileti' } })
    const s = await kuponOlusturYaz(istemci, olustur())
    expect(s.ok === false && s.hata.kod).toBe(kod)
    expect(JSON.stringify(s)).not.toContain('ham ileti')
  })

  it('ağ kopması', async () => {
    const { istemci } = sahteYazmaIstemcisi(new Error('ECONNRESET'))
    expect(await kuponOlusturYaz(istemci, olustur())).toEqual({ ok: false, hata: { kod: 'ag' } })
  })
})

describe('kuponDurdurYaz', () => {
  it('kupon_durdur çağrılır; beklenen HAM damga aynen gider', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await kuponDurdurYaz(istemci, durdur())).toEqual({ ok: true, guncelleme: YENI })
    expect(cagrilar).toEqual([{ ad: 'kupon_durdur', bagimsiz: { p_id: ID, p_etkin: false, p_neden: 'Kampanya bitti', p_beklenen_guncelleme: DAMGA } }])
  })

  it('etkinleştirme (etkin: true) gider', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    await kuponDurdurYaz(istemci, durdur({ etkin: true }))
    expect(cagrilar[0]?.bagimsiz).toMatchObject({ p_etkin: true })
  })

  it('yetkisiz rol, boolean olmayan etkin, boş neden, biçimsiz kimlik: çağrı yok', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await kuponDurdurYaz(istemci, durdur({ oturumRolu: null }))).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(await kuponDurdurYaz(istemci, durdur({ etkin: 'false' }))).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { etkin: 'gecersiz' } } })
    expect(await kuponDurdurYaz(istemci, durdur({ neden: ' ' }))).toMatchObject({ ok: false, hata: { kod: 'dogrulama' } })
    expect(await kuponDurdurYaz(istemci, durdur({ kuponId: 'x' }))).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
    expect(cagrilar).toHaveLength(0)
  })

  it.each([
    ['P0409', 'eski'],
    ['P0002', 'yok'],
    ['42501', 'yetkisiz'],
    ['23505', 'kayit-yapilamadi'],
  ])('RPC hata kodu %s → %s', async (code, kod) => {
    const { istemci } = sahteYazmaIstemcisi({ data: null, error: { code, message: 'x' } })
    const s = await kuponDurdurYaz(istemci, durdur())
    expect(s.ok === false && s.hata.kod).toBe(kod)
  })
})

describe('kuponGuncelleYaz', () => {
  it('kupon_guncelle çağrılır; p_alanlar yalnız değişen izinli anahtarlar', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await kuponGuncelleYaz(istemci, guncelle({ alanlar: { bitis: '2026-12-31', sinir: '' } }))).toEqual({ ok: true, guncelleme: YENI })
    expect(cagrilar).toEqual([
      { ad: 'kupon_guncelle', bagimsiz: { p_id: ID, p_alanlar: { valid_until: '2026-12-31T23:59:59+03:00', usage_limit: null }, p_neden: 'Süre uzatıldı', p_beklenen_guncelleme: DAMGA } },
    ])
  })

  it('yetkisiz rol, boş neden, boş ya da değişmez alan, bozuk değer: çağrı yok', async () => {
    const { cagrilar, istemci } = sahteYazmaIstemcisi(TAMAM)
    expect(await kuponGuncelleYaz(istemci, guncelle({ oturumRolu: 'sales' }))).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(await kuponGuncelleYaz(istemci, guncelle({ neden: '' }))).toMatchObject({ ok: false, hata: { kod: 'dogrulama' } })
    expect(await kuponGuncelleYaz(istemci, guncelle({ alanlar: {} }))).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: {} } })
    expect(await kuponGuncelleYaz(istemci, guncelle({ alanlar: { deger: '5' } }))).toMatchObject({ ok: false, hata: { kod: 'dogrulama' } })
    expect(await kuponGuncelleYaz(istemci, guncelle({ alanlar: null }))).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: {} } })
    expect(await kuponGuncelleYaz(istemci, guncelle({ alanlar: { sinir: '-1' } }))).toEqual({ ok: false, hata: { kod: 'dogrulama', alanlar: { sinir: 'gecersiz' } } })
    expect(cagrilar).toHaveLength(0)
  })

  it.each([
    ['P0409', 'eski'],
    ['P0002', 'yok'],
    ['22023', 'dogrulama'],
    ['', 'ag'],
  ])('RPC hata kodu %s → %s', async (code, kod) => {
    const { istemci } = sahteYazmaIstemcisi({ data: null, error: { code, message: 'x' } })
    const s = await kuponGuncelleYaz(istemci, guncelle())
    expect(s.ok === false && s.hata.kod).toBe(kod)
  })
})
