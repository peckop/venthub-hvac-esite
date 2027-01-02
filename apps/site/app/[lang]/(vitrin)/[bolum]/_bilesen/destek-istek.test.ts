import { describe, expect, it } from 'vitest'
import { destekIstegiOku } from './destek-istek'

/** TSR-162 (şartname J, K-5 K-6): adres ön seçimi yalnız izinli kimlikleri geri verir. */
const KONULAR = ['secim', 'montaj', 'ariza', 'belge']
const TURLER = ['katalog', 'foy', 'cad', 'uygunluk', 'kilavuz']
const oku = (sorgu: string) => destekIstegiOku(new URLSearchParams(sorgu), KONULAR, TURLER)

describe('destekIstegiOku', () => {
  it('parametresiz ya da okuyucusuz: varsayılan kalır', () => {
    expect(oku('')).toEqual({ konu: null, belge: [] })
    expect(destekIstegiOku(null, KONULAR, TURLER)).toEqual({ konu: null, belge: [] })
  })

  it('dört konu kimliği kabul edilir', () => {
    for (const k of KONULAR) expect(oku(`konu=${k}`).konu).toBe(k)
  })

  it('bilinmeyen, etiketli, boş, uzun ve kodlu konu sessizce atılır', () => {
    for (const k of ['foo', 'Belge talebi', 'BELGE', '', 'a'.repeat(17), '<script>alert(1)</script>']) {
      expect(oku('konu=' + encodeURIComponent(k))).toEqual({ konu: null, belge: [] })
    }
  })

  it('belge: izinli türler adres sırasında; tekrar ve bilinmeyen atılır', () => {
    expect(oku('konu=belge&belge=foy,cad').belge).toEqual(['foy', 'cad'])
    expect(oku('konu=belge&belge=foy,xx,foy').belge).toEqual(['foy'])
    expect(oku('konu=belge&belge=cad,foy').belge).toEqual(['cad', 'foy'])
  })

  it('virgül %2C ile kodlansa da okunur', () => {
    expect(oku('konu=belge&belge=foy%2Ccad').belge).toEqual(['foy', 'cad'])
  })

  it('belge yalnız konu=belge iken okunur', () => {
    expect(oku('konu=montaj&belge=foy')).toEqual({ konu: 'montaj', belge: [] })
    expect(oku('belge=foy')).toEqual({ konu: null, belge: [] })
  })

  it('en çok 5 öğe', () => {
    const turler = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => `t${x}`)
    const cok = destekIstegiOku(new URLSearchParams(`konu=belge&belge=${turler.join(',')}`), KONULAR, turler)
    expect(cok.belge).toEqual(turler.slice(0, 5))
  })

  it('64 karakterden sonrası yok sayılır; sınırda kesilen parça başka kimliğe dönüşmez', () => {
    expect(oku(`konu=belge&belge=${'x,'.repeat(30)}foy,cad`).belge).toEqual(['foy'])
    expect(oku(`konu=belge&belge=${'x,'.repeat(31)}cadxxxxxxxx`).belge).toEqual([])
  })

  it('ham değer sonuca sızmaz', () => {
    const sonuc = oku('konu=belge&belge=%3Cscript%3E,foy')
    expect(JSON.stringify(sonuc)).not.toContain('script')
    expect(sonuc.belge).toEqual(['foy'])
  })
})
