import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FanTipi } from '@/lib/hesaplayici/fan-tipler'
import { BAS, type Durum } from './hesapla-durum'
import { fmtSade, odaDurumu } from './hesapla-oda.fikstur'
import { cizimHedefi } from './hesapla-oda-veri'
import { OdaSahne } from './hesapla-sahne-oda'

afterEach(cleanup)

/**
 * Oda için fan: ölçekli üst bakış (TSR-336, OPS-1016; HS2-130). Sahne hesap yapmaz; adet ve çap `hatCoz` sonucundan gelir. Ölçek, çizimin kendi ölçek
 * çubuğundan okunur (px/m) ve menfez ile kanal genişliği ona göre sınanır.
 */
function ciz(o: Partial<Durum>, ek: { dar?: boolean; fanTip?: FanTipi | null } = {}) {
  const { veri, cozum } = odaDurumu(o, ek.fanTip ?? null), dar = ek.dar ?? false, [W, H] = dar ? [340, 340] : [584, 438]
  const git = vi.fn()
  const { container } = render(<svg><OdaSahne W={W} H={H} dar={dar} v={cizimHedefi(veri, W, H, dar)} kimlik="t" fmt={fmtSade} cikis="çıkış" git={git} /></svg>)
  const sec = (s: string): Element[] => [...container.querySelectorAll(s)]
  const olcek = container.querySelector('[data-ha="olcek"]')
  const yol = /^M(\S+) \S+V\S+H(\S+)V/.exec(olcek?.querySelector('path')?.getAttribute('d') ?? '')
  const pxm = yol ? (Number(yol[2]) - Number(yol[1])) / Number(olcek?.getAttribute('data-m')) : NaN
  return { container, sec, agac: cozum.agac, git, pxm, W, H }
}
const say = (e: Element | null | undefined, ad: string): number => Number(e?.getAttribute(ad))

describe('OdaSahne', () => {
  it.each([['20', '2.7'], ['60', '4'], ['200', '4'], ['1000', '4']])('%s m²: menfez, kol ve ara kanal sayısı hesabın sayısıdır, hepsi çizim alanının içindedir', (alan, yuk) => {
    for (const dar of [false, true]) {
      const { sec, agac, container, W, H } = ciz({ alan, yuk }, { dar })
      const adet = agac?.menfez?.n ?? 0
      expect(adet).toBeGreaterThan(0)
      expect(sec('[data-menfez]')).toHaveLength(adet)
      expect(sec('[data-kanal="kol"]')).toHaveLength(adet > 1 ? adet : 0)
      expect(sec('[data-kanal="ara"]')).toHaveLength(agac?.aralar.length ?? -1)
      expect(sec('[data-kanal="ana"]')).toHaveLength(1)
      for (const m of sec('[data-menfez]')) {
        const [x = NaN, y = NaN] = (/translate\((\S+) (\S+)\)/.exec(m.getAttribute('transform') ?? '') ?? []).slice(1).map(Number)
        expect(x).toBeGreaterThan(0)
        expect(x).toBeLessThan(W)
        expect(y).toBeGreaterThan(0)
        expect(y).toBeLessThan(H)
      }
      expect(container.innerHTML).not.toMatch(/NaN|undefined|Infinity/)
      cleanup()
    }
  })

  it('ölçek: 20 m² odada 500×300 menfez ve Ø200 kanal ölçek çubuğuyla aynı oranda; çap hesaptan', () => {
    const { sec, pxm } = ciz({})
    expect(pxm).toBeGreaterThan(20)
    const kutu = sec('[data-menfez] rect')[0]
    expect(say(kutu, 'width') / pxm).toBeCloseTo(0.5, 1)
    expect(say(kutu, 'height') / pxm).toBeCloseTo(0.3, 1)
    const ana = sec('[data-kanal="ana"]')[0]
    expect(say(ana, 'data-cap')).toBe(200)
    expect(say(ana?.querySelectorAll('path')[1], 'stroke-width') / pxm).toBeCloseTo(0.2, 1)
  })

  it('200 m²: ana Ø560 kollardan (Ø400) kalın; damper her kolda; çaplar çizimde yazılı', () => {
    const { sec, pxm } = ciz({ alan: '200', yuk: '4' })
    const kalin = (s: string) => say(sec(s)[0]?.querySelectorAll('path')[1], 'stroke-width')
    expect(say(sec('[data-kanal="ana"]')[0], 'data-cap')).toBe(560)
    expect(sec('[data-kanal="kol"]').map((k) => say(k, 'data-cap'))).toEqual([400, 400])
    expect(kalin('[data-kanal="ana"]') / pxm).toBeCloseTo(0.56, 1)
    expect(kalin('[data-kanal="kol"]') / pxm).toBeCloseTo(0.4, 1)
    expect(sec('[data-ha="damper"]')[0]?.getAttribute('d')?.match(/M/g)).toHaveLength(2)
    expect(sec('[data-ha="cap"]').map((t) => t.textContent).sort()).toEqual(['Ø400', 'Ø560'])
  })

  it('debi yoksa yalnız oda, eşya ve ölçek: kanal, menfez, fan çizilmez', () => {
    const { sec } = ciz({ alan: '' })
    expect(sec('[data-kanal], [data-menfez], [data-ha="fan"], [data-ha="akis"], .ha-akis')).toHaveLength(0)
    expect(sec('[data-ha="olcek"]')).toHaveLength(1)
    expect(sec('[data-ha="esya"] rect').length).toBeGreaterThan(5)
  })

  it('ticari mutfak: menfez yerine davlumbaz', () => {
    const { sec } = ciz({ mekan: 'mutfak', kullanim: 'ticari-mutfak', yontem: 'davlumbaz', hDebi: '1500' })
    expect(sec('[data-ha="davlumbaz"]')).toHaveLength(1)
    expect(sec('[data-menfez]')).toHaveLength(0)
    expect(say(sec('[data-kanal="ana"]')[0], 'data-cap')).toBe(280)
  })

  it('duvardan dışarı: oda içinde kanal ve menfez yok; fan duvarda, geçişin çapı yazılı', () => {
    const { sec } = ciz({ cikis: 'duvar' })
    expect(sec('[data-menfez], [data-kanal="kol"], [data-kanal="ana"]')).toHaveLength(0)
    expect(sec('[data-ha="duvar-fan"] [data-ha="fan"]')).toHaveLength(1)
    expect(say(sec('[data-kanal="duvar"]')[0], 'data-cap')).toBe(100)
    expect(sec('[data-ha="cap"]').map((t) => t.textContent)).toEqual(['Ø100'])
  })

  it('fanın yeri tipine göre: duvar fanı duvarda, çatı fanı dışarıda; fana tıklanınca modele gider', () => {
    const x = (fanTip: FanTipi | null): number => {
      const { sec } = ciz({}, { fanTip })
      const v = Number(/translate\((\S+) /.exec(sec('[data-ha="fan"]')[0]?.getAttribute('transform') ?? '')?.[1])
      cleanup()
      return v
    }
    expect(x(null)).toBeLessThan(x('duvar'))
    expect(x('duvar')).toBeLessThan(x('cati'))
    const { sec, git } = ciz({})
    fireEvent.click(sec('[data-ha="fan"]')[0] as Element)
    expect(git).toHaveBeenCalledTimes(1)
  })

  it('ana kanal satırı silinmişse kanal çizilmez, çökmez', () => {
    const { sec } = ciz({ hatlar: { ...BAS.hatlar, kanal: [{ id: 1, tip: 'menfez' }] } })
    expect(sec('[data-kanal="ana"]')).toHaveLength(0)
    expect(sec('[data-menfez]')).toHaveLength(1)
  })
})
