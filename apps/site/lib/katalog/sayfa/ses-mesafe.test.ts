import { describe, expect, it } from 'vitest'
import { baslikMesafesi, mesafeKumesi, mesafeOku, mesafeYaz, mesafeyeGoreAyir } from './ses-mesafe'

/** Ses ölçüm mesafesi yardımcıları (URN-341): mesafe veriden okunur; boş/geçersiz değer mesafe sayılmaz; karışık mesafe tek başlığa yazılmaz. */

describe('mesafeOku', () => {
  it('sonlu pozitif sayı ve sayı yazan metin okunur', () => {
    expect(mesafeOku(2)).toBe(2)
    expect(mesafeOku(3)).toBe(3)
    expect(mesafeOku(1.5)).toBe(1.5)
    expect(mesafeOku('2.0')).toBe(2)
    expect(mesafeOku(' 3 ')).toBe(3)
  })

  it('boş, sıfır, negatif, sayı olmayan değer mesafe sayılmaz (uydurma 3 m yazılmaz)', () => {
    for (const ham of [null, undefined, '', '   ', 0, '0', -1, '-2', 'iki', Number.NaN, Number.POSITIVE_INFINITY, {}, [], true]) {
      expect(mesafeOku(ham), String(ham)).toBeNull()
    }
  })
})

describe('mesafeKumesi ve baslikMesafesi', () => {
  it('boş liste ve hepsi bilinmeyen: yok; başlıkta mesafe iddiası yok', () => {
    expect(mesafeKumesi([])).toEqual({ tur: 'yok' })
    expect(mesafeKumesi([null, null])).toEqual({ tur: 'yok' })
    expect(baslikMesafesi(mesafeKumesi([null]))).toBeNull()
  })

  it('hepsi aynı bilinen mesafe: tek (2 m ve 3 m ayrı ayrı)', () => {
    expect(mesafeKumesi([2, 2])).toEqual({ tur: 'tek', m: 2 })
    expect(mesafeKumesi([3])).toEqual({ tur: 'tek', m: 3 })
    expect(baslikMesafesi(mesafeKumesi([2, 2]))).toBe(2)
  })

  it('2 m ve 3 m bir arada: karışık; başlıkta iddia yok', () => {
    expect(mesafeKumesi([2, 3])).toEqual({ tur: 'karisik' })
    expect(mesafeKumesi([3, 2, 3])).toEqual({ tur: 'karisik' })
    expect(baslikMesafesi(mesafeKumesi([2, 3]))).toBeNull()
  })

  it('bilinen ve bilinmeyen bir arada: karışık (bilinmeyen değere mesafe atfedilmez)', () => {
    expect(mesafeKumesi([2, null])).toEqual({ tur: 'karisik' })
    expect(baslikMesafesi(mesafeKumesi([null, 3]))).toBeNull()
  })
})

describe('mesafeYaz', () => {
  it('tam sayı ve ondalık dile göre yazılır, birim yazılmaz', () => {
    expect(mesafeYaz(2, 'tr')).toBe('2')
    expect(mesafeYaz(1.5, 'tr')).toBe('1,5')
    expect(mesafeYaz(1.5, 'en')).toBe('1.5')
  })
})

describe('mesafeyeGoreAyir', () => {
  const kayitlar = [
    { ad: 'a', m: 3 },
    { ad: 'b', m: null },
    { ad: 'c', m: 2 },
    { ad: 'd', m: 3 },
  ]

  it('bilinen mesafeler küçükten büyüğe, bilinmeyen en sonda; grup içi sıra korunur', () => {
    const gruplar = mesafeyeGoreAyir(kayitlar, (k) => k.m)
    expect(gruplar.map((g) => g.m)).toEqual([2, 3, null])
    expect(gruplar.map((g) => g.kayitlar.map((k) => k.ad))).toEqual([['c'], ['a', 'd'], ['b']])
  })

  it('girdiyi değiştirmez; boş girdi boş grup verir', () => {
    const once = JSON.stringify(kayitlar)
    mesafeyeGoreAyir(kayitlar, (k) => k.m)
    expect(JSON.stringify(kayitlar)).toBe(once)
    expect(mesafeyeGoreAyir([], () => null)).toEqual([])
  })
})
