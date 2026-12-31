import { describe, expect, it } from 'vitest'
import { PressureLoss } from '@/components/ds/data/basinc'
import { hatHesap } from './fan-secim'
import { ARA_KIMLIGI, hatAgaci, KOL_KIMLIGI, menfezYerleri, odaKenarlari, type HatGirdisi } from './hat-agaci'
import type { HatSatiri } from './hesap'

/** Kollu hat (TSR-336): ağacın kritik yolu, otomatik çap ve boy, menfez yerleşimi. Kabul debileri: 20, 60, 200, 1000 m². */
const HAT: readonly HatSatiri[] = [
  { id: 1, tip: 'menfez' },
  { id: 2, tip: 'yuvarlak', cap: '200', boy: '10', dirsek: '2', te: '0', damper: '0', gc: '1', oto: ['cap', 'boy', 'damper'] },
  { id: 3, tip: 'panjur' },
]
const agac = (alan: number, tavan: number, o: Partial<HatGirdisi> = {}) => {
  const V = alan * tavan, Q = Math.ceil((V * 6) / 5) * 5
  return hatAgaci({ hat: HAT, Q, alan, tavan, V, tur: 'ozel-ofis', menfez: { adet: '', boy: '' }, kol: {}, ...o })
}
const satir = (L: readonly HatSatiri[], id: number): HatSatiri => {
  const r = L.find((x) => x.id === id)
  if (!r) throw new Error('satır yok: ' + id)
  return r
}
const P = (g: ReturnType<typeof agac>, Q: number): number => hatHesap(PressureLoss, g.satirlar, Q).TOP / 1.15

describe('hatAgaci: kabul debileri', () => {
  it('20 m² (325 m³/h): tek menfez, kol yok, Ø200, 10 m, damper hatta; panjurla 72,8 Pa', () => {
    const g = agac(20, 2.7)
    expect(g.menfez).toMatchObject({ n: 1, boy: { id: '500x300' } })
    expect(g.satirlar.map((r) => r.id)).toEqual([1, 2, 3])
    expect(satir(g.satirlar, 2)).toMatchObject({ cap: '200', boy: '10', damper: '1', hizSinir: 6 })
    expect(P(g, 325)).toBeCloseTo(22.82 + 50, 1)
  })
  it('60 m² (1.440 m³/h, 4 m): tek büyük menfez', () => {
    expect(agac(60, 4).menfez).toMatchObject({ n: 1, boy: { id: '595x595' } })
  })
  it('200 m² (4.800 m³/h, 4 m): 2 menfez, ana Ø560, kollar Ø400; damper kolda', () => {
    const g = agac(200, 4)
    expect(g.menfez?.n).toBe(2)
    expect(g.satirlar.map((r) => r.id)).toEqual([1, KOL_KIMLIGI, 2, 3])
    expect(satir(g.satirlar, KOL_KIMLIGI)).toMatchObject({ cap: '400', debi: 2400, dirsek: '1', te: '1', damper: '1', hizSinir: 6 })
    expect(satir(g.satirlar, 2)).toMatchObject({ cap: '560', damper: '0', hizSinir: 7.5 })
    expect(hatHesap(PressureLoss, g.satirlar, 4800).satir.some((x) => x.hizli)).toBe(false)
  })
  it('1000 m² (24.000 m³/h, 4 m): ara kanallar kritik yolda tek satır, çapları kavşaktan kavşağa büyür, hiçbiri sınırı aşmaz', () => {
    const g = agac(1000, 4), n = g.menfez?.n ?? 0
    expect(n).toBeGreaterThan(2)
    expect(g.yerler).toHaveLength(n)
    const ara = satir(g.satirlar, ARA_KIMLIGI)
    expect(ara.adet).toBe(g.aralar.length)
    const caplar = g.aralar.map((x) => x.cap)
    expect(caplar).toEqual([...caplar].sort((a, b) => a - b))
    expect(Number(satir(g.satirlar, 2).cap)).toBeGreaterThanOrEqual(caplar.at(-1) ?? 0)
    expect(hatHesap(PressureLoss, g.satirlar, 24_000).satir.some((x) => x.hizli)).toBe(false)
    expect(g.yeter).toBe(true)
  })
})

describe('kritik yol', () => {
  it('paralel kollar toplanmaz: 2 kollu hattın toplamı bir kol + ana hat', () => {
    const g = agac(200, 4, { kol: { boy: '6' }, hat: HAT.map((r) => (r.id === 2 ? { ...r, boy: '15', oto: ['cap'] } : r)) })
    /* Örnek 2'nin uzunlukları: 74,2 Pa + panjur 50 */
    expect(P(g, 4800)).toBeCloseTo(74.2 + 50, 0)
  })
  it('en yakın kolun damper payı, ara kanalların kaybıdır', () => {
    const g = agac(1000, 4)
    expect(g.denge).toBeCloseTo(satir(g.satirlar, ARA_KIMLIGI).pa ?? 0, 6)
    expect(g.denge).toBeGreaterThan(0)
    expect(agac(200, 4).denge).toBe(0)
  })
})

describe('elle girilen korunur', () => {
  it('ana ve kol çapı elle verildiyse hesap değiştirmez, yavaş ya da hızlı olsa da', () => {
    const g = agac(200, 4, { kol: { cap: '250' }, hat: HAT.map((r) => (r.id === 2 ? { ...r, cap: '315', oto: ['boy', 'damper'] } : r)) })
    expect(satir(g.satirlar, KOL_KIMLIGI).cap).toBe('250')
    expect(satir(g.satirlar, 2).cap).toBe('315')
    expect(hatHesap(PressureLoss, g.satirlar, 4800).satir.map((x) => x.hizli)).toEqual([false, true, true, false])
  })
  it('elle menfez adedi: 4 menfez → 4 yer, menfez başına 1.200 m³/h', () => {
    const g = agac(200, 4, { menfez: { adet: '4', boy: '' } })
    expect(g.menfez).toMatchObject({ n: 4, q: 1200 })
    expect(g.yerler).toHaveLength(4)
  })
  it('elle adet yetmiyorsa uygun değil denir, sonuç yine hesaplanır; saçma adet yok sayılır', () => {
    expect(agac(200, 4, { menfez: { adet: '1', boy: '' } }).menfez).toMatchObject({ n: 1, uygun: false })
    for (const adet of ['0', '-3', 'abc', '2,5', '1e9']) expect(agac(200, 4, { menfez: { adet, boy: '' } }).menfez?.n).toBe(2)
  })
})

describe('ticari mutfak', () => {
  it('menfez yerine davlumbaz; tek hat; çap gres hız bandından; damper yok', () => {
    const g = hatAgaci({ hat: HAT, Q: 1500, alan: 30, tavan: 3, V: 90, tur: 'ticari-mutfak', menfez: { adet: '5', boy: '' }, kol: {} })
    expect(g.menfez).toBeNull()
    expect(g.davlumbaz).toBe(true)
    expect(g.satirlar.map((r) => r.tip)).toEqual(['davlumbaz', 'yuvarlak', 'panjur'])
    expect(satir(g.satirlar, 2)).toMatchObject({ cap: '280', damper: '0', hizSinir: 9 })
  })
})

describe('boş ve uç girdi', () => {
  it('debi yoksa hat aynen döner, menfez hesaplanmaz', () => {
    const g = hatAgaci({ hat: HAT, Q: null, alan: null, tavan: null, V: null, tur: 'ozel-ofis', menfez: { adet: '', boy: '' }, kol: {} })
    expect(g.menfez).toBeNull()
    expect(g.satirlar).toEqual(HAT)
  })
  it('menfez satırı silinmişse kol eklenmez', () => {
    const g = agac(200, 4, { hat: HAT.slice(1) })
    expect(g.satirlar.map((r) => r.id)).toEqual([2, 3])
    expect(g.menfez).toBeNull()
  })
  it('hat boşsa hata vermez', () => {
    expect(agac(200, 4, { hat: [] }).satirlar).toEqual([])
  })
  it('standart çap yetmeyen debi gizlenmez', () => {
    expect(hatAgaci({ hat: HAT, Q: 100_000, alan: 2000, tavan: 8, V: 16_000, tur: 'atolye', menfez: { adet: '', boy: '' }, kol: {} }).yeter).toBe(false)
  })
})

describe('yerleşim', () => {
  it('menfezler odanın içinde, iki sırada eşit dağılır; tek sayıda da adet tutar', () => {
    for (const n of [1, 2, 3, 5, 8, 13]) {
      const oda = odaKenarlari(200), L = menfezYerleri(n, oda)
      expect(L).toHaveLength(n)
      expect(L.every((p) => p.x > 0 && p.x < oda.a && p.y > 0 && p.y < oda.b)).toBe(true)
      expect(new Set(L.map((p) => p.x + ':' + p.y)).size).toBe(n)
    }
  })
  it('oda kenarları gerçek alanı verir', () => {
    const { a, b } = odaKenarlari(200)
    expect(a * b).toBeCloseTo(200, 9)
  })
  it('ana kanal odadaki yolundan kısa başlamaz', () => {
    const g = agac(3000, 4, { Q: 4800 })
    const son = Math.max(...g.yerler.map((p) => p.x))
    expect(Number(satir(g.satirlar, 2).boy)).toBeGreaterThanOrEqual(g.oda.a - son)
  })
})
