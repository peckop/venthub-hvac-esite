import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import { secHesapla } from '@/lib/hesaplayici/hesapla-sec'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { BAS, fanSorgusu } from './hesapla-durum'
import { HesaplaGovdesi, type HesaplaGovdesiProps } from './hesapla-govdesi'
import { haMetinSuz } from './hesapla-ortak'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

/**
 * TSR-319 (HS2-10): "Sade/Mühendis geçişinde ortak öğe yer ve boy değiştirmez". Tarayıcı ölçümü ölçücüde (x/y/w/h); burada iki sözleşme sınanır:
 * (1) CSS: çizim kabı sabit boyda, `flex-grow` yok, şerit çizimin hemen altında; (2) DOM: Sade ve Mühendis yazıları aynı yuvada üst üste,
 * etkin olmayan görünmez ve ekran okuyucudan gizli (yuva her iki görünümde aynı iki içeriği taşır, bu yüzden boyu aynıdır).
 */
const KLASOR = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const css = (ad: string): string => readFileSync(path.join(KLASOR, ad), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const kural = (kaynak: string, secici: string): string => {
  const m = kaynak.match(new RegExp('(?:^|\\n|\\})\\s*' + secici.replace(/[.[\]]/g, '\\$&') + '\\s*\\{([^}]*)\\}'))
  if (!m) throw new Error('CSS kuralı yok: ' + secici)
  return m[1] ?? ''
}

describe('çizim kabı sabit boy (CSS sözleşmesi)', () => {
  const sahne = css('hesapla-sahne.css')

  it('.ha-sahne-ic: flex:none, yükseklik değişkenden; flex-grow, flex-basis ve yüzde yükseklik yok', () => {
    const k = kural(sahne, '.ha-sahne-ic')
    expect(k).toMatch(/flex:\s*none/)
    expect(k).toMatch(/height:\s*var\(--ha-sahne-boy\)/)
    expect(k).not.toMatch(/flex:\s*1|flex-grow|flex-basis|min-height|%/)
  })

  it('boy değişkeni üç aralıkta sabit px: masaüstü 540, ≤1279 px 400, telefon (≤767 px) 236 (HS2-35)', () => {
    expect(kural(sahne, '.ha-sahne')).toMatch(/--ha-sahne-boy:\s*540px/)
    expect(sahne).toMatch(/@media \(max-width:1279px\)\{\.ha-sahne\{--ha-sahne-boy:400px\}\}/)
    expect(sahne).toMatch(/@media \(max-width:767px\)\{\.ha-sahne\{--ha-sahne-boy:236px\}\}/)
  })

  it('basınç şeridi çizimin hemen altında: sütun uzayınca şerit aşağı kaymaz (space-between yok)', () => {
    const k = kural(sahne, '.ha-sahne')
    expect(k).toMatch(/justify-content:\s*flex-start/)
    expect(k).not.toMatch(/space-between|space-around|flex-end/)
  })

  it('koyu sahne bloğu kendi içeriği kadar: girdi sütunu uzayınca çizimin altında boş koyu bant kalmaz (TSR-323)', () => {
    expect(kural(sahne, '.ha-sahne')).toMatch(/align-self:\s*start/)
  })

  it('şerit (.ha-pay) büyümez; yuva kuralları var', () => {
    const arac = css('hesapla-arac.css')
    expect(kural(arac, '.ha-pay')).toMatch(/flex:\s*none/)
    expect(kural(arac, '.ha-yuva-gizli')).toMatch(/visibility:\s*hidden/)
    expect(kural(arac, '.ha-yuva>.ha-yuva-i')).toMatch(/grid-area:\s*1\/1/)
  })
})

describe('Sade/Mühendis yuvaları (DOM sözleşmesi)', () => {
  const SERIT = { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli seviyeler', 'ds.bolumler': 'Bölümler', 'ds.diger-n': 'Diğer ({n})' }
  const sorgu = fanSorgusu(BAS, 'tr')
  const yanit = sorgu ? secHesapla(FAN_FIKSTUR, sorgu) : null
  const taban: HesaplaGovdesiProps = {
    dil: 'TR', mobil: false, anasayfaHref: '/tr', metin: haMetinSuz(sozluk('tr'), 'tr'), serit: SERIT, urunler: {}, veri: HESAP_VERISI, teklifHref: '/tr/teklif-iste',
    ilkOneri: sorgu && yanit ? { sorgu, yanit } : null,
  }
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    window.history.replaceState({}, '', '/')
  })

  const yuvalar = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('.ha-yuva, .ha-yer'))

  it('iki görünümde de aynı yuvalar vardır (yer ve sayı değişmez); gizli olan aria-hidden', () => {
    render(<HesaplaGovdesi {...taban} />)
    const sade = yuvalar().length
    expect(sade).toBeGreaterThan(3)
    for (const y of document.querySelectorAll('.ha-yuva-gizli')) expect(y.closest('[aria-hidden="true"]') !== null || y.getAttribute('aria-hidden') === 'true').toBe(true)
    cleanup()
    window.history.replaceState({}, '', '/tr/hesapla?gor=muh')
    render(<HesaplaGovdesi {...taban} />)
    expect(yuvalar().length).toBe(sade)
  })

  it('her yuva iki görünümün yazısını da taşır: Sade cümlesi Mühendis iken de DOM da, görünmez', () => {
    render(<HesaplaGovdesi {...taban} />)
    const cumle = document.querySelector<HTMLElement>('aside .ha-cumle')
    expect(cumle?.querySelectorAll('.ha-yuva-i')).toHaveLength(2)
    const [a, b] = Array.from(cumle?.querySelectorAll<HTMLElement>('.ha-yuva-i') ?? [])
    expect(a?.classList.contains('ha-yuva-gizli')).toBe(false)
    expect(b?.classList.contains('ha-yuva-gizli')).toBe(true)
    expect(b?.getAttribute('aria-hidden')).toBe('true')
    expect(a?.textContent).not.toBe(b?.textContent)
  })

  it('Mühendis: etkin olan ikinci içerik, Sade gizli; büyük sayı açıklaması (em) yerini tutar', () => {
    window.history.replaceState({}, '', '/tr/hesapla?gor=muh')
    render(<HesaplaGovdesi {...taban} />)
    const [a, b] = Array.from(document.querySelectorAll<HTMLElement>('aside .ha-cumle .ha-yuva-i'))
    expect(a?.classList.contains('ha-yuva-gizli')).toBe(true)
    expect(b?.classList.contains('ha-yuva-gizli')).toBe(false)
    const em = Array.from(document.querySelectorAll<HTMLElement>('aside .ha-buyuk em'))
    expect(em).toHaveLength(2)
    for (const e of em) { expect(e.classList.contains('ha-yuva-gizli')).toBe(true); expect(e.getAttribute('aria-hidden')).toBe('true') }
  })
})

describe('çizim kabını izler (TSR-320 b)', () => {
  const sahne = readFileSync(path.join(KLASOR, 'hesapla-sahne.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

  it('CSS: SVG kabı doldurur (width/height %100); öznitelik geç kalsa bile taşma ve boşluk kalmaz', () => {
    const k = kural(sahne, '.ha-sahne-ic>svg')
    expect(k).toMatch(/position:\s*absolute/)
    expect(k).toMatch(/width:\s*100%/)
    expect(k).toMatch(/height:\s*100%/)
  })

  it('Sahne: kap boyu değişince SVG ölçüsü ve viewBox yeni ölçüye güncellenir (ResizeObserver)', async () => {
    const { Sahne } = await import('./hesapla-sahne-ortak')
    const olcu = { w: 676, h: 528 }
    const gozlemciler: Array<() => void> = []
    vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { gozlemciler.push(f) } observe() { /* yok */ } disconnect() { /* yok */ } })
    const w = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => olcu.w)
    const h = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => olcu.h)
    try {
      const { container } = render(<Sahne boy={236} etiket="Kesit">{(gw, gh) => <rect width={gw} height={gh} />}</Sahne>)
      const svg = () => container.querySelector('svg')
      expect([svg()?.getAttribute('width'), svg()?.getAttribute('height')]).toEqual(['676', '528'])
      olcu.w = 661; olcu.h = 432
      await act(async () => { for (const g of gozlemciler) g() })
      expect([svg()?.getAttribute('width'), svg()?.getAttribute('height'), svg()?.getAttribute('viewBox')]).toEqual(['661', '432', '0 0 661 432'])
      olcu.w = 1000; olcu.h = 540
      await act(async () => { for (const g of gozlemciler) g() })
      expect(svg()?.getAttribute('viewBox')).toBe('0 0 1000 540')
    } finally {
      w.mockRestore(); h.mockRestore()
    }
  })
})
