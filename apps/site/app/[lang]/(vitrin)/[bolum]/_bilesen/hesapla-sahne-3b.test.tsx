import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FanTipi } from '@/lib/hesaplayici/fan-tipler'
import type { HatSatiri } from '@/lib/hesaplayici/hesap'
import { BAS, mekanDegistir, MEKANLAR, type Durum } from './hesapla-durum'
import { fmtSade, odaDurumu } from './hesapla-oda.fikstur'
import { araVeri, cizimHedefi, kameraKur, kap3b, sinirNoktalari, ustOpakligi } from './hesapla-oda-veri'
import { FanSahne } from './hesapla-sahne-fan'
import { OdaSahne } from './hesapla-sahne-oda'
import { izdusum } from './hesapla-sahne-olcu'

afterEach(cleanup)

/**
 * Oda için fan, 3 boyutlu görünüş ve iki görünüşün ortak verisi (TSR-326, OPS-1016): aynı hesap iki çizimde, kameranın taşmaması, mekânlar, iki çıkış, hareket hızı, uç girdi.
 */
const KAPLAR = [[584, 438, false], [341, 341, true]] as const
const TICARI: Partial<Durum> = { mekan: 'mutfak', kullanim: 'ticari-mutfak', yontem: 'davlumbaz', hDebi: '1500' }

function ciz(o: Partial<Durum> = {}, ek: { dar?: boolean; fanTip?: FanTipi | null; p?: number } = {}) {
  const [W, H, dar] = KAPLAR[ek.dar ? 1 : 0], { veri, cozum } = odaDurumu(o, ek.fanTip ?? null), v = cizimHedefi(veri, W, H, dar), git = vi.fn()
  const { container } = render(<svg><FanSahne W={W} H={H} dar={dar} v={v} p={ek.p ?? 0} fmt={fmtSade} git={git} /></svg>)
  const ust = render(<svg><OdaSahne W={W} H={H} dar={dar} v={v} kimlik="t" fmt={fmtSade} cikis="çıkış" git={git} /></svg>).container
  const sec = (s: string, k: Element = container): Element[] => [...k.querySelectorAll(s)]
  return { container, ust, sec, git, v, cozum, W, H }
}
const capler = (k: Element, tur: string): (string | null)[] => [...k.querySelectorAll(`[data-kanal="${tur}"]`)].map((e) => e.getAttribute('data-cap')).sort()
const yazilar = (k: Element): (string | null)[] => [...k.querySelectorAll('[data-ha="cap"]')].map((t) => t.textContent)

describe('iki görünüş aynı hesabı çizer', () => {
  it.each([[{}], [{ alan: '60', yuk: '4' }], [{ alan: '200', yuk: '4' }], [{ alan: '200', yuk: '4', menfez: { adet: '5', boy: '500x300' } }], [{ alan: '792', yuk: '5', kullanim: 'lokanta' as const }], [TICARI]])('%j: menfez adedi, kol, ara ve ana kanal çapları eşit ve hesabınkidir', (o) => {
    for (const dar of [false, true]) {
      const { container, ust, sec, cozum } = ciz(o, { dar }), agac = cozum.agac
      expect(sec('[data-menfez]')).toHaveLength(agac?.menfez?.n ?? 0)
      expect(sec('[data-menfez]', ust)).toHaveLength(agac?.menfez?.n ?? 0)
      for (const tur of ['kol', 'ara', 'ana']) expect(capler(container, tur), tur).toEqual(capler(ust, tur))
      const kol = agac?.satirlar.find((r) => r.parca === 'kol')?.cap
      expect(capler(container, 'kol')).toEqual(kol ? Array.from({ length: agac?.menfez?.n ?? 0 }, () => kol) : [])
      expect(capler(container, 'ara')).toEqual((agac?.aralar ?? []).map((k) => String(k.cap)).sort())
      expect(capler(container, 'ana')).toEqual([cozum.hat.find((r) => r.tip === 'yuvarlak' && r.parca === undefined)?.cap])
      cleanup()
    }
  })

  it('çap yazısı iki görünüşte aynı biçimdedir: her yazının altında onu saran koyu, yarı saydam zemin; zemin kabın içinde (TSR-341)', () => {
    for (const o of [{ alan: '400', yuk: '6', mekan: 'depo' }, { cikis: 'duvar' }] as const) for (const dar of [false, true]) {
      const { container, ust, sec, W } = ciz(o, { dar })
      for (const k of [container, ust]) {
        const L = sec('[data-ha="cap"]', k)
        expect(L.length).toBeGreaterThan(0)
        expect(sec('[data-ha="cap-etiket"]', k)).toHaveLength(L.length)
        const Z = sec('[data-ha="cap-zemin"]', k).map((z) => ['x', 'y', 'width', 'height'].map((d) => Number(z.getAttribute(d))) as [number, number, number, number])
        Z.forEach(([x, y, w, h], i) => Z.slice(i + 1).forEach(([x2, y2, w2, h2]) => expect(x + w <= x2 || x2 + w2 <= x || y + h <= y2 || y2 + h2 <= y, `${JSON.stringify(o)} ${dar} ${k === ust}`).toBe(true)))
        for (const t of L) {
          const z = t.previousElementSibling, x = Number(z?.getAttribute('x')), en = Number(z?.getAttribute('width')), tx = Number(t.getAttribute('x')), y = Number(t.getAttribute('y'))
          expect(z?.getAttribute('fill')).toBe('hsl(var(--surface-deep) / .78)')
          expect(x + en).toBeLessThanOrEqual(W)
          expect(tx).toBeGreaterThan(x)
          expect(tx).toBeLessThan(x + en)
          expect(y).toBeGreaterThan(Number(z?.getAttribute('y')))
          expect(y).toBeLessThan(Number(z?.getAttribute('y')) + Number(z?.getAttribute('height')))
        }
      }
      cleanup()
    }
  })

  it('yazılan çaplar da aynı: 200 m² odada kol Ø400, ana Ø560', () => {
    const { container, ust } = ciz({ alan: '200', yuk: '4' })
    expect(yazilar(container).sort()).toEqual(['Ø400', 'Ø560'])
    expect(yazilar(ust).sort()).toEqual(['Ø400', 'Ø560'])
  })

  it('duvardan dışarı: ikisinde de menfez ve kanal yok, fan duvarda ve çap aynı', () => {
    const { container, ust, sec } = ciz({ cikis: 'duvar' })
    for (const k of [container, ust]) {
      expect(sec('[data-menfez], [data-kanal="kol"], [data-kanal="ana"]', k)).toHaveLength(0)
      expect(sec('[data-ha="duvar-fan"] [data-ha="fan"]', k)).toHaveLength(1)
      expect(yazilar(k)).toEqual(['Ø100'])
    }
  })

  it('ticari mutfak: ikisinde de davlumbaz, menfez yok', () => {
    const { container, ust, sec } = ciz(TICARI)
    for (const k of [container, ust]) { expect(sec('[data-ha="davlumbaz"]', k)).toHaveLength(1); expect(sec('[data-menfez]', k)).toHaveLength(0) }
  })

  it('dikdörtgen ana kanal: ikisinde de ölçüsü yazılır', () => {
    const hat: HatSatiri[] = [{ id: 1, tip: 'menfez' }, { id: 2, tip: 'dikdortgen', a: '400', b: '250', boy: '10', dirsek: '2', te: '0', damper: '0', gc: '1' }, { id: 3, tip: 'panjur' }]
    const { container, ust } = ciz({ hatlar: { ...BAS.hatlar, kanal: hat } })
    for (const k of [container, ust]) { expect(yazilar(k)).toEqual(['400×250']); expect(capler(k, 'ana')).toEqual(['400']) }
  })
})

describe('mekânlar ve fan', () => {
  it('her mekân iki çıkışta ve iki kapta çizilir; sayı bozulmaz, yazı kabın içinde kalır', () => {
    for (const mekan of MEKANLAR) for (const cikis of ['kanal', 'duvar'] as const) for (const dar of [false, true]) {
      const { container, ust, W } = ciz({ ...mekanDegistir(BAS, mekan), alan: '20', yuk: '2.7', cikis }, { dar })
      expect(container.querySelectorAll('polygon').length, mekan).toBeGreaterThan(20)
      for (const k of [container, ust]) {
        expect(k.innerHTML).not.toMatch(/NaN|undefined|Infinity/)
        for (const t of k.querySelectorAll('text[x]')) { expect(Number(t.getAttribute('x'))).toBeGreaterThanOrEqual(0); expect(Number(t.getAttribute('x'))).toBeLessThanOrEqual(W) }
      }
      cleanup()
    }
  })

  it('eşya mekâna göre değişir; lokanta masaları, ticari mutfak pişirme hattını alır; büyük odada eşya tekrarlanır', () => {
    const tur = (o: Partial<Durum>) => odaDurumu(o).veri.esya
    expect(MEKANLAR.map((mekan) => tur(mekanDegistir(BAS, mekan)))).toEqual(['banyo', 'mutfak', 'oda', 'ev', 'depo', null])
    expect([tur({ kullanim: 'lokanta' }), tur(TICARI)]).toEqual(['salon', 'ticari'])
    const n = (alan: string) => { const k = ciz({ alan }).ust.querySelectorAll('[data-ha="esya"] rect').length; cleanup(); return k }
    expect(n('200')).toBeGreaterThan(3 * n('20'))
  })

  it('fanın yeri tipine göre: kanal tipi odanın içinde, duvar tipi cephede, çatı tipi dışarıdaki uçta; fana tıklanınca modele gider', () => {
    const x = (fanTip: FanTipi | null): number => { const v = Number(ciz({}, { fanTip }).container.querySelector('[data-ha="fan"] circle')?.getAttribute('cx')); cleanup(); return v }
    expect(x('kanal')).toBeLessThan(x('duvar'))
    expect(x('duvar')).toBeLessThan(x('cati'))
    const { git, sec } = ciz()
    fireEvent.click(sec('[data-ha="fan"]')[0] as Element)
    expect(git).toHaveBeenCalledTimes(1)
  })

  it('debi yoksa yalnız eşyalı oda; kaynaklı debide tavan sorulmadığı için ölçüsü yazılmaz', () => {
    const { sec } = ciz({ alan: '' })
    expect(sec('[data-kanal], [data-menfez], [data-ha="fan"], .ha-akis, .ha-don')).toHaveLength(0)
    expect(sec('polygon').length).toBeGreaterThan(20)
    cleanup()
    expect(ciz().container.querySelector('[data-ha="tavan"]')?.textContent).toBe('2.7 m')
    cleanup()
    expect(ciz(mekanDegistir(BAS, 'banyo')).container.querySelector('[data-ha="tavan"]')).toBeNull()
  })
})

describe('bakış', () => {
  it('küçük ve çok büyük odada, geçişin her anında görünür noktalar kabın içindedir', () => {
    for (const [W, H, dar] of KAPLAR) for (const alan of ['2', '20', '792', '100000']) for (const yuk of ['2.2', '8']) {
      const v = cizimHedefi(odaDurumu({ alan, yuk }).veri, W, H, dar), K = kap3b(W, H, dar)
      for (const p of [0, 0.5, 1]) for (const n of sinirNoktalari(v)) {
        const [x, y] = izdusum(kameraKur(v, W, H, dar, p), n)
        expect(x).toBeGreaterThanOrEqual(K.kx0 - 0.01); expect(x).toBeLessThanOrEqual(K.kx1 + 0.01)
        expect(y).toBeGreaterThanOrEqual(K.ky0 - 0.01); expect(y).toBeLessThanOrEqual(K.ky1 + 0.01)
      }
    }
  })

  it('telefonda büyük salon ortada küçük kalmaz: 3 boyutlu çizim genişliği doldurur ve boyun en az %62’sini tutar', () => {
    const [W, H, dar] = KAPLAR[1], v = cizimHedefi(odaDurumu({ alan: '792', yuk: '5', kullanim: 'lokanta' }).veri, W, H, dar), K = kap3b(W, H, dar), kam = kameraKur(v, W, H, dar, 0)
    const P = sinirNoktalari(v).map((n) => izdusum(kam, n)), xs = P.map((n) => n[0]), ys = P.map((n) => n[1])
    expect((Math.max(...xs) - Math.min(...xs)) / (K.kx1 - K.kx0)).toBeGreaterThan(0.95)
    expect((Math.max(...ys) - Math.min(...ys)) / (K.ky1 - K.ky0)).toBeGreaterThan(0.62)
  })

  it('ara hâl: sayılar akar, fazla menfez kendi yerinde belirir; sonda hedefin kendisi', () => {
    const k = (o: Partial<Durum>) => cizimHedefi(odaDurumu(o).veri, 584, 438, false), p = k({}), n = k({ alan: '200', yuk: '4' }), o = araVeri(p, n, 0.5)
    expect(o.a).toBeCloseTo((p.a + n.a) / 2, 6)
    expect(o.men.map((m) => m.o)).toEqual([1, 0.5])
    expect(araVeri(n, p, 0.5).men.map((m) => m.o)).toEqual([1, 0.5])
    expect(araVeri(p, n, 1)).toBe(n)
    expect([ustOpakligi(0), ustOpakligi(0.5), ustOpakligi(1)]).toEqual([0, 0, 1])
  })
})

describe('hareket ve uç girdi', () => {
  it('hız debiyle orantılı: debi 2 katına çıkınca pervane süresi yarıya iner', () => {
    const don = (q: string) => { const s = parseFloat((ciz({ hDebi: q }).container.querySelector('.ha-don') as SVGGElement).style.animationDuration); cleanup(); return s }
    expect(don('325') / don('650')).toBeCloseTo(2, 1)
    expect(don('325')).toBeCloseTo(260 / 325, 6)
  })

  it('bulanıklık süzgeci yok; en büyük lokantada bile çizim öğesi sınırlı', () => {
    const { container } = ciz({ alan: '100000', yuk: '5', kullanim: 'lokanta' }, { dar: true })
    expect(container.querySelectorAll('filter, feGaussianBlur')).toHaveLength(0)
    expect(container.querySelectorAll('*').length).toBeLessThan(4000)
  })

  it('kötü hat ve oda değerinde geometri bozulmaz', () => {
    for (const w of ['1e9', '-5', 'NaN', 'Infinity', 'abc', '1e308', '0.0001']) {
      const hat: HatSatiri[] = [{ id: 1, tip: 'menfez' }, { id: 2, tip: 'dikdortgen', cap: w, a: w, b: w, boy: w, dirsek: w, te: w, damper: w, gc: w }, { id: 3, tip: 'panjur' }]
      for (const o of [{ hatlar: { ...BAS.hatlar, kanal: hat } }, { alan: w, yuk: w, deg: w }]) {
        const { container, ust } = ciz(o)
        for (const k of [container, ust]) expect(k.innerHTML).not.toMatch(/ (?:points|d|x|y|cx|cy|r|rx|ry|width|height|transform|stroke-width)="[^"]*(?:NaN|Infinity)/)
        for (const k of [container, ust]) expect(k.innerHTML).not.toMatch(/ (?:r|width|height)="-/)
        cleanup()
      }
    }
  })
})
