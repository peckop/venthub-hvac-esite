import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import UygulamaAlaniSayfasi, { generateMetadata as mahalUstVerisi } from '@/app/[lang]/(vitrin)/[bolum]/[slug]/page'
import UygulamaAlanlariKoku, { generateMetadata as kokUstVerisi } from '@/app/[lang]/(vitrin)/[bolum]/page'

/**
 * URN-233/234: uygulama alanları liste ve mahal sayfaları GERÇEK sayfa olarak çağrılır; sahte olan yalnız `next/navigation` ve katalog yükleyicileri (DB).
 * Rota tablosu, çözüm, veri kurucusu, sözlük ve Tasarım'ın gövdeleri GERÇEKTİR. Veri sabit sentetik fikstürdür (canlı sayım teste gömülmez).
 */
const sahte = vi.hoisted(() => ({
  kategoriYukle: vi.fn(),
  aileYukle: vi.fn(),
  ustAileYukle: vi.fn(),
  modelAdresiyleYukle: vi.fn(),
  uygulamaAlanlariYukle: vi.fn(),
  mahalListesiYukle: vi.fn(),
  mahalParcalariYukle: vi.fn(),
  uygulamaBolumleriYukle: vi.fn(),
  bolumKalemleriYukle: vi.fn(),
  aileUygulamaEtiketleriYukle: vi.fn(),
  kategoriModelSayilariYukle: vi.fn(),
  kategoriAgaciYukle: vi.fn(),
  kategoriSerileriYukle: vi.fn(),
  kategoriSssYukle: vi.fn(),
  aileModelleriYukle: vi.fn(),
  ustAileSerileriYukle: vi.fn(),
  ustAileKimlikleYukle: vi.fn(),
  markaYukle: vi.fn(),
  markaListesiYukle: vi.fn(),
  markaSerileriYukle: vi.fn(),
  fotografliModellerYukle: vi.fn(),
  seriGorselYollariYukle: vi.fn(),
  modelGorselleriYukle: vi.fn(),
  modelKademeleriYukle: vi.fn(),
  seriSesKademeleriYukle: vi.fn(),
  seriEgriKademeleriYukle: vi.fn(),
  ozellikSozlugunuYukle: vi.fn(),
  vitrinAyariYukle: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
// Bilgi Merkezi yazı yükleyicileri (URN-204) bu testin konusu değil; gerçek bağlama ana sayfa yükleyicisini içe alır.
vi.mock('@/lib/yazi/yukleyiciler', () => ({ YAZI_YUKLEYICILERI: {} }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  permanentRedirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
}))

const kokOzellik = (lang: string, bolum: string) => ({ params: Promise.resolve({ lang, bolum }) })
const mahalOzellik = (adres: string) => {
  const [, lang = '', bolum = '', slug = ''] = adres.split('/')
  return { params: Promise.resolve({ lang, bolum, slug }) }
}

const mahal = (kod: string, tip: string, o: Record<string, unknown> = {}) => ({
  id: `h-${kod}`, kod, tip, ad_tr: kod, ad_en: kod, mekanlar: [], baslik_tr: null, baslik_en: null, alt_tr: null, alt_en: null, hikaye_metin_tr: null, hikaye_metin_en: null,
  hikaye_ust_tr: null, hikaye_ust_en: null, hikaye_baslik_tr: null, hikaye_baslik_en: null, hikaye_gorsel: null, hikaye_tam: false, ...o,
})
const bolum = (id: string, alan: string, kod: string, sira: number, ad_tr: string, ad_en: string, kural_tur: string[]) => ({
  id, alan_id: alan, kod, sira, ad_tr, ad_en, kural_etiket: null, kural_tur, ana_sayfa: false,
})
const seri = (id: string, kategori: string, n: number, slug_tr: string, slug_en: string) => ({
  id, marka_id: 'mk-1', kategori_id: kategori, ust_aile_id: null, kod: id, seri_kodu: null, ad_tr: `Seri ${id}`, ad_en: `Series ${id}`, kisa_ad_tr: null, kisa_ad_en: null,
  slug_tr, slug_en, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0, model_sayisi: n,
})

beforeEach(() => {
  vi.resetAllMocks()
  sahte.mahalListesiYukle.mockResolvedValue([
    // Bilerek karışık sıra; hikâyeli ve hikâyesiz mahal; EN adı eksik mahal (EN listede yok).
    mahal('otopark', 'mekan', { ad_tr: 'Otopark', ad_en: 'Car park' }),
    mahal('siginak', 'mekan', { ad_tr: 'Sığınak', ad_en: 'Shelter' }),
    mahal('banyo-tuvalet', 'mekan', { ad_tr: 'Banyo', ad_en: 'Bathroom', baslik_tr: 'Banyoda nemi çözün.', baslik_en: 'Solve bathroom humidity.', hikaye_baslik_tr: 'Nem küf yapar.', hikaye_baslik_en: 'Humidity breeds mould.', hikaye_metin_tr: 'Zaman ayarlı fan.', hikaye_metin_en: 'Timer fan.', hikaye_ust_tr: 'Banyo', hikaye_ust_en: 'Bathroom' }),
    mahal('konut', 'bina', { ad_tr: 'Konut', ad_en: 'Residential', mekanlar: ['banyo-tuvalet', 'siginak', 'otopark'] }),
    mahal('magaza-avm', 'bina', { ad_tr: 'Mağaza ve AVM', ad_en: null }),
  ])
  sahte.mahalParcalariYukle.mockResolvedValue([
    { id: 'p1', mahal_id: 'h-otopark', bolum_id: 'b1', sira: 0 },
    { id: 'p2', mahal_id: 'h-otopark', bolum_id: 'b2', sira: 1 },
    { id: 'p3', mahal_id: 'h-konut', bolum_id: 'b3', sira: 0 },
    { id: 'p4', mahal_id: 'h-banyo-tuvalet', bolum_id: 'b3', sira: 0 },
  ])
  sahte.uygulamaBolumleriYukle.mockResolvedValue([
    bolum('b1', 'u-oto', 'havalandirma', 0, 'Otopark havalandırması', 'Car-park ventilation', ['jet-fans']),
    bolum('b2', 'u-oto', 'duman-tahliyesi', 1, 'Yangında duman tahliyesi', 'Smoke extraction in fire', ['jet-fans']),
    bolum('b3', 'u-konut', 'banyo', 0, 'Banyo ve tuvalet', 'Bathroom and toilet', ['duct-fans']),
  ])
  sahte.uygulamaAlanlariYukle.mockResolvedValue([
    { id: 'u-oto', kume_id: 'ku', kod: 'otopark', sira: 0, ad_tr: 'Otopark', ad_en: 'Car park', adres_tr: null, adres_en: null },
    { id: 'u-konut', kume_id: 'ku', kod: 'konut-havalandirmasi', sira: 1, ad_tr: 'Konut', ad_en: 'Residential', adres_tr: null, adres_en: null },
  ])
  sahte.bolumKalemleriYukle.mockResolvedValue([])
  sahte.aileUygulamaEtiketleriYukle.mockResolvedValue([])
  sahte.kategoriAgaciYukle.mockResolvedValue([
    { id: 'k-jet', ust_id: null, kademe: 1, kod: 'jet-fans', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Jet Fanlar', ad_en: 'Jet Fans', cocuklar: [] },
    { id: 'k-kanal', ust_id: null, kademe: 1, kod: 'duct-fans', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans', cocuklar: [] },
  ])
  sahte.markaSerileriYukle.mockResolvedValue([
    seri('jet-1', 'k-jet', 1, 'vortice-lineo-quiet-sessiz-kanal-fanlari', 'vortice-lineo-quiet-inline-duct-fans'),
    seri('kanal-1', 'k-kanal', 4, 'vortice-lineo-kanal-fanlari', 'vortice-lineo-inline-duct-fans'),
  ])
  sahte.markaListesiYukle.mockResolvedValue([{ id: 'mk-1', kod: 'vortice', slug: 'vortice', ad: 'Vortice', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null, yetkili_distributor: false, web_url: null, logo_yol: null, foto_yollari: [], sira: 1 }])
  sahte.modelGorselleriYukle.mockResolvedValue([])
  sahte.fotografliModellerYukle.mockResolvedValue([])
  sahte.seriGorselYollariYukle.mockResolvedValue([])
})
afterEach(() => cleanup())

const baglantilar = (kok: ParentNode, secici: string) => [...kok.querySelectorAll<HTMLAnchorElement>(secici)].map((a) => a.getAttribute('href'))

describe('liste sayfası: /tr/uygulama-alanlari, /en/applications (UA-1, UA-141)', () => {
  it('TR: tek h1, karolar prototip sırasıyla (bina önce), adlar DB adı, adresler rota tablosundan; Sığınak doğrudan ürün grubuna', async () => {
    const { container } = render(await UygulamaAlanlariKoku(kokOzellik('tr', 'uygulama-alanlari')))
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(container.querySelector('h1')?.textContent).toBe('Uygulama alanları')
    expect(baglantilar(container, '[data-vh-ual] a[href]')).toEqual([
      '/tr/uygulama-alanlari/konut-havalandirmasi',
      '/tr/uygulama-alanlari/magaza-ve-avm-havalandirmasi',
      '/tr/uygulama-alanlari/banyo-havalandirmasi',
      '/tr/urunler/siginak-havalandirma',
      '/tr/uygulama-alanlari/otopark-havalandirmasi',
    ])
    expect(container.textContent).toContain('Otopark havalandırması · Yangında duman tahliyesi')
    // Otopark: aynı tek seri iki bölümde, sayım tekil ve TEKİL biçim ("1 seri · 1 model"); sunucu çıktısında ham anahtar yok.
    expect(container.textContent).toContain('1 seri · 1 model')
    expect(container.textContent).not.toContain('⟦')
  })

  it('EN: "Applications", EN adı olmayan mahal yok, adresler EN; tekil "1 series · 1 model", çoğul "1 series · 4 models"', async () => {
    const { container } = render(await UygulamaAlanlariKoku(kokOzellik('en', 'applications')))
    expect(container.querySelector('h1')?.textContent).toBe('Applications')
    expect(baglantilar(container, '[data-vh-ual] a[href]')).toEqual([
      '/en/applications/residential-ventilation',
      '/en/applications/bathroom-ventilation',
      '/en/products/shelter-ventilation',
      '/en/applications/car-park-ventilation',
    ])
    expect(container.textContent).toContain('1 series · 1 model')
    expect(container.textContent).toContain('1 series · 4 models')
    expect(container.textContent).not.toContain('1 models')
    expect(container.textContent).not.toContain('⟦')
    expect(container.textContent).not.toMatch(/[ığşçöüİĞŞÇÖÜ]/)
  })

  it('üst veri: başlık ve açıklama sözlükten, canonical ve hreflang rota tablosundan (karşılıklı), noindex yok', async () => {
    const tr = await kokUstVerisi(kokOzellik('tr', 'uygulama-alanlari'))
    const en = await kokUstVerisi(kokOzellik('en', 'applications'))
    expect(tr.title).toBe('Uygulama alanları')
    expect(en.title).toBe('Applications')
    expect(tr.description).toBe('İhtiyacınıza göre seçin; her alanda bölümler ve uygun ürünler.')
    expect(en.description).toBe('Choose by need; each application lists its sections and suitable products.')
    expect(tr.alternates).toEqual({ canonical: '/tr/uygulama-alanlari', languages: { tr: '/tr/uygulama-alanlari', en: '/en/applications', 'x-default': '/tr/uygulama-alanlari' } })
    expect(en.alternates).toEqual({ canonical: '/en/applications', languages: { tr: '/tr/uygulama-alanlari', en: '/en/applications', 'x-default': '/tr/uygulama-alanlari' } })
    expect(tr.robots).toBeUndefined()
    expect(en.robots).toBeUndefined()
  })

  it('okuma hatası yutulmaz (boş sayfa ya da 404 olmaz)', async () => {
    sahte.mahalListesiYukle.mockRejectedValue(new Error('mahal koptu'))
    await expect(UygulamaAlanlariKoku(kokOzellik('tr', 'uygulama-alanlari'))).rejects.toThrow('mahal koptu')
  })
})

describe('mekân sayfası: /tr/uygulama-alanlari/<mekân> (UA-98…UA-108, URN-234)', () => {
  it('Otopark (hikâyesiz, 2 bölüm): ilk bölüm başlığı h1, ikinci h2; aynı seri iki bölümde tekrar; bölüm kimliği alan-bölüm; bağlantılar rota tablosundan', async () => {
    const { container } = render(await UygulamaAlaniSayfasi(mahalOzellik('/tr/uygulama-alanlari/otopark-havalandirmasi')))
    expect(container.querySelector('main#icerik')?.getAttribute('data-tur')).toBe('uygulama-alani')
    expect(container.querySelector('[data-vh-uygulama-alani]')).not.toBeNull()
    expect([...container.querySelectorAll('h1,h2')].map((h) => `${h.tagName}:${h.textContent}`)).toEqual(['H1:Otopark havalandırması', 'H2:Yangında duman tahliyesi'])
    expect(container.querySelector('section#otopark-havalandirma')).not.toBeNull()
    expect(container.querySelector('section#otopark-duman-tahliyesi')).not.toBeNull()
    expect(baglantilar(container, 'section#otopark-havalandirma a[href]')).toEqual(['/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari'])
    expect(baglantilar(container, 'section#otopark-duman-tahliyesi a[href]')).toEqual(['/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari'])
    expect(container.textContent).toContain('Jet Fanlar')
    expect(container.textContent).not.toContain('⟦')
  })

  it('Banyo (hikâyeli): hikâye başlığı tek h1, görselsiz kutuda "Mekân fotoğrafı", ürün bölümü h2; EN sayfası EN okunur', async () => {
    const tr = render(await UygulamaAlaniSayfasi(mahalOzellik('/tr/uygulama-alanlari/banyo-havalandirmasi')))
    expect([...tr.container.querySelectorAll('h1,h2')].map((h) => `${h.tagName}:${h.textContent}`)).toEqual(['H1:Nem küf yapar.', 'H2:Banyo ve tuvalet'])
    expect(tr.container.textContent).toContain('Mekân fotoğrafı')
    cleanup()
    const en = render(await UygulamaAlaniSayfasi(mahalOzellik('/en/applications/bathroom-ventilation')))
    expect([...en.container.querySelectorAll('h1,h2')].map((h) => `${h.tagName}:${h.textContent}`)).toEqual(['H1:Humidity breeds mould.', 'H2:Bathroom and toilet'])
    expect(en.container.textContent).toContain('Space photo')
    expect(baglantilar(en.container, 'section a[href]')).toEqual(['/en/products/vortice-lineo-inline-duct-fans'])
  })

  it('üst veri: başlık DB adı, canonical ve hreflang rota tablosundan karşılıklı', async () => {
    const ust = await mahalUstVerisi(mahalOzellik('/en/applications/car-park-ventilation'))
    expect(ust.title).toBe('Car park')
    expect(ust.alternates).toEqual({
      canonical: '/en/applications/car-park-ventilation',
      languages: { tr: '/tr/uygulama-alanlari/otopark-havalandirmasi', en: '/en/applications/car-park-ventilation', 'x-default': '/tr/uygulama-alanlari/otopark-havalandirmasi' },
    })
    expect(ust.robots).toBeUndefined()
    // UA-136: hikâyesi olmayan sayfada description uydurulmaz.
    expect(ust.description).toBeUndefined()
  })

  it('üst veri: description sayfada çizilen hikâye metninden (UA-136), yoksa yalnız hikâye başlığından; dile göre', async () => {
    const tr = await mahalUstVerisi(mahalOzellik('/tr/uygulama-alanlari/banyo-havalandirmasi'))
    const en = await mahalUstVerisi(mahalOzellik('/en/applications/bathroom-ventilation'))
    expect(tr.description).toBe('Zaman ayarlı fan.')
    expect(en.description).toBe('Timer fan.')
  })
})

describe('bina sayfası: /tr/uygulama-alanlari/<bina> (UA-85…UA-97)', () => {
  it('Konut (hikâyesiz): kapak h1, "Konut: havalandırılan mekânlar" bölümü, mekân kartları sırayla (Sığınak doğrudan ürün grubuna), tek "Teklif iste", ürün yok', async () => {
    const { container } = render(await UygulamaAlaniSayfasi(mahalOzellik('/tr/uygulama-alanlari/konut-havalandirmasi')))
    expect([...container.querySelectorAll('h1,h2')].map((h) => `${h.tagName}:${h.textContent}`)).toEqual(['H1:Konut', 'H2:Konut: havalandırılan mekânlar'])
    expect(baglantilar(container, 'section[data-screen-label="Bina türü · mekânlar"] a[href]')).toEqual([
      '/tr/teklif-iste',
      '/tr/uygulama-alanlari/banyo-havalandirmasi',
      '/tr/urunler/siginak-havalandirma',
      '/tr/uygulama-alanlari/otopark-havalandirmasi',
    ])
    expect(container.querySelectorAll('section[id]')).toHaveLength(0)
    expect(container.textContent).toContain('Teklif iste')
    expect(container.textContent).not.toContain('⟦')
  })

  it('URN-406 madde 7a: bina sayfasında (bölüm yok) prototipteki gibi boş bölüm kabı çizilir (sayfa sütun boşluğu + masaüstünde üst 8 px tüketir); kap boştur ve bölüm de çizilir türlerde aynı kap bölümleri taşır', async () => {
    const { container } = render(await UygulamaAlaniSayfasi(mahalOzellik('/tr/uygulama-alanlari/konut-havalandirmasi')))
    const kap = container.querySelector<HTMLElement>('[data-ua-bolumler]')
    expect(kap).not.toBeNull()
    expect(kap?.children).toHaveLength(0)
    expect(kap?.textContent).toBe('')
    expect(kap?.style.marginTop).toBe('var(--bosluk-8)')
    expect(kap?.previousElementSibling?.getAttribute('data-screen-label')).toBe('Bina türü · mekânlar')
    cleanup()
    const mekan = render(await UygulamaAlaniSayfasi(mahalOzellik('/tr/uygulama-alanlari/otopark-havalandirmasi')))
    const kapMekan = mekan.container.querySelector<HTMLElement>('[data-ua-bolumler]')
    expect(kapMekan?.querySelectorAll('section[id]').length).toBeGreaterThan(0)
  })

  it('EN: adı EN olmayan bina 404 (TR adı ödünç alınmaz); bilinmeyen mahal kodu 404', async () => {
    await expect(UygulamaAlaniSayfasi(mahalOzellik('/en/applications/retail-and-mall-ventilation'))).rejects.toThrow('NEXT_NOT_FOUND')
    sahte.mahalListesiYukle.mockResolvedValue([])
    await expect(UygulamaAlaniSayfasi(mahalOzellik('/tr/uygulama-alanlari/konut-havalandirmasi'))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('Sığınak adresi kalıcı yönlenir (ayrı sayfa değil); okuma hatası 404\'e çevrilmez', async () => {
    await expect(UygulamaAlaniSayfasi(mahalOzellik('/tr/uygulama-alanlari/siginak-havalandirmasi'))).rejects.toThrow('NEXT_REDIRECT:/tr/urunler/siginak-havalandirma')
    sahte.markaSerileriYukle.mockRejectedValue(new Error('seri koptu'))
    await expect(UygulamaAlaniSayfasi(mahalOzellik('/tr/uygulama-alanlari/konut-havalandirmasi'))).rejects.toThrow('seri koptu')
  })
})
