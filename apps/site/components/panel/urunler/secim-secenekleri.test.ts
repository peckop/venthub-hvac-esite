import { describe, expect, it } from 'vitest'

import { secimSecenekleri } from './kart-form-sekmeleri'

describe('secimSecenekleri (URN-425, prototip urun-mantik.js:32)', () => {
  it('başta "–" (boş), sonra tanımlı seçenekler', () => {
    expect(secimSecenekleri(['AC', 'EC', 'DC'], '')).toEqual([
      { deger: '', ad: '–' },
      { deger: 'AC', ad: 'AC' },
      { deger: 'EC', ad: 'EC' },
      { deger: 'DC', ad: 'DC' },
    ])
  })

  it('kayıtlı değer seçeneklerde varsa tekrarlanmaz', () => {
    expect(secimSecenekleri(['AC', 'EC'], 'EC').map((s) => s.deger)).toEqual(['', 'AC', 'EC'])
  })

  it('kayıtlı değer seçeneklerde yoksa kaybolmaz: listede görünür (seçili gelir)', () => {
    expect(secimSecenekleri(['1~', '3~'], '3').map((s) => s.deger)).toEqual(['', '1~', '3~', '3'])
    expect(secimSecenekleri(null, 'X').map((s) => s.deger)).toEqual(['', 'X'])
  })
})
