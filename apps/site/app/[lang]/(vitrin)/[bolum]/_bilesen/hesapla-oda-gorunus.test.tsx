import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { fmtSade, odaDurumu } from './hesapla-oda.fikstur'
import { HesaplaGovdesi, type GovdeProps } from './hesapla-govdesi.fikstur'
import { GorunusSecici, OdaCizimi, type Gorunus } from './hesapla-oda-gorunus'
import type { OdaVeri } from './hesapla-oda-veri'
import { haMetinSuz } from './hesapla-ortak'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

/** Oda için fan: görünüş düğmesi, geçiş ve sabit kutu (OPS-1016). Kare zamanı elle verilir. */
let kareler: Array<(z: number) => void> = []
let azalt = false
const kareVer = (z: number): void => { const k = kareler; kareler = []; act(() => k.forEach((f) => f(z))) }
beforeEach(() => {
  kareler = []; azalt = false
  vi.stubGlobal('requestAnimationFrame', (f: (z: number) => void) => kareler.push(f))
  vi.stubGlobal('cancelAnimationFrame', (no: number) => { kareler[no - 1] = () => undefined })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: azalt && q.includes('reduced-motion'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })))
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const git = (): void => undefined
const gorunen = (): (string | null)[] => [...document.querySelectorAll('[data-gorunus]')].map((g) => g.getAttribute('data-gorunus'))

describe('GorunusSecici', () => {
  function Kap() {
    const [g, setG] = React.useState<Gorunus>('3b')
    return <GorunusSecici secili={g} onSec={setG} etiket="Görünüş" adlar={{ '3b': '3 boyutlu', ust: 'Üstten, ölçekli' }} />
  }
  const secili = (): string | null => screen.getByRole('radio', { checked: true }).textContent

  it('adlı radiogroup, iki seçenek; 3 boyutlu seçili açılır, tıklama seçer', () => {
    render(<Kap />)
    expect(screen.getByRole('radiogroup', { name: 'Görünüş' })).toBeTruthy()
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['3 boyutlu', 'Üstten, ölçekli'])
    expect(secili()).toBe('3 boyutlu')
    fireEvent.click(screen.getByRole('radio', { name: 'Üstten, ölçekli' }))
    expect(secili()).toBe('Üstten, ölçekli')
  })

  it('klavye: ok, Home ve End seçer, odak seçiliyle gider; başka tuş değiştirmez', () => {
    render(<Kap />)
    screen.getByRole('radio', { name: '3 boyutlu' }).focus()
    for (const [key, ad] of [['ArrowRight', 'Üstten, ölçekli'], ['ArrowRight', '3 boyutlu'], ['ArrowLeft', 'Üstten, ölçekli'], ['ArrowUp', '3 boyutlu'], ['ArrowDown', 'Üstten, ölçekli'], ['Home', '3 boyutlu'], ['End', 'Üstten, ölçekli'], ['a', 'Üstten, ölçekli']] as const) {
      fireEvent.keyDown(document.activeElement as Element, { key })
      expect(secili(), key).toBe(ad)
      expect(document.activeElement?.textContent, key).toBe(ad)
    }
  })
})

describe('OdaCizimi: geçiş', () => {
  const dugum = (gorunus: Gorunus, veri: OdaVeri = odaDurumu().veri) => <svg><OdaCizimi W={584} H={438} veri={veri} gorunus={gorunus} fmt={fmtSade} ozet={['özet 1', 'özet 2']} olcu="20 m²" cikis="çıkış" git={git} /></svg>
  const ortak = (): string[] => [...document.querySelectorAll('[data-ha="ozet"], [data-ha="oda-olcusu"]')].map((t) => [t.textContent, t.getAttribute('x'), t.getAttribute('y')].join('|'))

  it('görünüş değişince kamera önce yükselir, sonra üstten görünüş belirir; özet ve oda ölçüsü yerinden oynamaz', () => {
    const { rerender } = render(dugum('3b'))
    const bas = ortak(), ilk = document.querySelector('[data-gorunus="3b"] polygon')?.getAttribute('points')
    expect(gorunen()).toEqual(['3b'])
    expect(kareler).toHaveLength(0)
    rerender(dugum('ust'))
    kareVer(1000); kareVer(1300)
    expect(gorunen()).toEqual(['3b'])
    expect(document.querySelector('[data-gorunus="3b"] polygon')?.getAttribute('points')).not.toBe(ilk)
    kareVer(1470)
    expect(gorunen()).toEqual(['3b', 'ust'])
    expect(ortak()).toEqual(bas)
    kareVer(1800)
    expect(gorunen()).toEqual(['ust'])
    expect(kareler).toHaveLength(0)
    expect(ortak()).toEqual(bas)
    rerender(dugum('3b'))
    kareVer(3000); kareVer(3900)
    expect(gorunen()).toEqual(['3b'])
    expect(document.querySelector('[data-gorunus="3b"] polygon')?.getAttribute('points')).toBe(ilk)
  })

  it('azaltılmış hareket: görünüş ve girdi ANINDA değişir, hiç kare istenmez', () => {
    azalt = true
    const { rerender } = render(dugum('3b'))
    rerender(dugum('ust'))
    expect(gorunen()).toEqual(['ust'])
    rerender(dugum('ust', odaDurumu({ alan: '200', yuk: '4' }).veri))
    expect(document.querySelectorAll('[data-menfez]')).toHaveLength(2)
    expect(document.querySelector('[data-kanal="ana"]')?.getAttribute('data-cap')).toBe('560')
    expect(kareler).toHaveLength(0)
  })

  it('girdi değişince sayılar akar, sonda hedefte durur; değerce aynı veri geçiş başlatmaz', () => {
    const { rerender } = render(dugum('ust'))
    rerender(dugum('ust', odaDurumu().veri))
    expect(kareler).toHaveLength(0)
    rerender(dugum('ust', odaDurumu({ alan: '200', yuk: '4' }).veri))
    kareVer(0); kareVer(300)
    const ara = Number(document.querySelector('[data-kanal="ana"]')?.getAttribute('data-cap'))
    expect(ara).toBeGreaterThan(200); expect(ara).toBeLessThan(560)
    kareVer(900)
    expect(document.querySelector('[data-kanal="ana"]')?.getAttribute('data-cap')).toBe('560')
  })
})

describe('sayfada', () => {
  const taban = (dil: 'tr' | 'en'): GovdeProps => ({
    dil: dil === 'en' ? 'EN' : 'TR', mobil: false, anasayfaHref: '/' + dil, metin: haMetinSuz(sozluk(dil), dil), serit: {}, urunler: {}, veri: HESAP_VERISI, teklifHref: '/x', ilkOneri: null,
  })
  const olc = (): void => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(584)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(438)
  }

  it.each([['tr', '3 boyutlu', 'Üstten, ölçekli', '3 boyutlu çizim: ', 'Üstten ölçekli plan: '], ['en', '3D', 'Top view, to scale', '3D drawing: ', 'Scale plan from above: ']] as const)('%s: 3 boyutlu açılır, düğmeyle üstten görünüşe geçer; çizimin adı görünüşle değişir, menfez sayısı değişmez', (dil, ad3, adUst, et3, etUst) => {
    olc(); azalt = true
    render(<HesaplaGovdesi {...taban(dil)} />)
    const ad = (): string => document.querySelector('.ha-sahne-ic svg')?.getAttribute('aria-label') ?? ''
    expect(gorunen()).toEqual(['3b'])
    expect(ad().startsWith(et3)).toBe(true)
    const n = document.querySelectorAll('[data-menfez]').length, kutu = document.querySelector('.ha-sahne-ic')?.getAttribute('style')
    fireEvent.click(screen.getByRole('radio', { name: adUst }))
    expect(gorunen()).toEqual(['ust'])
    expect(ad().startsWith(etUst)).toBe(true)
    expect(document.querySelectorAll('[data-menfez]')).toHaveLength(n)
    expect(document.querySelector('.ha-sahne-ic')?.getAttribute('style')).toBe(kutu)
    fireEvent.click(screen.getByRole('radio', { name: ad3 }))
    expect(gorunen()).toEqual(['3b'])
    expect(document.body.textContent).not.toContain('⟦')
  })

  it.each([
    ['tr', /Hava nasıl çıkacak/, /Duvardan dışarı/, ['3 boyutlu', 'Üstten, ölçekli'], ['Fan duvarda', 'Duvar geçişi Ø100 · 325 m³/h']],
    ['en', /How will the air/, /wall/i, ['3D', 'Top view, to scale'], ['Fan in wall', 'Wall opening Ø100 · 325 m³/h']],
  ] as const)('duvardan dışarı (%s) iki görünüşte de çizilir; özet iki satır: fan duvarda, geçişin çapı ve debisi (TSR-341)', (dil, adim, cikis, gorunusler, ozet) => {
    olc(); azalt = true
    render(<HesaplaGovdesi {...taban(dil)} />)
    fireEvent.click(screen.getByRole('button', { name: adim }))
    fireEvent.click(screen.getByRole('radio', { name: cikis }))
    for (const g of gorunusler) {
      fireEvent.click(screen.getByRole('radio', { name: g }))
      expect(document.querySelectorAll('[data-ha="duvar-fan"]'), g).toHaveLength(1)
      expect([...document.querySelectorAll('[data-ha="ozet"]')].map((t) => t.textContent?.replace(/\u00A0/g, ' '))).toEqual(ozet)
    }
  })

  it('perde ve jet fan sayfasında görünüş düğmesi ve oda kutusu yoktur', () => {
    for (const arac of ['perde', 'jet'] as const) {
      render(<HesaplaGovdesi {...taban('tr')} arac={arac} />)
      expect(document.querySelector('.ha-gorunus, .ha-sahne-oda')).toBeNull()
      cleanup()
    }
  })

  it('CSS: oda çiziminin boyu yalnız genişliğinden gelir (sabit en-boy), her aralıkta tanımlı', () => {
    const css = readFileSync(path.join(process.cwd(), 'app/[lang]/(vitrin)/[bolum]/_bilesen/hesapla-sahne.css'), 'utf8')
    expect(css).toMatch(/\.ha-sahne-oda \.ha-sahne-ic\{height:auto;aspect-ratio:4\/3/)
    for (const [px, oran] of [[1279, '16/9'], [767, '4/3'], [479, '1/1']] as const) expect(css).toContain(`@media (max-width:${px}px){.ha-sahne-oda .ha-sahne-ic{aspect-ratio:${oran}}`)
  })
})
