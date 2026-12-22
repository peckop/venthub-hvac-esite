import { cleanup, render, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KokGrubu } from '@/lib/katalog/sayfa/icerik'
import type { TurModeli, TurSayfasi } from '@/lib/katalog/sayfa/tur-sayfasi'
import { TurGovdesi } from './tur-govdesi'

/** Tür sayfası "Sırada ne var?" bandındaki Teklif listesine git kartı (TR-101). Gerçek bileşenler çizilir; yalnız `next/navigation` sahte. */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

beforeEach(() => {
  window.localStorage.clear()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  window.matchMedia = (q: string): MediaQueryList => ({
    matches: false,
    media: q,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })
})
afterEach(cleanup)

function modeli(sku: string, seriSlug: string, seri: string, o: Partial<TurModeli> = {}): TurModeli {
  return {
    sku, ad: `Model ${sku}`, seri, seriSlug,
    adlar: { tr: `Model ${sku}`, en: `Model ${sku} EN` },
    adresler: { tr: `/tr/urunler/model-${sku}-p-${sku}`, en: `/en/products/model-${sku}-p-${sku}` },
    degerler: [{ v: '100', birim: 'm³/h' }, { v: null }, { v: '40', birim: 'dB(A)' }],
    kartDegerleri: [{ k: 'debi', v: '100', birim: 'm³/h' }], gorseller: [], suz: { seri: seriSlug, motor: 'AC' }, debi: 100,
    olcu: { debi: 100, basinc: null, ses: 40, cap: null }, bul: {}, ...o,
  }
}

function veri(): TurSayfasi {
  const modeller = [
    modeli('A1', 's1', 'Punto'),
    modeli('A2', 's1', 'Punto', { suz: { seri: 's1', motor: 'EC' }, olcu: { debi: 300, basinc: null, ses: 40, cap: null } }),
    modeli('B1', 's2', 'Vario'),
  ]
  return {
    ad: 'Banyo Fanları', adres: '/tr/urunler/banyo-fanlari', modelSayisi: 3,
    seriler: [{ slug: 's1', ad: 'Punto', modelSayisi: 2 }, { slug: 's2', ad: 'Vario', modelSayisi: 1, href: '/tr/urunler/vortice-vario-serisi' }],
    seriGruplari: [
      { anahtar: 's1', ad: 'Punto', kisaAd: 'Punto', modelSayisi: 2, seriSayisi: 1, seriSluglari: ['s1'] },
      { anahtar: 's2', ad: 'Vario', kisaAd: 'Vario', href: '/tr/urunler/vortice-vario-serisi', modelSayisi: 1, seriSayisi: 1, seriSluglari: ['s2'] },
    ],
    modeller, sutunlar: ['debi', 'basinc', 'ses'],
    fark: { kolonlar: [{ kisa: 'Punto', tam: 'Punto' }, { kisa: 'Vario', tam: 'Vario' }], satirlar: [{ tur: 'model', degerler: ['2', '1'] }, { tur: 'debi', degerler: ['100–300', '100'] }] },
    ozet: { cap: null, debi: '100', basinc: null, motor: 'AC · EC' }, kapakFoto: null, sss: [],
  }
}

const GRUPLAR: KokGrubu[] = [
  {
    slug: 'g', ad: 'Konut', href: '/tr/urunler/konut', modelSayisi: 4,
    turler: [
      { slug: 't1', ad: 'Banyo Fanları', href: '/tr/urunler/banyo-fanlari', modelSayisi: 3, seriler: [] },
      { slug: 't2', ad: 'Şömine', href: '/tr/urunler/somine-ve-baca-fanlari', modelSayisi: 1, seriler: [] },
    ],
  },
]

describe('TurGovdesi: "Sırada ne var?" Teklif listesine git kartı (TR-101)', () => {
  it('kart grup kartından önce gelir; liste boşken sayı yazılmaz', () => {
    render(<TurGovdesi dil="tr" veri={veri()} gruplar={GRUPLAR} agac={null} />)
    const bant = document.querySelector('[data-vh-sonraki]') as HTMLElement
    const adlar = within(bant).getAllByRole('button').map((d) => d.textContent ?? '')
    const liste = adlar.findIndex((a) => a.includes('Teklif listesine git'))
    const grup = adlar.findIndex((a) => a.includes('Konut'))
    expect(liste).toBeGreaterThanOrEqual(0)
    expect(liste).toBeLessThan(grup)
    expect(adlar[liste]).not.toMatch(/\(\d+/)
  })
})

describe('TurGovdesi: yapışkan konum satırı (TR-17…20)', () => {
  it('konum satırı Anasayfa bağlantısı ile başlar, tür bulunulan sayfa olarak bağlantısız biter (dar ölçüde ortadaki seviyeler katlanır)', () => {
    render(<TurGovdesi dil="tr" veri={veri()} gruplar={GRUPLAR} agac={null} />)
    const konum = document.querySelector('[data-vh-konum]') as HTMLElement
    expect(konum.textContent).toContain('Banyo Fanları')
    expect(within(konum).getByRole('link', { name: 'Anasayfa' }).getAttribute('href')).toBe('/tr')
    expect(within(konum).queryByRole('link', { name: 'Banyo Fanları' })).toBeNull()
  })
})
