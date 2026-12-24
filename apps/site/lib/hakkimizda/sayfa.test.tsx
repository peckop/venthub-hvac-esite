import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa, { generateMetadata, generateStaticParams } from '@/app/[lang]/(vitrin)/[bolum]/page'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

/**
 * URN-208: `/tr/hakkimizda` (`/en/about` iç yazımla aynı segment) gerçek sayfa olarak çağrılır; sahte olan `next/navigation`
 * ve katalog okumaları. Beklenen metinler prototipten düz yazıdır.
 */
const sahte = vi.hoisted(() => ({
  kategoriAgaciYukle: vi.fn(),
  kategoriModelSayilariYukle: vi.fn(),
  markaListesiYukle: vi.fn(),
  siteHaritasiSerileriYukle: vi.fn(),
  kategoriYukle: vi.fn(),
  kategoriSerileriYukle: vi.fn(),
  aileYukle: vi.fn(),
  aileModelleriYukle: vi.fn(),
  ustAileYukle: vi.fn(),
  ustAileSerileriYukle: vi.fn(),
  modelAdresiyleYukle: vi.fn(),
  uygulamaAlanlariYukle: vi.fn(),
  push: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
vi.mock('@/lib/yazi/yukleyiciler', () => ({ YAZI_YUKLEYICILERI: {} }))
vi.mock('@/lib/site-haritasi/veri', () => ({ siteHaritasiSerileriYukle: sahte.siteHaritasiSerileriYukle }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: sahte.push }),
}))

const ozellik = (lang: string) => ({ params: Promise.resolve({ lang, bolum: 'hakkimizda' }) })
const dugum = (id: string, cocuklar: object[] = []) => ({
  id, kod: id, ad_tr: id, ad_en: id, slug_tr: id, slug_en: id, cocuklar,
})
const SERI = (id: string, modelli = true) => ({ id, katalog_model: modelli ? [{ id: 'm' }] : [] })

beforeEach(() => {
  vi.resetAllMocks()
  sahte.kategoriAgaciYukle.mockResolvedValue([dugum('a', [dugum('a1', [dugum('a11')]), dugum('a2')]), dugum('b')])
  sahte.kategoriModelSayilariYukle.mockResolvedValue([
    { kategori_id: 'a1', model_sayisi: 1000 },
    { kategori_id: 'b', model_sayisi: 306 },
  ])
  sahte.siteHaritasiSerileriYukle.mockResolvedValue([SERI('s1'), SERI('s2'), SERI('s3', false)])
  sahte.markaListesiYukle.mockResolvedValue([
    { slug: 'vortice', ad: 'Vortice', logo_yol: 'https://medya.venthub.com.tr/marka/vortice.svg' },
    { slug: 'logosuz', ad: 'Logosuz', logo_yol: null },
  ])
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('hakkımızda sayfası', () => {
  it('Türkçe: başlık, giriş, üç kısa bölüm, site sayıları, markalar, iletişim cümlesi, sırada ne var', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hakkımızda')
    // Bilinçli fark (Recep kararı 22 Aralık, TSR-194): prototipin giriş cümlesi, "Nasıl çalışır" adımları ve katalog kaydı notu yok.
    expect(document.body.textContent).toContain('VentHub, havalandırma ve iklimlendirme ürünlerini tek yerde toplayan yeni bir sitedir.')
    expect(document.body.textContent).not.toContain('Fiyat vitrinde yazmaz')
    expect(document.body.textContent).not.toContain('Nasıl çalışır')
    expect(document.querySelector('[data-hak="adim"]')).toBeNull()
    expect(screen.getByRole('navigation', { name: 'Konum' }).textContent).toContain('Anasayfa')
    expect([...document.querySelectorAll('[data-hak="bolum"] h2')].map((h) => h.textContent)).toEqual(['Ne bulursunuz?', 'Kimler için?', 'Bilgiler nereden geliyor?'])
    expect(document.body.textContent).toContain('Kaynağında bulamadığımız değeri yazmayız.')
    expect(screen.getByRole('heading', { name: 'Sitede neler var' })).toBeTruthy()
    expect([...document.querySelectorAll('[data-hak="veri"] > li')].map((li) => li.textContent)).toEqual([
      '1\u2009306model',
      '2ürün',
      '2ürün grubu',
      '3ürün türü',
    ])
    expect(document.body.textContent).not.toContain('Sayılar katalog kaydından okunur')
    const markalar = document.querySelectorAll('[data-hak="marka"] img')
    expect([...markalar].map((i) => i.getAttribute('alt'))).toEqual(['Vortice'])
    expect(document.querySelector('[data-hak="marka"] a')?.getAttribute('href')).toBe('/tr/markalar/vortice')
    const sonraki = screen.getByRole('region', { name: 'Sırada ne var?' })
    // Bilinçli fark (Recep kararı 22 Aralık): Markalar yolunun alt yazısı yok; "Temsil ettiğimiz" ve "Katalogdaki markalar" yazılmaz.
    expect(sonraki.textContent).not.toContain('Katalogdaki markalar')
    expect(document.body.textContent).not.toContain('Temsil ettiğimiz')
    expect(document.querySelector('[data-hak="iletisim"] a')?.getAttribute('href')).toBe('/tr/iletisim')
    expect(document.querySelector('[data-hak="iletisim"]')?.textContent).toBe('Hangi ürünün uygun olduğundan emin değilseniz bize yazın.')
    fireEvent.click(within(sonraki).getByRole('button', { name: /İletişim/ }))
    expect(sahte.push).toHaveBeenCalledWith('/tr/iletisim')
    fireEvent.click(within(sonraki).getByRole('button', { name: /Ürünler/ }))
    expect(sahte.push).toHaveBeenLastCalledWith('/tr/urunler')
  })

  it('İngilizce: "About us" ve /en adresleri', async () => {
    render(await Sayfa(ozellik('en')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('About us')
    fireEvent.click(screen.getByRole('button', { name: /Contact/ }))
    expect(sahte.push).toHaveBeenCalledWith('/en/contact')
  })

  it('katalog boşsa sayı ve marka bölümü çizilmez (boş kutu yok)', async () => {
    sahte.kategoriAgaciYukle.mockResolvedValue([])
    sahte.kategoriModelSayilariYukle.mockResolvedValue([])
    sahte.siteHaritasiSerileriYukle.mockResolvedValue([])
    sahte.markaListesiYukle.mockResolvedValue([])
    render(await Sayfa(ozellik('tr')))
    expect(document.querySelector('[data-hak="veri"]')).toBeNull()
    expect(document.querySelector('[data-hak="marka"]')).toBeNull()
    expect(document.querySelector('[data-hak="bolum"]')).toBeTruthy()
  })

  it('İngilizce: aynı anlam, "Nasıl çalışır" ve temsilcilik cümlesi yok', async () => {
    render(await Sayfa(ozellik('en')))
    expect(document.body.textContent).toContain('VentHub is a new site that brings ventilation and air-conditioning products together in one place.')
    expect([...document.querySelectorAll('[data-hak="bolum"] h2')].map((h) => h.textContent)).toEqual(['What will you find?', 'Who is it for?', 'Where does the information come from?'])
    expect(document.querySelector('[data-hak="iletisim"] a')?.getAttribute('href')).toBe('/en/contact')
    expect(document.body.textContent).not.toContain('How it works')
    expect(document.body.textContent).not.toContain('Brands in our catalog')
  })

  it('telefon kipinde konum satırı çizilmez', async () => {
    render(<OlcuBaglam.Provider value={true}>{await Sayfa(ozellik('tr'))}</OlcuBaglam.Provider>)
    expect(screen.queryByRole('navigation', { name: 'Konum' })).toBeNull()
  })

  it('okuma hatası yutulmaz', async () => {
    sahte.markaListesiYukle.mockRejectedValue(new Error('koptu'))
    await expect(Sayfa(ozellik('tr'))).rejects.toThrow('koptu')
  })

  it('üst veri ve önceden üretim', async () => {
    expect(await generateMetadata(ozellik('en'))).toEqual({
      title: 'About us',
      alternates: { canonical: '/en/about', languages: { tr: '/tr/hakkimizda', en: '/en/about', 'x-default': '/tr/hakkimizda' } },
    })
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://ornek.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-anahtar-ornek')
    expect(await generateStaticParams({ params: { lang: 'en' } })).toContainEqual({ bolum: 'hakkimizda' })
  })
})
