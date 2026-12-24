import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa, { generateMetadata, generateStaticParams } from '@/app/[lang]/(vitrin)/[bolum]/page'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

/**
 * URN-242: `/tr/site-haritasi` ve `/en/sitemap` gerçek sayfa olarak çağrılır (iç yazım sonrası iki dilde segment `site-haritasi`);
 * sahte olan yalnız `next/navigation` ve katalog okumaları. Rota tablosu, sözlük ve çizim gerçektir.
 */
const sahte = vi.hoisted(() => ({
  kategoriAgaciYukle: vi.fn(),
  siteHaritasiSerileriYukle: vi.fn(),
  // Sayfanın modülü ürün yükleyicilerini de bağlar; bu testte çağrılmazlar.
  kategoriModelSayilariYukle: vi.fn(),
  kategoriYukle: vi.fn(),
  kategoriSerileriYukle: vi.fn(),
  aileYukle: vi.fn(),
  aileModelleriYukle: vi.fn(),
  ustAileYukle: vi.fn(),
  ustAileSerileriYukle: vi.fn(),
  modelAdresiyleYukle: vi.fn(),
  uygulamaAlanlariYukle: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
vi.mock('@/lib/yazi/yukleyiciler', () => ({ YAZI_YUKLEYICILERI: {} }))
vi.mock('@/lib/site-haritasi/veri', () => ({ siteHaritasiSerileriYukle: sahte.siteHaritasiSerileriYukle }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

const ozellik = (lang: string, bolum = 'site-haritasi') => ({ params: Promise.resolve({ lang, bolum }) })

const AGAC = [
  {
    id: 'k-jet', kod: 'jet', ad_tr: 'Jet Fanlar', ad_en: 'Jet Fans', slug_tr: 'jet-fanlar', slug_en: 'jet-fans', cocuklar: [],
  },
]
const SERI = (id: string, ad: string) => ({
  id, kategori_id: 'k-jet', ad_tr: ad, ad_en: ad, kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null,
  katalog_model: [{ id: 'm' }],
})

beforeEach(() => {
  vi.resetAllMocks()
  sahte.kategoriAgaciYukle.mockResolvedValue(AGAC)
  sahte.siteHaritasiSerileriYukle.mockResolvedValue([SERI('a', 'Vort JET-A'), SERI('r', 'Vort JET-R')])
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('site haritası sayfası', () => {
  it('Türkçe: tek h1, açıklama, konum, ürün ağacı ve üç bölüm sırayla', async () => {
    render(await Sayfa(ozellik('tr')))
    expect(document.querySelectorAll('main#icerik')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Site haritası')
    expect(document.body.textContent).toContain('Sitedeki bütün ürün grupları, türler, seriler ve kurumsal sayfalar tek sayfada.')
    const konum = screen.getByRole('navigation', { name: 'Konum' })
    expect(konum.querySelector('a')?.getAttribute('href')).toBe('/tr')
    expect(konum.textContent).toContain('Anasayfa')
    expect([...document.querySelectorAll('main h2')].map((h) => h.textContent)).toEqual(['Ürünler', 'Kaynaklar', 'Şirket', 'Yasal'])
    expect(document.querySelector('main h2 a')?.getAttribute('href')).toBe('/tr/urunler')
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Jet Fanlar')
    const kart = document.querySelector('[data-sh-grup="jet"]')
    expect(kart?.textContent).toContain('Vort JET-A')
    expect(kart?.textContent).toContain('Vort JET-R')
  })

  it('İngilizce: "Site map", bölümler İngilizce, /en adresleri', async () => {
    render(await Sayfa(ozellik('en')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Site map')
    expect([...document.querySelectorAll('main h2')].map((h) => h.textContent)).toEqual(['Products', 'Resources', 'Company', 'Legal'])
  })

  it('telefon kipinde konum satırı çizilmez', async () => {
    render(<OlcuBaglam.Provider value={true}>{await Sayfa(ozellik('tr'))}</OlcuBaglam.Provider>)
    expect(screen.queryByRole('navigation', { name: 'Konum' })).toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('katalog boşsa ürün bölümü çizilmez, öteki bölümler kalır', async () => {
    sahte.kategoriAgaciYukle.mockResolvedValue([])
    sahte.siteHaritasiSerileriYukle.mockResolvedValue([])
    render(await Sayfa(ozellik('tr')))
    expect([...document.querySelectorAll('main h2')].map((h) => h.textContent)).toEqual(['Kaynaklar', 'Şirket', 'Yasal'])
  })

  it('okuma hatası yutulmaz (ISR eski sayfayı sunar)', async () => {
    sahte.siteHaritasiSerileriYukle.mockRejectedValue(new Error('koptu'))
    await expect(Sayfa(ozellik('tr'))).rejects.toThrow('koptu')
  })

  it('üst veri: başlık sözlükten, canonical ve hreflang rota tablosundan', async () => {
    expect(await generateMetadata(ozellik('en'))).toEqual({
      title: 'Site map',
      alternates: { canonical: '/en/sitemap', languages: { tr: '/tr/site-haritasi', en: '/en/sitemap', 'x-default': '/tr/site-haritasi' } },
    })
  })

  it('katalog hazır olmasa da iki dilde önceden üretilir', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    for (const lang of ['tr', 'en']) {
      // Sabit sayfalar + belgeler + sayfasız tek parçalı sabit adresler (TSR-157, sepet vb. 404); katalogsuz ürünler/markalar/hakkımızda yok.
      const bolumler = (await generateStaticParams({ params: { lang } })).map((p: { bolum: string }) => p.bolum)
      expect(bolumler).toEqual(expect.arrayContaining(['site-haritasi', 'iletisim', 'destek', 'belgeler', 'sepet']))
      expect(bolumler).not.toContain('hakkimizda')
      expect(bolumler).not.toContain('urunler')
    }
  })
})
