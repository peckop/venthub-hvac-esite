// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hareketleriOku, kararli } from './hareket'

/** TSR-336: otopark.e2e.ts'in hareket sayımı. jsdom'da Web Animations yok; tarayıcının verdiği kayıtlar sahtedir (kayıt biçimi: sonsuz animasyon + özellik başına bir geçiş). */
class SahteEfekt {
  constructor(readonly target: Element, private readonly son: number) {}
  getComputedTiming() { return { endTime: this.son } }
}
let kayitlar: unknown[] = []
const oge = (kap: string, sinif = ''): Element => {
  const e = document.createElement('i')
  e.setAttribute('class', sinif)
  document.querySelector(kap)?.append(e)
  return e
}
const surekli = (n: number, kap = '#icerik', playState = 'running') =>
  Array.from({ length: n }, () => ({ playState, effect: new SahteEfekt(oge(kap, 'ha-akis'), Infinity), animationName: 'ha-akis' }))
const gecis = (ozellikler: string[], kap = '#icerik') => {
  const e = oge(kap)
  return ozellikler.map((transitionProperty) => ({ playState: 'running', effect: new SahteEfekt(e, 120), transitionProperty }))
}
const KENAR = ['border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color']

beforeEach(() => {
  document.body.innerHTML = '<header></header><main id="icerik"></main>'
  vi.stubGlobal('KeyframeEffect', SahteEfekt)
  Object.defineProperty(document, 'getAnimations', { configurable: true, value: () => kayitlar })
})
afterEach(() => { vi.unstubAllGlobals(); Reflect.deleteProperty(document, 'getAnimations'); kayitlar = [] })

describe('hareket sayımı', () => {
  it('CI vakası: 7 öğelik çizim + 9 geçiş kaydı = 16; geçişler sürerken kararlı sayılmaz, bitince 7', () => {
    const cizim = surekli(7)
    kayitlar = [...cizim, ...gecis([...KENAR, 'box-shadow']), ...gecis(KENAR)]
    const erken = hareketleriOku()
    expect([erken.surekli, erken.gecici, erken.dokum.length]).toEqual([7, 9, 16])
    expect(kararli(erken, hareketleriOku()), 'iki ölçüm eşit ama geçiş sürüyor').toBe(false)
    kayitlar = cizim
    const ilk = hareketleriOku()
    expect(kararli(erken, ilk)).toBe(false)
    expect(kararli(ilk, hareketleriOku())).toBe(true)
    expect(ilk.dokum).toHaveLength(7)
  })
  it('gerçek fazlalık gizlenmez: 16 sürekli hareket kararlıdır ve 16 sayılır, hangi öğe olduğu dökümdedir', () => {
    kayitlar = surekli(16)
    const o = hareketleriOku()
    expect(kararli(o, hareketleriOku())).toBe(true)
    expect(o.surekli).toBe(16)
    expect(o.dokum[0]).toBe('sürekli i.ha-akis ha-akis')
  })
  it('duraklatılmış, gövde dışı ve efektsiz kayıt sayılmaz; hareket hiç yoksa ya da ilk ölçümse kararlı değildir', () => {
    kayitlar = [...surekli(2, '#icerik', 'paused'), ...surekli(1, 'header'), ...gecis(['top'], 'header'), { playState: 'running', effect: null }]
    const bos = hareketleriOku()
    expect(bos).toEqual({ surekli: 0, gecici: 0, dokum: [] })
    expect(kararli(bos, hareketleriOku())).toBe(false)
    kayitlar = surekli(7)
    expect(kararli(null, hareketleriOku())).toBe(false)
  })
})
