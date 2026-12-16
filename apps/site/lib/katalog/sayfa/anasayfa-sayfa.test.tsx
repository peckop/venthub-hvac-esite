import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AnaSayfa, { revalidate } from '@/app/[lang]/(vitrin)/page'

/**
 * URN-212 ana sayfa (D1 + D2): `[lang]/(vitrin)/page.tsx` gerçek sayfa olarak çağrılır; sahte olan yalnız `next/navigation`
 * (404 atış olur, yönlendirici izlenir) ve katalog yükleyicileri (DB). Rota tablosu, sözlük, DS parçaları ve çizim GERÇEKTİR.
 * Beklenen metin ve adresler bilerek düz yazıdır (bağımsız kaynak: sözlük ve tohum `adres.json`).
 */
const sahte = vi.hoisted(() => ({
  kategoriAgaciYukle: vi.fn(),
  kategoriYukle: vi.fn(),
  kategoriSerileriYukle: vi.fn(),
  aileYukle: vi.fn(),
  aileModelleriYukle: vi.fn(),
  ustAileYukle: vi.fn(),
  ustAileSerileriYukle: vi.fn(),
  modelAdresiyleYukle: vi.fn(),
  uygulamaAlanlariYukle: vi.fn(),
  markaListesiYukle: vi.fn(),
  modelGorselleriYukle: vi.fn(),
  push: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: sahte.push }),
}))

const ozellik = (lang: string) => ({ params: Promise.resolve({ lang }) })

function kategori(o: Record<string, unknown>) {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [],
    sira: 0, cocuklar: [], ...o,
  }
}

function aile(o: Record<string, unknown>) {
  return {
    id: 'a', marka_id: null, kategori_id: 'k', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null,
    sira: 0, ...o,
  }
}

/** Seri kimliği `a-<seri>`; ilk model verilen gerçek modeldir (tohumda adresi var), kalanlar sentetiktir (adresi yok). */
function modeller(seri: string, n: number, ilk?: Record<string, unknown>) {
  return Array.from({ length: n }, (_, i) => ({
    id: `${seri}-m${i + 1}`, aile_id: `a-${seri}`, sku: `${seri.toUpperCase()}-${i + 1}`, model_kodu: null, ad_tr: `${seri} model ${i + 1}`,
    ad_en: `${seri} model ${i + 1}`, kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: null, slug_en: null, teknik: {}, teklif_modu: true,
    ...(i === 0 ? ilk : {}),
  }))
}

const AGAC = [
  kategori({
    id: 'k-ticari', kod: 'ticari-fan', ad_tr: 'Ticari ve Endüstriyel Fanlar', ad_en: 'Commercial and Industrial Fans',
    slug_tr: 'ticari-ve-endustriyel-fanlar', slug_en: 'commercial-and-industrial-fans',
    cocuklar: [kategori({ id: 'k-kanal', ust_id: 'k-ticari', kademe: 2, kod: 'duct-fans' })],
  }),
  kategori({
    id: 'k-konut', kod: 'konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products',
    slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products',
    cocuklar: [kategori({ id: 'k-banyo', ust_id: 'k-konut', kademe: 2, kod: 'bathroom-toilet-fans' })],
  }),
  kategori({
    id: 'k-igk', kod: 'igk', ad_tr: 'Isı Geri Kazanım Cihazları', ad_en: 'Heat Recovery Units',
    slug_tr: 'isi-geri-kazanim-cihazlari', slug_en: 'heat-recovery-units',
    cocuklar: [kategori({ id: 'k-hrv', ust_id: 'k-igk', kademe: 2, kod: 'ducted-central-hrv' })],
  }),
]

const SERILER: Record<string, unknown[]> = {
  'k-kanal': [
    aile({
      id: 'a-avens', kod: 'avens-hiz-anahtarlari', marka_id: 'mk-avens', ad_tr: 'AVenS Hız Anahtarları', ad_en: 'AVenS Speed Switches',
      kisa_ad_tr: 'Hız Anahtarları', kisa_ad_en: 'Speed Switches', slug_tr: 'avens-hiz-anahtarlari', slug_en: 'avens-speed-switches',
    }),
  ],
  'k-banyo': [aile({ id: 'a-punto', kod: 'punto' })],
  'k-hrv': [aile({ id: 'a-phantom', kod: 'phantom' })],
}
const MODELLER: Record<string, unknown[]> = {
  'a-avens': modeller('avens', 12, { sku: 'AVE-01801', ad_tr: '5 A Hız Anahtarı', ad_en: 'AVenS 5 A Speed Controller', slug_tr: 'avens-5a-hiz-anahtari', slug_en: 'avens-5a-speed-controller' }),
  'a-punto': modeller('punto', 4),
  'a-phantom': modeller('phantom', 3),
}

function marka(o: Record<string, unknown>) {
  return {
    id: 'mk', kod: 'kod', slug: 'vortice', ad: 'Vortice', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null,
    yetkili_distributor: false, web_url: null, logo_yol: 'https://medya.venthub.com.tr/vortice.png', foto_yollari: [], sira: 1, ...o,
  }
}
const MARKALAR = [
  marka({ id: 'mk-vortice', slug: 'vortice', ad: 'Vortice' }),
  marka({ id: 'mk-seat', slug: 'seat', ad: 'SEAT', logo_yol: 'https://medya.venthub.com.tr/seat.png', sira: 2 }),
  marka({ id: 'mk-avens', slug: 'avens', ad: 'AVenS', logo_yol: null, sira: 3 }),
]

function varsayilanYukleyiciler() {
  sahte.kategoriAgaciYukle.mockResolvedValue(AGAC)
  sahte.kategoriSerileriYukle.mockImplementation(async (id: string) => SERILER[id] ?? [])
  sahte.aileModelleriYukle.mockImplementation(async (id: string) => MODELLER[id] ?? [])
  sahte.modelGorselleriYukle.mockImplementation(async (modelId: string) => [
    { id: `g-${modelId}`, model_id: modelId, yol: `https://medya.venthub.com.tr/${modelId}.webp`, foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null },
  ])
  sahte.markaListesiYukle.mockResolvedValue(MARKALAR)
}

beforeEach(() => {
  vi.resetAllMocks()
  varsayilanYukleyiciler()
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollWidth')
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  Reflect.deleteProperty(Element.prototype, 'scrollBy')
})

const bolumler = () => [...document.querySelectorAll('main#icerik > section')]
const kartlar = (bolum: Element) => [...bolum.querySelectorAll('[role="link"]')]
const baglanti = (ad: string) => [...document.querySelectorAll('a')].filter((a) => a.textContent === ad || a.getAttribute('aria-label') === ad)

describe('ana sayfa: gövde (Türkçe)', () => {
  it('tek main ve tek h1; bölüm sırası: adımlar, markalar, üç ürün şeridi (prototip order kuralları)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    expect(document.querySelectorAll('main#icerik')).toHaveLength(1)
    const h1ler = screen.getAllByRole('heading', { level: 1 })
    expect(h1ler).toHaveLength(1)
    expect(h1ler[0]?.textContent).toBe('Havalandırmada doğru model, tek seferde teklif.')
    expect(bolumler().map((b) => b.getAttribute('data-as'))).toEqual(['adim', 'marka', 'grup1', 'grup', 'grup'])
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Nasıl teklif alınır',
      'Markalar',
      'Ticari ve Endüstriyel Fanlar',
      'Konut Havalandırma Ürünleri',
      'Isı Geri Kazanım Cihazları',
    ])
    expect(bolumler().map((b) => b.querySelector('[data-serit]')?.id).filter(Boolean)).toEqual(['as-g-ticari-fan', 'as-g-konut', 'as-g-igk'])
  })

  it('"Nasıl teklif alınır": üç adım, teklif kipi metinleri', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const adim = bolumler()[0]
    expect(adim?.textContent).toContain('Model kartındaki “Teklif listesine ekle” ile ihtiyacınız olan ürünleri toplayın.')
    expect(adim?.textContent).toContain('Listede adet ve not girin, proje bilgisini ekleyip tek seferde gönderin.')
    expect(adim?.textContent).toContain('Sitede fiyat gösterilmez; teklif gönderdiğiniz listeye ve projeye göre hazırlanır.')
    expect(adim?.textContent).toContain('1')
    expect(adim?.textContent).toContain('3')
  })

  it('markalar: yalnız logosu olanlar, marka sayfası adresi rota tablosundan, "Tüm markalar →"', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const marka = bolumler()[1]
    expect([...(marka?.querySelectorAll('img') ?? [])].map((i) => i.getAttribute('alt'))).toEqual(['Vortice', 'SEAT'])
    expect([...(marka?.querySelectorAll('ul a') ?? [])].map((a) => a.getAttribute('href'))).toEqual(['/tr/markalar/vortice', '/tr/markalar/seat'])
    const tumu = baglanti('Tüm markalar →')
    expect(tumu).toHaveLength(1)
    expect(tumu[0]?.getAttribute('href')).toBe('/tr/markalar')
    expect(tumu[0]?.getAttribute('aria-label')).toBe('Tüm markalar: Markalar')
  })

  it('şeritler: en çok 10 kart; "Tümü →" kategori sayfasına; devam bağlantısı yalnız son şeritte', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const [, , ticari, konut, igk] = bolumler()
    expect(ticari && kartlar(ticari)).toHaveLength(10)
    expect(konut && kartlar(konut)).toHaveLength(4)
    expect(igk && kartlar(igk)).toHaveLength(3)
    const tumu = baglanti('Tümü →')
    expect(tumu.map((a) => a.getAttribute('href'))).toEqual([
      '/tr/urunler/ticari-ve-endustriyel-fanlar',
      '/tr/urunler/konut-havalandirma-urunleri',
      '/tr/urunler/isi-geri-kazanim-cihazlari',
    ])
    expect(tumu.map((a) => a.getAttribute('aria-label'))).toEqual([
      'Tümü: Ticari ve Endüstriyel Fanlar',
      'Tümü: Konut Havalandırma Ürünleri',
      'Tümü: Isı Geri Kazanım Cihazları',
    ])
    const devam = baglanti('Tüm ürün ağacı →')
    expect(devam).toHaveLength(1)
    expect(devam[0]?.getAttribute('href')).toBe('/tr/urunler')
    expect(igk?.contains(devam[0] ?? null)).toBe(true)
  })

  it('fiyat görünmez; "#" bağlantı yalnız DS kartının seri satırındadır (ProductCard href almaz, onSeri ile gezdirir)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    expect(document.body.textContent).not.toMatch(/₺|KDV/)
    const yer = [...document.querySelectorAll('a[href="#"]')]
    expect(yer.length).toBeGreaterThan(0)
    // Sayfanın kendi bağlantıları (Tümü, marka, devam) gerçek adres taşır; "#" yalnız kartın içinde olabilir.
    expect(yer.every((a) => a.closest('[role="link"]') !== null)).toBe(true)
    expect(baglanti('Tümü →').every((a) => a.getAttribute('href') !== '#')).toBe(true)
  })

  it('kart tıklaması model sayfasına, seri adı seri sayfasına gider; adresi çözülmeyen kart bağlantısızdır', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const kanal = document.getElementById('as-g-ticari-fan')
    const gercek = [...(kanal?.querySelectorAll('[role="link"]') ?? [])].find((k) => k.textContent?.includes('5 A Hız Anahtarı'))
    expect(gercek).toBeDefined()
    fireEvent.click(gercek as Element)
    expect(sahte.push).toHaveBeenLastCalledWith('/tr/urunler/avens-5a-hiz-anahtari-p-ave-01801')
    const seri = [...(gercek?.querySelectorAll('a') ?? [])].find((a) => a.textContent === 'Hız Anahtarları')
    expect(seri).toBeDefined()
    fireEvent.click(seri as Element)
    expect(sahte.push).toHaveBeenLastCalledWith('/tr/urunler/avens-hiz-anahtarlari')
    sahte.push.mockClear()
    const sentetik = [...(kanal?.querySelectorAll('[role="link"]') ?? [])].find((k) => k.textContent?.includes('avens model 2'))
    expect(sentetik).toBeDefined()
    fireEvent.click(sentetik as Element)
    expect(sahte.push).not.toHaveBeenCalled()
  })
})

describe('ana sayfa: İngilizce', () => {
  it('başlıklar, bağlantılar ve model adresi İngilizce bölümle (/en/products, /en/brands)', async () => {
    render(await AnaSayfa(ozellik('en')))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('The right ventilation model, one quote.')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'How to get a quote',
      'Brands',
      'Commercial and Industrial Fans',
      'Residential Ventilation Products',
      'Heat Recovery Units',
    ])
    expect(baglanti('All brands →')[0]?.getAttribute('href')).toBe('/en/brands')
    expect(baglanti('Full product tree →')[0]?.getAttribute('href')).toBe('/en/products')
    expect(baglanti('All →').map((a) => a.getAttribute('href'))).toEqual([
      '/en/products/commercial-and-industrial-fans',
      '/en/products/residential-ventilation-products',
      '/en/products/heat-recovery-units',
    ])
    expect([...document.querySelectorAll('[data-izgara="marka"] a')].map((a) => a.getAttribute('href'))).toEqual(['/en/brands/vortice', '/en/brands/seat'])
    const gercek = [...document.querySelectorAll('[role="link"]')].find((k) => k.textContent?.includes('AVenS 5 A Speed Controller'))
    fireEvent.click(gercek as Element)
    expect(sahte.push).toHaveBeenLastCalledWith('/en/products/avens-5a-speed-controller-p-ave-01801')
  })

  it('kategori adı İngilizcede boşsa o şerit çizilmez', async () => {
    sahte.kategoriAgaciYukle.mockResolvedValue(AGAC.map((d) => (d.kod === 'konut' ? { ...d, ad_en: '' } : d)))
    render(await AnaSayfa(ozellik('en')))
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).not.toContain('Residential Ventilation Products')
  })
})

describe('ana sayfa: kaydırma okları', () => {
  function tasmaVar(istemciGenisligi = 1000) {
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => 3000 })
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => istemciGenisligi })
    vi.stubGlobal('ResizeObserver', class { constructor(private readonly geriCagri: () => void) {} observe() { this.geriCagri() } unobserve() {} disconnect() {} })
  }
  const telefon = (mi: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: mi, media: q, addEventListener: () => {}, removeEventListener: () => {} }))

  it('taşma yokken oklar çizilmez', async () => {
    render(await AnaSayfa(ozellik('tr')))
    expect(screen.queryAllByRole('button', { name: 'Önceki' })).toHaveLength(0)
    expect(screen.queryAllByRole('button', { name: 'Sonraki' })).toHaveLength(0)
  })

  it('masaüstünde taşma varken her şeritte oklar; kaydırma görünür genişliğin %80\'i', async () => {
    tasmaVar(1000)
    const kaydir = vi.fn()
    Element.prototype.scrollBy = kaydir
    render(await AnaSayfa(ozellik('tr')))
    const sonraki = screen.getAllByRole('button', { name: 'Sonraki' })
    expect(sonraki).toHaveLength(3)
    expect(screen.getAllByRole('button', { name: 'Önceki' })).toHaveLength(3)
    await act(async () => { fireEvent.click(sonraki[0] as Element) })
    expect(kaydir).toHaveBeenLastCalledWith({ left: 800, behavior: 'smooth' })
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Önceki' })[0] as Element) })
    expect(kaydir).toHaveBeenLastCalledWith({ left: -800, behavior: 'smooth' })
  })

  it('kaydırma en az 200 px', async () => {
    tasmaVar(100)
    const kaydir = vi.fn()
    Element.prototype.scrollBy = kaydir
    render(await AnaSayfa(ozellik('tr')))
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Sonraki' })[0] as Element) })
    expect(kaydir).toHaveBeenLastCalledWith({ left: 200, behavior: 'smooth' })
  })

  it('telefonda taşma olsa da oklar çizilmez', async () => {
    tasmaVar(1000)
    telefon(true)
    render(await AnaSayfa(ozellik('tr')))
    expect(screen.queryAllByRole('button', { name: 'Sonraki' })).toHaveLength(0)
  })
})

describe('ana sayfa: boş ve eksik veri', () => {
  it('katalog boşken yalnız "Nasıl teklif alınır" çizilir; boş bölüm yok', async () => {
    sahte.kategoriAgaciYukle.mockResolvedValue([])
    sahte.markaListesiYukle.mockResolvedValue([])
    render(await AnaSayfa(ozellik('tr')))
    expect(bolumler().map((b) => b.getAttribute('data-as'))).toEqual(['adim'])
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('hiçbir markanın logosu yoksa Markalar bölümü çizilmez; şeritler yine çizilir', async () => {
    sahte.markaListesiYukle.mockResolvedValue(MARKALAR.map((m) => ({ ...m, logo_yol: null })))
    render(await AnaSayfa(ozellik('tr')))
    expect(bolumler().map((b) => b.getAttribute('data-as'))).toEqual(['adim', 'grup1', 'grup', 'grup'])
  })

  it('3 karttan az çıkan şerit çizilmez, yerine başka şerit gelmez', async () => {
    sahte.aileModelleriYukle.mockImplementation(async (id: string) => (id === 'a-phantom' ? modeller('phantom', 2) : (MODELLER[id] ?? [])))
    render(await AnaSayfa(ozellik('tr')))
    expect(bolumler().map((b) => b.getAttribute('data-as'))).toEqual(['adim', 'marka', 'grup1', 'grup'])
    // Devam bağlantısı kalan son şeritte durur (konut), kayıp şeritle birlikte düşmez.
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(1)
    expect(bolumler()[3]?.contains(baglanti('Tüm ürün ağacı →')[0] ?? null)).toBe(true)
  })

  it('yükleyici hatası yutulmaz', async () => {
    sahte.kategoriAgaciYukle.mockRejectedValue(new Error('koptu'))
    await expect(AnaSayfa(ozellik('tr'))).rejects.toThrow('koptu')
  })

  it('bilinmeyen dil 404; DB\'ye gidilmez', async () => {
    await expect(AnaSayfa(ozellik('de'))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(sahte.kategoriAgaciYukle).not.toHaveBeenCalled()
    expect(sahte.markaListesiYukle).not.toHaveBeenCalled()
  })
})

describe('ana sayfa: derleme aşaması', () => {
  it('derlemede ortam yoksa katalog okunmaz; yalnız "Nasıl teklif alınır" ile üretilir', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '')
    render(await AnaSayfa(ozellik('tr')))
    expect(bolumler().map((b) => b.getAttribute('data-as'))).toEqual(['adim'])
    expect(sahte.markaListesiYukle).not.toHaveBeenCalled()
    expect(sahte.kategoriSerileriYukle).not.toHaveBeenCalled()
  })

  it('derlemede katalog okunabiliyorsa sayfa tam üretilir', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://ornek.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-anahtar-ornek')
    render(await AnaSayfa(ozellik('tr')))
    expect(bolumler().map((b) => b.getAttribute('data-as'))).toEqual(['adim', 'marka', 'grup1', 'grup', 'grup'])
  })

  it('derlemede sondaj düşerse (sahte adres) katalogsuz üretilir; çalışma zamanında kapı yoktur, hata yükselir', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://ornek.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-anahtar-ornek')
    sahte.kategoriAgaciYukle.mockRejectedValue(new Error('fetch failed'))
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    render(await AnaSayfa(ozellik('tr')))
    expect(bolumler().map((b) => b.getAttribute('data-as'))).toEqual(['adim'])
    cleanup()
    vi.stubEnv('NEXT_PHASE', 'phase-production-server')
    await expect(AnaSayfa(ozellik('tr'))).rejects.toThrow('fetch failed')
  })
})

describe('ana sayfa: ISR', () => {
  it('revalidate yedeği 86400 sn', () => {
    expect(revalidate).toBe(86400)
  })
})
