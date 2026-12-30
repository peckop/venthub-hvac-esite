import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import AnaSayfa, { revalidate } from '@/app/[lang]/(vitrin)/page'
import { bantAyariDilden } from '@/components/kabuk/dilden-metin'
import { SiteShell } from '@/components/kabuk/site-shell'

/**
 * URN-212 ana sayfa (D1 + D2): `[lang]/(vitrin)/page.tsx` gerçek sayfa olarak çağrılır; sahte olan yalnız `next/navigation`
 * (404 atış olur, yönlendirici izlenir) ve katalog yükleyicileri (DB). Rota tablosu, sözlük, DS parçaları ve çizim GERÇEKTİR.
 * Beklenen metin ve adresler bilerek düz yazıdır (bağımsız kaynak: sözlük ve tohum `adres.json`).
 * Telefon kipi sayfadan değil KABUKTAN gelir (`OlcuKoku`): telefon testi sayfayı gerçek kabuğun içinde çizer.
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
  kategoriModelSayilariYukle: vi.fn(),
  mahalListesiYukle: vi.fn(),
  mahalParcalariYukle: vi.fn(),
  uygulamaBolumleriYukle: vi.fn(),
  bolumKalemleriYukle: vi.fn(),
  aileUygulamaEtiketleriYukle: vi.fn(),
  yayindakiSerilerYukle: vi.fn(),
  rehberListesiYukle: vi.fn(),
  rehberAileBaglariYukle: vi.fn(),
  markaListesiYukle: vi.fn(),
  modelGorselleriYukle: vi.fn(),
  fotografliModellerYukle: vi.fn(),
  seriGorselYollariYukle: vi.fn(),
  push: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: sahte.push }),
  // Kabuk usePathname kullanıyor (Tasarım #3062, TSR-134); sahte olmadan kabuklu telefon testi düşer.
  usePathname: () => '/tr',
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
  // Kimlik bandı sayıları ve mahal tabloları: bu dosyanın fikstürü mahalsizdir (mahal seçimi: anasayfa-mahal-sayfa.test.tsx).
  sahte.kategoriModelSayilariYukle.mockResolvedValue([])
  sahte.mahalListesiYukle.mockResolvedValue([])
  sahte.mahalParcalariYukle.mockResolvedValue([])
  sahte.uygulamaBolumleriYukle.mockResolvedValue([])
  sahte.bolumKalemleriYukle.mockResolvedValue([])
  sahte.uygulamaAlanlariYukle.mockResolvedValue([])
  sahte.aileUygulamaEtiketleriYukle.mockResolvedValue([])
  sahte.yayindakiSerilerYukle.mockResolvedValue([])
  sahte.seriGorselYollariYukle.mockResolvedValue([])
  // Bilgi Merkezi (D4) bu fikstürde boş: bölüm sırası testleri rehbersizdir; rehberli durum dosyanın sonunda.
  sahte.rehberListesiYukle.mockResolvedValue([])
  sahte.rehberAileBaglariYukle.mockResolvedValue([])
  // Galeri sahtesi her modele model fotoğrafı verir; toplu liste de aynı gerçeği söyler (tüm modeller fotoğraflı).
  sahte.fotografliModellerYukle.mockResolvedValue(Object.values(MODELLER).flat().map((m) => (m as { id: string }).id))
}

beforeEach(() => {
  vi.resetAllMocks()
  varsayilanYukleyiciler()
  // Açılış ekranı oturumda bir kez oynar: önceki testin kapanışı bu testi etkilemesin.
  window.sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollWidth')
  Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
  Reflect.deleteProperty(Element.prototype, 'scrollBy')
})

/** Bölümler iç kabın (`main > div`) çocuklarıdır: yan dolgu `main`'de, `--icerik-max` sınırı iç kapta (hiza, aşağıdaki test). */
const bolumler = () => [...document.querySelectorAll('main#icerik > div > section')]
/** Şeritteki her kart (adresi olsun olmasın): şerit öğesinin işaretli sarmalayıcısı. */
const kartlar = (bolum: Element) => [...bolum.querySelectorAll('[data-serit] > [data-kart]')]
// URN-422: ad sonu ve ölçü bölünmez boşlukla bağlanır (U+00A0); görünen metin boşluk türü dışında aynı, testler düz boşlukla karşılaştırır.
const duz = (s: string | null | undefined) => (s ?? '').replace(/\u00a0/g, ' ')
const kartBul = (ad: string) => [...document.querySelectorAll('[data-serit] > [data-kart]')].find((k) => duz(k.textContent).includes(ad))
/** jsdom gezinmeyi uygulamaz; tıklamanın tarayıcıya bırakılıp bırakılmadığı (engellenmedi) burada okunur, sonra engellenir. */
function tikla(oge: Element): boolean {
  let engellendi = false
  const yakala = (e: Event) => {
    engellendi = e.defaultPrevented
    e.preventDefault()
  }
  window.addEventListener('click', yakala)
  fireEvent.click(oge)
  window.removeEventListener('click', yakala)
  return engellendi
}
const baglanti = (ad: string) => [...document.querySelectorAll('a')].filter((a) => duz(a.textContent) === ad || a.getAttribute('aria-label') === ad)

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

  it('Genel kapağın ürün fotoğrafı vardır (prototipte sahnenin ilk görseli; yoksa kapağın sağı boş kalıyordu)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    expect(document.querySelector('[data-as="kim"] img')?.getAttribute('src')).toMatch(/kapak-genel/)
  })

  it('şerit başlığı sütun kabına sarılmaz: flex-basis yüksekliğe dönüşüp başlık üstünde boşluk açardı (canlıda 1366 px)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const basliklar = [...document.querySelectorAll('[data-serit]')].map((s) => s.closest('section')?.querySelector('h2'))
    expect(basliklar).toHaveLength(3)
    for (const h of basliklar) expect(h?.closest('.flex-col')).toBe(h?.closest('section'))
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

  it('fiyat görünmez; seri satırı gerçek adrestir ve sayfada hiçbir "#" yer tutucu bağlantı yoktur', async () => {
    render(await AnaSayfa(ozellik('tr')))
    expect(document.body.textContent).not.toMatch(/₺|KDV/)
    // Seri sayfası adresi olan tek seri bu fikstürde AVenS'tir: kartlarında "Hız Anahtarları" (kısa ad; başlık "AVenS …" markayı taşıdığı için satırda marka yok) seri satırı bulunur.
    const seriSatirlari = [...document.querySelectorAll('[data-serit] > [data-kart] a')].filter((a) => a.textContent === 'Hız Anahtarları')
    expect(seriSatirlari.length).toBeGreaterThan(0)
    expect(seriSatirlari.every((a) => a.getAttribute('href') === '/tr/urunler/avens-hiz-anahtarlari')).toBe(true)
    expect(document.querySelectorAll('a[href="#"]')).toHaveLength(0)
  })

  it('kart GERÇEK bağlantıdır: ad model sayfası adresine gider, gezinmeyi tarayıcı yapar (router.push ve onAc yok)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const gercek = kartBul('AVenS 5 A Hız Anahtarı')
    expect(gercek).toBeDefined()
    const ad = [...(gercek?.querySelectorAll('a[href]') ?? [])].find((a) => duz(a.textContent) === 'AVenS 5 A Hız Anahtarı')
    expect(ad?.getAttribute('href')).toBe('/tr/urunler/avens-5a-hiz-anahtari-p-ave-01801')
    // Kart örtüsü (ad bağlantısının içinde) kartın tamamını kaplar; kartın kendisi role="link" taşımaz.
    expect(ad?.querySelector('[data-kart-ortu]')).not.toBeNull()
    expect(gercek?.querySelector('[role="link"]')).toBeNull()
    // Düz tık engellenmez (onAc yok): tarayıcı adrese gider; yönlendirici çağrılmaz.
    expect(tikla(ad as Element)).toBe(false)
    expect(sahte.push).not.toHaveBeenCalled()
  })

  it('seri adı gerçek adresle seri sayfasına gider (tarayıcı gezdirir); adresi çözülmeyen kartta model bağlantısı yoktur', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const gercek = kartBul('AVenS 5 A Hız Anahtarı')
    const seri = [...(gercek?.querySelectorAll('a') ?? [])].find((a) => a.textContent === 'Hız Anahtarları')
    expect(seri?.getAttribute('href')).toBe('/tr/urunler/avens-hiz-anahtarlari')
    expect(tikla(seri as Element)).toBe(false)
    expect(sahte.push).not.toHaveBeenCalled()
    const sentetik = kartBul('avens model 2')
    expect(sentetik).toBeDefined()
    // Adı bağlantı değil düz metin; kart odaklanmaz, role="link" yok; seri satırı dışında hiçbir bağlantı yok (adres kuralından bağımsız).
    expect([...(sentetik?.querySelectorAll('a') ?? [])].filter((a) => a.textContent !== 'Hız Anahtarları')).toHaveLength(0)
    expect(sentetik?.querySelector('[role="link"], [tabindex="0"]')).toBeNull()
    expect(sentetik?.querySelector('[data-kart-ortu]')).toBeNull()
    fireEvent.click(sentetik?.firstElementChild as Element)
    expect(sahte.push).not.toHaveBeenCalled()
  })

  it('bağlam yokken kartta "Teklif listesine ekle" ve "Karşılaştır" düğmesi çizilmez (liste ve karşılaştırma bağlamı yok: ölü düğme yayına çıkmaz)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const kartSayisi = document.querySelectorAll('[data-serit] > [data-kart]').length
    expect(kartSayisi).toBe(17)
    expect(document.querySelectorAll('[data-serit] > [data-kart] button')).toHaveLength(0)
    expect(screen.queryAllByRole('button', { name: /Teklif listesine ekle|Karşılaştır/ })).toHaveLength(0)
    cleanup()
    render(await AnaSayfa(ozellik('en')))
    expect(document.querySelectorAll('[data-serit] > [data-kart] button')).toHaveLength(0)
    expect(screen.queryAllByRole('button', { name: /Add to quote list|Compare/i })).toHaveLength(0)
  })
})

/**
 * Hiza ve ölçüler (URN-212 üçüncü tur): `main`'in yan dolgusu, iç kabın `--icerik-max` sınırı ve alt boşluk; prototip ölçüleri
 * (`AnaSayfa.dc.html`: satır 14 `padding-bottom: --bosluk-64`, satır 13 telefonda şerit aralığı 10 px ve `::-webkit-scrollbar`
 * gizleme). Sınıf adları token'dır (`tailwind.config.ts`: `bosluk-N`, `page`, `icerik`); keyfi değer yok.
 */
describe('ana sayfa: hiza ve prototip ölçüleri', () => {
  const sinifVar = (oge: Element | null | undefined, ...siniflar: string[]) => siniflar.filter((s) => oge?.classList.contains(s) !== true)

  it('hiza (kabuk başlığıyla aynı, Ürünler sayfasıyla aynı yapı): yan dolgu main\'de, max-w-icerik ve ortalama iç kapta', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const ana = document.querySelector('main#icerik')
    expect(sinifVar(ana, 'w-full', 'px-bosluk-16', 'md:px-page')).toEqual([])
    for (const sinif of ['max-w-icerik', 'mx-auto']) expect(ana?.classList.contains(sinif), `main ${sinif} taşımaz`).toBe(false)
    expect([...(ana?.classList ?? [])].some((s) => s.includes('page-mobile')), 'main eski 18 px dolgusunu (page-mobile) taşımaz').toBe(false)
    const ic = ana?.querySelector(':scope > div')
    expect(sinifVar(ic, 'max-w-icerik', 'mx-auto', 'w-full', 'flex', 'flex-col')).toEqual([])
    expect([...(ic?.classList ?? [])].some((s) => s.startsWith('px-') || s.startsWith('md:px-')), 'iç kap yan dolgu taşımaz').toBe(false)
    // Bütün içerik iç kaptadır: main'in doğrudan çocuğu yalnız iç kap (kapak, h1 ve bölümler onun içinde).
    expect([...(ana?.children ?? [])].map((c) => c.tagName)).toEqual(['DIV'])
    expect(ic?.querySelectorAll('h1')).toHaveLength(1)
    expect(ic?.querySelector(':scope > [data-as="kim"] h1')).not.toBeNull()
  })

  it('bölümler arası boşluk prototipin --sayfa-ara ölçüsüdür (iç kapta), sayfa üstü --kapak-ust (main\'de)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const ana = document.querySelector<HTMLElement>('main#icerik')
    const ic = ana?.querySelector<HTMLElement>(':scope > div')
    expect(ic?.style.gap).toBe('var(--sayfa-ara)')
    expect(ana?.style.paddingTop).toBe('var(--kapak-ust)')
  })

  it('sayfa alt boşluğu prototipteki 64 px (--bosluk-64): pb-bosluk-64', async () => {
    render(await AnaSayfa(ozellik('tr')))
    expect(sinifVar(document.querySelector('main#icerik'), 'pb-bosluk-64')).toEqual([])
    expect(document.querySelector('main#icerik')?.classList.contains('pb-block')).toBe(false)
  })

  it('şerit: telefonda aralık 10 px, masaüstünde 16 px (prototip); kaydırma çubuğu gizli (scrollbar-width + webkit)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const seritler = [...document.querySelectorAll<HTMLElement>('[data-serit]')]
    expect(seritler).toHaveLength(3)
    for (const serit of seritler) {
      expect(sinifVar(serit, 'gap-bosluk-10', 'md:gap-bosluk-16', '[&::-webkit-scrollbar]:hidden')).toEqual([])
      expect(serit.classList.contains('gap-bosluk-12'), 'eski 12 px aralık kalmaz').toBe(false)
      expect(serit.style.scrollbarWidth).toBe('none')
    }
  })

  it('marka şeridi telefonda main dolgusuyla aynı 16 px taşırır (page-mobile 18 px değil)', async () => {
    render(await AnaSayfa(ozellik('tr')))
    const marka = document.querySelector('[data-izgara="marka"]')
    expect(sinifVar(marka, 'max-md:-mx-bosluk-16', 'max-md:px-bosluk-16', 'max-md:scroll-px-bosluk-16')).toEqual([])
    expect([...(marka?.classList ?? [])].some((s) => s.includes('page-mobile'))).toBe(false)
  })
})

describe('ana sayfa: açılış ekranı (prototip AnaSayfa.dc.html 58-96)', () => {
  const grup = (anahtar: string) => document.querySelector(`[data-anahtar="${anahtar}"]`)?.textContent

  it('tam bir kez çizilir; ürün grubu adları prototipteki gibi SVG yazısı (AN-17) ve "Geç" sözlükten (Türkçe)', async () => {
    vi.useFakeTimers()
    render(await AnaSayfa(ozellik('tr')))
    expect(document.querySelectorAll('[data-vh-acilis]')).toHaveLength(1)
    expect(document.querySelectorAll('.vh-acilis-kutu')).toHaveLength(1)
    expect(grup('grup.fan')).toBe('Fan')
    expect(grup('grup.perde')).toBe('Hava Perdesi')
    expect(grup('grup.kontrol')).toBe('Kontrol Cihazları ve Sürücüler')
    expect(screen.queryByRole('button', { name: 'Geç' })).toBeNull()
    await act(async () => { vi.advanceTimersByTime(500) })
    expect(screen.getAllByRole('button', { name: 'Geç' })).toHaveLength(1)
  })

  it('İngilizce: grup adları ve "Skip" İngilizce sözlükten', async () => {
    vi.useFakeTimers()
    render(await AnaSayfa(ozellik('en')))
    expect(document.querySelectorAll('[data-vh-acilis]')).toHaveLength(1)
    expect(grup('grup.fan')).toBe('Fans')
    expect(grup('grup.kontrol')).toBe('Controls and Drives')
    await act(async () => { vi.advanceTimersByTime(500) })
    expect(screen.getAllByRole('button', { name: 'Skip' })).toHaveLength(1)
  })

  it('oturumda bir kez: görüldüyse hiç çizilmez; sayfa içeriği yine de çizilir', async () => {
    window.sessionStorage.setItem('vh-acilis-oturum', '1')
    render(await AnaSayfa(ozellik('tr')))
    expect(document.querySelectorAll('[data-vh-acilis]')).toHaveLength(0)
    expect(document.querySelectorAll('main#icerik')).toHaveLength(1)
  })

  it('sunucu çıktısında katman yoktur: içerik (h1, şeritler) ilk HTML\'de, açılış yalnız istemcide gelir', async () => {
    const html = renderToString(await AnaSayfa(ozellik('tr')))
    expect(html).toContain('<h1')
    expect(html).toContain('as-g-ticari-fan')
    expect(html).not.toContain('data-vh-acilis')
  })
})

describe('ana sayfa: ham anahtar (URN-266)', () => {
  it('⟦ yok: görünür metin, aria-label, title ve alt dahil; bölüm okları ve karo bağlantıları tıklanınca da (iki dil)', async () => {
    for (const dil of ['tr', 'en'] as const) {
      render(await AnaSayfa(ozellik(dil)))
      await act(async () => {
        for (const d of screen.queryAllByRole('button')) d.click()
      })
      const html = document.body.innerHTML
      const i = html.indexOf('⟦')
      expect(i === -1 ? '' : html.slice(Math.max(0, i - 80), i + 60), dil).toBe('')
      cleanup()
    }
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
    const ad = [...(kartBul('AVenS 5 A Speed Controller')?.querySelectorAll('a[href]') ?? [])].find((a) => duz(a.textContent) === 'AVenS 5 A Speed Controller')
    expect(ad?.getAttribute('href')).toBe('/en/products/avens-5a-speed-controller-p-ave-01801')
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

  it('telefon kipi KABUKTAN gelir: telefonda kabuk data-olcu="mobil" koyar ve oklar çizilmez; masaüstünde okların hepsi vardır', async () => {
    tasmaVar(1000)
    telefon(true)
    const sayfa = await AnaSayfa(ozellik('tr'))
    const { container, unmount } = render(<SiteShell bant={bantAyariDilden('tr')}>{sayfa}</SiteShell>)
    expect(container.querySelector('[data-kabuk="vitrin"]')?.getAttribute('data-olcu')).toBe('mobil')
    expect(screen.queryAllByRole('button', { name: 'Sonraki' })).toHaveLength(0)
    unmount()
    telefon(false)
    render(<SiteShell bant={bantAyariDilden('tr')}>{sayfa}</SiteShell>)
    expect(document.querySelector('[data-kabuk="vitrin"]')?.hasAttribute('data-olcu')).toBe(false)
    expect(screen.getAllByRole('button', { name: 'Sonraki' })).toHaveLength(3)
  })

  it('kabuk dışında (sağlayıcı yok) sayfa masaüstü sayılır: telefon bilgisini sayfa kendisi üretmez', async () => {
    tasmaVar(1000)
    telefon(true)
    render(await AnaSayfa(ozellik('tr')))
    expect(document.querySelector('[data-olcu]')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Sonraki' })).toHaveLength(3)
  })
})

// Next svg içe aktarımı yayın dosyasının adresini verir; vitest küçük svg'yi `data:` adresine çevirir ve DS `guvenliAdres` onu
// (bilerek) eler. Sahte, Next'in verdiği biçimdir.
vi.mock('@/app/[lang]/(vitrin)/_gorsel/venthub-ui-teklif-listesi-22.svg', () => ({ default: { src: '/_next/static/media/venthub-ui-teklif-listesi-22.svg' } }))
vi.mock('@/app/[lang]/(vitrin)/_gorsel/venthub-ui-arama-22.svg', () => ({ default: { src: '/_next/static/media/venthub-ui-arama-22.svg' } }))
vi.mock('@/app/[lang]/(vitrin)/_gorsel/venthub-ui-indir-pdf-22.svg', () => ({ default: { src: '/_next/static/media/venthub-ui-indir-pdf-22.svg' } }))
vi.mock('@/app/[lang]/(vitrin)/_gorsel/venthub-ui-hesapla-22.svg', () => ({ default: { src: '/_next/static/media/venthub-ui-hesapla-22.svg' } }))

/** URN-245: telefonda kapağın altındaki 4 kare karo (prototip `kisaYollar`, yalnız telefon) ve marka karosunun prototip boyu. */
describe('ana sayfa: telefonda kapak karoları ve marka karosu', () => {
  const telefon = (mi: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: mi, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
  const kabukta = async (dil: 'tr' | 'en', mobil: boolean) => {
    telefon(mobil)
    const sayfa = await AnaSayfa(ozellik(dil))
    render(<SiteShell bant={bantAyariDilden(dil)}>{sayfa}</SiteShell>)
  }
  const karolar = () => [...document.querySelectorAll('[data-as="kim"] section > nav:last-child a')]

  it('telefonda dört karo: kısa ad, erişilebilir ad, rota tablosundan adres ve simge', async () => {
    await kabukta('tr', true)
    expect(karolar().map((a) => [a.textContent, a.getAttribute('aria-label'), a.getAttribute('href')])).toEqual([
      ['Teklif', 'Teklif listem', '/tr/teklif-iste'],
      // DS karosu, kısa ad tam adda geçmiyorsa ikisini birleştirir (erişilebilir ad görünen adı içerir).
      ['Model ara', 'Model ara, Model koduyla ara', '/tr/arama'],
      ['Belgeler', 'Katalog ve belgeler', '/tr/belgeler'],
      // HS3-22: karoda uzun ad görünür, hedef Oda için fan aracıdır (menü ve alt sekme girişe gider).
      ['Hesapla', 'Hava debisi hesapla', '/tr/hesapla/oda-icin-fan'],
    ])
    expect(karolar().map((a) => /venthub-ui-(teklif-listesi|arama|indir-pdf|hesapla)-22/.exec(a.querySelector('img')?.getAttribute('src') ?? '')?.[1])).toEqual([
      'teklif-listesi',
      'arama',
      'indir-pdf',
      'hesapla',
    ])
  })

  it('İngilizce: kısa adlar ve adresler İngilizce', async () => {
    await kabukta('en', true)
    expect(karolar().map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Quote', '/en/request-quote'],
      ['Find model', '/en/search'],
      ['Documents', '/en/documents'],
      ['Calculate', '/en/calculate/room-fan'],
    ])
  })

  it('masaüstünde karo yoktur', async () => {
    await kabukta('tr', false)
    expect(karolar()).toHaveLength(0)
    expect(baglanti('Model koduyla ara')).toHaveLength(0)
  })

  // AN-36/77: prototipte "Teklif listem" teklif panelini açar, "Model koduyla ara" üst arama kutusuna odaklanır (sayfa açmaz); Belgeler ve Hesapla sayfa bağlantısıdır.
  it('Model ara karosu sayfa açmadan üst arama kutusuna odaklanır; Teklif karosu teklif panelini açar; Belgeler tıklaması karoya dokunmaz', async () => {
    await kabukta('tr', true)
    const [teklif, ara, belgeler] = karolar() as HTMLAnchorElement[]
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    const aramaTik = fireEvent.click(ara as HTMLAnchorElement)
    expect(aramaTik).toBe(false) // preventDefault: tarayıcı sayfaya gitmez
    expect(document.activeElement?.closest('[data-kabuk-arama]')).not.toBeNull()
    expect(document.activeElement?.tagName).toBe('INPUT')
    expect(fireEvent.click(teklif as HTMLAnchorElement)).toBe(false)
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    expect(fireEvent.click(belgeler as HTMLAnchorElement)).toBe(true) // sayfa bağlantısı kalır
  })

  it('marka karosu prototip boyundadır: masaüstünde 96 px, telefonda 72 px (sayfa boyu DS karosunun boyunu ezmez)', async () => {
    const boy = () => (document.querySelector('[data-izgara="marka"] a') as HTMLElement).style.height
    await kabukta('tr', false)
    expect(boy()).toBe('96px')
    cleanup()
    await kabukta('tr', true)
    expect(boy()).toBe('var(--bosluk-72, 72px)')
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
    // OPS kararı (URN-262 AN-46): son aday (igk) kartsızsa "Tüm ürün ağacı →" HİÇ çizilmez; "son çizilene koyma" kalktı (prototip `gi === grSec.length - 1`).
    expect(baglanti('Tüm ürün ağacı →')).toHaveLength(0)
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

describe('ana sayfa: Bilgi Merkezi (D4)', () => {
  const YAZI = {
    id: 'yz-1', kod: 'sessiz-fan-secimi', slug_tr: 'sessiz-fan-nasil-secilir', slug_en: null, baslik_tr: 'Sessiz kanal fanı nasıl seçilir?',
    baslik_en: null, kart_ozeti_tr: 'Ses değerini okuyun.', kart_ozeti_en: null, raf: 'konfor',
  }

  it('rehber varsa son bölüm olarak çizilir: başlık, konu etiketi, kart özeti', async () => {
    sahte.rehberListesiYukle.mockResolvedValue([YAZI])
    render(await AnaSayfa(ozellik('tr')))
    const sira = bolumler().map((b) => b.getAttribute('data-as'))
    expect(sira.at(-1)).toBe('rehber')
    const bolum = document.querySelector('section[data-as="rehber"]')
    expect(bolum?.querySelector('h2')?.textContent).toBe('Bilgi Merkezi')
    expect(bolum?.textContent).toContain('Sessiz kanal fanı nasıl seçilir?')
    expect(bolum?.textContent).toContain('Ses değerini okuyun.')
    expect(bolum?.textContent).toContain('Konfor')
    // Adresler rota tablosundandır: yazı kartı yazının, "Tüm rehberler" Bilgi Merkezi'nin adresine gider.
    const adresler = [...(bolum?.querySelectorAll('a[href]') ?? [])].map((a) => a.getAttribute('href'))
    expect(adresler).toContain('/tr/bilgi-merkezi/sessiz-fan-nasil-secilir')
    expect(adresler).toContain('/tr/bilgi-merkezi')
  })

  it('rehber yoksa bölüm hiç çizilmez; İngilizce metni olmayan rehber İngilizce sayfada bölüm açmaz', async () => {
    render(await AnaSayfa(ozellik('tr')))
    expect(document.querySelector('section[data-as="rehber"]')).toBeNull()
    cleanup()
    sahte.rehberListesiYukle.mockResolvedValue([YAZI])
    render(await AnaSayfa(ozellik('en')))
    expect(document.querySelector('section[data-as="rehber"]')).toBeNull()
  })
})

describe('ana sayfa: ISR', () => {
  it('revalidate yedeği 86400 sn', () => {
    expect(revalidate).toBe(86400)
  })
})
