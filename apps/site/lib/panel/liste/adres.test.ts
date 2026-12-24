import { describe, expect, it } from 'vitest'
import { adresiOku, adresiYaz, durumBosMu } from './adres'
import { BOS_DURUM, type ListeDurumu } from './tipler'

describe('adres durumu (LK-5, LM-7)', () => {
  it('boş sorgu boş durum verir', () => {
    expect(adresiOku('')).toEqual(BOS_DURUM)
    expect(durumBosMu(adresiOku('?baska=1'))).toBe(true)
  })

  it('okur: süzgeç, arama, sıra, gruplama, sayfa', () => {
    const d = adresiOku('?lk-s-durum=alindi&lk-s-kaynak=site&lk-q=fan&lk-o=tarih:azalan&lk-g=kaynak&lk-p=3')
    expect(d).toEqual({ arama: 'fan', suzgec: { durum: 'alindi', kaynak: 'site' }, sira: { id: 'tarih', yon: 'azalan' }, sayfa: 3, grup: 'kaynak', ozet: null })
  })

  it('özet açıkken lk-g satır sütunudur; ölçü varsayılanı kayıt sayısı', () => {
    const d = adresiOku('lk-z=1&lk-g=kaynak&lk-zs=durum')
    expect(d.ozet).toEqual({ satir: 'kaynak', sutun: 'durum', olcu: '__n' })
    expect(d.grup).toBeNull()
    expect(adresiOku('lk-z=1&lk-zo=tutar').ozet?.olcu).toBe('tutar')
    expect(adresiOku('lk-zs=durum').ozet).toBeNull()
  })

  it('bozuk girdi varsayılana düşer: sıra yönü, sayfa, boş süzgeç değeri, uzun metin', () => {
    expect(adresiOku('lk-o=tarih:yukari').sira).toBeNull()
    expect(adresiOku('lk-o=tarih').sira).toBeNull()
    expect(adresiOku('lk-o=:artan').sira).toBeNull()
    for (const p of ['abc', '0', '-4', '2.5x', '']) expect(adresiOku(`lk-p=${p}`).sayfa, p).toBe(1)
    expect(adresiOku('lk-p=999999999').sayfa).toBe(100000)
    expect(adresiOku('lk-s-durum=').suzgec).toEqual({})
    expect(adresiOku(`lk-q=${'a'.repeat(300)}`).arama).toHaveLength(100)
  })

  it('"__proto__" süzgeç adı nesne zincirini bozmaz', () => {
    const d = adresiOku('lk-s-__proto__=x')
    expect(Object.getPrototypeOf(d.suzgec)).toBe(Object.prototype)
    expect(({} as Record<string, unknown>).x).toBeUndefined()
  })

  it('yazar: yalnız lk- parametrelerine dokunur, başkası aynen kalır, boş değer yazılmaz, __n yazılmaz', () => {
    const d: ListeDurumu = { arama: 'a b', suzgec: { durum: 'alindi' }, sira: { id: 'urun', yon: 'artan' }, sayfa: 2, grup: null, ozet: { satir: 'kaynak', sutun: null, olcu: '__n' } }
    const yazilan = adresiYaz('?x=1&lk-s-eski=1&lk-q=eski&y=2', d)
    const p = new URLSearchParams(yazilan)
    expect(p.get('x')).toBe('1')
    expect(p.get('y')).toBe('2')
    expect(p.has('lk-s-eski')).toBe(false)
    expect(p.get('lk-q')).toBe('a b')
    expect(p.get('lk-s-durum')).toBe('alindi')
    expect(p.get('lk-o')).toBe('urun:artan')
    expect(p.get('lk-p')).toBe('2')
    expect(p.get('lk-z')).toBe('1')
    expect(p.get('lk-g')).toBe('kaynak')
    expect(p.has('lk-zo')).toBe(false)
    expect(p.has('lk-zs')).toBe(false)
  })

  it('yaz → oku gidiş dönüş; boş durum boş sorgu verir; sayfa 1 yazılmaz', () => {
    expect(adresiYaz('', BOS_DURUM)).toBe('')
    expect(adresiYaz('a=1', BOS_DURUM)).toBe('a=1')
    const d: ListeDurumu = { arama: 'x&y=z', suzgec: { a: 'b c' }, sira: { id: 'tarih', yon: 'azalan' }, sayfa: 4, grup: 'kaynak', ozet: null }
    expect(adresiOku(adresiYaz('', d))).toEqual(d)
    const o: ListeDurumu = { ...BOS_DURUM, ozet: { satir: 'a', sutun: 'b', olcu: 'tutar' } }
    expect(adresiOku(adresiYaz('', o))).toEqual(o)
  })
})
