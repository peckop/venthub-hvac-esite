import { describe, expect, it } from 'vitest'

import { listeSorgusu } from './sorgu'

/** URN-390: sayfanın searchParams'ından liste başlangıç sorgusu (LK-5): yalnız `lk-` parametreleri, ilk değerle. */
describe('listeSorgusu', () => {
  it('yalnız lk- önekli parametreler geçer; bolum ve başkaları düşer', () => {
    expect(listeSorgusu({ bolum: 'yonlendirme', 'lk-q': 'fan', 'lk-s-tur': 'seri', baska: 'x' })).toBe('lk-q=fan&lk-s-tur=seri')
  })

  it('dizi değerde ilk eleman; tanımsız değer atlanır; boş girdi boş sorgu', () => {
    expect(listeSorgusu({ 'lk-q': ['ilk', 'ikinci'], 'lk-p': undefined })).toBe('lk-q=ilk')
    expect(listeSorgusu({})).toBe('')
    expect(listeSorgusu(undefined)).toBe('')
  })

  it('özel karakterler kodlanır (adrese sızan metin sorgu bütünlüğünü bozmaz)', () => {
    expect(listeSorgusu({ 'lk-q': 'a&b=c' })).toBe('lk-q=a%26b%3Dc')
  })
})
