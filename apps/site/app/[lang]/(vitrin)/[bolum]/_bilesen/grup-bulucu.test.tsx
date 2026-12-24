import { describe, expect, it } from 'vitest'
import { BULUCU_STILI } from './grup-bulucu'

describe('GrupBulucuTurleri (GR-31)', () => {
  it('bulucu, sayfa sütununun --sayfa-ara aralığını 16\'ya indirir (prototip kurIs: başlığa yakın)', () => {
    // Sütun aralığı + marginTop = 16: 1366'da 56 + (16 − 56), telefonda 24 + (16 − 24).
    expect(BULUCU_STILI).toEqual({ marginTop: 'calc(var(--bosluk-16) - var(--sayfa-ara))' })
  })
})
