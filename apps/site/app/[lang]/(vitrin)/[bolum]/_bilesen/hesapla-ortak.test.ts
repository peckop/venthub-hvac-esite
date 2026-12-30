import { describe, expect, it } from 'vitest'
import { modelAdresi, sorguluAdres } from './hesapla-ortak'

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
