import { describe, expect, it } from 'vitest'
import { dosyaKapisi, ICE_AKTAR_MAKS_BAYT, ICE_AKTAR_MAKS_SATIR, satirSayisiKabulEdilir } from './dosya-kapisi'

describe('dosya kapısı (IA-4, F3, F4)', () => {
  it('xlsx ve csv kabul edilir, büyük-küçük harf fark etmez', () => {
    expect(dosyaKapisi({ ad: 'urunler.csv', boyut: 10 })).toEqual({ ok: true, tur: 'csv' })
    expect(dosyaKapisi({ ad: 'Urunler.XLSX', boyut: 10 })).toEqual({ ok: true, tur: 'xlsx' })
  })

  it('diğer her uzantı reddedilir (xls dahil)', () => {
    for (const ad of ['a.xls', 'a.txt', 'a.csv.exe', 'csv', 'a.xlsx.pdf', 'a.xlsm']) {
      expect(dosyaKapisi({ ad, boyut: 10 })).toEqual({ ok: false, sebep: 'uzanti' })
    }
  })

  it('boş dosya reddedilir', () => {
    expect(dosyaKapisi({ ad: 'a.csv', boyut: 0 })).toEqual({ ok: false, sebep: 'bos' })
    expect(dosyaKapisi({ ad: 'a.csv', boyut: Number.NaN })).toEqual({ ok: false, sebep: 'bos' })
  })

  it('5 MB tam sınırda kabul, bir bayt fazlası ret', () => {
    expect(ICE_AKTAR_MAKS_BAYT).toBe(5 * 1024 * 1024)
    expect(dosyaKapisi({ ad: 'a.csv', boyut: ICE_AKTAR_MAKS_BAYT })).toEqual({ ok: true, tur: 'csv' })
    expect(dosyaKapisi({ ad: 'a.csv', boyut: ICE_AKTAR_MAKS_BAYT + 1 })).toEqual({ ok: false, sebep: 'boyut' })
  })

  it('satır sınırı 5000: sınırın kendisi kabul, bir fazlası ret', () => {
    expect(ICE_AKTAR_MAKS_SATIR).toBe(5000)
    expect(satirSayisiKabulEdilir(5000)).toBe(true)
    expect(satirSayisiKabulEdilir(5001)).toBe(false)
  })
})
