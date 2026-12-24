import { describe, expect, it } from 'vitest'
import { bosHucreMi, sayiCoz, sayiYaz, sutunToplami } from './sayi'

describe('sayiCoz (LM-2, LB-3)', () => {
  it('TR: nokta binlik, virgül ondalık; birim sonda ya da başta kaydedilir', () => {
    expect(sayiCoz('1.250,50 ₺')).toEqual({ deger: 1250.5, birim: '₺', birimOnde: false })
    expect(sayiCoz('₺1.250,50')).toEqual({ deger: 1250.5, birim: '₺', birimOnde: true })
    expect(sayiCoz('12,5')).toEqual({ deger: 12.5, birim: '', birimOnde: false })
    expect(sayiCoz('1.250')).toEqual({ deger: 1250, birim: '', birimOnde: false })
    expect(sayiCoz('-3')?.deger).toBe(-3)
  })

  it('EN: virgül binlik, nokta ondalık', () => {
    expect(sayiCoz('1,250.50 $', 'en')).toEqual({ deger: 1250.5, birim: '$', birimOnde: false })
    expect(sayiCoz('12.5', 'en')?.deger).toBe(12.5)
  })

  it('TR ondalık nokta (regresyon): "2.5 kW" 25 değil 2,5; tek noktadan sonra 1-2 hane ondalık, tam 3 hane gruplu binlik, öteki belirsiz', () => {
    expect(sayiCoz('2.5 kW')).toEqual({ deger: 2.5, birim: 'kW', birimOnde: false })
    expect(sayiCoz('2.50')?.deger).toBe(2.5)
    expect(sayiCoz('1.234,5')?.deger).toBe(1234.5)
    expect(sayiCoz('2,5')?.deger).toBe(2.5)
    expect(sayiCoz('1.234')?.deger).toBe(1234)
    expect(sayiCoz('12.345.678')?.deger).toBe(12345678)
    expect(sayiCoz('-2.5')?.deger).toBe(-2.5)
    for (const s of ['1.2345', '1.2.3', '12.34.567', '1,234.5']) expect(sayiCoz(s), `"${s}"`).toBeNull()
  })

  it('EN: aynı kural tersine ("2,5" ondalık, "1,234" binlik, "1,234.5")', () => {
    expect(sayiCoz('2,5 kW', 'en')?.deger).toBe(2.5)
    expect(sayiCoz('1,234', 'en')?.deger).toBe(1234)
    expect(sayiCoz('1,234.5', 'en')?.deger).toBe(1234.5)
  })

  it('"2.5 kW" sütun toplamına 25 olarak girmez', () => {
    expect(sutunToplami(['2.5 kW', '1,5 kW'])?.yazi).toBe('4 kW')
  })

  it('sayı sayılmayanlar: boş, tire, yüzde, tarih, uzun ya da rakamlı birim, iki yanda metin, bozuk ayraç', () => {
    for (const s of ['', '-', '–', '—', '%12', '12%', '24.12.2026', 'abc', '12 metre kare', 'a 12 b', '1,2,3', '12 3x5', '12 kg2']) {
      expect(sayiCoz(s), `"${s}"`).toBeNull()
    }
    expect(sayiCoz('12 kg')?.birim).toBe('kg')
  })
})

describe('sutunToplami (LB-4)', () => {
  it('aynı birimde sayıları toplar; boş ve tire atlanır; yerel biçim, tam sayıda ondalıksız', () => {
    expect(sutunToplami(['1.000,50 ₺', '', '–', '2.000 ₺'])?.yazi).toBe('3.000,5 ₺')
    expect(sutunToplami(['1 ₺', '2 ₺'])?.yazi).toBe('3 ₺')
    expect(sutunToplami(['₺1', '₺2'])?.yazi).toBe('₺3')
  })

  it('biri sayı değilse ya da birim farklıysa toplam yazılmaz; hiç sayı yoksa da', () => {
    expect(sutunToplami(['1 ₺', 'abc xyz uzun'])).toBeNull()
    expect(sutunToplami(['1 ₺', '2 $'])).toBeNull()
    expect(sutunToplami(['1 ₺', '2'])).toBeNull()
    expect(sutunToplami(['', '–'])).toBeNull()
    expect(sutunToplami([])).toBeNull()
  })

  it('sayiYaz en çok iki ondalık', () => {
    expect(sayiYaz(1234.567)).toBe('1.234,57')
    expect(sayiYaz(1234.5, 'en')).toBe('1,234.5')
  })

  it('bosHucreMi', () => {
    expect(bosHucreMi(' – ')).toBe(true)
    expect(bosHucreMi('0')).toBe(false)
  })
})
