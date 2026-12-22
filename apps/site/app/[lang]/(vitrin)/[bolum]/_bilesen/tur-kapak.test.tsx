import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { KokGrubu } from '@/lib/katalog/sayfa/icerik'
import type { TurModeli, TurSayfasi } from '@/lib/katalog/sayfa/tur-sayfasi'
import { TurGovdesi } from './tur-govdesi'

/**
 * Kabul turu A, ürün türü (TR-17…20, TR-49, TR-109, tek h1): başlık bölgesi yapısı. Piksel ölçümü jsdom'da yapılmaz; yapı ve nitelik sınanır.
 */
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

function modeli(sku: string, seriSlug: string, seri: string): TurModeli {
  return {
    sku, ad: `Model ${sku}`, seri, seriSlug,
    adlar: { tr: `Model ${sku}`, en: `Model ${sku} EN` },
    adresler: { tr: `/tr/urunler/model-${sku}-p-${sku}`, en: `/en/products/model-${sku}-p-${sku}` },
    degerler: [{ v: '100', birim: 'm³/h' }, { v: null }, { v: '40', birim: 'dB(A)' }],
    kartDegerleri: [{ k: 'debi', v: '100', birim: 'm³/h' }], gorseller: [], suz: { seri: seriSlug, motor: 'AC' }, bul: {}, debi: 100,
    olcu: { debi: 100, basinc: null, ses: 40, cap: null },
  }
}

const veri = (ozet: TurSayfasi['ozet']): TurSayfasi => ({
  ad: 'Banyo Fanları', adres: '/tr/urunler/banyo-fanlari', modelSayisi: 3,
  seriler: [{ slug: 's1', ad: 'Punto', modelSayisi: 2 }, { slug: 's2', ad: 'Vario', modelSayisi: 1, href: '/tr/urunler/vortice-vario-serisi' }],
  seriGruplari: [
    { anahtar: 's1', ad: 'Punto', kisaAd: 'Punto', modelSayisi: 2, seriSayisi: 1, seriSluglari: ['s1'] },
    { anahtar: 's2', ad: 'Vario', kisaAd: 'Vario', href: '/tr/urunler/vortice-vario-serisi', modelSayisi: 1, seriSayisi: 1, seriSluglari: ['s2'] },
  ],
  modeller: [modeli('A1', 's1', 'Punto'), modeli('A2', 's1', 'Punto'), modeli('B1', 's2', 'Vario')],
  sutunlar: ['debi', 'basinc', 'ses'],
  fark: null, ozet, kapakFoto: null, sss: [],
})

const GRUPLAR: KokGrubu[] = [
  {
    slug: 'g', ad: 'Konut', href: '/tr/urunler/konut', modelSayisi: 4,
    turler: [
      { slug: 't1', ad: 'Banyo Fanları', href: '/tr/urunler/banyo-fanlari', modelSayisi: 3, seriler: [] },
      { slug: 't2', ad: 'Şömine', href: '/tr/urunler/somine-ve-baca-fanlari', modelSayisi: 1, seriler: [] },
    ],
  },
]

const OZET = { cap: 'Ø80–150', debi: '42–1.750', basinc: null, motor: null }
const AGAC = { dugumler: [{ id: 'a', ad: 'Konut', seviye: 'urun-grubu' as const, href: '/tr/urunler/konut' }], bulunulan: 'a' }

describe('ürün türü başlık bölgesi (kabul turu A)', () => {
  it('masaüstü: tek h1, telefon kapağı (etiket, özet) DOM\'da yok', () => {
    render(<TurGovdesi dil="tr" veri={veri(OZET)} gruplar={GRUPLAR} agac={null} />)
    expect(document.querySelectorAll('h1')).toHaveLength(1)
    expect(screen.getAllByText('3 model · 2 ürün').length).toBeGreaterThan(0)
    expect(screen.queryByText('ÜRÜN TÜRÜ')).toBeNull()
  })

  it('TR-109 telefon: tek h1, "ÜRÜN TÜRÜ" etiketi, özet "Ø80–150 mm" ve "42–1.750 m³/h", alt satır "2 ürün · 3 model"', () => {
    render(
      <OlcuBaglam.Provider value>
        <TurGovdesi dil="tr" veri={veri(OZET)} gruplar={GRUPLAR} agac={null} />
      </OlcuBaglam.Provider>,
    )
    expect(document.querySelectorAll('h1')).toHaveLength(1)
    expect(screen.getByText('ÜRÜN TÜRÜ')).toBeTruthy()
    expect(screen.getByText('Ø80–150 mm')).toBeTruthy()
    expect(screen.getByText('42–1.750 m³/h')).toBeTruthy()
    expect(screen.getAllByText('2 ürün · 3 model').length).toBeGreaterThan(0)
  })

  it('TR-109: çap değeri yoksa özette Çap hücresi çizilmez (K7)', () => {
    render(
      <OlcuBaglam.Provider value>
        <TurGovdesi dil="tr" veri={veri({ ...OZET, cap: null })} gruplar={GRUPLAR} agac={null} />
      </OlcuBaglam.Provider>,
    )
    expect(screen.queryByText(/ mm$/)).toBeNull()
  })

  it('TR-69: "Modeller" başlığındaki model sayısı başlık boyunda (24 px token), 400 ağırlık', () => {
    render(<TurGovdesi dil="tr" veri={veri(OZET)} gruplar={GRUPLAR} agac={null} />)
    const sayi = Array.from(document.querySelectorAll<HTMLElement>('#k-modeller h2 button > span')).find((s) => s.textContent === '3 model')
    expect(sayi?.style.fontSize).toBe('var(--size-h2)')
    expect(sayi?.style.fontWeight).toBe('400')
  })

  it('TR-49: telefon seri kartları arası 10 px', () => {
    render(<TurGovdesi dil="tr" veri={veri(OZET)} gruplar={GRUPLAR} agac={null} />)
    const liste = document.querySelector('#tur-seriler-bolum ul') as HTMLElement
    expect(liste.style.gap).toBe('var(--bosluk-10)')
  })

  it('TR-17…20: kırıntı satırı ağaçlı sayfanın dışında ve ondan önce (tam genişlik)', () => {
    render(<TurGovdesi dil="tr" veri={veri(OZET)} gruplar={GRUPLAR} agac={AGAC} />)
    const sayfa = document.querySelector('[data-vh-agacli]') as HTMLElement
    const konum = document.querySelector('[data-vh-konum]') as HTMLElement
    expect(konum).not.toBeNull()
    expect(sayfa.contains(konum)).toBe(false)
    expect(konum.compareDocumentPosition(sayfa) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
