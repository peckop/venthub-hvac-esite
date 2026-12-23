import { describe, expect, it } from 'vitest'
import { beslemeSatiriVar, gerilimAraligi } from './gerilim-araligi'

/** KS-14 (prototip Karsilastir.dc.html:85): min/max gerilim yedeği. */
describe('gerilimAraligi', () => {
  it('ikisi de varsa "min–max V" (U+2013), sayı biçimi dile göre', () => {
    expect(gerilimAraligi({ min_voltage_v: 100, max_voltage_v: 240 }, 'tr')).toBe('100\u2013240 V')
    expect(gerilimAraligi({ min_voltage_v: '12,5', max_voltage_v: '24' }, 'tr')).toBe('12,5\u201324 V')
    expect(gerilimAraligi({ min_voltage_v: 12.5, max_voltage_v: 24 }, 'en')).toBe('12.5\u201324 V')
  })

  it('yalnız biri varsa o tek sayı; ikisi de yoksa null', () => {
    expect(gerilimAraligi({ max_voltage_v: 240 }, 'tr')).toBe('240 V')
    expect(gerilimAraligi({ min_voltage_v: 24 }, 'tr')).toBe('24 V')
    expect(gerilimAraligi({}, 'tr')).toBeNull()
    expect(gerilimAraligi(null, 'tr')).toBeNull()
  })

  it('sıfır, boş ve sayı olmayan değer "yok" sayılır (prototip a && b)', () => {
    expect(gerilimAraligi({ min_voltage_v: 0, max_voltage_v: 240 }, 'tr')).toBe('240 V')
    expect(gerilimAraligi({ min_voltage_v: '', max_voltage_v: 'abc' }, 'tr')).toBeNull()
  })
})

describe('beslemeSatiriVar', () => {
  it('modellerden birinde voltage_v doluysa Besleme satırı vardır', () => {
    expect(beslemeSatiriVar([{ min_voltage_v: 100 }, { voltage_v: 230 }])).toBe(true)
    expect(beslemeSatiriVar([{ min_voltage_v: 100, max_voltage_v: 240 }, {}])).toBe(false)
    expect(beslemeSatiriVar([{ voltage_v: '' }, null])).toBe(false)
  })
})
