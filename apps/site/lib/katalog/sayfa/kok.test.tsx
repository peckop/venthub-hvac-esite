import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import UrunlerKoku, { generateMetadata, generateStaticParams, revalidate } from '@/app/[lang]/(vitrin)/[bolum]/page'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

/**
 * URN-189 ürünler kökü (OPS-754): `[lang]/(vitrin)/[bolum]/page.tsx` gerçek sayfa olarak çağrılır; sahte olan yalnız
 * `next/navigation` (404 atış olur) ve katalog yükleyicileri (DB). Rota tablosu, sözlük ve çizim GERÇEKTİR. Beklenen metinler
 * bilerek düz yazıdır (bağımsız kaynak).
 */
const sahte = vi.hoisted(() => ({
  kategoriAgaciYukle: vi.fn(),
  kategoriModelSayilariYukle: vi.fn(),
  kategoriYukle: vi.fn(),
  kategoriSerileriYukle: vi.fn(),
  aileYukle: vi.fn(),
  aileModelleriYukle: vi.fn(),
  ustAileYukle: vi.fn(),
  ustAileSerileriYukle: vi.fn(),
  modelAdresiyleYukle: vi.fn(),
  uygulamaAlanlariYukle: vi.fn(),
  markaYukle: vi.fn(),
  markaListesiYukle: vi.fn(),
  markaSerileriYukle: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

const ozellik = (lang: string, bolum: string) => ({ params: Promise.resolve({ lang, bolum }) })

const AGAC = [
  {
    id: 'k-konut', kod: 'konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products',
    slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products',
    cocuklar: [{ id: 'k-banyo', kod: 'banyo', ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans', slug_tr: 'banyo-fanlari', slug_en: null, cocuklar: [] }],
  },
  { id: 'k-jet', kod: 'jet', ad_tr: 'Jet Fanlar', ad_en: '', slug_tr: 'jet-fanlar', slug_en: 'jet-fans', cocuklar: [] },
]

beforeEach(() => {
  vi.resetAllMocks()
  sahte.kategoriAgaciYukle.mockResolvedValue(AGAC)
  sahte.kategoriModelSayilariYukle.mockResolvedValue([])
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('ürünler kökü: gövde', () => {
  it('Türkçe: tek <h1> "Ürünler", kök kategoriler ve alt kategori bağlantıları tablodan', async () => {
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    expect(document.querySelectorAll('main#icerik')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ürünler')
    const hrefler = [...document.querySelectorAll('main a')].map((a) => a.getAttribute('href'))
    expect(hrefler).toContain('/tr/urunler/konut-havalandirma-urunleri')
    expect(hrefler).toContain('/tr/urunler/banyo-fanlari')
    expect(document.body.textContent).toContain('Jet Fanlar')
  })

  it('görünüm: main kabuk hizasında yan dolgu taşır; görseli olan kategori kartı fotoğrafı çizer, olmayan çizmez', async () => {
    const URL = 'https://medya.venthub.com.tr/urun/14e6b9ad349e0ba3.webp'
    sahte.kategoriAgaciYukle.mockResolvedValue([{ ...AGAC[0], gorsel_yol: URL }, AGAC[1]])
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    // Hiza (ShellBand ile aynı): yan dolgu tam genişlikteki main'de, --icerik-max sınırı ortalanmış iç kapta.
    // Dolgu iç kapta olursa 1440 px üstünde içerik başlıktan --space-page kadar içeride kalır (#3030 bulgusu).
    const ana = document.querySelector('main#icerik')
    for (const sinif of ['w-full', 'px-bosluk-16', 'md:px-page']) expect(ana?.classList.contains(sinif), sinif).toBe(true)
    for (const sinif of ['max-w-icerik', 'mx-auto']) expect(ana?.classList.contains(sinif), `main ${sinif} taşımaz`).toBe(false)
    expect(ana?.getAttribute('style')).toContain('--kapak-ust')
    const ic = ana?.firstElementChild
    for (const sinif of ['max-w-icerik', 'mx-auto', 'w-full']) expect(ic?.classList.contains(sinif), `iç kap ${sinif}`).toBe(true)
    expect([...(ic?.classList ?? [])].some((s) => s.startsWith('px-') || s.startsWith('md:px-')), 'iç kap yan dolgu taşımaz').toBe(false)
    expect(ic?.querySelector('h1')).not.toBeNull()
    const resimler = [...document.querySelectorAll('main img')].map((i) => i.getAttribute('src'))
    expect(resimler).toEqual([URL])
  })

  it('İngilizce: "Products"; adı İngilizcede boş kategori listeye girmez (ödünç yok)', async () => {
    render(await UrunlerKoku(ozellik('en', 'products')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Products')
    expect(document.body.textContent).toContain('Residential Ventilation Products')
    expect(document.body.textContent).not.toContain('Jet Fanlar')
  })

  it('başka bölüm, dil uyuşmazlığı ve bilinmeyen dil 404; DB\'ye gidilmez', async () => {
    for (const [lang, bolum] of [['tr', 'brands'], ['en', 'markalar'], ['tr', 'products'], ['en', 'urunler'], ['tr', 'uygulama-alanlari'], ['de', 'urunler']]) {
      await expect(UrunlerKoku(ozellik(lang ?? '', bolum ?? '')), `${lang}/${bolum}`).rejects.toThrow('NEXT_NOT_FOUND')
    }
    expect(sahte.kategoriAgaciYukle).not.toHaveBeenCalled()
  })

  it('kategori kartı gerçek model sayısını yazar: kendi + alt kategoriler (canlı hata: "0 model")', async () => {
    sahte.kategoriModelSayilariYukle.mockResolvedValue([
      { kategori_id: 'k-konut', model_sayisi: 4, kapak_gorsel_yol: null },
      { kategori_id: 'k-banyo', model_sayisi: 200, kapak_gorsel_yol: null },
    ])
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    const kartlar = [...document.querySelectorAll('main li')].map((li) => li.textContent ?? '')
    expect(kartlar.find((k) => k.includes('Konut Havalandırma Ürünleri'))).toContain('204 model')
    // Sayımı olmayan kategori gerçekten 0 modeldir (uydurma sayı yok; başka kategorinin sayısı sızmaz).
    expect(kartlar.find((k) => k.includes('Jet Fanlar'))).toMatch(/(^|\D)0 model/)
  })

  it('telefon kipinde tek modelli kart tekil anahtarı sözlükten çözer ("1 model", ham anahtar yok)', async () => {
    // #3059 doğrulayıcı B1: telefon yaprak kartı n=1'de `ds.n-model-1` ister; anahtar kart sözlüğünde yoksa "⟦ds.n-model-1⟧" yazar.
    sahte.kategoriAgaciYukle.mockResolvedValue([AGAC[1]])
    sahte.kategoriModelSayilariYukle.mockResolvedValue([{ kategori_id: 'k-jet', model_sayisi: 1, kapak_gorsel_yol: null }])
    render(<OlcuBaglam.Provider value={true}>{await UrunlerKoku(ozellik('tr', 'urunler'))}</OlcuBaglam.Provider>)
    const metin = document.querySelector('main')?.textContent ?? ''
    expect(metin).not.toContain('⟦')
    expect(metin).toMatch(/(^|\D)1 model/)
  })

  it('model sayısı okuma hatası yutulmaz (sessiz "0 model" yerine ISR eski sayfayı sunar)', async () => {
    sahte.kategoriModelSayilariYukle.mockRejectedValue(new Error('sayım koptu'))
    await expect(UrunlerKoku(ozellik('tr', 'urunler'))).rejects.toThrow('sayım koptu')
  })

  it('yükleyici hatası yutulmaz', async () => {
    sahte.kategoriAgaciYukle.mockRejectedValue(new Error('koptu'))
    await expect(UrunlerKoku(ozellik('tr', 'urunler'))).rejects.toThrow('koptu')
  })
})

describe('ürünler kökü: üst veri ve önceden üretim', () => {
  it('başlık sözlükten; canonical ve hreflang rota tablosundan, karşılıklı', async () => {
    expect(await generateMetadata(ozellik('tr', 'urunler'))).toEqual({
      title: 'Ürünler',
      alternates: { canonical: '/tr/urunler', languages: { tr: '/tr/urunler', en: '/en/products' } },
    })
    expect((await generateMetadata(ozellik('en', 'products'))).alternates).toMatchObject({ canonical: '/en/products' })
    // Marka listesinin üst verisi marka.test.tsx'te; ürünler kökü başka dilin ya da bilinmeyen bölümün üst verisini vermez.
    expect(await generateMetadata(ozellik('tr', 'brands'))).toEqual({})
    expect(await generateMetadata(ozellik('en', 'markalar'))).toEqual({})
  })

  it('katalog hazırsa her dil için kendi bölüm adı ve site haritası; ortam yoksa yalnız site haritası', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://ornek.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-anahtar-ornek')
    // Üyelik denetimi: yeni sabit sayfa (ör. iletişim) listeye eklenince bu test kırılmasın; ürünler kökü, markalar ve sabitler listede olmalı.
    expect(await generateStaticParams({ params: { lang: 'tr' } })).toEqual(expect.arrayContaining([{ bolum: 'urunler' }, { bolum: 'markalar' }, { bolum: 'site-haritasi' }, { bolum: 'hakkimizda' }]))
    expect(await generateStaticParams({ params: { lang: 'en' } })).toEqual(expect.arrayContaining([{ bolum: 'products' }, { bolum: 'brands' }, { bolum: 'site-haritasi' }, { bolum: 'hakkimizda' }]))
    expect(await generateStaticParams({ params: { lang: 'de' } })).toEqual([])
    vi.unstubAllEnvs()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    // Katalog yokken ürünler kökü üretilmez (yalnız veri istemeyen sabit sayfalar).
    const katalogsuz = await generateStaticParams({ params: { lang: 'tr' } })
    expect(katalogsuz).toEqual(expect.arrayContaining([{ bolum: 'site-haritasi' }]))
    expect(katalogsuz).not.toContainEqual({ bolum: 'urunler' })
  })

  it('revalidate yedeği 86400 sn', () => {
    expect(revalidate).toBe(86400)
  })
})
