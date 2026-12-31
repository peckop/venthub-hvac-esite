import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'
import { secHesapla } from '@/lib/hesaplayici/hesapla-sec'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { BAS, fanSorgusu } from './hesapla-durum'
import { HesaplaGovdesi, type GovdeProps } from './hesapla-govdesi.fikstur'
import { haMetinSuz } from './hesapla-ortak'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

/**
 * TSR-319 (HS2-10a): çizim kabı sabit boyda durur. TSR-325 ile Sade/Mühendis anahtarı kalktı; yer değiştirme riski "Detaylı seçim" aç/kapatına kaldı.
 * Tarayıcı ölçümü ölçücüde (x/y/w/h); burada iki sözleşme sınanır: (1) CSS: çizim kabı sabit boyda, `flex-grow` yok, şerit çizimin hemen altında;
 * (2) DOM: yuva yok, "Detaylı seçim" açıkken çizim, şerit ve sonuç kartının yazısı kapalıyla aynıdır.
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

  it('şerit (.ha-pay) büyümez; Sade/Mühendis yuva kuralları kalktı (TSR-325)', () => {
    const arac = css('hesapla-arac.css')
    expect(kural(arac, '.ha-pay')).toMatch(/flex:\s*none/)
    expect(arac).not.toMatch(/\.ha-yuva|\.ha-yer\b/)
  })

  it('375 px kırpılmaları (TSR-336): "Detaylı seçim" düğmesi daralmaz, özet daralır; pay listesi sarar; telefonda menfez kutuları satırın tamamında', () => {
    const arac = css('hesapla-arac.css')
    expect(kural(arac, '.ha-hat-bas button')).toMatch(/flex:\s*none/)
    expect(kural(arac, '.ha-hat-bas>span')).toMatch(/min-width:\s*0/)
    expect(kural(arac, '.ha-pay-liste')).toMatch(/flex-wrap:\s*wrap/)
    expect(kural(arac, '.ha-pay-liste span')).not.toMatch(/nowrap|overflow:\s*hidden/)
    expect(kural(arac, '.ha-mf')).toMatch(/display:\s*flex/)
    expect(kural(arac, '.ha-tr .ha-mf')).toMatch(/grid-column:\s*1\/-1/)
  })
})

/** WCAG 2.x bağıl parlaklık ve kontrast oranı; girdi token kanalı ("199 36% 64%"). */
const parlaklik = (kanal: string): number => {
  const [h = 0, s = 0, l = 0] = kanal.split(/\s+/).map((x) => parseFloat(x)), S = s / 100, L = l / 100, a = S * Math.min(L, 1 - L)
  const f = (n: number): number => {
    const k = (n + h / 30) % 12, c = L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(0) + 0.7152 * f(8) + 0.0722 * f(4)
}
const kontrast = (a: string, b: string): number => {
  const x = parlaklik(a), y = parlaklik(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

describe('basınç payı renkleri (TSR-336)', () => {
  const tokenlar = ['renk', 'yuzey', 'kenar', 'metin'].map((d) => readFileSync(path.join(process.cwd(), 'styles/tokens', d + '.css'), 'utf8')).join('\n')
  const deger = (ad: string): string => {
    const m = tokenlar.match(new RegExp('--' + ad + ':\\s*([^;]+);'))?.[1]?.trim() ?? '', takma = m.match(/^var\(--([\w-]+)\)$/)?.[1]
    if (takma) return deger(takma)
    if (!/^[\d.]+ [\d.]+% [\d.]+%$/.test(m)) throw new Error('kanal değeri okunamadı: ' + ad + ' = ' + m)
    return m
  }
  const renkler = (secici: string, kaynak = 'hesapla-arac.css'): string[] => [...kural(css(kaynak), secici).matchAll(/hsl\(var\(--([\w-]+)\)\)/g)].map((m) => deger(m[1] ?? ''))
  /** sahnenin gradyanının iki ucu; kural başka renk de taşıdığından yalnız `background` okunur */
  const zemin = [...(kural(css('hesapla-sahne.css'), '.ha-sahne').match(/background:([^;]+)/)?.[1] ?? '').matchAll(/--([\w-]+)/g)].map((m) => deger(m[1] ?? ''))
  const PAY = { ana: '.ha-pay [data-renk]', kol: '.ha-pay [data-renk=kol]', ara: '.ha-pay [data-renk=ara]', mf: '.ha-pay [data-renk=mf]', el: '.ha-pay [data-renk=el]' }
  const tek = (s: string): string => renkler(s)[0] ?? ''

  it('kontrast işlevi: siyah-beyaz 21, aynı renk 1', () => {
    expect(kontrast('0 0% 0%', '0 0% 100%')).toBeCloseTo(21, 5)
    expect(kontrast('199 36% 64%', '199 36% 64%')).toBe(1)
  })

  it.each(Object.entries(PAY))('%s: her rengi (çizgililerde iki çizgi de) zeminin iki ucunda en az 3:1', (_ad, secici) => {
    const L = renkler(secici)
    expect(zemin).toHaveLength(2)
    expect(L.length).toBeGreaterThan(0)
    for (const r of L) for (const z of zemin) expect(kontrast(r, z)).toBeGreaterThanOrEqual(3)
  })

  it('yan yana gelen düz dilimler birbirine en az 1,5:1; ara kanal ve öteki eleman çizgili', () => {
    for (const [a, b] of [[PAY.mf, PAY.kol], [PAY.kol, PAY.ana], [PAY.mf, PAY.ana]] as const) expect(kontrast(tek(a), tek(b))).toBeGreaterThanOrEqual(1.5)
    for (const s of [PAY.ara, PAY.el]) {
      const [a = '', b = ''] = renkler(s)
      expect(kural(css('hesapla-arac.css'), s)).toMatch(/repeating-linear-gradient/)
      expect(kontrast(a, b)).toBeGreaterThanOrEqual(1.5)
    }
  })
})

describe('tek görünüm (DOM sözleşmesi, TSR-325)', () => {
  const SERIT = { 'tx.e_konumN': 'Konum', 'ds.konum-gizli-seviyeler': 'Gizli seviyeler', 'ds.bolumler': 'Bölümler', 'ds.diger-n': 'Diğer ({n})' }
  const sorgu = fanSorgusu(BAS, 'tr')
  const yanit = sorgu ? secHesapla(FAN_FIKSTUR, sorgu) : null
  const taban: GovdeProps = {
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

  it('yuva yok: sonuç cümlesi ve büyük sayı açıklamaları tek içeriktir, hiçbiri gizli değildir', () => {
    render(<HesaplaGovdesi {...taban} />)
    expect(yuvalar()).toHaveLength(0)
    expect(document.querySelectorAll('.ha-yuva-gizli, [aria-hidden="true"].ha-yuva-i')).toHaveLength(0)
    const em = Array.from(document.querySelectorAll<HTMLElement>('aside .ha-buyuk em'))
    expect(em).toHaveLength(2)
    for (const e of em) { expect(e.getAttribute('aria-hidden')).toBeNull(); expect(e.textContent).not.toBe('') }
  })

  it('"Detaylı seçim" açılıp kapanınca çizim kabı, şerit ve sonuç kartı yazısı değişmez (yalnız kanal hattı kartı uzar)', () => {
    const al = (): string[] => [
      document.querySelector('.ha-sahne-ic')?.getAttribute('style') ?? '',
      document.querySelector('.ha-pay')?.textContent ?? '',
      document.querySelector('aside.ha-sonuc')?.textContent ?? '',
    ]
    render(<HesaplaGovdesi {...taban} />)
    const kapali = al()
    cleanup()
    window.history.replaceState({}, '', '/tr/hesapla?detay=1')
    render(<HesaplaGovdesi {...taban} />)
    expect(document.querySelector('.ha-hat-ic')).not.toBeNull()
    expect(al()).toEqual(kapali)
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
