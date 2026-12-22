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
  it('Türkçe: başlık, açıklama, konum, üç adım, katalog sayıları, markalar, sırada ne var', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Hakkımızda')
    expect(document.body.textContent).toContain('teklif talep sitesidir. Fiyat vitrinde yazmaz')
    expect(screen.getByRole('navigation', { name: 'Konum' }).textContent).toContain('Anasayfa')
    expect([...document.querySelectorAll('[data-hak="adim"] > li')].map((li) => li.firstElementChild?.textContent)).toEqual(['01', '02', '03'])
    expect([...document.querySelectorAll('[data-hak="veri"] > li')].map((li) => li.textContent)).toEqual([
      '1\u2009306model',
      '2ürün',
      '2ürün grubu',
      '3ürün türü',
    ])
    expect(document.body.textContent).toContain('Sayılar katalog kaydından okunur')
    const markalar = document.querySelectorAll('[data-hak="marka"] img')
    expect([...markalar].map((i) => i.getAttribute('alt'))).toEqual(['Vortice'])
    expect(document.querySelector('[data-hak="marka"] a')?.getAttribute('href')).toBe('/tr/markalar/vortice')
    const sonraki = screen.getByRole('region', { name: 'Sırada ne var?' })
    // Bilinçli fark: temsilcilik beyanının kaynağı yok, prototip cümlesi taşınmaz (lib/hakkimizda/metin.ts).
    expect(sonraki.textContent).toContain('Katalogdaki markalar.')
    expect(document.body.textContent).not.toContain('Temsil ettiğimiz')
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
    expect(document.querySelector('[data-hak="adim"]')).toBeTruthy()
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
      alternates: { canonical: '/en/about', languages: { tr: '/tr/hakkimizda', en: '/en/about' } },
    })
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://ornek.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-anahtar-ornek')
    expect(await generateStaticParams({ params: { lang: 'en' } })).toContainEqual({ bolum: 'hakkimizda' })
  })
})
