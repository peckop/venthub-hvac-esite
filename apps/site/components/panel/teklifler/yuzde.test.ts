import { describe, expect, it } from 'vitest'

import { karYazisi, yuzdeYazisi } from './tablo'

describe('yüzde yazısı: işaret yeri dile göre', () => {
  it('TR: işaret sayıdan önce ("%0", "%47,5")', () => {
    expect(yuzdeYazisi(0, 'tr')).toBe('%0')
    expect(yuzdeYazisi(47.5, 'tr')).toBe('%47,5')
  })

  it('EN: işaret sayıdan sonra ("0%", "47.5%")', () => {
    expect(yuzdeYazisi(0, 'en')).toBe('0%')
    expect(yuzdeYazisi(47.5, 'en')).toBe('47.5%')
  })

  it('kâr oranı: eksi işareti dışarıda, işaret yeri aynı kural', () => {
    expect(karYazisi(25, 'tr')).toBe('%25')
    expect(karYazisi(-12, 'tr')).toBe('-%12')
    expect(karYazisi(25, 'en')).toBe('25%')
    expect(karYazisi(-12, 'en')).toBe('-12%')
  })
})
