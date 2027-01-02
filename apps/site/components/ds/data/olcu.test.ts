import { describe, expect, it } from 'vitest'
import { NBSP, adBagla, ayracBagla, olcuBagla, olcuHucresiBagla, olcuYaz } from './olcu'

/**
 * URN-422 · vitrin düzen taraması (madde 4, 7, 8, 9, 10, 13-15, 17-18, 22): ölçü ile birim ve model kodu sonu tek yerde bağlanır.
 * Beklenen değerler kod çıktısından türetilmez; ELLE yazılmış sabit dizgilerdir (NBSP = \u00a0).
 */
describe('olcuBagla: sayı ile birim arası bölünmez boşluk', () => {
  it('debi, ses, güç, basınç birimlerini bağlar', () => {
    expect(olcuBagla('95 m³/h · 26,9 dB(A)')).toBe('95\u00a0m³/h · 26,9\u00a0dB(A)')
    expect(olcuBagla('Vortice CMS 14/5 M2 0,25 kW')).toBe('Vortice CMS 14/5 M2 0,25\u00a0kW')
    expect(olcuBagla('450 Pa')).toBe('450\u00a0Pa')
    expect(olcuBagla('200–2.740 m³/h')).toBe('200–2.740\u00a0m³/h')
  })
  it('birim olmayan sözcüğe dokunmaz (harf devam ediyorsa birim sayılmaz)', () => {
    expect(olcuBagla('3 mmm')).toBe('3 mmm')
    expect(olcuBagla('2 Pake')).toBe('2 Pake')
    expect(olcuBagla('Lineo 100 Q')).toBe('Lineo 100 Q')
  })
  it('zaten bağlı metni değiştirmez ve boşsa boş döner', () => {
    expect(olcuBagla('95\u00a0m³/h')).toBe('95\u00a0m³/h')
    expect(olcuBagla('')).toBe('')
  })
  it('birimin tamamı bir arada: "m³/h" içinde boşluk yoktur', () => {
    expect(olcuBagla('12 m³/h').includes(' ')).toBe(false)
  })
})

describe('ayracBagla ve olcuHucresiBagla: ayraç satır sonunda kalır, harf ile değer ayrılmaz', () => {
  it('" · " ayracının önündeki boşluk bölünmez olur: satır "·" ile başlamaz', () => {
    expect(ayracBagla('A 156 · B 174')).toBe('A 156\u00a0· B 174')
  })
  it('"A 156 · B 174 · C 90 mm" hücresi: her harf değerine bağlı, ayraç satır sonunda', () => {
    expect(olcuHucresiBagla('A 156 · B 174 · C 90 mm')).toBe('A\u00a0156\u00a0· B\u00a0174\u00a0· C\u00a090\u00a0mm')
  })
  it('küçük harfli sözcük harf-değer sayılmaz', () => {
    expect(olcuHucresiBagla('Ürün 12')).toBe('Ürün 12')
  })
  it('URN-422 (4): çaplı harf ("ØM 4,5", "ØD 97") de değerinden ayrılmaz; ondalık değer tek parça', () => {
    expect(olcuHucresiBagla('A 210 · ØD 97 · ØM 4,5 · N 320 mm')).toBe('A\u00a0210\u00a0· ØD\u00a097\u00a0· ØM\u00a04,5\u00a0· N\u00a0320\u00a0mm')
    expect(olcuHucresiBagla('Ø 100 mm')).toBe('Ø\u00a0100\u00a0mm')
  })
  it('iki harfli büyük sözcük ("AB 12", "CE 2") harf-değer sayılmaz (yalnız çap işaretli ya da tek harf)', () => {
    expect(olcuHucresiBagla('AB 12')).toBe('AB 12')
  })
})

describe('olcuYaz: değer + birim tek parça', () => {
  it('değer ve birimi bölünmez boşlukla yazar; boş değer boş döner', () => {
    expect(olcuYaz('300', 'm³/h')).toBe('300\u00a0m³/h')
    expect(olcuYaz('26,9', 'dB(A)')).toBe('26,9\u00a0dB(A)')
    expect(olcuYaz('300')).toBe('300')
    expect(olcuYaz(null, 'm³/h')).toBe('')
    expect(olcuYaz('', 'Pa')).toBe('')
  })
})

describe('adBagla: model kodu sonu (balance + bağlı kuyruk)', () => {
  it('son sözcük tek başına kalmaz: son iki sözcük bağlanır', () => {
    expect(adBagla('Vortice CA 150 MD')).toBe('Vortice CA 150\u00a0MD')
    expect(adBagla('Punto Evo ES')).toBe('Punto Evo\u00a0ES')
  })
  it('kısa kod kuyruğu (LL TP HCS) bir önceki sözcükle birlikte bağlanır, en çok üç kod', () => {
    expect(adBagla('Vortice QE 100/60/35 LL TP HCS')).toBe('Vortice QE 100/60/35\u00a0LL\u00a0TP\u00a0HCS')
    expect(adBagla('Vortice VORT HRI 200 Phantom BP IoT')).toBe('Vortice VORT HRI 200 Phantom\u00a0BP\u00a0IoT')
  })
  it('sözcük olan son parça yalnız bir öncekine bağlanır', () => {
    expect(adBagla('Lineo 100 Quiet')).toBe('Lineo 100\u00a0Quiet')
  })
  it('birim sonu: "0,25 kW" bağlanır ve önceki sözcükle de ayrılmaz', () => {
    expect(adBagla('Vortice CMS 14/5 M2 0,25 kW')).toBe('Vortice CMS 14/5 M2\u00a00,25\u00a0kW')
  })
  it('tek sözcük ve boş ad olduğu gibi döner', () => {
    expect(adBagla('Quadro')).toBe('Quadro')
    expect(adBagla('')).toBe('')
  })
  it('girdiyi değiştirmez ve iki kez uygulanınca aynı çıkar', () => {
    const girdi = 'Vortice QE 100/60/35 LL TP HCS'
    const bir = adBagla(girdi)
    expect(girdi).toBe('Vortice QE 100/60/35 LL TP HCS')
    expect(adBagla(bir)).toBe(bir)
    expect(NBSP).toBe('\u00a0')
  })
})
