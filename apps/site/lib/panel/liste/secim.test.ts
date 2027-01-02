import { describe, expect, it } from 'vitest'
import { seciliKayitlar, seciminUstuneEkle, seciminYeniDurumda, type SecimDurumu, topluSonrasiSecim } from './secim'

describe('seciminYeniDurumda (secimKurali)', () => {
  const temel: SecimDurumu = { arama: '', suzgec: {}, sayfa: 1, sira: null }
  const secili = ['a', 'b']
  const degisimler: Array<[string, SecimDurumu, boolean]> = [
    ['arama', { ...temel, arama: 'fan' }, true],
    ['süzgeç', { ...temel, suzgec: { tur: 'Fan' } }, true],
    ['süzgeç temizlendi', { ...temel, suzgec: {} }, false],
    ['sayfa', { ...temel, sayfa: 2 }, true],
    ['sıralama (sayfa 1)', { ...temel, sira: { id: 'ad', yon: 'artan' } }, false],
    ['durum aynı', { ...temel }, false],
  ]

  it.each(degisimler)("'dusur': %s", (ad, yeni, duser) => {
    const sonuc = seciminYeniDurumda('dusur', ad === 'süzgeç temizlendi' ? { ...temel, suzgec: { tur: 'Fan' } } : temel, yeni, secili)
    expect(sonuc).toEqual(ad === 'süzgeç temizlendi' ? [] : duser ? [] : secili)
  })

  it("'dusur': sıralama sayfayı 1'e döndürse de seçim KALIR; yalnız sayfa değişirse düşer; arama sıralamayla birlikte değişirse düşer", () => {
    const sayfa3: SecimDurumu = { ...temel, sayfa: 3, sira: { id: 'ad', yon: 'artan' } }
    expect(seciminYeniDurumda('dusur', sayfa3, { ...sayfa3, sayfa: 1, sira: { id: 'ad', yon: 'azalan' } }, secili)).toBe(secili)
    expect(seciminYeniDurumda('dusur', sayfa3, { ...sayfa3, sayfa: 2 }, secili)).toEqual([])
    expect(seciminYeniDurumda('dusur', sayfa3, { ...sayfa3, sayfa: 1, sira: null, arama: 'x' }, secili)).toEqual([])
  })

  it("'kal': hiçbir değişim seçimi düşürmez (aynı dizi referansı döner)", () => {
    for (const [, yeni] of degisimler) expect(seciminYeniDurumda('kal', temel, yeni, secili)).toBe(secili)
  })

  it('süzgeç anahtar sırası etkisizdir; boş seçim aynen döner', () => {
    expect(seciminYeniDurumda('dusur', { ...temel, suzgec: { a: '1', b: '2' } }, { ...temel, suzgec: { b: '2', a: '1' } }, secili)).toBe(secili)
    const bos: readonly string[] = []
    expect(seciminYeniDurumda('dusur', temel, { ...temel, arama: 'x' }, bos)).toBe(bos)
  })

  it('girdi dizisini değiştirmez', () => {
    const k = ['a']
    seciminYeniDurumda('dusur', temel, { ...temel, arama: 'x' }, k)
    expect(k).toEqual(['a'])
  })
})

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
