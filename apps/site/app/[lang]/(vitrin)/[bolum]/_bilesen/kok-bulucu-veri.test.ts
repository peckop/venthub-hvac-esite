import { describe, expect, it } from 'vitest'
import { enYuksekBasinc } from './kok-bulucu-veri'

describe('enYuksekBasinc (TK-14 öneri kaynağı)', () => {
  it('eğrinin en yüksek basıncını verir', () => {
    expect(enYuksekBasinc([[0, 300], [500, 250], [1000, 120]])).toBe(300)
  })
  it('eğri yoksa, boşsa ya da sayı yoksa undefined', () => {
    expect(enYuksekBasinc(undefined)).toBeUndefined()
    expect(enYuksekBasinc([])).toBeUndefined()
    expect(enYuksekBasinc([[0, Number.NaN]])).toBeUndefined()
  })
})
