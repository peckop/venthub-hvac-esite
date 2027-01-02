import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import { icYazimKarari } from '@/lib/rota/ic-yazim'
import { LISTE_ANAHTARI } from '@/lib/teklif/liste-deposu'
import SepetRotasi, { generateMetadata } from './page'

/**
 * URN-353: `[lang]/(vitrin)/sepet/page.tsx` gerçek sayfa olarak çağrılır ve gerçek `TeklifKabugu` (kabuğun listesi, `vh-liste` deposu) içinde çizilir.
 * Yalnız `next/navigation` (404 atış olur) ve satış kipi okuması sahtedir; sözlük, rota tablosu, depo ve çizim GERÇEKTİR. Sepet = kabuğun listesi:
 * sayfada yapılan değişiklik depoya yazılır.
 */
const kip = vi.hoisted(() => ({ acik: false, teklifSkulari: [] as string[] | null }))
vi.mock('@/lib/katalog/sayfa/teklif-skulari', () => ({
  teklifSkulariYukle: async () => kip.teklifSkulari,
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(''),
}))
vi.mock('@/lib/kip/satis-kipi', () => ({
  satisKipiYukle: async () => ({ acik: kip.acik, damga: null }),
}))
vi.setConfig({ testTimeout: 30_000 })

const ADRES = {
  tr: { karsilastir: '/tr/karsilastir', teklifIste: '/tr/teklif-iste' },
  en: { karsilastir: '/en/compare', teklifIste: '/en/request-quote' },
}

const KALEMLER = [
  { sku: 'NIC-11901', adet: 2, ad_tr: 'Nicotra Radyal Fan', ad_en: 'Nicotra Radial Fan' },
  { sku: 'VRT-30134', adet: 1, ad_tr: 'Vortice Duvar Fanı', ad_en: 'Vortice Wall Fan' },
]

async function ciz(lang: 'tr' | 'en') {
  const sayfa = await SepetRotasi({ params: Promise.resolve({ lang }) })
  const sonuc = render(<TeklifKabugu dil={lang} adresler={ADRES[lang]}>{sayfa}</TeklifKabugu>)
  await act(async () => {
    await new Promise((coz) => setTimeout(coz, 5))
  })
  return sonuc
}

beforeEach(() => {
  kip.acik = false
  kip.teklifSkulari = []
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.scrollTo = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => cleanup())

describe('sepet sayfası (URN-353)', () => {
  it('geçersiz dil 404 atar', async () => {
    await expect(SepetRotasi({ params: Promise.resolve({ lang: 'de' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('üst veri: arama motoruna girmez; noindex sayfada canonical ve hreflang yazılmaz (STS-80); başlık kipe göre', async () => {
    const tr = await generateMetadata({ params: Promise.resolve({ lang: 'tr' }) })
    expect(tr.robots).toEqual({ index: false, follow: false })
    expect(tr.alternates).toBeUndefined()
    expect(tr.title).toBe('Teklif listesi')
    expect((await generateMetadata({ params: Promise.resolve({ lang: 'en' }) })).alternates).toBeUndefined()
    kip.acik = true
    expect((await generateMetadata({ params: Promise.resolve({ lang: 'tr' }) })).title).toBe('Sepet')
    expect((await generateMetadata({ params: Promise.resolve({ lang: 'en' }) })).title).toBe('Basket')
  })

  it('EN adres `/en/cart` içeride bu klasöre (`/en/sepet`) yazılır; iç yol dışarıdan kapalıdır', () => {
    expect(icYazimKarari('/en/cart')).toEqual({ tur: 'ic', yol: '/en/sepet' })
    expect(icYazimKarari('/en/sepet')).toEqual({ tur: 'kapali' })
    expect(icYazimKarari('/tr/sepet')).toEqual({ tur: 'gec' })
  })

  it('geçersiz dilde üst veri boş', async () => {
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'de' }) })).toEqual({})
  })

  it('şalter KAPALI: depodaki liste teklif kipinde çizilir, ana düğme teklif sayfasına (rota tablosundan adres)', async () => {
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify(KALEMLER))
    await ciz('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Teklif listesi')
    expect(screen.getByText('2 ürün · 3 adet')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Nicotra Radyal Fan' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Teklif iste' }).getAttribute('href')).toBe('/tr/teklif-iste')
    expect(screen.getByRole('link', { name: 'Alışverişe devam et' }).getAttribute('href')).toBe('/tr/urunler')
    expect(screen.queryByText(/Siparişi tamamla/)).toBeNull()
  })

  it('şalter KAPALI EN: adresler EN tablodan', async () => {
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify(KALEMLER))
    await ciz('en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Quote list')
    expect(screen.getByRole('button', { name: 'Nicotra Radial Fan' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Request a quote' }).getAttribute('href')).toBe('/en/request-quote')
    expect(screen.getByRole('link', { name: 'Continue shopping' }).getAttribute('href')).toBe('/en/products')
  })

  it('şalter AÇIK: "Sepet" ve "Siparişi tamamla →" ödeme adresine (rota tablosundan) bağlantı', async () => {
    kip.acik = true
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify(KALEMLER))
    await ciz('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Sepet')
    expect(screen.getByRole('link', { name: 'Siparişi tamamla →' }).getAttribute('href')).toBe('/tr/odeme')
  })

  it('şalter AÇIK: sayfanın okuduğu teklif SKU kümesi o kalemi "Teklif listesi" bölümüne ayırır (STS-103)', async () => {
    kip.acik = true
    kip.teklifSkulari = ['VRT-30134']
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify(KALEMLER))
    await ciz('tr')
    expect(document.querySelectorAll('[data-sepet-satir]').length).toBe(1)
    expect(document.querySelectorAll('[data-sepet-teklif-satir]').length).toBe(1)
  })

  it('şalter AÇIK ama teklif kümesi okunamadı (null): sayfa TEKLİF kipinde çizilir, kalem sepete düşmez (STS-103)', async () => {
    kip.acik = true
    kip.teklifSkulari = null
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify(KALEMLER))
    await ciz('tr')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Teklif listesi')
    expect(screen.queryByRole('link', { name: 'Siparişi tamamla →' })).toBeNull()
    expect((await generateMetadata({ params: Promise.resolve({ lang: 'tr' }) })).title).toBe('Teklif listesi')
  })

  it('boş depo: boş durum; liste yokken özet çizilmez', async () => {
    await ciz('tr')
    expect(screen.getByText('Sepetiniz boş.')).toBeTruthy()
    expect(screen.queryByText('Sipariş özeti')).toBeNull()
  })

  it('adet artırma ve kaldırma depoya yazılır (kabuğun listesiyle tek depo)', async () => {
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify(KALEMLER))
    await ciz('tr')
    fireEvent.click(screen.getAllByRole('button', { name: /Adedi artır/ })[0] as HTMLElement)
    const sonra = JSON.parse(window.localStorage.getItem(LISTE_ANAHTARI) ?? '[]') as { sku: string; adet: number }[]
    expect(sonra.find((k) => k.sku === 'NIC-11901')?.adet).toBe(3)
    expect(screen.getByText('2 ürün · 4 adet')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: /Kaldır/ })[1] as HTMLElement)
    expect((JSON.parse(window.localStorage.getItem(LISTE_ANAHTARI) ?? '[]') as { sku: string }[]).map((k) => k.sku)).toEqual(['NIC-11901'])
    expect(screen.getByText('1 ürün · 3 adet')).toBeTruthy()
  })

  it('bozuk depo satırı atılır, sayfa çökmez (hata yolu)', async () => {
    window.localStorage.setItem(LISTE_ANAHTARI, '{bozuk json')
    await ciz('tr')
    expect(screen.getByText('Sepetiniz boş.')).toBeTruthy()
  })
})
