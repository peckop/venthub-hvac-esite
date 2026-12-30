import { describe, expect, it } from 'vitest'
import { seciliKayitlar, seciminUstuneEkle, topluSonrasiSecim } from './secim'

describe('seçim kuralı (URN-435)', () => {
  it('seçim yalnız eklenir: yinelenen kimlik tek sayılır, mevcut sıra korunur (çubuk sayısı = benzersiz kimlik)', () => {
    expect(seciminUstuneEkle(['b', 'a'], ['a', 'c', 'd', 'c'])).toEqual(['b', 'a', 'c', 'd'])
    expect(seciminUstuneEkle([], ['x'])).toEqual(['x'])
    expect(seciminUstuneEkle(['x'], [])).toEqual(['x'])
  })
  it('girdi dizilerini değiştirmez', () => {
    const secili = ['1']
    const eklenecek = ['1', '2']
    seciminUstuneEkle(secili, eklenecek)
    expect(JSON.stringify([secili, eklenecek])).toBe('[["1"],["1","2"]]')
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
