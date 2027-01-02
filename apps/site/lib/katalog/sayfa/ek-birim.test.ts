import { describe, expect, it } from 'vitest'
import { ekBirimYaz } from './ek-birim'

describe('ekBirimYaz', () => {
  it('İngilizcede debiyi CFM, basıncı in. wg olarak parantezle yazar (prototip: 770 → 453 CFM, 530 → 2.13 in. wg)', () => {
    expect(ekBirimYaz('debi', 770, 'en')).toBe('(453 CFM)')
    expect(ekBirimYaz('basinc', 530, 'en')).toBe('(2.13 in. wg)')
  })

  it('binlik ayracı en-GB (2.590 m³/h → 1,524 CFM)', () => {
    expect(ekBirimYaz('debi', 2590, 'en')).toBe('(1,524 CFM)')
  })

  it('Türkçede, değer yokken ve sayı olmayan değerde ek birim yok', () => {
    expect(ekBirimYaz('debi', 770, 'tr')).toBeNull()
    expect(ekBirimYaz('debi', null, 'en')).toBeNull()
    expect(ekBirimYaz('basinc', undefined, 'en')).toBeNull()
    expect(ekBirimYaz('debi', Number.NaN, 'en')).toBeNull()
    expect(ekBirimYaz('debi', Number.POSITIVE_INFINITY, 'en')).toBeNull()
  })
})
