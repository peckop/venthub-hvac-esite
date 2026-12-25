import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { icYazimKarari } from '@/lib/rota/ic-yazim'
import { LISTE_ANAHTARI } from '@/lib/teklif/liste-deposu'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
import OdemeRotasi, { generateMetadata } from './page'

/**
 * URN-353: `[lang]/(vitrin)/odeme/page.tsx` gerçek sayfa olarak çağrılır ve gerçek `TeklifKabugu` içinde çizilir. Yalnız `next/navigation` (404 atış olur)
 * ve satış kipi okuması sahtedir; sözlük, rota tablosu, depo ve çizim GERÇEKTİR. Hiçbir test ağ çağrısı yapmaz: `fetch` casusu sıfır çağrı bekler.
 */
const kip = vi.hoisted(() => ({ acik: false, teklifSkulari: [] as string[] | null, okuma: 0 }))
vi.mock('@/lib/katalog/sayfa/teklif-skulari', () => ({
  teklifSkulariYukle: async () => {
    kip.okuma += 1
    return kip.teklifSkulari
  },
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

const KALEMLER = [{ sku: 'NIC-11901', adet: 2, ad_tr: 'Nicotra Radyal Fan', ad_en: 'Nicotra Radial Fan' }]

async function ciz(lang: 'tr' | 'en') {
  const sayfa = await OdemeRotasi({ params: Promise.resolve({ lang }) })
  const sonuc = render(<TeklifKabugu dil={lang} adresler={ADRES[lang]}>{sayfa}</TeklifKabugu>)
  await act(async () => {
    await new Promise((coz) => setTimeout(coz, 5))
  })
  return sonuc
}

let ag: ReturnType<typeof vi.fn>

beforeEach(() => {
  kip.acik = false
  kip.teklifSkulari = []
  kip.okuma = 0
  ag = vi.fn()
  vi.stubGlobal('fetch', ag)
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.scrollTo = vi.fn()
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ödeme sayfası (URN-353)', () => {
  it('geçersiz dil 404 atar', async () => {
    await expect(OdemeRotasi({ params: Promise.resolve({ lang: 'de' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('üst veri: arama motoruna girmez; noindex sayfada canonical ve hreflang yazılmaz (STS-80)', async () => {
    const tr = await generateMetadata({ params: Promise.resolve({ lang: 'tr' }) })
    expect(tr.robots).toEqual({ index: false, follow: false })
    expect(tr.title).toBe('Ödeme')
    expect(tr.alternates).toBeUndefined()
    const en = await generateMetadata({ params: Promise.resolve({ lang: 'en' }) })
    expect(en.title).toBe('Checkout')
    expect(en.alternates).toBeUndefined()
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'de' }) })).toEqual({})
  })

  it('EN adres `/en/checkout` içeride bu klasöre (`/en/odeme`) yazılır; iç yol dışarıdan kapalıdır', () => {
    expect(icYazimKarari('/en/checkout')).toEqual({ tur: 'ic', yol: '/en/odeme' })
    expect(icYazimKarari('/en/odeme')).toEqual({ tur: 'kapali' })
    expect(icYazimKarari('/tr/odeme')).toEqual({ tur: 'gec' })
  })

  it('şalter KAPALI: yalnız teklif iletisi ve "Ürünlere göz atın"; form, adım ve özet yok', async () => {
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify(KALEMLER))
    const { container } = await ciz('tr')
    expect(container.querySelector('[data-kip="teklif"]')).not.toBeNull()
    expect(container.querySelector('[data-odeme-kip-teklif]')).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ödeme')
    expect(screen.getByRole('link', { name: 'Ürünlere göz atın' }).getAttribute('href')).toBe('/tr/urunler')
    expect(container.querySelector('form')).toBeNull()
    expect(screen.queryByText('Siparişi onayla')).toBeNull()
    expect(ag).not.toHaveBeenCalled()
  })

  it('şalter KAPALI EN: adresler EN tablodan', async () => {
    await ciz('en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Checkout')
    expect(screen.getByRole('link', { name: 'Browse products' }).getAttribute('href')).toBe('/en/products')
  })

  it('şalter AÇIK, liste boş: "Sepetiniz boş." ve ürünlere bağlantı; ağ çağrısı yok', async () => {
    kip.acik = true
    const { container } = await ciz('tr')
    expect(container.querySelector('[data-kip="satis"]')).not.toBeNull()
    expect(screen.getByText('Sepetiniz boş.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ürünlere göz atın' }).getAttribute('href')).toBe('/tr/urunler')
    expect(ag).not.toHaveBeenCalled()
  })

  it('şalter AÇIK: sayfanın okuduğu teklif SKU kümesindeki kalem ödemeye girmez, liste boş görünür (STS-103)', async () => {
    kip.acik = true
    kip.teklifSkulari = ['NIC-11901']
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify(KALEMLER))
    const { container } = await ciz('tr')
    expect(container.querySelector('[data-kip="satis"]')).not.toBeNull()
    expect(container.querySelector('[data-odeme-bos]')).not.toBeNull()
    expect(container.querySelector('[data-odeme-adim]')).toBeNull()
    expect(ag).not.toHaveBeenCalled()
  })

  it('şalter AÇIK ama teklif kümesi okunamadı (null): sayfa TEKLİF kipinde çizilir, kalem ödemeye düşmez (STS-103)', async () => {
    kip.acik = true
    kip.teklifSkulari = null
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify(KALEMLER))
    const { container } = await ciz('tr')
    expect(container.querySelector('[data-kip="teklif"]')).not.toBeNull()
    expect(container.querySelector('[data-odeme-kip-teklif]')).not.toBeNull()
    expect(container.querySelector('form')).toBeNull()
    expect(ag).not.toHaveBeenCalled()
  })

  it('şalter KAPALI: teklif kümesi hiç okunmaz (kip teklifken ikinci okuma yok)', async () => {
    kip.teklifSkulari = ['NIC-11901']
    const { container } = await ciz('tr')
    expect(container.querySelector('[data-kip="teklif"]')).not.toBeNull()
    expect(kip.okuma).toBe(0)
  })

  it('şalter AÇIK, dolu liste: son adıma kadar yürünür; yasal adresler rota tablosundan, GÖNDERİM KAPALI, ağ çağrısı yok', async () => {
    kip.acik = true
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify(KALEMLER))
    const { container } = await ciz('tr')
    expect(container.querySelector('[data-odeme-adim]')).not.toBeNull()
    const yaz = (etiket: string | RegExp, deger: string) => fireEvent.change(screen.getByLabelText(etiket), { target: { value: deger } })
    const devam = () => fireEvent.click(screen.getByRole('button', { name: 'Devam' }))
    yaz(/^E-posta/, 'ayse@firma.com')
    yaz(/^Ad soyad/, 'Ayşe Yılmaz')
    yaz(/^Telefon/, '05320000000')
    yaz(/^İl(?!çe)/, 'Ankara')
    yaz(/^Adres/, 'Atatürk Bulvarı 1')
    devam()
    devam()
    fireEvent.click(screen.getByText('Kredi veya banka kartı'))
    devam()
    expect(screen.getByRole('link', { name: /Oku · Ön bilgilendirme/ }).getAttribute('href')).toBe('/tr/yasal/on-bilgilendirme')
    expect(document.querySelector('[data-odeme-gonderim-kapali]')?.textContent).toBe('Henüz açık değil')
    expect((screen.getByRole('button', { name: /Siparişi ver|Ödemeye geç/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(ag).not.toHaveBeenCalled()
  })
})
