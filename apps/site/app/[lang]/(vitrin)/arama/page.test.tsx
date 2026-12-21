import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import AramaRotasi, { generateMetadata } from './page'

/**
 * URN-203 D2: `[lang]/(vitrin)/arama/page.tsx` gerçek sayfa olarak çağrılır; yalnız dış sınırlar sahtedir: `next/navigation` (404 atış olur)
 * ve katalog yükleyicileri (DB). Arama mantığı (D1), rota tablosu, sözlük ve çizim GERÇEKTİR. Beklenen metinler ve adresler düz yazıdır
 * (sözlük ve tohum `adres.json`'dan bağımsız kaynak): sözlük anahtarı yanlış bağlanırsa test kırmızı olur.
 */
const sahte = vi.hoisted(() => ({
  kategoriAgaciYukle: vi.fn(),
  yayindakiSerilerYukle: vi.fn(),
  aileModelleriYukle: vi.fn(),
  kategoriModelSayilariYukle: vi.fn(),
  aileYukle: vi.fn(),
  kategoriYukle: vi.fn(),
  kategoriSerileriYukle: vi.fn(),
  modelAdresiyleYukle: vi.fn(),
  ustAileSerileriYukle: vi.fn(),
  ustAileYukle: vi.fn(),
  uygulamaAlanlariYukle: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

// Yük altında axe'li testler 5 sn'yi aşabilir: sahte flaky olmasın.
vi.setConfig({ testTimeout: 30_000 })

function kategori(o: Partial<KategoriDugumu>): KategoriDugumu {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [],
    sira: 0, cocuklar: [], ...o,
  } as KategoriDugumu
}
function aile(o: Partial<KatalogAile>): KatalogAile {
  return {
    id: 'a', marka_id: null, kategori_id: 'k', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null,
    sira: 0, ...o,
  } as KatalogAile
}
function model(o: Partial<KatalogModelOzet>): KatalogModelOzet {
  return {
    id: 'm', aile_id: 'a', sku: 'SKU-1', model_kodu: null, ad_tr: 'Model', ad_en: 'Model EN', kisa_aciklama_tr: null, kisa_aciklama_en: null,
    slug_tr: '', slug_en: '', teknik: {}, teklif_modu: true, ...o,
  } as KatalogModelOzet
}

const AGAC = [
  kategori({ id: 'k-konut', kod: 'konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products' }),
  kategori({ id: 'k-kanal', kod: 'kanal', ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans' }),
]
const LINEO = aile({
  id: 'a-lineo', kategori_id: 'k-kanal', kod: 'lineo-quiet', ad_tr: 'Lineo Quiet Sessiz Kanal Fanları', ad_en: 'Lineo Quiet Inline Duct Fans', kisa_ad_tr: 'Lineo Quiet', kisa_ad_en: 'Lineo Quiet',
  slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-inline-duct-fans',
})
const MODELLER: KatalogModelOzet[] = [
  model({
    id: 'm-17160', aile_id: 'a-lineo', sku: 'VRT-17160', ad_tr: 'Lineo 100 Quiet Kanal Tipi Fan', ad_en: 'Lineo 100 Quiet Inline Duct Fan',
    slug_tr: 'vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h', slug_en: 'vortice-lineo-100-quiet-inline-duct-fan-147pa-260m3h',
  }),
  ...Array.from({ length: 29 }, (_, i) => model({ id: `m-lq-${i}`, aile_id: 'a-lineo', sku: `LQ-${String(i + 1).padStart(3, '0')}`, ad_tr: `Lineo Quiet Model ${i + 1}`, ad_en: `Lineo Quiet Model ${i + 1}` })),
]

type Sorgu = Record<string, string | string[] | undefined>
async function ciz(lang: string, sorgu: Sorgu = {}) {
  const sayfa = await AramaRotasi({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })
  return render(sayfa)
}
const hrefler = () => [...document.querySelectorAll('main a')].map((a) => a.getAttribute('href'))

beforeEach(() => {
  vi.resetAllMocks()
  sahte.kategoriAgaciYukle.mockResolvedValue(AGAC)
  sahte.yayindakiSerilerYukle.mockResolvedValue([LINEO])
  sahte.aileModelleriYukle.mockResolvedValue(MODELLER)
  sahte.kategoriModelSayilariYukle.mockResolvedValue([{ kategori_id: 'k-konut', model_sayisi: 5, kapak_gorsel_yol: null }])
})
afterEach(cleanup)

describe('sonuç sayfası', () => {
  it('TR: başlık, sonuç sayısı, seri kartı, model satırları ve sayfalama; tek <main id="icerik"> ve tek <h1>', async () => {
    await ciz('tr', { q: 'lineo' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('“lineo” için sonuçlar')
    expect(document.querySelectorAll('main#icerik')).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(document.body.textContent).toContain('31 sonuç')
    expect(screen.getByRole('heading', { level: 2, name: 'Ürünler' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Modeller' })).toBeTruthy()
    expect(document.body.textContent).toContain('30 model')
    const h = hrefler()
    expect(h).toContain('/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari')
    // Eşit puanda kısa ad önce: uzun adlı VRT-17160 ikinci sayfadadır (aşağıdaki test).
    expect(h).not.toContain('/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160')
    // 24 model satırı sayfa 1'de; sayfalama düz bağlantıdır.
    const liste = screen.getByRole('heading', { level: 2, name: 'Modeller' }).parentElement
    expect(liste).not.toBeNull()
    expect(within(liste as HTMLElement).getAllByRole('listitem')).toHaveLength(24)
    expect(h).toContain('/tr/arama?q=lineo&sayfa=2')
    const nav = screen.getByRole('navigation', { name: 'Sayfalar' })
    expect(within(nav).getByRole('link', { name: '2' })).toBeTruthy()
    expect(within(nav).getByText('1').getAttribute('aria-current')).toBe('page')
  })

  it('kırıntı: Anasayfa › Arama (prototip); son öğe bağlantı değil', async () => {
    await ciz('tr', { q: 'lineo' })
    const konum = screen.getByRole('navigation', { name: 'Konum' })
    expect(within(konum).getByRole('link', { name: 'Anasayfa' }).getAttribute('href')).toBe('/tr')
    expect(konum.textContent).toContain('Arama')
    expect(within(konum).queryByRole('link', { name: 'Arama' })).toBeNull()
  })

  it('sayfa=2: kalan 6 model, geçerli sayfa 2, önceki sayfa bağlantısı sayfa 1 (sayfa parametresiz)', async () => {
    await ciz('tr', { q: 'lineo', sayfa: '2' })
    const liste = screen.getByRole('heading', { level: 2, name: 'Modeller' }).parentElement as HTMLElement
    expect(within(liste).getAllByRole('listitem')).toHaveLength(6)
    expect(hrefler()).toContain('/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160')
    const nav = screen.getByRole('navigation', { name: 'Sayfalar' })
    expect(within(nav).getByText('2').getAttribute('aria-current')).toBe('page')
    expect(within(nav).getByRole('link', { name: 'Önceki sayfa' }).getAttribute('href')).toBe('/tr/arama?q=lineo')
    expect(within(nav).queryByRole('link', { name: 'Sonraki sayfa' })).toBeNull()
  })

  it('bozuk sayfa parametresi 1. sayfayı verir; aralık dışı son sayfayı', async () => {
    await ciz('tr', { q: 'lineo', sayfa: 'abc' })
    expect(within(screen.getByRole('navigation', { name: 'Sayfalar' })).getByText('1').getAttribute('aria-current')).toBe('page')
    cleanup()
    await ciz('tr', { q: 'lineo', sayfa: '99' })
    expect(within(screen.getByRole('navigation', { name: 'Sayfalar' })).getByText('2').getAttribute('aria-current')).toBe('page')
  })

  it('EN: İngilizce metin ve EN adresler (/en/products, /en/search)', async () => {
    await ciz('en', { q: 'duct fans' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Results for “duct fans”')
    const h = hrefler()
    expect(h).toContain('/en/products/vortice-lineo-quiet-inline-duct-fans')
    expect(h).toContain('/en/search?q=duct+fans&sayfa=2')
    expect(h.some((x) => x?.startsWith('/tr/'))).toBe(false)
  })

  it('doğrudan git: kategori adı baştan eşleşince kart (etiket, ad, "n seri · n model") ve rota tablosundan adres', async () => {
    await ciz('tr', { q: 'konut havalandirma' })
    // Konut kategorisinde yayında seri yok: doğrudan git çıkmaz (sonuçsuz sayfa).
    expect(document.querySelector('[data-arama-dogrudan]')).toBeNull()
    expect(document.body.textContent).not.toContain('Doğrudan git')
    cleanup()
    await ciz('tr', { q: 'kanal fan' })
    // Kanal Fanları kategorisinin slug'ı yok (adres verilemez): kart bağlantısız, ama çizilir.
    expect(document.body.textContent).toContain('Doğrudan git')
    expect(document.body.textContent).toContain('Kanal Fanları')
    expect(document.body.textContent).toContain('1 seri · 30 model')
    cleanup()
    sahte.kategoriAgaciYukle.mockResolvedValue([kategori({ id: 'k-kanal', kod: 'kanal', ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products' })])
    await ciz('tr', { q: 'kanal fan' })
    expect(document.querySelector('a[data-arama-dogrudan]')?.getAttribute('href')).toBe('/tr/urunler/konut-havalandirma-urunleri')
  })

  it('gevşetilmiş sonuç: not satırı sözlükten', async () => {
    await ciz('tr', { q: 'lineo quiet 99999' })
    expect(document.body.textContent).toContain('“lineo quiet 99999” bulunamadı; “lineo quiet” için sonuçlar.')
  })

  it('sayfa grubu: "teklif" teklif sayfasına bağlanır', async () => {
    await ciz('tr', { q: 'teklif' })
    expect(screen.getByRole('heading', { level: 2, name: 'Sayfalar' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Teklif iste' }).getAttribute('href')).toBe('/tr/teklif-iste')
  })

  it('axe: ihlal yok', async () => {
    const { container } = await ciz('tr', { q: 'lineo' })
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('sonuçsuz sayfa', () => {
  it('başlık, yazım ipucu, modeli olan ürün grupları ve teklif bağlantısı', async () => {
    await ciz('tr', { q: 'xqzvwk' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('“xqzvwk” ile eşleşen ürün bulunamadı.')
    expect(document.body.textContent).toContain('Yazımı denetleyin; model kodu, ürün adı ya da ürün türü yazabilirsiniz.')
    expect(screen.getByRole('heading', { level: 2, name: 'Ürün gruplarından seçin' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Konut Havalandırma Ürünleri' }).getAttribute('href')).toBe('/tr/urunler/konut-havalandirma-urunleri')
    // Modeli olmayan (sayımı yok) grup önerilmez.
    expect(screen.queryByRole('link', { name: 'Kanal Fanları' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Ne gerektiğini bilmiyorsanız teklif isteyin; ihtiyacınızı formda tarif edersiniz.' }).getAttribute('href')).toBe('/tr/teklif-iste')
    expect(screen.queryByRole('heading', { level: 2, name: 'Modeller' })).toBeNull()
  })

  it('EN sonuçsuz: İngilizce metin ve /en/request-quote', async () => {
    await ciz('en', { q: 'xqzvwk' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('No product matches “xqzvwk”.')
    expect(screen.getByRole('link', { name: 'Not sure what you need? Request a quote and describe it in the form.' }).getAttribute('href')).toBe('/en/request-quote')
  })

  it('"bunu mu demek istediniz": düzeltilmiş aramaya bağlantı', async () => {
    await ciz('tr', { q: 'fanalri' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('“fanalri” ile eşleşen ürün bulunamadı.')
    expect(screen.getByRole('link', { name: 'Bunu mu demek istediniz: Lineo Quiet Sessiz Kanal Fanları?' }).getAttribute('href')).toBe('/tr/arama?q=fanlari')
  })

  it('veri boşken (katalog boş) hata değil sonuçsuz sayfa', async () => {
    sahte.kategoriAgaciYukle.mockResolvedValue([])
    sahte.yayindakiSerilerYukle.mockResolvedValue([])
    sahte.kategoriModelSayilariYukle.mockResolvedValue([])
    await ciz('tr', { q: 'lineo' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('“lineo” ile eşleşen ürün bulunamadı.')
    expect(screen.queryByRole('heading', { level: 2, name: 'Ürün gruplarından seçin' })).toBeNull()
  })

  it('axe: ihlal yok', async () => {
    const { container } = await ciz('tr', { q: 'xqzvwk' })
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('kısa sorgu', () => {
  it.each([undefined, '', 'a', ' a '])('q=%j: "Ne arıyorsunuz?" ve en az 2 harf notu; hiçbir okuma yok', async (q) => {
    await ciz('tr', q === undefined ? {} : { q })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ne arıyorsunuz?')
    expect(document.body.textContent).toContain('En az 2 harf yazın: model adı, kod, ürün ya da türü.')
    expect(document.body.textContent).not.toContain('bulunamadı')
    for (const y of [sahte.kategoriAgaciYukle, sahte.yayindakiSerilerYukle, sahte.aileModelleriYukle, sahte.kategoriModelSayilariYukle]) expect(y).not.toHaveBeenCalled()
  })

  it('EN kısa sorgu İngilizce not', async () => {
    await ciz('en', { q: 'a' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('What are you looking for?')
    expect(document.body.textContent).toContain('Type at least 2 characters')
  })
})

describe('güvenlik ve hata yolları', () => {
  it('geçersiz dil notFound; okuma yapılmaz', async () => {
    await expect(ciz('de', { q: 'lineo' })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(sahte.yayindakiSerilerYukle).not.toHaveBeenCalled()
  })

  it('sorgudaki işaretleme metin olarak çizilir (HTML olarak değil)', async () => {
    await ciz('tr', { q: '<img src=x onerror=alert(1)>' })
    expect(document.querySelector('main img[src="x"]')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('<img src=x onerror=alert(1)>')
  })

  it('kiracı ya da başka parametre sonucu değiştirmez: yükleyiciler argümansız / seri kimliğiyle çağrılır', async () => {
    await ciz('tr', { q: 'lineo', kiraci: 'baska-kiraci', tenant_id: 'x' })
    expect(sahte.yayindakiSerilerYukle).toHaveBeenCalledWith()
    expect(sahte.kategoriAgaciYukle).toHaveBeenCalledWith()
    expect(sahte.aileModelleriYukle).toHaveBeenCalledWith('a-lineo')
  })

  it('katalog okuması düşerse sayfa düşer (boş sayfa ya da yarım sonuç çizilmez)', async () => {
    sahte.yayindakiSerilerYukle.mockRejectedValue(new Error('ağ yok'))
    await expect(ciz('tr', { q: 'lineo' })).rejects.toThrow('ağ yok')
  })
})

describe('üst veri', () => {
  const uretim = (lang: string, sorgu: Sorgu = {}) => generateMetadata({ params: Promise.resolve({ lang }), searchParams: Promise.resolve(sorgu) })

  it('noindex, canonical sorgusuz ve rota tablosundan, hreflang iki dilde', async () => {
    const ust = await uretim('tr', { q: 'lineo' })
    expect(ust.robots).toEqual({ index: false, follow: false })
    expect(ust.alternates?.canonical).toBe('/tr/arama')
    expect(ust.alternates?.languages).toEqual({ tr: '/tr/arama', en: '/en/search' })
    const en = await uretim('en', { q: 'lineo' })
    expect(en.alternates?.canonical).toBe('/en/search')
  })

  it('başlık sorguyu taşır; sorgusuzken "Ne arıyorsunuz?"', async () => {
    expect((await uretim('tr', { q: 'lineo' })).title).toBe('“lineo” için sonuçlar')
    expect((await uretim('en', { q: 'lineo' })).title).toBe('Results for “lineo”')
    expect((await uretim('tr')).title).toBe('Ne arıyorsunuz?')
  })

  it('kısa sorguda başlık gövde H1\'iyle tutarlı: "Ne arıyorsunuz?" (doğrulayıcı bulgusu)', async () => {
    for (const q of ['a', ' a ', '!', '-', '? ?']) expect((await uretim('tr', { q })).title).toBe('Ne arıyorsunuz?')
    expect((await uretim('tr', { q: 'pu' })).title).toBe('“pu” için sonuçlar')
  })

  it('geçersiz dilde boş üst veri', async () => {
    expect(await uretim('de', { q: 'x' })).toEqual({})
  })
})
