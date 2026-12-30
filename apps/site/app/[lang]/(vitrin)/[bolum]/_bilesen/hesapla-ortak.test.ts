import { describe, expect, it } from 'vitest'
import { cogulCoz, metinKur, modelAdresi, sorguluAdres } from './hesapla-ortak'

/** "Modeli aç" adresi (HS2-114): hattın ihtiyacı model sayfasına taşınır. */
describe('modelAdresi', () => {
  it('debi ve basınç ihtD, ihtP olarak eklenir', () => {
    expect(modelAdresi('/tr/urunler/lineo-200-p-vrt-17164', 325, 130)).toBe('/tr/urunler/lineo-200-p-vrt-17164?ihtD=325&ihtP=130')
  })

  it('basınç yoksa yalnız ihtD; debi yoksa adres aynen kalır', () => {
    expect(modelAdresi('/tr/urunler/x', 325, 0)).toBe('/tr/urunler/x?ihtD=325')
    expect(modelAdresi('/tr/urunler/x', null, 130)).toBe('/tr/urunler/x')
    expect(modelAdresi('/tr/urunler/x', 0, 130)).toBe('/tr/urunler/x')
  })

  it('adres yoksa undefined (bağlantı çizilmez); adreste sorgu varsa & ile eklenir', () => {
    expect(modelAdresi(undefined, 325, 130)).toBeUndefined()
    expect(modelAdresi('/tr/urunler/x?a=1', 325, 130)).toBe('/tr/urunler/x?a=1&ihtD=325&ihtP=130')
  })

  it('ondalıklı debi uç ve teklif adresiyle aynı yazılır', () => {
    expect(modelAdresi('/x', 123.457, 85)).toBe(sorguluAdres('/x', { ihtD: '123.457', ihtP: '85' }))
  })
})

describe('cogulCoz ve metinKur (TSR-320: EN tekil/çoğul)', () => {
  it('{?n|tekil|çoğul}: n=1 tekil, başka sayı çoğul; metinKur n değerinden çözer', () => {
    const A = metinKur({ 'k.model': '{n} {?n|model|models}', 'k.var': '{n} {?n|model has|models have} no curve; {?n|it|they} {?n|was|were} skipped' })
    expect(A('k.model', { n: 1 })).toBe('1 model')
    expect(A('k.model', { n: 0 })).toBe('0 models')
    expect(A('k.model', { n: 2 })).toBe('2 models')
    expect(A('k.var', { n: 1 })).toBe('1 model has no curve; it was skipped')
    expect(A('k.var', { n: 3 })).toBe('3 models have no curve; they were skipped')
  })

  it('n sayı değilse (sahne şablonunda "{n}" yer tutucusu) işaret kalır; doldurulunca çözülür', () => {
    const A = metinKur({ 'k.sahne': '{n} {?n|curtain|curtains}' })
    const sablon = A('k.sahne', { n: '{n}' })
    expect(sablon).toBe('{n} {?n|curtain|curtains}')
    expect(cogulCoz(sablon.replace('{n}', '1'), 1)).toBe('1 curtain')
    expect(cogulCoz(sablon.replace('{n}', '4'), '4')).toBe('4 curtains')
  })

  it('sayısal olmayan ya da eksik n işareti bozmaz', () => {
    expect(cogulCoz('{?n|a|b}', undefined)).toBe('{?n|a|b}')
    expect(cogulCoz('{?n|a|b}', 'x')).toBe('{?n|a|b}')
  })
})
