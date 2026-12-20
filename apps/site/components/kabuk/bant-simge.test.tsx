import { afterEach, describe, expect, it, vi } from 'vitest'
import { BANT_SIMGELERI } from './bant-simge'
import { bantAyariDilden } from './dilden-metin'

afterEach(() => vi.unstubAllEnvs())

describe('başlık sağ bağlantı simgeleri ve iletişim kanalları (TSR-141 kabuk farkları)', () => {
  it('her simge dosyasının adresi vardır', () => {
    for (const adres of Object.values(BANT_SIMGELERI)) expect(adres).toMatch(/\.svg|^data:image\/svg/)
  })

  it('numara yoksa ya da kısaysa WhatsApp verisi verilmez', () => {
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '')
    expect(bantAyariDilden('tr').iletisim).toBeUndefined()
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '12345')
    expect(bantAyariDilden('tr').iletisim).toBeUndefined()
  })

  it('geçerli numara yalnız rakam olarak geçer', () => {
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '+90 500 000 00 00')
    expect(bantAyariDilden('tr').iletisim).toEqual({ whatsapp: '905000000000' })
  })
})
