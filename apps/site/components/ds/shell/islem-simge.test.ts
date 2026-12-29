import { describe, expect, it } from 'vitest'
import { islemSimge, simgeAdresi, simgeTablosuKur } from './islemSimge'

describe('simge tablosu (TSR-307)', () => {
  it('ui- anahtarlarından ad → adres çözer; işlem adı simgeyi tablodan alır', () => {
    simgeTablosuKur({ masa: '/m.svg', 'ui-onay': '/_next/onay.abc.svg', 'ui-teklif-listesi': '/_next/tl.abc.svg' })
    expect(simgeAdresi('onay')).toBe('/_next/onay.abc.svg')
    expect(simgeAdresi('teklif-listesi')).toBe('/_next/tl.abc.svg')
    expect(simgeAdresi('yok')).toBeUndefined()
    expect(islemSimge('Müşteri onayını kaydet')).toBe('/_next/onay.abc.svg')
  })
  it('adres verilirse aynen döner; boş ad simgesiz', () => {
    expect(simgeAdresi('/a/b.svg')).toBe('/a/b.svg')
    expect(simgeAdresi(null)).toBeUndefined()
  })
})
