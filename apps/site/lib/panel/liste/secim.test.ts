import { describe, expect, it } from 'vitest'
import { secimiKoru, seciliKayitlar, topluSonrasiSecim } from './secim'
import { BOS_DURUM } from './tipler'

describe('seçim kuralı (LK-10, D-6)', () => {
  it('sayfa ve sıra değişince kalır; süzgeç ya da arama değişince temizlenir', () => {
    const d = { ...BOS_DURUM, suzgec: { durum: 'a' } }
    expect(secimiKoru(d, { ...d, sayfa: 3 }, ['1', '2'])).toEqual(['1', '2'])
    expect(secimiKoru(d, { ...d, sira: { id: 'x', yon: 'artan' } }, ['1'])).toEqual(['1'])
    expect(secimiKoru(d, { ...d, suzgec: { durum: 'b' } }, ['1'])).toEqual([])
    expect(secimiKoru(d, { ...d, suzgec: {} }, ['1'])).toEqual([])
    expect(secimiKoru(d, { ...d, suzgec: { durum: 'a', tur: 'x' } }, ['1'])).toEqual([])
    expect(secimiKoru(d, { ...d, arama: 'fan' }, ['1'])).toEqual([])
  })
  it('seçili kayıtlar başka sayfadan da elde kalır', () => {
    const onceki = new Map([['b', { id: 'b' }]])
    const m = seciliKayitlar(['a', 'b', 'yok'], [{ id: 'a' }], (k) => k.id, onceki)
    expect([...m.keys()]).toEqual(['a', 'b'])
  })
  it('kısmi başarısızlıkta seçim hatalı satırlarla kalır', () => {
    expect(topluSonrasiSecim(['1', '2', '3'], { basarili: ['1'], hatali: ['3'] })).toEqual(['3'])
    expect(topluSonrasiSecim(['1', '2'], undefined)).toEqual(['1', '2'])
  })
})
