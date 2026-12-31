// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { enKucukAralik, JET_FAN_BOYU, olcekCubugu, simgeBoyu, tunelGorunumu } from './jet-cizim'

/** Jet fan aracının ölçekli çizim geometrisi (TSR-335; şartname HS2-47, HS2-47a). Beklenen sayılar elle hesaplandı. */
describe('simgeBoyu', () => {
  const bol = { seri: 50, yan: 15 }
  it('yakında gerçek boy, uzakta en az 16 px; büyütme yok', () => {
    expect(simgeBoyu(12, bol)).toBeCloseTo(12 * JET_FAN_BOYU, 6)
    expect(simgeBoyu(2, bol)).toBe(16)
  })
  it('simgeler üst üste binecekse aralığın dörtte üçüne iner', () => {
    expect(simgeBoyu(1, { seri: 12, yan: 100 })).toBe(9)
  })
  it('en küçük aralık sıra içinde ve sıralar arasında ayrı ölçülür', () => {
    const f = ([[25, 5], [75, 5], [25, 15], [75, 15]] as const).map(([x, y]) => ({ x, y, yon: 0 as const }))
    expect(enKucukAralik(f)).toEqual({ seri: 50, yan: 10 })
    expect(enKucukAralik([])).toEqual({ seri: Infinity, yan: Infinity })
  })
})

describe('tunelGorunumu', () => {
  const KAP = { gen: 600, yuk: 400, kesik: 30, esik: 16, hedef: 96 }
  it('şerit okunuyorsa kısaltılmaz: 500 × 20 m, 600 px', () => {
    const g = tunelGorunumu(500, 20, 10, KAP)
    expect(g.parcalar).toEqual([{ x0: 0, x1: 500, px: 0 }])
    expect(g).toMatchObject({ s: 1.2, gizliBoy: 0, gizliFan: 0, aralik: 50 })
    expect(g.fanlar.map((f) => f.px)).toEqual([30, 90, 150, 210, 270, 330, 390, 450, 510, 570])
  })
  it('2000 × 20 m, 40 fan: iki uç, her uçta en az iki fan, gerçek aralık, görünen + gizli = 40', () => {
    const g = tunelGorunumu(2000, 20, 40, KAP)
    expect(g.parcalar).toHaveLength(2)
    /* her uçta 1,75 aralık = 87,5 m; 570 px ÷ 175 m */
    expect(g.s).toBeCloseTo(570 / 175, 6)
    expect(g.gizliBoy).toBeCloseTo(1825, 6)
    expect(g.fanlar.map((f) => [f.x, f.parca])).toEqual([[25, 0], [75, 0], [1925, 1], [1975, 1]])
    expect(g.gizliFan).toBe(36)
    expect((g.fanlar[1]?.px ?? 0) - (g.fanlar[0]?.px ?? 0)).toBeCloseTo(50 * g.s, 6)
  })
  it.each([1, 2, 3, 4])('2000 × 20 m, %i fan: hepsi görünür, parçalar kesişmez ve kaba sığar', (n) => {
    for (const kap of [KAP, { gen: 301, yuk: 150, kesik: 20, esik: 12, hedef: 56 }]) {
      const g = tunelGorunumu(2000, 20, n, kap), son = g.parcalar.at(-1)
      expect(g.parcalar).toHaveLength(n + 2)
      expect([g.fanlar.length, g.gizliFan]).toEqual([n, 0])
      g.parcalar.slice(1).forEach((p, i) => expect(p.x0).toBeGreaterThan(g.parcalar[i]?.x1 ?? Infinity))
      expect((son?.px ?? NaN) + ((son?.x1 ?? NaN) - (son?.x0 ?? NaN)) * g.s).toBeLessThanOrEqual(kap.gen + 1e-6)
    }
  })
  it('fan yokken de uzun tünel kısaltılır, gizli fan 0', () => {
    expect(tunelGorunumu(2000, 20, 0, KAP)).toMatchObject({ fanlar: [], gizliFan: 0, aralik: null, parcalar: { length: 2 } })
  })
})

describe('olcekCubugu', () => {
  it('1-2-5 dizisinden okunur en küçük uzunluk', () => {
    expect(olcekCubugu(12, 44)).toEqual({ m: 5, px: 60 })
    expect(olcekCubugu(4, 40)).toEqual({ m: 10, px: 40 })
    expect(olcekCubugu(0.3, 28)).toEqual({ m: 100, px: 30 })
  })
})
