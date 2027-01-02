import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FanEgri, FanEgriIsaret } from './FanEgri'
import { kesisim, type EgriNokta } from './fanEgrisi'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

/**
 * FanEgri (TSR-311 dilim 2a, HS2-56/57/115). Düz eğri p = 100 − 0,5·q; ihtiyaç Q = 100 m³/h, P = 40 Pa.
 * Kesişim elle: 0,004·q² + 0,5·q − 100 = 0 → q = 107,52 m³/h, p = 46,24 Pa (model-egri.test.tsx aynı eğriyi ≈108 / 46 okur).
 * Küçük kip koordinatları çizimin kuralından elle: qM = 200, pM = 100, mL = 2, mR = 4, mT = 5, mB = 3, W×H = 128×64.
 */
const EGRI: EgriNokta[] = [[0, 100], [200, 0]]
const DIGER: EgriNokta[] = [[0, 60], [150, 0]]
const fmt = (x: number | null | undefined, k = 0): string => (x == null ? '–' : x.toLocaleString('tr-TR', { maximumFractionDigits: k, minimumFractionDigits: k }))
const metin = { etiket: 'Fan eğrisi', birimDebi: 'm³/h', birimBasinc: 'Pa' }
const nokta = kesisim(EGRI, 100, 40)

describe('FanEgri', () => {
  it('kesişim hesabı elle çıkarılan değere eşit (düzenek denetimi)', () => {
    expect(nokta?.q).toBeCloseTo(107.52, 1)
    expect(nokta?.p).toBeCloseTo(46.24, 1)
  })

  it('küçük kip: 128×64, ızgara ve eksen yazısı yok; uygun aralık bandı, boş halka ve çalışma noktası yerinde', () => {
    const { container } = render(<FanEgri kucuk kademeler={[EGRI, DIGER]} secili={0} Q={100} P={40} calisma={nokta} fmt={fmt} metin={metin} />)
    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('width')).toBe('128')
    expect(svg?.getAttribute('height')).toBe('64')
    expect(container.querySelectorAll('text')).toHaveLength(0)
    expect(container.querySelectorAll('line')).toHaveLength(1) /* yalnız taban çizgisi */
    /* bant: Q = 100 → X = 2 + 100/200·122 = 63; üst 130 → 2 + 130/200·122 = 81,3; genişlik 18,3 */
    const bant = container.querySelector('rect')
    expect(parseFloat(bant?.getAttribute('x') ?? '0')).toBeCloseTo(63, 5)
    expect(parseFloat(bant?.getAttribute('width') ?? '0')).toBeCloseTo(18.3, 5)
    const halka = container.querySelector('circle[fill="hsl(var(--surface-card))"][stroke="hsl(var(--primary-navy))"]')
    expect(parseFloat(halka?.getAttribute('cx') ?? '0')).toBeCloseTo(63, 5)
    /* çalışma noktası: X = 2 + 107,52/200·122 = 67,59; Y = 5 + (1 − 46,24/100)·56 = 35,09; küçük kipte halesiz tek kiremit nokta */
    const kiremit = container.querySelectorAll('circle[fill="hsl(var(--action-terracotta))"]')
    expect(kiremit).toHaveLength(1)
    expect(parseFloat(kiremit[0]?.getAttribute('cx') ?? '0')).toBeCloseTo(67.59, 1)
    expect(parseFloat(kiremit[0]?.getAttribute('cy') ?? '0')).toBeCloseTo(35.09, 1)
    /* ihtiyaç noktası: Y(40) = 5 + 0,6·56 = 38,6 */
    expect(parseFloat(halka?.getAttribute('cy') ?? '0')).toBeCloseTo(38.6, 5)
  })

  it('büyük kip: ızgara, birimler ve eksen sayıları; halkalı çalışma noktası; seçili kademe 2,5 px, öteki 1,5 px; hat direnci kesikli', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(500)
    const { container } = render(<FanEgri kademeler={[EGRI, DIGER]} secili={0} Q={100} P={40} calisma={nokta} fmt={fmt} metin={metin} />)
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('500')
    expect(container.querySelector('svg')?.getAttribute('height')).toBe('190')
    expect(screen.getByText('m³/h')).toBeTruthy()
    expect(screen.getByText('Pa')).toBeTruthy()
    expect(container.querySelectorAll('circle[fill="hsl(var(--action-terracotta) / 0.18)"]')).toHaveLength(1)
    expect(container.querySelectorAll('path[stroke="hsl(var(--primary-navy))"][stroke-width="2.5"]')).toHaveLength(1)
    expect(container.querySelectorAll('path[stroke="hsl(var(--border-control))"][stroke-width="1.5"]')).toHaveLength(1)
    expect(container.querySelectorAll('path[stroke-dasharray="5 5"]')).toHaveLength(1)
    expect(container.querySelectorAll('line').length).toBeGreaterThan(6)
  })

  it.each([[200, 20000], [248, 12000], [300, 10000], [320, 6000], [330, 450], [500, 15000]])('alt eksen yazıları %s px kapta, %s m³/h eğride birbirine ve "m³/h" birimine değmez (TSR-341)', (en, qEn) => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(en)
    const { container } = render(<FanEgri kademeler={[[[0, 300], [qEn, 0]]]} secili={0} Q={qEn / 2} P={80} calisma={null} fmt={fmt} metin={metin} />)
    const birim = screen.getByText('m³/h'), satir = birim.getAttribute('y')
    /* 13 px yazıda rakam en çok 7,8 px, "m³/h" en çok 29 px */
    const yari = (t: string): number => ((t.replace('.', '').length * 7.8) + (t.includes('.') ? 3.6 : 0)) / 2
    const L = [...container.querySelectorAll('text')].filter((t) => (t as Element) !== (birim as Element) && t.getAttribute('y') === satir).map((t) => ({ x: Number(t.getAttribute('x')), y: yari(t.textContent ?? '') })).sort((a, b) => a.x - b.x)
    expect(L.length).toBeGreaterThan(1)
    L.slice(1).forEach((t, i) => expect(t.x - t.y - ((L[i]?.x ?? 0) + (L[i]?.y ?? 0))).toBeGreaterThan(4))
    const son = L[L.length - 1]
    expect((son?.x ?? 0) + (son?.y ?? 0)).toBeLessThan(Number(birim.getAttribute('x')) - 29)
  })

  it('çalışma noktası yoksa kiremit nokta çizilmez; ihtiyaç halkası kalır', () => {
    const { container } = render(<FanEgri kucuk kademeler={[EGRI]} secili={0} Q={100} P={40} calisma={null} fmt={fmt} metin={metin} />)
    expect(container.querySelectorAll('circle[fill="hsl(var(--action-terracotta))"]')).toHaveLength(0)
    expect(container.querySelectorAll('circle')).toHaveLength(1)
  })

  it('geçersiz girdi (kademe yok, seçili sıra dışı, ihtiyaç yok, tek nokta) çökmez ve hiçbir şey çizmez', () => {
    for (const p of [
      { kademeler: [], secili: 0, Q: 100, P: 40 },
      { kademeler: [EGRI], secili: 3, Q: 100, P: 40 },
      { kademeler: [EGRI], secili: 0, Q: 0, P: 40 },
      { kademeler: [EGRI], secili: 0, Q: 100, P: Number.NaN },
      { kademeler: [[[0, 10]] as EgriNokta[]], secili: 0, Q: 100, P: 40 },
    ]) {
      const { container, unmount } = render(<FanEgri {...p} calisma={null} fmt={fmt} metin={metin} />)
      expect(container.querySelector('svg')).toBeNull()
      unmount()
    }
  })

  it('işaret listesi: sade modda hat direnci yok', () => {
    const m = { ihtiyac: 'ihtiyaç', calisma: 'çalışma noktası', hatDirenci: 'hat direnci', uygunAralik: 'uygun aralık' }
    const a = render(<FanEgriIsaret metin={m} />)
    expect(a.container.querySelectorAll('span > span')).toHaveLength(4)
    expect(a.container.textContent).toContain('hat direnci')
    cleanup()
    const b = render(<FanEgriIsaret metin={m} sade />)
    expect(b.container.querySelectorAll('span > span')).toHaveLength(3)
    expect(b.container.textContent).not.toContain('hat direnci')
    expect(b.container.textContent).toContain('uygun aralık')
  })
})
