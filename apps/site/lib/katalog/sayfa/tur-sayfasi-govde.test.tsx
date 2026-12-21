import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TurBulunamadi, TurGovdesi } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/tur-govdesi'
import { sozluk } from '@/i18n'
import type { KokGrubu } from './icerik'
import type { TurModeli, TurSayfasi } from './tur-sayfasi'

/**
 * Ürün türü gövdesi (TR-30…TR-109) gerçek bileşenlerle çizilir; yalnız `next/navigation` sahte. Adlar TR ve EN için AYRI verilir:
 * EN çıktıda TR ad yoksa "EN'de Türkçe kalıntı" (EK-1b: durum satırı, grup adı, "öteki türler" başlığı ve çip) kapanmıştır.
 */
const sahte = vi.hoisted(() => ({ arama: new URLSearchParams(), it: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: sahte.it }),
  useSearchParams: () => sahte.arama,
}))

beforeEach(() => {
  sahte.arama = new URLSearchParams()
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
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function modeli(sku: string, seriSlug: string, seri: string, o: Partial<TurModeli> = {}): TurModeli {
  return {
    sku, ad: `Model ${sku}`, seri, seriSlug, degerler: [{ v: '100', birim: 'm³/h' }, { v: null }, { v: '40', birim: 'dB(A)' }],
    kartDegerleri: [{ k: 'debi', v: '100', birim: 'm³/h' }], gorseller: [], suz: { seri: seriSlug, motor: 'AC' }, debi: 100,
    olcu: { debi: 100, basinc: null, ses: 40, cap: null }, ...o,
  }
}

function veri(ad: string, seriAdlari: [string, string]): TurSayfasi {
  const modeller = [modeli('A1', 's1', seriAdlari[0]), modeli('A2', 's1', seriAdlari[0], { suz: { seri: 's1', motor: 'EC' } }), modeli('B1', 's2', seriAdlari[1])]
  return {
    ad, adres: '/tr/urunler/banyo-fanlari', modelSayisi: 3,
    seriler: [{ slug: 's1', ad: seriAdlari[0], modelSayisi: 2 }, { slug: 's2', ad: seriAdlari[1], modelSayisi: 1, href: '/tr/urunler/vortice-vario-serisi' }],
    modeller, sutunlar: ['debi', 'basinc', 'ses'],
    fark: { kolonlar: [{ kisa: seriAdlari[0], tam: seriAdlari[0] }, { kisa: seriAdlari[1], tam: seriAdlari[1] }], satirlar: [{ tur: 'model', degerler: ['2', '1'] }, { tur: 'debi', degerler: ['100', '100'] }] },
    ozet: { cap: null, debi: '100', basinc: null, motor: 'AC · EC' }, kapakFoto: null, sss: [],
  }
}

const GRUPLAR = (grup: string, tur: string, otesi: string): KokGrubu[] => [
  {
    slug: 'g', ad: grup, href: '/tr/urunler/konut', modelSayisi: 4,
    turler: [
      { slug: 't1', ad: tur, href: '/tr/urunler/banyo-fanlari', modelSayisi: 3, seriler: [] },
      { slug: 't2', ad: otesi, href: '/tr/urunler/somine-ve-baca-fanlari', modelSayisi: 1, seriler: [] },
    ],
  },
]

describe('TurGovdesi (TR)', () => {
  it('h1 yalnız tür adı (masaüstü başlığı ve telefon kapağı: ürünler kökündeki kalıpla aynı, biri CSS ile gizli); alt satır "3 model · 2 ürün"', () => {
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    const h1ler = screen.getAllByRole('heading', { level: 1 })
    expect(h1ler.map((h) => h.textContent)).toEqual(['Banyo Fanları', 'Banyo Fanları'])
    expect(screen.getAllByText('3 model · 2 ürün').length).toBeGreaterThan(0)
  })

  it('Seriler kartları ve Seriler arasındaki fark çizilir; Modeller katlı ve kapalı başlar (satırlar DOM\'da)', () => {
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    expect(screen.getByText(sozluk('tr')['ds.tur-seri-fark'])).toBeTruthy()
    const baslik = screen.getByRole('button', { name: /Modeller/ })
    expect(baslik.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('#k-modeller [inert]')).not.toBeNull()
  })

  it('seri kartı kökünde data-etkin="cerceve" (EK-2: hover kenarı Tasarım kuralından); adsız düğme yok (EK-1f)', () => {
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    expect(document.querySelectorAll('li > [data-etkin="cerceve"]').length).toBeGreaterThanOrEqual(2)
    const adsiz = screen.getAllByRole('button').filter((d) => (d.getAttribute('aria-label') ?? d.textContent ?? '').trim() === '')
    expect(adsiz).toEqual([])
  })

  it('"Sırada ne var?": grubun öteki türü ve grup bağlantısı', () => {
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    const bant = document.querySelector('[data-vh-sonraki]') as HTMLElement
    expect(within(bant).getByText('Baktığınız: Banyo Fanları. Buradan devam edebilirsiniz.')).toBeTruthy()
    expect(within(bant).getByText(/Şömine/)).toBeTruthy()
    expect(within(bant).getByText('Konut grubundaki öteki türler')).toBeTruthy()
  })

  it('?seri= adresi seriyi seçer: şerit görünür, sunucu yedeği değil gerçek uç', () => {
    sahte.arama = new URLSearchParams('seri=s2')
    render(<TurGovdesi dil="tr" veri={veri('Banyo Fanları', ['Punto', 'Vario'])} gruplar={GRUPLAR('Konut', 'Banyo Fanları', 'Şömine')} agac={null} />)
    const modeller = document.querySelector('#k-modeller') as HTMLElement
    // Seri seçiliyken Modeller başlığı katlı değildir (açık) ve sayı o serinin modelidir (bulgu 4: "193 model" kalıyordu).
    expect(within(modeller).getByRole('heading', { level: 2, name: /Modeller/ })).toBeTruthy()
    expect(within(modeller).getAllByText('1 model').length).toBeGreaterThan(0)
    expect(within(modeller).queryByText('3 model')).toBeNull()
    expect(within(modeller).queryByRole('button', { name: /Modeller/ })).toBeNull()
    expect(screen.getByText(`${sozluk('tr')['t.seri-sayfasi']} →`, { exact: false })).toBeTruthy()
  })
})

describe('TurGovdesi (EN): Türkçe kalıntı yok (EK-1b)', () => {
  it('durum satırı, grup adı, öteki türler başlığı ve çip İngilizce adlarla gelir', () => {
    render(<TurGovdesi dil="en" veri={veri('Bathroom Fans', ['Punto', 'Vario'])} gruplar={GRUPLAR('Residential Ventilation Products', 'Bathroom Fans', 'Chimney Fans')} agac={null} />)
    const bant = document.querySelector('[data-vh-sonraki]') as HTMLElement
    const metin = bant.textContent ?? ''
    expect(metin).toContain('Bathroom Fans')
    expect(metin).toContain('Residential Ventilation Products')
    expect(metin).toContain('Chimney Fans')
    for (const tr of ['Banyo Fanları', 'Konut Havalandırma', 'Şömine', 'Baktığınız', 'öteki']) expect(document.body.textContent ?? '', tr).not.toContain(tr)
  })
})

describe('TurBulunamadi (EK-1d: sessiz boş sayfa yok)', () => {
  it('h1 ve "Ürünler" çıkış bağlantısı çizilir', () => {
    render(<TurBulunamadi dil="tr" agac={null} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(sozluk('tr')['ds.konum-404'])
    const cikis = screen.getByRole('link', { name: sozluk('tr')['tx.e_urunler'] })
    expect(cikis.getAttribute('href')).toBe('/tr/urunler')
  })
  it('EN çıkış adresi /en/products', () => {
    render(<TurBulunamadi dil="en" agac={null} />)
    expect(screen.getByRole('link', { name: sozluk('en')['tx.e_urunler'] }).getAttribute('href')).toBe('/en/products')
  })
})
