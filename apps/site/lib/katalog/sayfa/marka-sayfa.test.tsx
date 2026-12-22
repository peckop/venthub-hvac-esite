import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import KatalogSayfasi, { generateMetadata as seriMetadata, generateStaticParams as slugParametreleri } from '@/app/[lang]/(vitrin)/[bolum]/[slug]/page'
import MarkaKoku, { generateMetadata as kokMetadata, generateStaticParams as kokParametreleri } from '@/app/[lang]/(vitrin)/[bolum]/page'
import { hamTohum } from '@/lib/rota/ham-tohum'

/**
 * URN-202: marka listesi (`/tr/markalar`, `/en/brands`) ve marka sayfası (`/tr/markalar/<marka>`) gerçek sayfa olarak çağrılır; sahte olan yalnız
 * `next/navigation` (404 atış olur) ve katalog yükleyicileri (DB). Rota tablosu, çözüm mantığı, sözlük ve çizim GERÇEKTİR. Beklenen metinler
 * bilerek düz yazıdır (bağımsız kaynak). Sunucu HTML'i içerik taşır: testler `render` ile sunucu bileşeninin ürettiği ağacı okur.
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
  markaListesiYukle: vi.fn(),
  markaYukle: vi.fn(),
  markaSerileriYukle: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
// Bilgi Merkezi yazı yükleyicileri (URN-204) bu testin konusu değil; gerçek bağlama ana sayfa yükleyicisini içe alır.
vi.mock('@/lib/yazi/yukleyiciler', () => ({ YAZI_YUKLEYICILERI: {} }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  permanentRedirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
}))

const kokOzellik = (lang: string, bolum: string) => ({ params: Promise.resolve({ lang, bolum }) })
const sayfaOzellik = (lang: string, bolum: string, slug: string) => ({ params: Promise.resolve({ lang, bolum, slug }) })

function markaSatiri(ozellik: Record<string, unknown>) {
  return {
    id: 'm-vortice', kod: 'vortice', slug: 'vortice', ad: 'Vortice', grup: null, merkez: null, mensei_tr: null, mensei_en: null,
    kurulus_yili: null, yetkili_distributor: false, web_url: null, logo_yol: null, foto_yollari: [], sira: 1, ...ozellik,
  }
}

/** Tohumdaki ilk seri: rota tablosunda VAR olan slug (bağlantı gerçek tablodan çözülür). */
const TOHUM_SERI = (() => {
  const uc = Object.values(hamTohum().aile)[0]
  const son = (adres: string | null | undefined): string => adres?.split('/').at(-1) ?? ''
  return { tr: { slug: son(uc?.tr), adres: uc?.tr ?? '' }, en: { slug: son(uc?.en), adres: uc?.en ?? '' } }
})()

function seriSatiri(ozellik: Record<string, unknown>) {
  return {
    id: 'a-1', marka_id: 'm-vortice', kategori_id: 'k-1', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Lineo Quiet', ad_en: 'Lineo Quiet EN',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: TOHUM_SERI.tr.slug, slug_en: TOHUM_SERI.en.slug, aciklama_tr: null, aciklama_en: null,
    kapak_gorsel_yol: null, sira: 1, model_sayisi: 4, ...ozellik,
  }
}

const VORTICE = markaSatiri({
  logo_yol: 'https://medya.venthub.com.tr/vortice.png',
  mensei_tr: 'İtalya',
  mensei_en: 'Italy',
  kurulus_yili: 1954,
  web_url: 'https://www.vortice.example/',
})
const SEAT = markaSatiri({ id: 'm-seat', kod: 'seat', slug: 'seat', ad: 'SEAT', sira: 2, logo_yol: 'https://medya.venthub.com.tr/seat.png' })
const FLEXIVA = markaSatiri({ id: 'm-flexiva', kod: 'flexiva', slug: 'flexiva', ad: 'Flexiva', sira: 7 })
const SERILER = [seriSatiri({}), seriSatiri({ id: 'a-2', marka_id: 'm-seat', ad_tr: 'SEAT Seri', ad_en: 'SEAT Series', slug_tr: 'seat-seri', slug_en: 'seat-series' })]

beforeEach(() => {
  vi.resetAllMocks()
  sahte.markaListesiYukle.mockResolvedValue([VORTICE, SEAT, FLEXIVA])
  sahte.markaSerileriYukle.mockResolvedValue(SERILER)
  sahte.markaYukle.mockImplementation(async (slug: string) => [VORTICE, SEAT, FLEXIVA].find((m) => m.slug === slug) ?? null)
  sahte.kategoriAgaciYukle.mockResolvedValue([])
  sahte.kategoriModelSayilariYukle.mockResolvedValue([])
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('marka listesi: /tr/markalar ve /en/brands', () => {
  it('Türkçe: tek main ve tek h1 "Markalar", açıklama, tüm markalar kartla (Flexiva dahil), Markayı incele bağlantıları rota tablosundan', async () => {
    render(await MarkaKoku(kokOzellik('tr', 'markalar')))
    expect(document.querySelectorAll('main#icerik')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Markalar')
    expect(document.body.textContent).toContain('Her markanın kategorilerdeki ürünleri kendi sayfasında.')
    const hrefler = [...document.querySelectorAll('main ul[data-liste="marka"] article > div > a:not([aria-hidden])')].map((a) => a.getAttribute('href'))
    // Flexiva ürünsüz: marka sayfası yerine teklif formu (prototip: "Bu marka için teklif iste →", hedef teklif-iste, sayfa henüz yoksa da görünür).
    expect(hrefler).toEqual(['/tr/markalar/vortice', '/tr/markalar/seat', '/tr/teklif-iste'])
    // Üç kart (Flexiva ürünsüz: prototipte de listelenir); "N seri" satırı yok (prototipte yok).
    const kartlar = [...document.querySelectorAll('main ul[data-liste="marka"] > li')].map((li) => li.textContent ?? '')
    expect(kartlar).toHaveLength(3)
    for (const kart of kartlar.slice(0, 2)) expect(kart).toContain('Markayı incele →')
    expect(kartlar[2]).toContain('Bu markanın sitede kayıtlı ürünü yok; ihtiyacınızı teklif talebiyle iletin.')
    expect(kartlar[2]).toContain('Bu marka için teklif iste →')
    expect(kartlar[2]).not.toContain('Markayı incele →')
    expect(kartlar.join(' ')).not.toMatch(/\d+ seri/)
    // MK-8: logo alt metni marka adı (bilinçli fark); ürünlü markada logo bağlantısı süs (aria-hidden, tabindex -1) ve CTA ile aynı hedef.
    const logolar = [...document.querySelectorAll('main article > div:first-child')]
    expect(logolar.map((l) => l.querySelector('img')?.getAttribute('alt') ?? null)).toEqual(['Vortice', 'SEAT', null])
    const logoBaglanti = logolar[0]?.querySelector('a')
    expect(logoBaglanti?.getAttribute('aria-hidden')).toBe('true')
    expect(logoBaglanti?.getAttribute('tabindex')).toBe('-1')
    expect(logoBaglanti?.getAttribute('href')).toBe('/tr/markalar/vortice')
    expect([...document.querySelectorAll('main article')].map((a) => a.getAttribute('aria-label'))).toEqual(['Vortice', 'SEAT', 'Flexiva'])
  })

  it('İngilizce: "Brands", /en/brands bağlantıları', async () => {
    render(await MarkaKoku(kokOzellik('en', 'brands')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Brands')
    const hrefler = [...document.querySelectorAll('main ul[data-liste="marka"] article > div > a:not([aria-hidden])')].map((a) => a.getAttribute('href'))
    expect(hrefler).toEqual(['/en/brands/vortice', '/en/brands/seat', '/en/request-quote'])
    expect(document.body.textContent).toContain('View brand →')
  })

  it('logosu olmayan marka adıyla çizilir (boş logo kutusu yok); bağlantı "Markayı incele →"', async () => {
    sahte.markaListesiYukle.mockResolvedValue([markaSatiri({})])
    sahte.markaSerileriYukle.mockResolvedValue(SERILER)
    render(await MarkaKoku(kokOzellik('tr', 'markalar')))
    expect(document.querySelectorAll('main img')).toHaveLength(0)
    const kart = document.querySelector('main ul[data-liste="marka"] article')
    expect(kart?.textContent).toContain('Vortice')
    const baglanti = kart?.querySelector('a')
    expect(baglanti?.getAttribute('href')).toBe('/tr/markalar/vortice')
    expect(baglanti?.textContent).toBe('Markayı incele →')
  })

  it('kart: üçlü ürün görseli (seri kapakları) ve kategori çipleri; ürünsüz markada ikisi de yok', async () => {
    const yol = (ad: string) => 'https://medya.venthub.com.tr/' + ad + '.webp'
    sahte.markaSerileriYukle.mockResolvedValue([
      seriSatiri({ id: 'a-1', kapak_gorsel_yol: yol('a') }),
      seriSatiri({ id: 'a-2', kapak_gorsel_yol: yol('b'), ad_tr: 'Ikinci', ad_en: 'Second' }),
      seriSatiri({ id: 'a-3', kapak_gorsel_yol: yol('c'), ad_tr: 'Ucuncu', ad_en: 'Third' }),
      seriSatiri({ id: 'a-4', kapak_gorsel_yol: yol('d'), ad_tr: 'Dorduncu', ad_en: 'Fourth' }),
    ])
    sahte.kategoriAgaciYukle.mockResolvedValue([
      { id: 'k-konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential', slug_tr: 'konut-havalandirma-urunleri', slug_en: null, kod: 'konut', gorsel_yol: null, cocuklar: [
        { id: 'k-1', ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans', slug_tr: 'banyo-fanlari', slug_en: null, kod: 'banyo', gorsel_yol: null, cocuklar: [] },
      ] },
    ])
    sahte.kategoriModelSayilariYukle.mockResolvedValue([{ kategori_id: 'k-1', model_sayisi: 4, kapak_gorsel_yol: null }])
    render(await MarkaKoku(kokOzellik('tr', 'markalar')))
    const [vortice, seat, flexiva] = [...document.querySelectorAll('main ul[data-liste="marka"] article')]
    // Üç görsel (dördüncü seri kartta yok), alt metin serinin adı.
    expect([...(vortice?.querySelectorAll('span img') ?? [])].map((i) => i.getAttribute('alt'))).toEqual(['Lineo Quiet', 'Ikinci', 'Ucuncu'])
    expect(vortice?.textContent).toContain('Konut Havalandırma Ürünleri')
    // SEAT'ın serisinin kapağı yok: görsel şeridi yok; çip yok (grupta SEAT serisi yok).
    expect(seat?.querySelectorAll('span img')).toHaveLength(0)
    expect(seat?.textContent).not.toContain('Konut Havalandırma Ürünleri')
    expect(flexiva?.querySelectorAll('span img')).toHaveLength(0)
    expect(flexiva?.querySelectorAll('li')).toHaveLength(0)
  })

  it('katalog boşsa başlık kalır, ızgara çizilmez (404 değil)', async () => {
    sahte.markaListesiYukle.mockResolvedValue([])
    sahte.markaSerileriYukle.mockResolvedValue([])
    render(await MarkaKoku(kokOzellik('tr', 'markalar')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Markalar')
    expect(document.querySelector('ul[data-liste="marka"]')).toBeNull()
  })

  it('hiçbir markanın serisi yoksa kartlar yine listelenir, görselsiz ve çipsiz; hepsi teklif bağlantılı (ürünsüz marka da listelenir)', async () => {
    sahte.markaSerileriYukle.mockResolvedValue([])
    render(await MarkaKoku(kokOzellik('tr', 'markalar')))
    expect(document.querySelectorAll('ul[data-liste="marka"] > li')).toHaveLength(3)
    expect(document.body.textContent).not.toContain('Markayı incele →')
    expect(document.querySelectorAll('main span img')).toHaveLength(0)
  })

  it('MK-6: liste kökü masaüstünde 22 px boşluk sınıfı taşır (kabul ölçümü 30 ↔ 22); başlık ve ızgara aynı kökün çocuğu', async () => {
    render(await MarkaKoku(kokOzellik('tr', 'markalar')))
    const kok = document.querySelector('[data-marka-liste-kok]')
    expect(kok?.className).toContain('md:gap-bosluk-22')
    expect(kok?.querySelector(':scope > ul[data-liste="marka"]')).not.toBeNull()
    expect(kok?.querySelector('h1')).not.toBeNull()
  })

  it('MK-7a/8: logo bandı content-box (84 içerik + 1 çizgi = 85), CTA sola yaslı (şartname KART KAYNAK STİLİ)', async () => {
    render(await MarkaKoku(kokOzellik('tr', 'markalar')))
    const kart = document.querySelector('ul[data-liste="marka"] article') as HTMLElement
    const bant = kart.firstElementChild as HTMLElement
    expect(bant.style.boxSizing).toBe('content-box')
    expect(bant.style.minHeight).toBe('84px')
    const cta = kart.querySelector(':scope > div:last-child > a:not([aria-hidden])') as HTMLElement | null
    expect(cta?.style.alignSelf).toBe('flex-start')
    expect(cta?.style.marginTop).toBe('auto')
  })

  it('okuma hatası yutulmaz: boş listeye çevrilmez', async () => {
    sahte.markaSerileriYukle.mockRejectedValue(new Error('seri okuma koptu'))
    await expect(MarkaKoku(kokOzellik('tr', 'markalar'))).rejects.toThrow('seri okuma koptu')
    sahte.markaSerileriYukle.mockResolvedValue(SERILER)
    sahte.markaListesiYukle.mockRejectedValue(new Error('marka okuma koptu'))
    await expect(MarkaKoku(kokOzellik('tr', 'markalar'))).rejects.toThrow('marka okuma koptu')
  })

  it('bölüm adı dile uymuyorsa 404, DB\'ye gidilmez', async () => {
    for (const [lang, bolum] of [['tr', 'brands'], ['en', 'markalar'], ['de', 'markalar']] as const) {
      await expect(MarkaKoku(kokOzellik(lang, bolum)), `${lang}/${bolum}`).rejects.toThrow('NEXT_NOT_FOUND')
    }
    expect(sahte.markaListesiYukle).not.toHaveBeenCalled()
    expect(sahte.markaSerileriYukle).not.toHaveBeenCalled()
  })

  it('üst veri: başlık ve açıklama sözlükten; canonical ve hreflang rota tablosundan, karşılıklı', async () => {
    expect(await kokMetadata(kokOzellik('tr', 'markalar'))).toEqual({
      title: 'Markalar',
      description: 'Her markanın kategorilerdeki ürünleri kendi sayfasında.',
      alternates: { canonical: '/tr/markalar', languages: { tr: '/tr/markalar', en: '/en/brands' } },
    })
    expect(await kokMetadata(kokOzellik('en', 'brands'))).toMatchObject({
      title: 'Brands',
      alternates: { canonical: '/en/brands', languages: { tr: '/tr/markalar', en: '/en/brands' } },
    })
  })

  it('önceden üretim: katalog hazırsa marka listesi bölümü her dilin kendi adıyla; ortam yoksa üretilmez', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://ornek.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-anahtar-ornek')
    sahte.kategoriAgaciYukle.mockResolvedValue([])
    expect(await kokParametreleri({ params: { lang: 'tr' } })).toContainEqual({ bolum: 'markalar' })
    expect(await kokParametreleri({ params: { lang: 'en' } })).toContainEqual({ bolum: 'brands' })
    expect(await kokParametreleri({ params: { lang: 'en' } })).not.toContainEqual({ bolum: 'markalar' })
    vi.unstubAllEnvs()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    expect(await kokParametreleri({ params: { lang: 'tr' } })).not.toContainEqual({ bolum: 'markalar' })
  })
})

describe('marka sayfası: /tr/markalar/<marka>', () => {
  it('Türkçe: tek h1 marka adı, künye, resmî site, seri kartı tablodan bağlantılı; başka markanın serisi yok', async () => {
    render(await KatalogSayfasi(sayfaOzellik('tr', 'markalar', 'vortice')))
    expect(document.querySelectorAll('main#icerik')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Vortice')
    const govde = document.body.textContent ?? ''
    // Künye kapalı (KUNYE_ACIK=false): doğrulanmamış menşei/kuruluş değerleri sayfada yok.
    for (const parca of ['Menşei', 'İtalya', 'Kuruluş', '1954']) expect(govde).not.toContain(parca)
    expect(document.querySelector('a[href="https://www.vortice.example/"]')).not.toBeNull()
    expect(govde).toContain('Lineo Quiet')
    expect(govde).not.toContain('SEAT Seri')
    expect([...document.querySelectorAll('main a')].map((a) => a.getAttribute('href'))).toContain(TOHUM_SERI.tr.adres)
    expect(document.querySelector('[data-marka="urunsuz"]')).toBeNull()
  })

  it('İngilizce: /en/brands/vortice; künye kapalı, seri adı İngilizce, seri bağlantısı /en/products', async () => {
    render(await KatalogSayfasi(sayfaOzellik('en', 'brands', 'vortice')))
    const govde = document.body.textContent ?? ''
    for (const parca of ['Origin', 'Italy', 'Founded']) expect(govde).not.toContain(parca)
    expect(govde).toContain('Lineo Quiet EN')
    expect([...document.querySelectorAll('main a')].map((a) => a.getAttribute('href'))).toContain(TOHUM_SERI.en.adres)
  })

  it('ürünsüz marka: kapak, bilgi cümlesi ve teklif bağlantısı; seri bölümü yok', async () => {
    render(await KatalogSayfasi(sayfaOzellik('tr', 'markalar', 'flexiva')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Flexiva')
    const bilgi = document.querySelector('[data-marka="urunsuz"]')
    expect(bilgi?.textContent).toContain('Bu markanın sitede kayıtlı ürünü yok')
    expect(bilgi?.querySelector('a')?.getAttribute('href')).toBe('/tr/teklif-iste')
    expect(bilgi?.querySelector('a')?.textContent).toBe('Bu marka için teklif iste')
    expect(document.querySelector('#liste-seriler')).toBeNull()
  })

  it('marka DB\'de yoksa (yayında değil) 404; tabloda olmayan marka, yanlış dil ve yanlış bölüm DB\'ye gitmeden 404', async () => {
    sahte.markaYukle.mockResolvedValue(null)
    await expect(KatalogSayfasi(sayfaOzellik('tr', 'markalar', 'vortice'))).rejects.toThrow('NEXT_NOT_FOUND')
    sahte.markaYukle.mockClear()
    for (const [lang, bolum, slug] of [
      ['tr', 'markalar', 'tabloda-olmayan-marka'],
      ['en', 'markalar', 'vortice'],
      ['tr', 'brands', 'vortice'],
      ['tr', 'urunler', 'vortice'],
      ['tr', 'markalar', 'VORTICE'],
    ] as const) {
      await expect(KatalogSayfasi(sayfaOzellik(lang, bolum, slug)), `${lang}/${bolum}/${slug}`).rejects.toThrow('NEXT_NOT_FOUND')
    }
    expect(sahte.markaYukle).not.toHaveBeenCalled()
  })

  it('okuma hatası yutulmaz: seri okuması koparsa sayfa hata verir (ürünsüz marka sayfasına düşmez)', async () => {
    sahte.markaSerileriYukle.mockRejectedValue(new Error('seri okuma koptu'))
    await expect(KatalogSayfasi(sayfaOzellik('tr', 'markalar', 'vortice'))).rejects.toThrow('seri okuma koptu')
  })

  it('üst veri: başlık marka adı; canonical ve hreflang rota tablosundan, karşılıklı; ürünü olan markada robots yok', async () => {
    const veri = await seriMetadata(sayfaOzellik('tr', 'markalar', 'vortice'))
    expect(veri).toEqual({
      title: 'Vortice',
      alternates: { canonical: '/tr/markalar/vortice', languages: { tr: '/tr/markalar/vortice', en: '/en/brands/vortice' } },
    })
    expect(veri).not.toHaveProperty('robots')
    expect(await seriMetadata(sayfaOzellik('en', 'brands', 'vortice'))).toMatchObject({
      alternates: { canonical: '/en/brands/vortice', languages: { tr: '/tr/markalar/vortice', en: '/en/brands/vortice' } },
    })
  })

  it('ürünsüz marka noindex (bağlantılar izlenir); canonical ve hreflang yine yazılır', async () => {
    const veri = await seriMetadata(sayfaOzellik('tr', 'markalar', 'flexiva'))
    expect(veri).toMatchObject({
      title: 'Flexiva',
      robots: { index: false, follow: true },
      alternates: { canonical: '/tr/markalar/flexiva', languages: { tr: '/tr/markalar/flexiva', en: '/en/brands/flexiva' } },
    })
  })

  it('üst veri: marka bulunamazsa boş; tabloda olmayan marka için DB\'ye gidilmez', async () => {
    sahte.markaYukle.mockResolvedValue(null)
    expect(await seriMetadata(sayfaOzellik('tr', 'markalar', 'vortice'))).toEqual({})
    sahte.markaYukle.mockClear()
    expect(await seriMetadata(sayfaOzellik('tr', 'markalar', 'tabloda-olmayan-marka'))).toEqual({})
    expect(sahte.markaYukle).not.toHaveBeenCalled()
  })

  it('önceden üretim: yedi markanın sayfası her dilde kendi bölüm adıyla; ortam yoksa boş', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://ornek.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-anahtar-ornek')
    const markalar = ['avens', 'casals', 'danfoss', 'flexiva', 'nicotra-gebhardt', 'seat', 'vortice']
    for (const [lang, bolum] of [['tr', 'markalar'], ['en', 'brands']] as const) {
      const cift = (await slugParametreleri({ params: { lang } })).filter((c) => c.bolum === bolum).map((c) => c.slug).sort()
      expect(cift).toEqual(markalar)
    }
    vi.unstubAllEnvs()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    expect(await slugParametreleri({ params: { lang: 'tr' } })).toEqual([])
  })
})

describe('marka sayfaları: ham anahtar kapısı (URN-288)', () => {
  it.each(['tr', 'en'] as const)('%s: marka listesi ve marka sayfası innerHTML\'inde ⟦ yok', async (dil) => {
    const bolum = dil === 'tr' ? 'markalar' : 'brands'
    for (const sayfa of [await MarkaKoku(kokOzellik(dil, bolum)), await KatalogSayfasi(sayfaOzellik(dil, bolum, 'vortice'))]) {
      render(sayfa)
      const html = document.body.innerHTML
      const i = html.indexOf('⟦')
      expect(i === -1 ? '' : html.slice(Math.max(0, i - 80), i + 60)).toBe('')
      cleanup()
    }
  })
})
