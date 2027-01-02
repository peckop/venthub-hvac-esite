import { describe, expect, it } from 'vitest'
import { kdvOku, kucukYaz, paraOku, sayiOku, sitedeOku } from './sayi'

describe('sayı okuma (F9)', () => {
  it.each([
    ['1.250', 1250],
    ['1.250,00', 1250],
    ['1.250,5', 1250.5],
    ['12.500.000', 12500000],
    ['1,5', 1.5],
    ['1250', 1250],
    ['12.5', 12.5],
    ['1.25', 1.25],
    ['0.250', 0.25],
    ['0,25', 0.25],
    ['1,250.50', 1250.5],
    ['1,250,000', 1250000],
    ['-12,5', -12.5],
    ['₺1.250,00', 1250],
    ['1.250,00 TL', 1250],
    ['120 m³/h', 120],
    ['1 250', 1250],
    ['\u00A01.250\u00A0', 1250],
  ])('%s = %s', (ham, beklenen) => {
    expect(sayiOku(ham)).toBe(beklenen)
  })

  it.each(['', 'abc', '12-15', '1.2.3', '1.250,5,5', '--5', '1,2,3.4,5', 'a1b2'])('okunamaz: %j', (ham) => {
    expect(sayiOku(ham)).toBeNull()
  })
})

describe('küçültme', () => {
  it('Türkçe İ ve I doğru küçülür, birleştirici nokta kalmaz', () => {
    expect(kucukYaz(' DAHİL ')).toBe('dahil')
    expect(kucukYaz('HAYIR')).toBe('hayir')
    expect(kucukYaz('Hariç')).toBe('hariç')
  })
})

describe('para, kdv, sitede', () => {
  it('para: boş, TL/USD/EUR eşanlamlıları, hata', () => {
    expect(paraOku('')).toEqual({ tur: 'bos' })
    for (const v of ['TL', 'tl', 'TRY', '₺']) expect(paraOku(v)).toEqual({ tur: 'deger', deger: 'TRY' })
    for (const v of ['USD', '$', 'Dolar']) expect(paraOku(v)).toEqual({ tur: 'deger', deger: 'USD' })
    for (const v of ['EUR', '€', 'euro', 'Avro']) expect(paraOku(v)).toEqual({ tur: 'deger', deger: 'EUR' })
    expect(paraOku('GBP')).toEqual({ tur: 'hata' })
  })

  it('kdv: dahil/hariç (büyük harfli İ dahil), EN karşılıklar, hata', () => {
    expect(kdvOku('')).toEqual({ tur: 'bos' })
    expect(kdvOku('DAHİL')).toEqual({ tur: 'deger', deger: 'dahil' })
    expect(kdvOku('hariç')).toEqual({ tur: 'deger', deger: 'haric' })
    expect(kdvOku('HARİÇ')).toEqual({ tur: 'deger', deger: 'haric' })
    expect(kdvOku('incl.')).toEqual({ tur: 'deger', deger: 'dahil' })
    expect(kdvOku('excl')).toEqual({ tur: 'deger', deger: 'haric' })
    expect(kdvOku('belki')).toEqual({ tur: 'hata' })
  })

  it('sitede: evet/hayır kümeleri', () => {
    expect(sitedeOku('')).toEqual({ tur: 'bos' })
    for (const v of ['evet', 'E', '1', 'true', 'yes', 'Görünür']) expect(sitedeOku(v)).toEqual({ tur: 'deger', deger: true })
    for (const v of ['hayır', 'HAYIR', 'h', '0', 'false', 'no', 'Gizli']) expect(sitedeOku(v)).toEqual({ tur: 'deger', deger: false })
    expect(sitedeOku('belki')).toEqual({ tur: 'hata' })
  })
})
