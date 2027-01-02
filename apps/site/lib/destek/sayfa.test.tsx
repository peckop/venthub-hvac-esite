import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa, { generateMetadata, generateStaticParams } from '@/app/[lang]/(vitrin)/[bolum]/page'
import { DESTEK_KISA_YOLLARI, DESTEK_KONULARI } from './veri'

/**
 * URN-241: `/tr/destek` (`/en/support` iç yazımla aynı segment) gerçek sayfa olarak çağrılır. Beklenen metinler prototipten
 * (`Destek.dc.html`) düz yazıdır. Gönderim ucu yok (STS-46): düğme çizilir ama veri hiçbir yere gitmez (destek-gonder.test.tsx).
 */
const sahte = vi.hoisted(() => ({ katalogHazirMi: vi.fn() }))
vi.mock('@/lib/katalog/sayfa/hazirlik', () => ({ katalogHazirMi: sahte.katalogHazirMi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn() }),
  // TSR-162: form adres ön seçimini `useSearchParams` ile okur; parametresiz adres.
  useSearchParams: () => new URLSearchParams(),
}))

const ozellik = (lang: string, bolum = 'destek') => ({ params: Promise.resolve({ lang, bolum }) })

beforeEach(() => {
  vi.resetAllMocks()
  sahte.katalogHazirMi.mockResolvedValue(false)
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('destek sayfası', () => {
  it('Türkçe: başlık, dört konu, alanlar ve KVKK; "Destek iste" düğmesi (TSR-164)', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByRole('heading', { level: 1, name: 'Teknik destek' })).toBeTruthy()
    const konu = screen.getByRole('radiogroup', { name: 'Konu' })
    expect(within(konu).getAllByRole('radio')).toHaveLength(4)
    expect(screen.getByLabelText(/Sorunuz/)).toBeTruthy()
    expect(screen.getByLabelText(/E-posta/)).toBeTruthy()
    // DS-30 (kabul turu D): bağlantı sayfa içi katman açar; adres yalnız yedek (adresi kopyalayan, betik kapalı olan).
    expect(screen.getByRole('link', { name: 'KVKK aydınlatma metnini' }).getAttribute('href')).toBe('/tr/yasal/kvkk')
    expect(screen.getByRole('button', { name: 'Destek iste' })).toBeTruthy()
    // URN-352 A14: giriş cümlesi H1 altında (prototip PageTitle alt metni); bağlam yokken "Soruya eklenecek" kutusu çizilmez (destek-baglam.test.tsx).
    expect(screen.getByText(/kendiliğinden eklenir/)).toBeTruthy()
    expect(document.querySelector('[data-destek="baglam"]')).toBeNull()
    expect(document.querySelector('button[type="submit"]')).toBeNull()
  })

  it('DS-30: KVKK bağlantısı sayfa içi katman açar, kutuyu işaretlemez, yeni sekme açmaz; ✕ kapatır', async () => {
    render(await Sayfa(ozellik('tr')))
    const baglanti = screen.getByRole('link', { name: 'KVKK aydınlatma metnini' })
    expect(baglanti.getAttribute('target')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(baglanti)
    const katman = screen.getByRole('dialog')
    expect(within(katman).getByText('KVKK aydınlatma metni')).toBeTruthy()
    expect(katman.querySelector('[data-destek="kvkk-katman"]')?.textContent?.length ?? 0).toBeGreaterThan(40)
    const kutu = screen.getByRole('checkbox', { name: /KVKK aydınlatma metnini/ })
    expect(kutu.getAttribute('aria-checked') ?? (kutu as HTMLInputElement).checked.toString()).toMatch(/false/)
    fireEvent.click(within(katman).getByRole('button', { name: 'Kapat' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('DS-30: Ctrl/Cmd ile tık tarayıcıya kalır, katman açılmaz (yasal sayfa yeni sekmede)', async () => {
    render(await Sayfa(ozellik('tr')))
    const baglanti = screen.getByRole('link', { name: 'KVKK aydınlatma metnini' })
    fireEvent.click(baglanti, { ctrlKey: true })
    fireEvent.click(baglanti, { metaKey: true })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('konu değişince ek alanlar ve soru yer tutucusu değişir', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByLabelText(/Gereken debi/)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Arıza/ }))
    expect(screen.queryByLabelText(/Gereken debi/)).toBeNull()
    expect(screen.getByLabelText(/Seri no/)).toBeTruthy()
    expect(screen.getByLabelText(/Kurulum tarihi/)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: /Belge talebi/ }))
    expect(screen.queryByLabelText(/Seri no/)).toBeNull()
  })

  it('sağ kolon: kısa yollar gerçek bağlantı; numara yoksa acil kartta WhatsApp düğmesi devre dışı "Henüz açık değil" olarak çizilir (DS-36/37/38, 25 Aralık kararı), Beni arayın görünür', async () => {
    render(await Sayfa(ozellik('tr')))
    const kisa = document.querySelector('[data-destek="kisa"]') as HTMLElement
    const adresler = within(kisa).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(adresler).toEqual(['/tr/destek#sss', '/tr/belgeler', '/tr/yasal/garanti', '/tr/yasal/teslimat'])
    const acil = document.querySelector('[data-destek="acil"]') as HTMLElement
    expect(acil).not.toBeNull()
    expect(within(acil).queryByRole('link', { name: 'WhatsApp' })).toBeNull()
    const pasif = within(acil).getByRole('button', { name: 'WhatsApp' })
    expect((pasif as HTMLButtonElement).disabled).toBe(true)
    expect(pasif.getAttribute('title')).toBe('Henüz açık değil')
    expect(acil.textContent).not.toContain('—')
    expect(within(acil).getByText("Aynı gün dönüyoruz. Acil işlerde WhatsApp'tan hemen yanıt.")).toBeTruthy() // URN-362: prototipteki süre cümlesi
    const beniArayin = within(acil).getByRole('button', { name: 'Beni arayın' })
    expect(beniArayin).toBeTruthy()
    // Prototip Destek.dc.html:41: iki düğme aynı sarmalayıcıda (flex-wrap, gap 8), tek başına satır kaplamaz.
    const sarmalayici = beniArayin.parentElement as HTMLElement
    expect(sarmalayici.className).toContain('flex-wrap')
    expect(sarmalayici.className).toContain('gap-bosluk-8')
    expect(sarmalayici.contains(pasif)).toBe(true)
  })

  it('numara tanımlıysa acil kartta WhatsApp bağlantısı (yeni sekme, noopener)', async () => {
    vi.stubEnv('NEXT_PUBLIC_SHOP_WHATSAPP', '+90 500 000 00 00')
    render(await Sayfa(ozellik('tr')))
    const acil = document.querySelector('[data-destek="acil"]') as HTMLElement
    const wa = within(acil).getByRole('link', { name: 'WhatsApp' })
    expect(wa.getAttribute('href')).toBe('https://wa.me/905000000000')
    expect(wa.getAttribute('target')).toBe('_blank')
    expect(wa.getAttribute('rel')).toContain('noopener')
  })

  it('İngilizce: sözlük ve adresler İngilizce', async () => {
    render(await Sayfa(ozellik('en')))
    expect(screen.getByRole('heading', { level: 1, name: 'Technical support' })).toBeTruthy()
    const kisa = document.querySelector('[data-destek="kisa"]') as HTMLElement
    expect(within(kisa).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/en/support#faq', '/en/documents', '/en/legal/warranty', '/en/legal/delivery'])
    expect(screen.getByRole('link', { name: /KVKK|privacy|Privacy/i }).getAttribute('href')).toBe('/en/legal/privacy-notice')
  })

  it('üst veri ve statik üretim', async () => {
    const tr = await generateMetadata(ozellik('tr'))
    expect(tr.alternates?.languages).toEqual({ tr: '/tr/destek', en: '/en/support', 'x-default': '/tr/destek' })
    expect((await generateMetadata(ozellik('en'))).alternates?.canonical).toBe('/en/support')
    expect(await generateStaticParams({ params: { lang: 'tr' } })).toContainEqual({ bolum: 'destek' })
  })
})

describe('destek verisi', () => {
  it('konu sırası prototipteki: seçim, montaj, arıza, belge', () => {
    expect(DESTEK_KONULARI.map((k) => k.id)).toEqual(['secim', 'montaj', 'ariza', 'belge'])
    expect(DESTEK_KONULARI.find((k) => k.id === 'belge')?.ek).toEqual([])
  })

  it('kısa yollar yalnız rota tablosundaki sabit sayfalar', () => {
    expect(DESTEK_KISA_YOLLARI.map((y) => y.hedef)).toEqual(['sss', 'belgeler', 'yasal-garanti', 'yasal-teslimat'])
  })
})
