import { describe, expect, it } from 'vitest'
import { jsonbEsit } from '../jsonb-esit.mjs'

describe('jsonbEsit (anahtar sırasından bağımsız derin kıyas)', () => {
  it('anahtar sırası farklı eşit nesneler eşittir (JSON.stringify yanılırdı)', () => {
    const a = { ses: { db: 31, mesafe: 3 }, debi: [1, 2] }
    const b = { debi: [1, 2], ses: { mesafe: 3, db: 31 } }
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b))
    expect(jsonbEsit(a, b)).toBe(true)
  })
  it('değer, tür, dizi sırası ve eksik anahtar farkını yakalar', () => {
    expect(jsonbEsit({ a: 1 }, { a: 2 })).toBe(false)
    expect(jsonbEsit({ a: 1 }, { a: '1' })).toBe(false)
    expect(jsonbEsit([1, 2], [2, 1])).toBe(false)
    expect(jsonbEsit({ a: 1 }, { a: 1, b: undefined })).toBe(false)
    expect(jsonbEsit({ a: null }, { a: undefined })).toBe(false)
    expect(jsonbEsit(null, null)).toBe(true)
    expect(jsonbEsit([], {})).toBe(false)
  })
})
