import { describe, expect, it } from 'vitest'

import { bolumCoz } from './bolum'

describe('bolumCoz: ?bolum= beyaz liste (birim, yedek)', () => {
  it('geçerli iki bölüm', () => {
    expect(bolumCoz('birim')).toBe('birim')
    expect(bolumCoz('yedek')).toBe('yedek')
  })

  it('çift değerde ilk değer geçer', () => {
    expect(bolumCoz(['yedek', 'birim'])).toBe('yedek')
    expect(bolumCoz(['baska', 'birim'])).toBeNull()
  })

  it.each([[undefined], [''], ['Birim'], ['birim '], ['odeme'], ['constructor'], ['__proto__'], [[]]])('geçersiz %j → null', (ham) => {
    expect(bolumCoz(ham as string | string[] | undefined)).toBeNull()
  })
})
