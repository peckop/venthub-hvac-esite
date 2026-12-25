import { describe, expect, it } from 'vitest'
import { fiyatYaz, kdvYaz, stokYaz } from './bicim'
import { kiraciKimligiBelirtecten, kiraciKimligiOku } from './kiraci'

describe('hücre biçimleri (UL-15, UL-16, UL-21)', () => {
  it('fiyat: tek tutar, aralık, boş ve karışık birim', () => {
    expect(fiyatYaz({ min: 1250, max: 1250, paraBirimi: 'TRY' }, 'tr')).toBe('₺1.250')
    expect(fiyatYaz({ min: 1250.5, max: 3000, paraBirimi: 'TRY' }, 'tr')).toBe('₺1.250,5 – ₺3.000')
    expect(fiyatYaz({ min: 10, max: 12, paraBirimi: 'EUR' }, 'en')).toBe('€10 – €12')
    expect(fiyatYaz({ min: null, max: null, paraBirimi: null }, 'tr')).toBeNull()
    expect(fiyatYaz({ min: 10, max: 20, paraBirimi: null }, 'tr')).toBeNull()
    expect(fiyatYaz(null, 'tr')).toBeNull()
  })

  it('stok: null "yok" (tabloda –), sıfır yazılır', () => {
    expect(stokYaz(null, 'tr')).toBeNull()
    expect(stokYaz(0, 'tr')).toBe('0')
    expect(stokYaz(1234, 'tr')).toBe('1.234')
  })

  it('kdv: %20, %20,5', () => {
    expect(kdvYaz(20, 'tr')).toBe('%20')
    expect(kdvYaz(20.5, 'tr')).toBe('%20,5')
    expect(kdvYaz(null, 'tr')).toBeNull()
  })
})

describe('kiracı kimliği (UL-50)', () => {
  const T = '11111111-1111-4111-8111-111111111111'

  it('yalnız app_metadata.tenant_id; user_metadata okunmaz; UUID olmayan reddedilir', () => {
    expect(kiraciKimligiBelirtecten({ tenant_id: T })).toBe(T)
    expect(kiraciKimligiBelirtecten({ tenant_id: 'x' })).toBeNull()
    expect(kiraciKimligiBelirtecten({ user_metadata: { tenant_id: T } })).toBeNull()
    expect(kiraciKimligiBelirtecten(undefined)).toBeNull()
  })

  it('oturum yoksa null; belirteçte kiracı varsa değer', async () => {
    const kimlik = (claims: unknown, kullanici: { id: string } | null) => ({
      auth: { getUser: async () => ({ data: { user: kullanici }, error: null }), getClaims: async () => ({ data: { claims }, error: null }) },
    })
    expect(await kiraciKimligiOku(kimlik({}, null))).toBeNull()
    expect(await kiraciKimligiOku(kimlik({ sub: 'u1', app_metadata: { tenant_id: T } }, { id: 'u1' }))).toBe(T)
    expect(await kiraciKimligiOku(kimlik({ sub: 'u1', app_metadata: {} }, { id: 'u1' }))).toBeNull()
  })
})
