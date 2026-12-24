import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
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
// Bilgi Merkezi yazı yükleyicileri (URN-204) bu testin konusu değil; gerçek bağlama ana sayfa yükleyicisini içe alır.
vi.mock('@/lib/yazi/yukleyiciler', () => ({ YAZI_YUKLEYICILERI: {} }))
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
  // Modeli olmayan tür/grup kartta ve ağaçta çizilmez (URN-214): gövde testleri sayımı olan dalları kullanır.
  sahte.kategoriModelSayilariYukle.mockResolvedValue([
    { kategori_id: 'k-banyo', model_sayisi: 3, kapak_gorsel_yol: null },
    { kategori_id: 'k-jet', model_sayisi: 2, kapak_gorsel_yol: null },
  ])
  sahte.markaSerileriYukle.mockResolvedValue([])
  sahte.markaListesiYukle.mockResolvedValue([])
  // Ürün bulucu (URN-314) her grubun içeriğini okur; bu testin konusu değil: kategori bulunamaz (null), bulucu verisi çıkmaz, grup kartları kalır.
  sahte.kategoriYukle.mockResolvedValue(null)
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

/** İki dal da sunucu HTML'indedir (CSS ile ayrılır, URN-214): masaüstü dalı `hidden md:*`, telefon dalı `md:hidden`. */
/** URN-356: kaynakta TEK h1 (sr-only) başlığın metnini taşır; masaüstü kolundaki görsel başlık (aria-hidden div) aynı metni görünür yazar. */
const baslikOlc = (metin: string): void => {
  const h1ler = document.querySelectorAll('h1')
  expect(h1ler).toHaveLength(1)
  expect(h1ler[0]?.textContent).toBe(metin)
  const gorsel = masa().querySelector('[aria-hidden="true"]')
  expect(gorsel?.textContent).toBe(metin)
}
const masa = (): Element => document.querySelector('[data-vh-dal="masaustu"]') as Element
const dallar = (dal: 'masaustu' | 'telefon'): Element[] => [...document.querySelectorAll(`[data-vh-dal="${dal}"]`)]

describe('ürünler kökü: gövde', () => {
  it('Türkçe: masaüstü h1 "Ürünler", kök kategoriler ve alt kategori bağlantıları tablodan', async () => {
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    expect(document.querySelectorAll('main#icerik')).toHaveLength(1)
    baslikOlc('Ürünler')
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
    // Fotoğraf iki dalda da vardır (masaüstü kartı, telefon grup satırı); görseli olmayan kategori hiçbirinde çizilmez.
    for (const dal of ['masaustu', 'telefon'] as const) {
      const resimler = dallar(dal).flatMap((kap) => [...kap.querySelectorAll('img')].map((i) => i.getAttribute('src')))
      expect(resimler, dal).toEqual([URL])
    }
  })

  it('İngilizce: "Products"; adı İngilizcede boş kategori listeye girmez (ödünç yok)', async () => {
    render(await UrunlerKoku(ozellik('en', 'products')))
    baslikOlc('Products')
    expect(document.body.textContent).toContain('Residential Ventilation Products')
    expect(document.body.textContent).not.toContain('Jet Fanlar')
  })

  it('başka bölüm, dil uyuşmazlığı ve bilinmeyen dil 404; DB\'ye gidilmez', async () => {
    for (const [lang, bolum] of [['tr', 'brands'], ['en', 'markalar'], ['tr', 'products'], ['en', 'urunler'], ['en', 'uygulama-alanlari'], ['tr', 'applications'], ['de', 'urunler']]) {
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
    // Sayımı olmayan grup gerçekten 0 modeldir: uydurma sayı yazılmaz, başka kategorinin sayısı sızmaz ve grup hiç çizilmez
    // (URN-251, OPS kararı: modeli olmayan grup ağaçta, kartta ve telefon satırında yok).
    expect(kartlar.find((k) => k.includes('Jet Fanlar'))).toBeUndefined()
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

/** URN-214 yapı fixture'ı: iki tür (+ modeli olmayan bir tür) taşıyan grup, tek türlü grup. Beklenen sayılar elle toplanmıştır. */
const YAPI_AGACI = [
  {
    id: 'k-konut', kod: 'konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products',
    slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products',
    cocuklar: [
      { id: 'k-banyo', kod: 'banyo', ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans', slug_tr: 'banyo-fanlari', slug_en: 'bathroom-fans', cocuklar: [] },
      { id: 'k-baca', kod: 'baca', ad_tr: 'Şömine ve Baca Fanları', ad_en: 'Chimney Fans', slug_tr: 'somine-ve-baca-fanlari', slug_en: 'chimney-fans', cocuklar: [] },
      { id: 'k-bos', kod: 'bos', ad_tr: 'Boş Tür', ad_en: 'Empty Type', slug_tr: 'bos-tur', slug_en: 'empty-type', cocuklar: [] },
    ],
  },
  {
    id: 'k-ticari', kod: 'ticari', ad_tr: 'Ticari ve Endüstriyel Fanlar', ad_en: 'Commercial and Industrial Fans',
    slug_tr: 'ticari-ve-endustriyel-fanlar', slug_en: 'commercial-and-industrial-fans',
    cocuklar: [{ id: 'k-kanal', kod: 'kanal', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'In-Duct Fans', slug_tr: 'kanal-tipi-fanlar', slug_en: 'in-duct-fans', cocuklar: [] }],
  },
]
const YAPI_SAYILARI = [
  { kategori_id: 'k-konut', model_sayisi: 4, kapak_gorsel_yol: null },
  { kategori_id: 'k-banyo', model_sayisi: 200, kapak_gorsel_yol: null },
  { kategori_id: 'k-baca', model_sayisi: 10, kapak_gorsel_yol: null },
  { kategori_id: 'k-kanal', model_sayisi: 5, kapak_gorsel_yol: null },
]

/** Seri satırları (yalnız modeli olanlar gelir, `markaSerileri`): banyo türünde iki seri, baca türünde tek seri, EN adı boş bir seri. */
const seri = (o: Record<string, unknown>) => ({ marka_id: 'm-vortice', ust_aile_id: null, seri_kodu: null, kisa_ad_tr: null, kisa_ad_en: null, kapak_gorsel_yol: null, slug_tr: null, slug_en: null, ...o })
const YAPI_SERILERI = [
  seri({ id: 's-1', kod: 'lineo', kategori_id: 'k-banyo', ad_tr: 'Lineo Serisi', ad_en: 'Lineo Series', model_sayisi: 120 }),
  seri({ id: 's-2', kod: 'quadro', kategori_id: 'k-banyo', ad_tr: 'Quadro Serisi', ad_en: '', model_sayisi: 80 }),
  seri({ id: 's-3', kod: 'baca', kategori_id: 'k-baca', ad_tr: 'Baca Serisi', ad_en: 'Chimney Series', model_sayisi: 10 }),
]
const YAPI_MARKALARI = [{ id: 'm-vortice', ad: 'Vortice' }]

/** Ağaç satırlarını açar: "Aç: <ad>" / "Expand: <ad>" düğmesi (sözlükteki `ds.genislet`). */
function ac(ad: string, onek = 'Aç'): void {
  fireEvent.click(screen.getByRole('button', { name: `${onek}: ${ad}` }))
}
const ILK_GENISLIK = window.innerWidth
afterEach(() => {
  // MobileTree genişliği ve kaydı her yeniden çizimde okur (useSyncExternalStore): değerler test bitene kadar tutulur.
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: ILK_GENISLIK })
  localStorage.removeItem('vh-agac-dar')
})
function agaciAcikCiz() {
  localStorage.setItem('vh-agac-dar', '0')
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
  return async (lang: string, bolum: string) => {
    render(await UrunlerKoku(ozellik(lang, bolum)))
  }
}

describe('ürünler kökü: prototip yapısı (URN-214)', () => {
  beforeEach(() => {
    sahte.kategoriAgaciYukle.mockResolvedValue(YAPI_AGACI)
    sahte.kategoriModelSayilariYukle.mockResolvedValue(YAPI_SAYILARI)
    sahte.markaSerileriYukle.mockResolvedValue(YAPI_SERILERI)
    sahte.markaListesiYukle.mockResolvedValue(YAPI_MARKALARI)
  })

  it('ağaç seri kademesi (TR): 2+ serili tür açılınca seriler marka başlığı altında; tek serili türde seri düğümü yok', async () => {
    await agaciAcikCiz()('tr', 'urunler')
    ac('Konut Havalandırma Ürünleri')
    ac('Banyo Fanları')
    const agac = document.querySelector('[data-vh-agac]') as Element
    expect(agac.textContent).toContain('Lineo Serisi')
    expect(agac.textContent).toContain('Quadro Serisi')
    expect(agac.textContent).toContain('VORTICE')
    // Tek serili baca türü: açma düğmesi bile yok, seri adı ağaçta çıkmaz.
    expect(screen.queryByRole('button', { name: 'Aç: Şömine ve Baca Fanları' })).toBeNull()
    expect(agac.textContent).not.toContain('Baca Serisi')
  })

  it('ağaç seri kademesi (EN): adı İngilizcede boş seri girmez (ödünç yok)', async () => {
    sahte.markaSerileriYukle.mockResolvedValue([...YAPI_SERILERI, seri({ id: 's-4', kod: 'yeni', kategori_id: 'k-banyo', ad_tr: 'Yeni Seri', ad_en: 'New Series', model_sayisi: 3 })])
    await agaciAcikCiz()('en', 'products')
    ac('Residential Ventilation Products', 'Expand')
    ac('Bathroom Fans', 'Expand')
    const agac = document.querySelector('[data-vh-agac]') as Element
    expect(agac.textContent).toContain('Lineo Series')
    expect(agac.textContent).toContain('New Series')
    expect(agac.textContent).not.toContain('Quadro')
  })

  it('modeli olmayan seri ağaca girmez; seri okuması hatası yutulmaz', async () => {
    sahte.markaSerileriYukle.mockResolvedValue([...YAPI_SERILERI, seri({ id: 's-5', kod: 'bos', kategori_id: 'k-banyo', ad_tr: 'Modelsiz Seri', ad_en: 'Modelless', model_sayisi: 0 })])
    await agaciAcikCiz()('tr', 'urunler')
    ac('Konut Havalandırma Ürünleri')
    ac('Banyo Fanları')
    expect((document.querySelector('[data-vh-agac]') as Element).textContent).not.toContain('Modelsiz Seri')
    cleanup()
    sahte.markaSerileriYukle.mockRejectedValue(new Error('seri okuması koptu'))
    await expect(UrunlerKoku(ozellik('tr', 'urunler'))).rejects.toThrow('seri okuması koptu')
  })

  it('UK-8: prototipte olmayan "Uygun ürünü bulun →" bağlantısı yok; bulucu sayfanın kendisindedir (URN-314)', async () => {
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    expect(document.querySelector('a[data-vh-bulucu]')).toBeNull()
    expect(document.body.textContent).not.toContain('Uygun ürünü bulun →')
    cleanup()
    render(await UrunlerKoku(ozellik('en', 'products')))
    expect(document.querySelector('a[data-vh-bulucu]')).toBeNull()
  })

  it('TR masaüstü: yan ağaç (kök çizilmez), h1 + "n ürün grubu · n model", "Ne arıyorsunuz?" ve tür listeli grup kartları', async () => {
    // Prototip `ilk-dar`: kayıt yokken ağaç daralmış (44 px şerit) gelir; açık hâli için seçim kaydı "geniş" yazılır.
    // jsdom penceresi 1024 px: ağaç 1180 altında hep şerit olduğundan masaüstü genişliği (1366) verilir.
    localStorage.setItem('vh-agac-dar', '0')
    const eskiGenislik = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 })
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: eskiGenislik })
    localStorage.removeItem('vh-agac-dar')
    const agac = document.querySelector('[data-vh-agac] aside')
    expect(agac?.getAttribute('aria-label')).toBe('Kategoriler')
    const ogeler = [...document.querySelectorAll('[data-vh-agac] [role="treeitem"]')].map((o) => o.textContent)
    // Grup + tür düğümleri; modeli olmayan tür ve "Ürünler" kökü ağaçta yok.
    expect(ogeler.some((m) => m?.includes('Konut Havalandırma Ürünleri'))).toBe(true)
    expect(ogeler.some((m) => m?.includes('Ticari ve Endüstriyel Fanlar'))).toBe(true)
    expect(ogeler.some((m) => m === 'Ürünler')).toBe(false)
    expect(ogeler.some((m) => m?.includes('Boş Tür'))).toBe(false)
    expect(agac?.querySelector('a[href="/tr/urunler/konut-havalandirma-urunleri"]')).not.toBeNull()
    // Başlık bloğu.
    baslikOlc('Ürünler')
    expect(masa().textContent).toContain('2 ürün grubu · 219 model')
    // Kartlar: tür listesi kartta (ad, adres, sayı); "Ne arıyorsunuz?" bölüm başlığı.
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toContain('Ne arıyorsunuz?')
    const kartlar = [...document.querySelectorAll('ul[data-vh-dal="masaustu"] > li')]
    expect(kartlar).toHaveLength(2)
    const konut = kartlar[0] as Element
    expect(konut.querySelector('a[href="/tr/urunler/banyo-fanlari"]')?.textContent).toContain('Banyo Fanları')
    expect(konut.textContent).toContain('214 model')
    expect(konut.textContent).toContain('Şömine ve Baca Fanları')
    // Modeli olmayan tür masaüstü kartında da yok (ağaç ve telefon listesiyle aynı kural).
    expect(masa().textContent).not.toContain('Boş Tür')
  })

  it('modeli olmayan GRUP üç yerde de yok: ağaç, masaüstü kartı, telefon satırı; başlık sayımı onu saymaz', async () => {
    sahte.kategoriAgaciYukle.mockResolvedValue([
      ...YAPI_AGACI,
      { id: 'k-bosgrup', kod: 'bosgrup', ad_tr: 'Boş Grup Adı', ad_en: 'Empty Group', slug_tr: 'bos-grup-adi', slug_en: 'empty-group', cocuklar: [] },
    ])
    await agaciAcikCiz()('tr', 'urunler')
    expect(document.body.textContent).not.toContain('Boş Grup Adı')
    expect(document.querySelectorAll('ul[data-vh-dal="masaustu"] > li')).toHaveLength(2)
    expect(masa().textContent).toContain('2 ürün grubu · 219 model')
  })

  it('kayıt yokken ağaç daralmış şerit gelir (prototip ilk-dar): açma düğmesi var, düğüm satırı yok', async () => {
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    expect(document.querySelector('[data-vh-agac] aside button[aria-expanded="false"]')).not.toBeNull()
    expect(document.querySelectorAll('[data-vh-agac] [role="treeitem"]')).toHaveLength(0)
  })

  it('tek türlü grup: kart doğrudan o türün adresine gider, tür listesi çizilmez (prototip kısalması)', async () => {
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    const ticari = [...document.querySelectorAll('ul[data-vh-dal="masaustu"] > li')][1] as Element
    const adresler = [...ticari.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(adresler).toContain('/tr/urunler/kanal-tipi-fanlar')
    expect(adresler).not.toContain('/tr/urunler/ticari-ve-endustriyel-fanlar')
    expect(ticari.textContent).toContain('5 model')
  })

  it('telefon: kapak ("n ürün grubu · n model"); ağaç CSS ile gizli; grup satırı ExpandRow (kapalı), içinde LinkRow türler ve Tümü', async () => {
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    const [kapak, liste] = dallar('telefon') as [Element, Element]
    expect(document.querySelectorAll('h1')).toHaveLength(1)
    expect(document.querySelector('h1')?.textContent).toContain('Ürünler')
    expect(kapak.textContent).toContain('Ürünler')
    expect(kapak.textContent).toContain('2 ürün grubu · 219 model')
    expect(document.querySelector('[data-vh-agac]')?.className).toContain('hidden')
    expect(kapak.className).toContain('md:hidden')
    expect(masa().className).toContain('hidden md:flex')
    // Grup satırları h3 içinde, açılışta hepsi kapalı.
    const dugmeler = [...liste.querySelectorAll('h3 button')]
    expect(dugmeler.map((d) => d.getAttribute('aria-expanded'))).toEqual(['false', 'false'])
    expect(liste.textContent).toContain('214 model · 2 tür')
    const konut = liste.querySelectorAll('a')
    const adresler = [...konut].map((a) => a.getAttribute('href'))
    expect(adresler).toContain('/tr/urunler/banyo-fanlari')
    expect(adresler).toContain('/tr/urunler/somine-ve-baca-fanlari')
    expect(adresler).toContain('/tr/urunler/konut-havalandirma-urunleri')
    expect(liste.textContent).toContain('Tümü →')
    // Modeli olmayan tür telefon listesinde yok.
    expect(liste.textContent).not.toContain('Boş Tür')
    expect(liste.textContent).toContain('200 model')
  })

  it('EN eşi: sözlükten çözülen başlıklar, ham anahtar yok', async () => {
    render(await UrunlerKoku(ozellik('en', 'products')))
    baslikOlc('Products')
    expect(masa().textContent).toContain('2 product groups · 219 models')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toContain('What are you looking for?')
    expect(document.querySelector('[data-vh-agac] aside')?.getAttribute('aria-label')).toBe('Categories')
    const [, liste] = dallar('telefon') as [Element, Element]
    expect(liste.textContent).toContain('214 models · 2 types')
    expect(liste.textContent).toContain('All →')
    expect(liste.querySelector('a[href="/en/products/bathroom-fans"]')).not.toBeNull()
    expect(document.body.textContent).not.toContain('⟦')
  })

  it('model sayısı yoksa ağaç çizilmez (boş ağaç kutusu yok); kartlar ve telefon listesi yine çizilir', async () => {
    sahte.kategoriModelSayilariYukle.mockResolvedValue([])
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    expect(document.querySelector('[data-vh-agac]')).toBeNull()
    expect(document.querySelectorAll('ul[data-vh-dal="masaustu"] > li')).toHaveLength(2)
    expect(masa().textContent).toContain('2 ürün grubu · 0 model')
  })

  it('kategori yoksa yalnız başlık bloğu: bölüm ve ağaç çizilmez, çöküş yok', async () => {
    sahte.kategoriAgaciYukle.mockResolvedValue([])
    render(await UrunlerKoku(ozellik('tr', 'urunler')))
    expect(document.querySelector('[data-vh-agac]')).toBeNull()
    expect(document.querySelector('section')).toBeNull()
    baslikOlc('Ürünler')
  })

  it('axe: TR ve EN gövdede ihlal yok', async () => {
    const tr = render(await UrunlerKoku(ozellik('tr', 'urunler')))
    expect((await axe(tr.container)).violations).toEqual([])
    tr.unmount()
    const en = render(await UrunlerKoku(ozellik('en', 'products')))
    expect((await axe(en.container)).violations).toEqual([])
  })
})

describe('ürünler kökü: üst veri ve önceden üretim', () => {
  it('başlık sözlükten; canonical ve hreflang rota tablosundan, karşılıklı', async () => {
    expect(await generateMetadata(ozellik('tr', 'urunler'))).toEqual({
      title: 'Ürünler',
      alternates: { canonical: '/tr/urunler', languages: { tr: '/tr/urunler', en: '/en/products', 'x-default': '/tr/urunler' } },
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
    expect(await generateStaticParams({ params: { lang: 'tr' } })).toEqual(expect.arrayContaining([{ bolum: 'urunler' }, { bolum: 'markalar' }, { bolum: 'uygulama-alanlari' }, { bolum: 'site-haritasi' }, { bolum: 'hakkimizda' }]))
    expect(await generateStaticParams({ params: { lang: 'en' } })).toEqual(expect.arrayContaining([{ bolum: 'products' }, { bolum: 'brands' }, { bolum: 'applications' }, { bolum: 'site-haritasi' }, { bolum: 'hakkimizda' }]))
    expect(await generateStaticParams({ params: { lang: 'de' } })).toEqual([])
    vi.unstubAllEnvs()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    // Katalog yokken ürünler kökü üretilmez (yalnız veri istemeyen sabit sayfalar).
    const katalogsuz = await generateStaticParams({ params: { lang: 'tr' } })
    expect(katalogsuz).toEqual(expect.arrayContaining([{ bolum: 'site-haritasi' }]))
    expect(katalogsuz).not.toContainEqual({ bolum: 'urunler' })
    expect(katalogsuz).not.toContainEqual({ bolum: 'uygulama-alanlari' })
  })

  it('revalidate yedeği 86400 sn', () => {
    expect(revalidate).toBe(86400)
  })
})
