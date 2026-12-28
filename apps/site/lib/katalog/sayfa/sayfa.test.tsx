import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as sayfaModulu from '@/app/[lang]/(vitrin)/[bolum]/[slug]/page'
import KatalogSayfasi, { generateMetadata, generateStaticParams } from '@/app/[lang]/(vitrin)/[bolum]/[slug]/page'
import { sozluk } from '@/i18n'

/**
 * URN-189 D0: `[lang]/(vitrin)/[bolum]/[slug]/page.tsx` gerçek sayfa olarak çağrılır; yalnız dış sınırlar sahtedir:
 * `next/navigation` (404 ve yönlendirme atış olur) ve katalog yükleyicileri (DB). Rota tablosu, çözüm mantığı, sözlük ve
 * çizim GERÇEKTİR. Beklenen etiket metinleri bilerek düz yazıdır (bağımsız kaynak): sözlük anahtarı yanlış bağlanırsa
 * (ör. kategori etiketi için model anahtarı) test kırmızı olur.
 */
const sahte = vi.hoisted(() => ({
  kategoriYukle: vi.fn(),
  aileYukle: vi.fn(),
  ustAileYukle: vi.fn(),
  modelAdresiyleYukle: vi.fn(),
  uygulamaAlanlariYukle: vi.fn(),
  // Uygulama alanı sayfası (URN-233): mahal, parça, bölüm, kalem ve seri etiketi okumaları; çözüm mahal listesinden kodla eşler.
  mahalListesiYukle: vi.fn(),
  mahalParcalariYukle: vi.fn(),
  uygulamaBolumleriYukle: vi.fn(),
  bolumKalemleriYukle: vi.fn(),
  aileUygulamaEtiketleriYukle: vi.fn(),
  kategoriModelSayilariYukle: vi.fn(),
  kategoriAgaciYukle: vi.fn(),
  kategoriSerileriYukle: vi.fn(),
  kategoriSssYukle: vi.fn(),
  // ALT-460: model sayfası kendi serisinin ağır alanlarını kimlikle okur; bu testlerde ağır alan yok (null).
  aileAgirYukle: vi.fn(async () => null),
  aileModelleriYukle: vi.fn(),
  aileModelSiralariYukle: vi.fn(),
  ustAileSerileriYukle: vi.fn(),
  ustAileKimlikleYukle: vi.fn(),
  // URN-333: aile ve seri yükleyicileri `katalog_ust_aile.icerik` için bunu çağırır; kolon boş (null) = bugünkü çıktı.
  ustAileIcerikYukle: vi.fn(async () => null),
  markaYukle: vi.fn(),
  markaListesiYukle: vi.fn(),
  markaSerileriYukle: vi.fn(),
  fotografliModellerYukle: vi.fn(),
  seriGorselYollariYukle: vi.fn(),
  modelGorselleriYukle: vi.fn(),
  modelGalerileriYukle: vi.fn(),
  seriModelleriTopluYukle: vi.fn(),
  modelKademeleriYukle: vi.fn(),
  seriSesKademeleriYukle: vi.fn(),
  seriEgriKademeleriYukle: vi.fn(),
  ozellikSozlugunuYukle: vi.fn(),
  vitrinAyariYukle: vi.fn(),
  // URN-204: yazı sayfası bağlamaları (Bilgi Merkezi) aynı sayfa modülünden içe alınır.
  yayindakiSerilerYukle: vi.fn(),
  rehberListesiYukle: vi.fn(),
  rehberAileBaglariYukle: vi.fn(),
  yaziOzetleriYukle: vi.fn(),
  yaziYukle: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
vi.mock('next/navigation', () => ({
  // Seri gövdesinin "Sırada ne var?" kartları sayfa geçişi için yönlendiriciyi ister (URN-221).
  useRouter: () => ({ push: vi.fn() }),
  // Grup model listesi `?marka=` süzgecini okur (MK-10, URN-202).
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  permanentRedirect: (adres: string) => {
    throw new Error(`NEXT_REDIRECT:${adres}`)
  },
}))

const KATEGORI = { tr: '/tr/urunler/konut-havalandirma-urunleri', en: '/en/products/residential-ventilation-products' }
const SERI = { tr: '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari', en: '/en/products/vortice-lineo-quiet-inline-duct-fans' }
const MODEL = {
  tr: '/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160',
  en: '/en/products/vortice-lineo-100-quiet-inline-duct-fan-147pa-260m3h-p-vrt-17160',
}
const UYGULAMA = { tr: '/tr/uygulama-alanlari/banyo-havalandirmasi', en: '/en/applications/bathroom-ventilation' }
const SIGINAK = { tr: '/tr/uygulama-alanlari/siginak-havalandirmasi', en: '/en/applications/shelter-room-ventilation' }
const UST_AILE = { tr: '/tr/urunler/vortice-lineo-serisi', en: '/en/products/vortice-lineo-range' }

/** `/tr/urunler/x` -> sayfa özellikleri. */
function ozellik(adres: string): { params: Promise<{ lang: string; bolum: string; slug: string }> } {
  const [, lang = '', bolum = '', slug = ''] = adres.split('/')
  return { params: Promise.resolve({ lang, bolum, slug }) }
}

function cagriSayisi(): number {
  return (
    sahte.kategoriYukle.mock.calls.length +
    sahte.aileYukle.mock.calls.length +
    sahte.ustAileYukle.mock.calls.length +
    sahte.modelAdresiyleYukle.mock.calls.length +
    sahte.mahalListesiYukle.mock.calls.length +
    sahte.markaYukle.mock.calls.length
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  sahte.kategoriYukle.mockResolvedValue({ ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products' })
  sahte.aileYukle.mockResolvedValue({ ad_tr: 'Lineo Quiet', ad_en: 'Lineo Quiet EN' })
  // Üst ailenin adı tek kolondur (`katalog_ust_aile.ad`): iki dilde de aynı hat adı.
  sahte.ustAileYukle.mockResolvedValue({ ad: 'Lineo' })
  // Model sayfası kendi gövdesini çizer (URN-226/227): satır kimlik, seri ve teknik alan taşır, çocuk okumalar boştur.
  sahte.modelAdresiyleYukle.mockResolvedValue({ id: 'm-1', aile_id: 'a-yok', sku: 'VRT-17160', ad_tr: 'Lineo 100 Quiet', ad_en: 'Lineo 100 Quiet EN', teknik: {} })
  sahte.modelGorselleriYukle.mockResolvedValue([])
  sahte.modelKademeleriYukle.mockResolvedValue([])
  sahte.seriSesKademeleriYukle.mockResolvedValue([])
  sahte.seriEgriKademeleriYukle.mockResolvedValue([])
  sahte.ozellikSozlugunuYukle.mockResolvedValue({ gruplar: [], ozellikler: [], degerler: [] })
  sahte.kategoriSssYukle.mockResolvedValue([])
  sahte.vitrinAyariYukle.mockResolvedValue(null)
  // DB'deki mahal adı görünen addır (rota tablosundaki uzun ad değil); eşleme mahal koduyladır.
  sahte.mahalListesiYukle.mockResolvedValue([
    { id: 'h-banyo', kod: 'banyo-tuvalet', tip: 'mekan', ad_tr: 'Banyo ve tuvalet', ad_en: 'Bathroom and toilet', mekanlar: [], baslik_tr: null, baslik_en: null, alt_tr: null, alt_en: null, hikaye_metin_tr: null, hikaye_metin_en: null, hikaye_ust_tr: null, hikaye_ust_en: null, hikaye_baslik_tr: null, hikaye_baslik_en: null, hikaye_gorsel: null, hikaye_tam: false },
  ])
  sahte.uygulamaAlanlariYukle.mockResolvedValue([])
  sahte.mahalParcalariYukle.mockResolvedValue([])
  sahte.uygulamaBolumleriYukle.mockResolvedValue([])
  sahte.bolumKalemleriYukle.mockResolvedValue([])
  sahte.aileUygulamaEtiketleriYukle.mockResolvedValue([])
  sahte.kategoriAgaciYukle.mockResolvedValue([])
  sahte.kategoriModelSayilariYukle.mockResolvedValue([])
  sahte.kategoriSerileriYukle.mockResolvedValue([])
  sahte.kategoriSssYukle.mockResolvedValue([])
  sahte.markaSerileriYukle.mockResolvedValue([])
  sahte.aileModelleriYukle.mockResolvedValue([])
  sahte.aileModelSiralariYukle.mockResolvedValue([])
  sahte.ustAileSerileriYukle.mockResolvedValue([])
  sahte.ustAileKimlikleYukle.mockResolvedValue(null)
  // Ağaçlı sayfa (grup, tür) ağaç verisini ürünler kökünün okumalarından alır (URN-219/220).
  sahte.markaSerileriYukle.mockResolvedValue([])
  sahte.markaListesiYukle.mockResolvedValue([])
  // Seri gövdesi (URN-221) model fotoğrafı okumalarını da yapar.
  sahte.fotografliModellerYukle.mockResolvedValue([])
  sahte.seriGorselYollariYukle.mockResolvedValue([])
  sahte.modelGorselleriYukle.mockResolvedValue([])
  sahte.modelGalerileriYukle.mockResolvedValue(new Map())
  // ALT-460 (ikinci PR): toplu seri okuması, testlerin seri başına verdiği sahte modelleri ve sıraları aynen toplar (çıktı değişmez).
  sahte.seriModelleriTopluYukle.mockImplementation(async (idler: readonly string[]) => {
    const harita = new Map<string, { modeller: unknown[]; sira: Map<string, number> }>()
    for (const id of idler) {
      const modeller = (await sahte.aileModelleriYukle(id)) as unknown[]
      if (modeller.length > 0) harita.set(id, { modeller, sira: new Map((await sahte.aileModelSiralariYukle(id)) as Array<[string, number]>) })
    }
    return harita
  })
})

/**
 * URN-189 D1 + D2 (OPS-754): liste içeriği. Bağlantılar GERÇEK rota tablosundan süzülür (tohumda olan adresler kullanılır);
 * sahte olan yalnız DB satırlarıdır.
 */
describe('liste içeriği: kategori → alt kategoriler + seriler, seri → modeller', () => {
  it('kategori sayfası alt kategori ve seri bağlantılarını çizer; seri listesi kategori kimliğiyle okunur', async () => {
    sahte.kategoriYukle.mockResolvedValue({ id: 'k-konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products' })
    sahte.kategoriAgaciYukle.mockResolvedValue([
      { id: 'k-konut', ad_tr: 'Konut', ad_en: 'Residential', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products', kod: 'konut', kart_kolonlari: [], cocuklar: [
        { id: 'k-banyo', ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans', slug_tr: 'banyo-fanlari', slug_en: null, kod: 'banyo', kart_kolonlari: [], cocuklar: [] },
      ] },
    ])
    sahte.kategoriSerileriYukle.mockResolvedValue([
      { id: 'a-lq', kod: 'lq', ad_tr: 'Lineo Quiet', ad_en: 'Lineo Quiet', kisa_ad_tr: null, kisa_ad_en: null, slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: null },
    ])
    // URN-189 canlı hata (#3059): alt kategori kartı da gerçek model sayısını yazar (menüyle aynı sayım okuması).
    sahte.kategoriModelSayilariYukle.mockResolvedValue([{ kategori_id: 'k-banyo', model_sayisi: 37, kapak_gorsel_yol: null }])
    render(await KatalogSayfasi(ozellik(KATEGORI.tr)))
    // Grup adresi artık grup gövdesini çizer (TSR-150 GR, URN-219): "Ürün türleri" bloğu ve tür kartı sayımı.
    expect(sahte.kategoriModelSayilariYukle).toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1, name: 'Konut' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Ürün türleri' })).toBeTruthy()
    expect(document.querySelector('main a[href="/tr/urunler/banyo-fanlari"]')?.textContent).toContain('37 model')
    const hrefler = [...document.querySelectorAll('main a')].map((a) => a.getAttribute('href'))
    expect(hrefler).toContain('/tr/urunler/banyo-fanlari')
    expect(document.body.textContent).toContain('Banyo Fanları')
  })

  it('grup/tür sayfası ağaçlı yerleşimde: masaüstü yan ağaç (AgacliSayfa); ağaç verisi yoksa yan sütun çizilmez, içerik yine çizilir', async () => {
    sahte.kategoriYukle.mockResolvedValue({ id: 'k-konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products' })
    sahte.kategoriAgaciYukle.mockResolvedValue([
      { id: 'k-konut', ad_tr: 'Konut', ad_en: 'Residential', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products', kod: 'konut', kart_kolonlari: [], cocuklar: [
        { id: 'k-banyo', ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans', slug_tr: 'banyo-fanlari', slug_en: null, kod: 'banyo', kart_kolonlari: [], cocuklar: [] },
      ] },
    ])
    sahte.kategoriModelSayilariYukle.mockResolvedValue([{ kategori_id: 'k-banyo', model_sayisi: 37, kapak_gorsel_yol: null }])
    localStorage.setItem('vh-agac-dar', '0')
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
    render(await KatalogSayfasi(ozellik(KATEGORI.tr)))
    expect(document.querySelector('[data-vh-agacli]')).not.toBeNull()
    expect(document.querySelector('[data-vh-agac] aside')?.getAttribute('aria-label')).toBe('Kategoriler')
    // Ağaç sayfanın kendi düğümünü işaretler (adres ↔ düğüm href eşleşmesi): aria-current bağlantısı bu sayfanın adresi.
    expect(document.querySelector('[data-vh-agac] a[aria-current="page"]')?.getAttribute('href')).toBe(KATEGORI.tr)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    cleanup()
    // Model sayımı yok: ağaç düğümü kurulamaz, yan sütun çizilmez; sayfa içeriği (h1) yine çizilir.
    sahte.kategoriModelSayilariYukle.mockResolvedValue([])
    render(await KatalogSayfasi(ozellik(KATEGORI.tr)))
    expect(document.querySelector('[data-vh-agac]')).toBeNull()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('ağaç verisi okuma hatası yutulmaz (sessiz ağaçsız sayfa yerine ISR eski sayfayı sunar)', async () => {
    sahte.kategoriYukle.mockResolvedValue({ id: 'k-konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products' })
    sahte.markaListesiYukle.mockRejectedValue(new Error('ağaç okuması koptu'))
    await expect(KatalogSayfasi(ozellik(KATEGORI.tr))).rejects.toThrow('ağaç okuması koptu')
  })

  it('seri sayfası Kategoriler yan ağacını çizer (TSR-193: prototipte seri sayfasında da ağaçlı yerleşim var)', async () => {
    sahte.aileYukle.mockResolvedValue({ id: 'a-1', ad_tr: 'Lineo Quiet', ad_en: 'Lineo Quiet EN' })
    render(await KatalogSayfasi(ozellik(SERI.tr)))
    expect(document.querySelector('[data-vh-agacli]')).not.toBeNull()
  })

  it('kategori sayfasında seri kartı "n model" yazar (URN-220 fark 21); sayımda olmayan seriye sayı uydurulmaz', async () => {
    sahte.kategoriYukle.mockResolvedValue({ id: 'k-kanal', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'In-Duct Fans' })
    const aile = (id: string, kod: string, ad: string, slug: string) => ({ id, kod, ad_tr: ad, ad_en: ad, kisa_ad_tr: null, kisa_ad_en: null, slug_tr: slug, slug_en: null })
    sahte.kategoriSerileriYukle.mockResolvedValue([aile('a-lq', 'lq', 'Lineo Quiet', 'lineo-quiet-serisi'), aile('a-yok', 'yok', 'Sayımsız Seri', 'sayimsiz-seri')])
    sahte.markaSerileriYukle.mockResolvedValue([{ ...aile('a-lq', 'lq', 'Lineo Quiet', 'lineo-quiet-serisi'), model_sayisi: 8 }])
    render(await KatalogSayfasi(ozellik('/tr/urunler/kanal-tipi-fanlar')))
    const kartlar = [...document.querySelectorAll('main li')].map((li) => li.textContent ?? '')
    expect(kartlar.find((k) => k.includes('Lineo Quiet'))).toMatch(/(^|\D)8 model/)
    expect(kartlar.find((k) => k.includes('Sayımsız Seri'))).not.toMatch(/\d+ model/)
  })

  it('seri sayısı okuması hatası yutulmaz (sessiz sayısız kart yerine ISR eski sayfayı sunar)', async () => {
    sahte.kategoriYukle.mockResolvedValue({ id: 'k-kanal', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'In-Duct Fans' })
    sahte.markaSerileriYukle.mockRejectedValue(new Error('seri sayımı koptu'))
    await expect(KatalogSayfasi(ozellik('/tr/urunler/kanal-tipi-fanlar'))).rejects.toThrow('seri sayımı koptu')
  })

  it('seri sayfası (URN-221) modelleri satır olarak çizer ve seri kimliğiyle okur; model okuması hatası yutulmaz', async () => {
    sahte.aileYukle.mockResolvedValue({ id: 'a-1', ad_tr: 'Lineo Quiet', ad_en: 'Lineo Quiet EN' })
    sahte.aileModelleriYukle.mockResolvedValue([
      { sku: 'AVE-01801', ad_tr: '5 A Hız Anahtarı', ad_en: 'Speed', slug_tr: 'avens-5a-hiz-anahtari', slug_en: 'avens-5a-speed-controller' },
      { sku: 'ZZZ-1', ad_tr: 'Tablosuz Model', ad_en: 'X', slug_tr: 'tablosuz', slug_en: 'x' },
    ])
    render(await KatalogSayfasi(ozellik(SERI.tr)))
    expect(sahte.aileModelleriYukle).toHaveBeenCalledWith('a-1')
    expect(screen.getByRole('button', { name: /Lineo Quiet modelleri/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /5 A Hız Anahtarı/ })).toBeTruthy()
    expect(document.body.textContent).toContain('Tablosuz Model')
    cleanup()
    sahte.aileModelleriYukle.mockRejectedValue(new Error('modeller koptu'))
    await expect(KatalogSayfasi(ozellik(SERI.tr))).rejects.toThrow('modeller koptu')
  })

  it('model ve uygulama sayfası liste yükleyicilerine gitmez', async () => {
    render(await KatalogSayfasi(ozellik(MODEL.tr)))
    cleanup()
    render(await KatalogSayfasi(ozellik(UYGULAMA.tr)))
    for (const y of [sahte.kategoriSerileriYukle, sahte.aileModelleriYukle, sahte.ustAileSerileriYukle]) expect(y).not.toHaveBeenCalled()
  })
})
const ILK_GENISLIK = window.innerWidth
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  // MobileTree genişliği ve kaydı her yeniden çizimde okur (useSyncExternalStore): değerler test bitene kadar tutulur.
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: ILK_GENISLIK })
  localStorage.removeItem('vh-agac-dar')
})

describe('sayfa gövdesi: tür etiketi + ad, tek <main id="icerik"> ve tek <h1>', () => {
  it.each([
    ['kategori', 'tr', KATEGORI, 'kategori', '', 'Konut Havalandırma Ürünleri'],
    ['kategori', 'en', KATEGORI, 'kategori', '', 'Residential Ventilation Products'],
    ['üst aile', 'tr', UST_AILE, 'aileSayfa', 'Ürün ailesi', 'Lineo'],
    ['üst aile', 'en', UST_AILE, 'aileSayfa', 'Product family', 'Lineo'],
  ] as const)('%s (%s): başlık, sözlükteki tür etiketini ve kaydın adını taşır', async (_ad, dil, adresler, tur, etiket, ad) => {
    render(await KatalogSayfasi(ozellik(adresler[dil])))
    const ana = document.querySelector('main#icerik')
    expect(ana).not.toBeNull()
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(ana?.getAttribute('data-tur')).toBe(tur)
    const basliklar = screen.getAllByRole('heading')
    expect(basliklar).toHaveLength(1)
    expect(basliklar[0]?.tagName).toBe('H1')
    expect(basliklar[0]?.textContent).toContain(etiket)
    expect(basliklar[0]?.textContent).toContain(ad)
    // Kategori (grup ve tür) H1'i prototipteki gibi yalnız addır (ön ek yok); diğer türler etiket taşır.
    if (tur === 'kategori') expect(basliklar[0]?.textContent?.trim()).toBe(ad)
  })

  it('etiket sözlükten gelir: kategori dışı türlerde iki dilin etiketleri sözlük değerleriyle birebir aynıdır, kategoride ön ek yoktur', async () => {
    for (const dil of ['tr', 'en'] as const) {
      render(await KatalogSayfasi(ozellik(KATEGORI[dil])))
      expect(screen.getByRole('heading').textContent).not.toContain(sozluk(dil)['ps.kategori'])
      cleanup()
      // Seri (URN-221) kendi gövdesini çizer: H1 yalnız addır (tür etiketi ön eki yok).
      render(await KatalogSayfasi(ozellik(SERI[dil])))
      expect(screen.getByRole('heading', { level: 1 }).textContent).not.toContain(sozluk(dil)['ds.duzey-seri'])
      cleanup()
    }
  })

  it('fiyat çizilmez ve fiyat yükleyicisine hiç gidilmez (yalnız beş katalog yükleyicisi sahtede var)', async () => {
    render(await KatalogSayfasi(ozellik(MODEL.tr)))
    expect(document.body.textContent).not.toMatch(/₺|TL\b|\bTRY\b|fiyat/i)
  })
})

describe('seri sayfası başlığı (URN-221)', () => {
  it.each([
    ['tr', SERI.tr, 'Lineo Quiet'],
    ['en', SERI.en, 'Lineo Quiet EN'],
  ] as const)('%s: tek main, tek h1, h1 seri adıdır; data-tur aile', async (_dil, adres, ad) => {
    render(await KatalogSayfasi(ozellik(adres)))
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(document.querySelector('main#icerik')?.getAttribute('data-tur')).toBe('aile')
    const h1ler = screen.getAllByRole('heading', { level: 1 })
    expect(h1ler).toHaveLength(1)
    expect(h1ler[0]?.textContent).toContain(ad)
  })
})

describe('model sayfası başlığı (URN-226/227)', () => {
  it.each([
    ['tr', MODEL.tr, 'Lineo 100 Quiet'],
    ['en', MODEL.en, 'Lineo 100 Quiet EN'],
  ] as const)('%s: tek main, tek h1, h1 model adıdır; data-tur urun', async (_dil, adres, ad) => {
    render(await KatalogSayfasi(ozellik(adres)))
    expect(document.querySelectorAll('main')).toHaveLength(1)
    expect(document.querySelector('main#icerik')?.getAttribute('data-tur')).toBe('urun')
    const h1ler = screen.getAllByRole('heading', { level: 1 })
    expect(h1ler).toHaveLength(1)
    expect(h1ler[0]?.textContent).toContain(ad)
  })
})

describe('sayfa: bulunamayan ve yönlenen adresler', () => {
  it('DB\'de olmayan kayıt (yükleyici null) notFound çağırır: kategori, seri, üst aile, model', async () => {
    sahte.kategoriYukle.mockResolvedValue(null)
    sahte.aileYukle.mockResolvedValue(null)
    sahte.ustAileYukle.mockResolvedValue(null)
    sahte.modelAdresiyleYukle.mockResolvedValue(null)
    for (const adres of [KATEGORI.tr, SERI.en, UST_AILE.tr, UST_AILE.en, MODEL.tr]) {
      await expect(KatalogSayfasi(ozellik(adres))).rejects.toThrow('NEXT_NOT_FOUND')
    }
  })

  it('üst ailenin adı boşsa (boş, yalnız boşluk) notFound çağırır; başka bir dilden ad ödünç alınmaz', async () => {
    for (const bos of ['', '   ']) {
      sahte.ustAileYukle.mockResolvedValue({ ad: bos })
      for (const dil of ['tr', 'en'] as const) {
        await expect(KatalogSayfasi(ozellik(UST_AILE[dil]))).rejects.toThrow('NEXT_NOT_FOUND')
      }
    }
  })

  it('DB\'de olmayan uygulama alanı (liste boş ya da adres yok) notFound çağırır', async () => {
    sahte.mahalListesiYukle.mockResolvedValue([])
    await expect(KatalogSayfasi(ozellik(UYGULAMA.tr))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it.each([
    ['en', '/tr/urunler yerine /en/urunler: bölüm adı dile uymuyor', '/en/urunler/konut-havalandirma-urunleri'],
    ['tr', 'bölüm adı dile uymuyor', '/tr/products/residential-ventilation-products'],
    ['tr', 'tabloda olmayan slug', '/tr/urunler/olmayan-bir-slug'],
    ['en', 'Bilgi Merkezi yazı bölümü EN\'de yok (yazı rotası yalnız TR)', '/en/knowledge-hub/vortice'],
    ['en', 'TR bölüm adı EN öneki altında (yazı rotası değil)', '/en/bilgi-merkezi/vortice'],
    ['en', 'marka bölüm adı dile uymuyor', '/en/markalar/vortice'],
    ['tr', 'tabloda olmayan marka', '/tr/markalar/olmayan-marka'],
    ['tr', 'üst aile slug\'ı yanlış bölümde (uygulama-alanlari)', '/tr/uygulama-alanlari/vortice-lineo-serisi'],
    ['en', 'üst aile slug\'ı başka dilin bölümünde', '/en/urunler/vortice-lineo-range'],
    ['xx', 'bilinmeyen dil', '/xx/urunler/konut-havalandirma-urunleri'],
  ] as const)('%s: %s -> notFound, DB\'ye gidilmez', async (_dil, _neden, adres) => {
    await expect(KatalogSayfasi(ozellik(adres))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(cagriSayisi()).toBe(0)
  })

  it.each([
    ['tr', SIGINAK.tr],
    ['en', SIGINAK.en],
  ] as const)('%s: sığınak mekânı ayrı sayfa çizmez, bağlı ürün grubuna kalıcı yönlenir (DB\'ye gidilmez)', async (dil, adres) => {
    await expect(KatalogSayfasi(ozellik(adres))).rejects.toThrow(/^NEXT_REDIRECT:\/(tr\/urunler|en\/products)\/[a-z0-9-]+$/)
    await expect(KatalogSayfasi(ozellik(adres))).rejects.toThrow(`NEXT_REDIRECT:/${dil}/`)
    expect(cagriSayisi()).toBe(0)
  })

  it('yükleyici hatası notFound\'a çevrilmez: aynen yükselir', async () => {
    sahte.kategoriYukle.mockRejectedValue(new Error('Supabase ortam değişkeni eksik: NEXT_PUBLIC_SUPABASE_URL'))
    await expect(KatalogSayfasi(ozellik(KATEGORI.tr))).rejects.toThrow('NEXT_PUBLIC_SUPABASE_URL')
  })

  it('üst aile yükleyicisinin hatası (Supabase hatası, ortam yok) notFound\'a çevrilmez: aynen yükselir', async () => {
    sahte.ustAileYukle.mockRejectedValue(new Error('katalog okuma hatası (katalog_ust_aile): izin yok'))
    for (const dil of ['tr', 'en'] as const) {
      await expect(KatalogSayfasi(ozellik(UST_AILE[dil]))).rejects.toThrow('katalog_ust_aile')
    }
  })
})

describe('generateMetadata: başlık ad\'dan, canonical ve hreflang rota modülünden', () => {
  it.each([
    ['tr', KATEGORI, 'Konut Havalandırma Ürünleri'],
    ['en', KATEGORI, 'Residential Ventilation Products'],
    ['tr', MODEL, 'Lineo 100 Quiet'],
    ['en', UYGULAMA, 'Bathroom and toilet'],
    ['tr', UST_AILE, 'Lineo'],
    ['en', UST_AILE, 'Lineo'],
  ] as const)('%s: title kaydın adı, canonical kendi dilinin adresi, languages iki dilin adresi', async (dil, adresler, ad) => {
    const ust = await generateMetadata(ozellik(adresler[dil]))
    expect(ust.title).toBe(ad)
    expect(ust.alternates?.canonical).toBe(adresler[dil])
    expect(ust.alternates?.languages).toEqual({ tr: adresler.tr, en: adresler.en, 'x-default': adresler.tr })
  })

  it('canonical ve hreflang kendi adresini içerir (self-referencing) ve karşılıklıdır', async () => {
    const tr = await generateMetadata(ozellik(KATEGORI.tr))
    const en = await generateMetadata(ozellik(KATEGORI.en))
    expect(tr.alternates?.languages).toEqual(en.alternates?.languages)
    expect(Object.values(tr.alternates?.languages ?? {})).toContain(tr.alternates?.canonical)
    expect(Object.values(en.alternates?.languages ?? {})).toContain(en.alternates?.canonical)
  })

  it('bulunamayan, yönlenen ve bilinmeyen dil için üst veri boştur (sayfa 404 ya da yönlendirme verir)', async () => {
    sahte.kategoriYukle.mockResolvedValue(null)
    expect(await generateMetadata(ozellik(KATEGORI.tr))).toEqual({})
    expect(await generateMetadata(ozellik(SIGINAK.tr))).toEqual({})
    expect(await generateMetadata(ozellik('/xx/urunler/x'))).toEqual({})
    expect(await generateMetadata(ozellik('/tr/products/residential-ventilation-products'))).toEqual({})
  })

  it('üst aile DB\'de yoksa üst veri boştur (sayfa 404 verir)', async () => {
    sahte.ustAileYukle.mockResolvedValue(null)
    expect(await generateMetadata(ozellik(UST_AILE.tr))).toEqual({})
    expect(await generateMetadata(ozellik(UST_AILE.en))).toEqual({})
  })

  it('yükleyici hatası burada da yutulmaz', async () => {
    sahte.kategoriYukle.mockRejectedValue(new Error('koptu'))
    await expect(generateMetadata(ozellik(KATEGORI.tr))).rejects.toThrow('koptu')
    sahte.ustAileYukle.mockRejectedValue(new Error('ust aile koptu'))
    await expect(generateMetadata(ozellik(UST_AILE.tr))).rejects.toThrow('ust aile koptu')
  })
})

describe('generateStaticParams: katalog hazırsa her dilin adresleri, değilse boş (derleme düşmesin)', () => {
  let uyari: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    uyari = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined)
  })
  afterEach(() => {
    uyari.mockRestore()
  })

  const ortamKur = (): void => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'sb_publishable_sayfa_testi')
  }

  it.each([
    ['tr', 196],
    ['en', 178],
  ] as const)('%s: ortam ve katalog hazırsa %i adres (model sayfaları ilk istekte üretilir; 7 marka sayfası dahil, URN-202; TR\'de 18 Bilgi Merkezi yazısı dahil, URN-204; EN yazı rotası yok)', async (lang, adet) => {
    ortamKur()
    const parametreler = await generateStaticParams({ params: { lang } })
    expect(parametreler).toHaveLength(adet)
    expect(sahte.kategoriAgaciYukle).toHaveBeenCalledTimes(1)
    expect(uyari).not.toHaveBeenCalled()
    const ilk = parametreler[0]
    expect(Object.keys(ilk ?? {}).sort()).toEqual(['bolum', 'slug'])
  })

  it('Supabase ortamı yoksa boş liste, DB\'ye gidilmez, neden derleme çıktısına yazılır', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '')
    expect(await generateStaticParams({ params: { lang: 'tr' } })).toEqual([])
    expect(sahte.kategoriAgaciYukle).not.toHaveBeenCalled()
    expect(uyari).toHaveBeenCalledTimes(1)
  })

  it('katalog okunamıyorsa (tablo yok, yetki yok) boş liste ve uyarı', async () => {
    ortamKur()
    sahte.kategoriAgaciYukle.mockRejectedValue(new Error('katalog_kategori: 42P01'))
    expect(await generateStaticParams({ params: { lang: 'en' } })).toEqual([])
    expect(uyari).toHaveBeenCalledTimes(1)
  })

  it('bilinmeyen dil için boş liste; hazırlık sondajı atılmaz', async () => {
    ortamKur()
    expect(await generateStaticParams({ params: { lang: 'xx' } })).toEqual([])
    expect(sahte.kategoriAgaciYukle).not.toHaveBeenCalled()
  })
})

describe('rota yapılandırması', () => {
  it('revalidate yedeği 86400 sn (rendering-cache-standard §1; birincil tazeleme webhook etiketidir, bu işte bağlı değil)', () => {
    expect(sayfaModulu.revalidate).toBe(86400)
  })

  it('sayfa dynamicParams dışa vermez: etkin değeri [lang] katmanı belirler (kaynak bekçisi nedeni anlatır)', () => {
    expect('dynamicParams' in sayfaModulu).toBe(false)
  })
})
