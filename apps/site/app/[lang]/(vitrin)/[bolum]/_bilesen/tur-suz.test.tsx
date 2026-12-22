import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import type { KokGrubu } from '@/lib/katalog/sayfa/icerik'
import type { TurModeli, TurSayfasi } from '@/lib/katalog/sayfa/tur-sayfasi'
import { TurGovdesi } from './tur-govdesi'
import { farkSuz, seriKartlariSuz, type TurFarkVerisi } from './tur-suz'

/**
 * Tür sayfasında seçimin Seriler kartlarını ve fark tablosunu süzmesi (TR-47) ile "Teklif listesine git" kartı (TR-101).
 * Gerçek bileşenler çizilir; yalnız `next/navigation` sahte (tur-sayfasi-govde.test.tsx ile aynı kalıp).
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

function modeli(sku: string, seriSlug: string, seri: string, o: Partial<TurModeli> = {}): TurModeli {
  return {
    sku, ad: `Model ${sku}`, seri, seriSlug,
    adlar: { tr: `Model ${sku}`, en: `Model ${sku} EN` },
    adresler: { tr: `/tr/urunler/model-${sku}-p-${sku}`, en: `/en/products/model-${sku}-p-${sku}` },
    degerler: [{ v: '100', birim: 'm³/h' }, { v: null }, { v: '40', birim: 'dB(A)' }],
    kartDegerleri: [{ k: 'debi', v: '100', birim: 'm³/h' }], gorseller: [], suz: { seri: seriSlug, motor: 'AC' }, debi: 100,
    olcu: { debi: 100, basinc: null, ses: 40, cap: null }, ...o,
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

describe('tur-suz: saf süzgeç yardımcıları', () => {
  const fark: TurFarkVerisi = {
    kolonlar: [{ slug: 's1', kisa: 'P', tam: 'Punto' }, { slug: 's2', kisa: 'V', tam: 'Vario' }, { slug: 's3', kisa: 'X', tam: 'Xeno' }],
    satirlar: [
      { tur: 'model', ad: 'Model', degerler: ['2', '1', '1'] },
      { tur: 'debi', ad: 'Debi', birim: 'm³/h', degerler: ['100–300', '100', '50'] },
    ],
  }
  const m = (seriSlug: string, debi: number | null) => ({ seriSlug, olcu: { debi, basinc: null, ses: null, cap: null } })

  it('seçim yokken veri aynen döner (kartlar ve tablo sunucunun yazdığı gibi)', () => {
    expect(farkSuz(fark, [m('s1', 100)], {}, 'TR')).toBe(fark)
    const kartlar = [{ slug: 's1' }, { slug: 's2' }]
    expect(seriKartlariSuz(kartlar, [m('s1', 1)], {})).toEqual(kartlar)
  })

  it('seçim varken modeli kalmayan seri düşer; Model satırı kalan sayıyı, ölçü satırı kalan aralığı yazar', () => {
    const uyan = [m('s1', 300), m('s3', 50), m('s3', 70)]
    const sonuc = farkSuz(fark, uyan, { motor: ['EC'] }, 'TR')
    expect(sonuc?.kolonlar.map((k) => k.slug)).toEqual(['s1', 's3'])
    expect(sonuc?.satirlar[0]?.degerler).toEqual(['1', '2'])
    expect(sonuc?.satirlar[1]?.degerler).toEqual(['300', '50–70'])
    expect(seriKartlariSuz([{ slug: 's1' }, { slug: 's2' }, { slug: 's3' }], uyan, { motor: ['EC'] }).map((k) => k.slug)).toEqual(['s1', 's3'])
  })

  it('iki sütundan azı kalırsa tablo çizilmez', () => {
    expect(farkSuz(fark, [m('s1', 300)], { motor: ['EC'] }, 'TR')).toBeNull()
  })
})

describe('TurGovdesi: Seriler ve fark seçimi izler (TR-47)', () => {
  it('Motor seçimi Seriler kartlarını da süzer: yalnız EC modeli olan seri kalır, tek sütunlu fark tablosu çizilmez', () => {
    render(<TurGovdesi dil="tr" veri={veri()} gruplar={GRUPLAR} agac={null} />)
    const seriler = () => document.querySelector('#k-seriler') as HTMLElement
    expect(within(seriler()).getAllByRole('listitem')).toHaveLength(2)
    expect(document.querySelector('#k-fark')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Modeller/ }))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${sozluk('tr')['t.motor-3']}`) }))
    fireEvent.click(screen.getByRole('checkbox', { name: /EC/ }))
    expect(within(seriler()).getAllByRole('listitem')).toHaveLength(1)
    expect(within(seriler()).getByText('1 ürün · 1 model')).toBeTruthy()
    expect(document.querySelector('#k-fark')).toBeNull()
  })
})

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
