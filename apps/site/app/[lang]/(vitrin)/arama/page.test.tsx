import { act, cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { TeklifKabugu } from '@/lib/teklif/teklif-kabugu'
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
  markaListesiYukle: vi.fn(),
  aileYukle: vi.fn(),
  kategoriYukle: vi.fn(),
  kategoriSerileriYukle: vi.fn(),
  modelAdresiyleYukle: vi.fn(),
  ustAileSerileriYukle: vi.fn(),
  ustAileYukle: vi.fn(),
  uygulamaAlanlariYukle: vi.fn(),
  // URN-449: model fotoğrafı okumaları (tek ortak kural).
  fotografliModellerYukle: vi.fn(),
  seriGorselYollariYukle: vi.fn(),
  modelGorselleriYukle: vi.fn(),
  modelGalerileriYukle: vi.fn(),
}))
vi.mock('@/lib/services/katalog/yukleyici', () => sahte)
const git = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: git.push }),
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
    teknik: { max_delivery_m3h: 260, motor_type: 'EC' },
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
  sahte.markaListesiYukle.mockResolvedValue([])
  sahte.fotografliModellerYukle.mockResolvedValue([])
  sahte.seriGorselYollariYukle.mockResolvedValue([])
  sahte.modelGorselleriYukle.mockResolvedValue([])
  sahte.modelGalerileriYukle.mockResolvedValue(new Map())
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
    // AR-15/18: başlık sayısı yalnız sayıdır ("Modeller 30"), "30 model" sözcüğü yok.
    expect(screen.getByRole('heading', { level: 2, name: 'Modeller' }).parentElement?.nextElementSibling?.textContent).toBe('30')
    expect(screen.getByRole('heading', { level: 2, name: 'Ürünler' }).parentElement?.nextElementSibling?.textContent).toMatch(/^\d+$/)
    const h = hrefler()
    expect(h).toContain('/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari')
    // Eşit puanda kısa ad önce: uzun adlı VRT-17160 ikinci sayfadadır (aşağıdaki test).
    expect(h).not.toContain('/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160')
    // 24 model satırı sayfa 1'de; sayfalama düz bağlantıdır.
    const liste = screen.getByRole('heading', { level: 2, name: 'Modeller' }).closest('section')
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

  it('URN-189 (TSR-308): yapışkan kırıntı şeridi sayfa sütununun çocuğudur, 760 px başlık bloğunun içinde değil: tam genişlik ve kaydırırken yapışık kalır (prototip 1440×48; sitede 760×48 ve bloğun içinde gidiyordu)', async () => {
    await ciz('tr', { q: 'lineo' })
    const konum = screen.getByRole('navigation', { name: 'Konum' })
    const serit = konum.closest('[style*="position: sticky"]') as HTMLElement
    expect(serit).not.toBeNull()
    // Yapışkan kutu 760 px'lik başlık bloğunun içinde olursa genişliği 760'a iner ve üst kutusu (119 px) çıkınca şerit yukarı gider.
    expect(serit.closest('[style*="max-width: 760px"]')).toBeNull()
    // Yapışkan şeridin üst kutusu başlığı VE sayfanın geri kalanını (modeller) kapsar: şerit sayfa boyunca yapışır.
    const ust = serit.parentElement as HTMLElement
    expect(ust.contains(screen.getByRole('heading', { level: 1 }))).toBe(true)
    expect(ust.contains(screen.getByRole('heading', { level: 2, name: 'Modeller' }))).toBe(true)
    // Şerit h1'den ÖNCE gelir (kırıntı üstte).
    expect(serit.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('URN-189: boş arama (yalnız "Ne arıyorsunuz?") sayfasında da kırıntı şeridi 760 px bloğunun dışındadır', async () => {
    await ciz('tr', {})
    const konum = screen.getByRole('navigation', { name: 'Konum' })
    const serit = konum.closest('[style*="position: sticky"]') as HTMLElement
    expect(serit.closest('[style*="max-width: 760px"]')).toBeNull()
    expect(serit.parentElement?.contains(screen.getByRole('heading', { level: 1 }))).toBe(true)
  })

  it('sayfa=2: kalan 6 model, geçerli sayfa 2, önceki sayfa bağlantısı sayfa 1 (sayfa parametresiz)', async () => {
    await ciz('tr', { q: 'lineo', sayfa: '2' })
    const liste = screen.getByRole('heading', { level: 2, name: 'Modeller' }).closest('section') as HTMLElement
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

  it('URN-266: ham anahtar (⟦) yok: görünür metin, aria-label, title ve alt dahil; teklif/kıyas düğmelerine basıldıktan sonra da (iki dil)', async () => {
    // Teklif düğmesi 1,4 sn'lik "eklendi" zamanlayıcısı kurar; sahte zamanlayıcı olmazsa test bitince ortam kapanmış olarak tetiklenir (CI: window is not defined).
    vi.useFakeTimers()
    try {
      for (const lang of ['tr', 'en'] as const) {
        await ciz(lang, { q: lang === 'tr' ? 'kanal fanı' : 'duct fans' })
        await act(async () => {
          for (const d of screen.queryAllByRole('button', { name: /ekle|add to/i })) d.click()
          for (const c of screen.queryAllByRole('checkbox', { name: /Karşılaştır|Compare/i })) c.click()
        })
        const html = document.body.innerHTML
        const i = html.indexOf('⟦')
        expect(i === -1 ? '' : html.slice(Math.max(0, i - 80), i + 60), lang).toBe('')
        cleanup()
      }
    } finally {
      vi.clearAllTimers()
      vi.useRealTimers()
    }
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
    // AR-28: etiket düz metindir, `h2` değildir (prototip `span`).
    expect(screen.queryByRole('heading', { level: 2, name: 'Ürün gruplarından seçin' })).toBeNull()
    expect(screen.getByText('Ürün gruplarından seçin').tagName).toBe('SPAN')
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
    expect(screen.queryByText('Ürün gruplarından seçin')).toBeNull()
  })

  it('axe: ihlal yok', async () => {
    const { container } = await ciz('tr', { q: 'xqzvwk' })
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('boş sorgu (AR-29)', () => {
  it.each([undefined, '', ' ', '!'])('q=%j: yalnız H1 "Ne arıyorsunuz?"; not, süzgeç, bölüm yok; hiçbir okuma yok', async (q) => {
    await ciz('tr', q === undefined ? {} : { q })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ne arıyorsunuz?')
    expect(document.body.textContent).not.toContain('En az 2 harf')
    expect(document.body.textContent).not.toContain('bulunamadı')
    expect(screen.queryAllByRole('heading', { level: 2 })).toEqual([])
    expect(document.querySelectorAll('main#icerik p')).toHaveLength(0)
    for (const y of [sahte.kategoriAgaciYukle, sahte.yayindakiSerilerYukle, sahte.aileModelleriYukle, sahte.kategoriModelSayilariYukle]) expect(y).not.toHaveBeenCalled()
  })

  it('EN boş sorgu', async () => {
    await ciz('en', {})
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('What are you looking for?')
    expect(document.body.textContent).not.toContain('at least 2')
  })
})

describe('tek karakterli sorgu (AR-30)', () => {
  it.each(['a', ' a '])('q=%j: ayrı durum yok, sonuçsuz ekranı (H1, yazım ipucu, gruplar, teklif); katalog taranmaz', async (q) => {
    await ciz('tr', { q })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('“a” ile eşleşen ürün bulunamadı.')
    expect(document.body.textContent).toContain('Yazımı denetleyin')
    expect(document.body.textContent).not.toContain('En az 2 harf')
    expect(screen.getByText('Ürün gruplarından seçin')).toBeTruthy()
    for (const y of [sahte.yayindakiSerilerYukle, sahte.aileModelleriYukle]) expect(y).not.toHaveBeenCalled()
  })

  it('EN tek karakter', async () => {
    await ciz('en', { q: 'a' })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('No product matches “a”.')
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

  it('noindex; noindex sayfada canonical ve hreflang yazılmaz (URN-356)', async () => {
    const ust = await uretim('tr', { q: 'lineo' })
    expect(ust.robots).toEqual({ index: false, follow: false })
    expect(ust.alternates).toBeUndefined()
    const en = await uretim('en', { q: 'lineo' })
    expect(en.alternates).toBeUndefined()
  })

  it('başlık sorguyu taşır; sorgusuzken "Ne arıyorsunuz?"', async () => {
    expect((await uretim('tr', { q: 'lineo' })).title).toBe('“lineo” için sonuçlar')
    expect((await uretim('en', { q: 'lineo' })).title).toBe('Results for “lineo”')
    expect((await uretim('tr')).title).toBe('Ne arıyorsunuz?')
  })

  it('başlık gövde H1\'iyle aynı kaynaktan (AR-6, AR-38): boş "Ne arıyorsunuz?", sonuçsuz "… bulunamadı.", sonuçlu "… için sonuçlar"', async () => {
    for (const q of ['!', '-', '? ?', '']) expect((await uretim('tr', { q })).title).toBe('Ne arıyorsunuz?')
    expect((await uretim('tr', { q: 'a' })).title).toBe('“a” ile eşleşen ürün bulunamadı.')
    expect((await uretim('tr', { q: 'xqzvwk' })).title).toBe('“xqzvwk” ile eşleşen ürün bulunamadı.')
    expect((await uretim('en', { q: 'xqzvwk' })).title).toBe('No product matches “xqzvwk”.')
    expect((await uretim('tr', { q: 'lineo' })).title).toBe('“lineo” için sonuçlar')
  })

  it('geçersiz dilde boş üst veri', async () => {
    expect(await uretim('de', { q: 'x' })).toEqual({})
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------------
// URN-203 / TSR-150 AR satırları: sayaç, süzgeç, ızgara, sayfalama, model satırı eylemleri, sonuçsuz CTA.
// ---------------------------------------------------------------------------------------------------------------------------------------

const KONUT_SERI = aile({ id: 'a-konut', marka_id: 'mk-csl', kategori_id: 'k-konut', kod: 'konut-lineo', ad_tr: 'Lineo Konut Fanı', ad_en: 'Lineo Residential Fan', slug_tr: 'lineo-konut-fani', slug_en: 'lineo-residential-fan' })
const KONUT_MODELI = model({ id: 'm-konut', aile_id: 'a-konut', sku: 'KNT-1', ad_tr: 'Lineo Konut 1', ad_en: 'Lineo Residential 1', slug_tr: 'lineo-konut-1', slug_en: 'lineo-residential-1' })
function suzgecVerisi() {
  sahte.yayindakiSerilerYukle.mockResolvedValue([{ ...LINEO, marka_id: 'mk-vrt' }, KONUT_SERI])
  sahte.aileModelleriYukle.mockImplementation(async (id: string) => (id === 'a-konut' ? [KONUT_MODELI] : MODELLER))
  sahte.markaListesiYukle.mockResolvedValue([
    { id: 'mk-vrt', slug: 'vortice', ad: 'Vortice' },
    { id: 'mk-csl', slug: 'casals', ad: 'Casals' },
  ])
}
const dugme = (ad: RegExp | string) => screen.getByRole('button', { name: ad }) as HTMLButtonElement

describe('süzgeç paneli (AR-10..13)', () => {
  beforeEach(() => git.push.mockReset())

  it('bir grupta ≥2 çip varken görünür; çipler sayıyla, seçili değil; basınca adrese gider (?q korunur, sayfa yazılmaz)', async () => {
    suzgecVerisi()
    await ciz('tr', { q: 'lineo' })
    expect(screen.getByRole('group', { name: 'Filtrele' })).toBeTruthy()
    const kanal = dugme('Kanal Fanları 31')
    expect(kanal.getAttribute('aria-pressed')).toBe('false')
    expect(dugme('Konut Havalandırma Ürünleri 2').getAttribute('aria-pressed')).toBe('false')
    expect(dugme('Vortice 31')).toBeTruthy()
    expect(dugme('Casals 2')).toBeTruthy()
    kanal.click()
    expect(git.push).toHaveBeenCalledWith('/tr/arama?q=lineo&tur=kanal', { scroll: false })
    // Süzgeç yokken Temizle yok.
    expect(document.querySelector('[data-arama-temizle]')).toBeNull()
  })

  it('tür seçili: çip aria-pressed ve ✓; sayaç ve liste süzülür; ikinci basış seçimi kaldırır; Temizle yalnız ?q bırakır', async () => {
    suzgecVerisi()
    await ciz('tr', { q: 'lineo', tur: 'konut' })
    const secili = dugme('Konut Havalandırma Ürünleri 2')
    expect(secili.getAttribute('aria-pressed')).toBe('true')
    expect(secili.textContent).toContain('✓')
    expect(document.body.textContent).toContain('2 sonuç')
    expect(screen.queryByRole('heading', { level: 2, name: 'Kanal Fanları' })).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Modeller' }).parentElement?.nextElementSibling?.textContent).toBe('1')
    secili.click()
    expect(git.push).toHaveBeenLastCalledWith('/tr/arama?q=lineo', { scroll: false })
    ;(document.querySelector('[data-arama-temizle]') as HTMLElement).click()
    expect(git.push).toHaveBeenLastCalledWith('/tr/arama?q=lineo', { scroll: false })
  })

  it('sayısı 0 olan seçili olmayan çip disabled (tür seçiliyken diğer marka)', async () => {
    suzgecVerisi()
    await ciz('tr', { q: 'lineo', tur: 'konut' })
    expect(dugme('Vortice 0').disabled).toBe(true)
    expect(dugme('Casals 2').disabled).toBe(false)
  })

  it('süzgeç sayfalama bağlantılarında korunur', async () => {
    suzgecVerisi()
    await ciz('tr', { q: 'lineo', tur: 'kanal', marka: 'vortice' })
    expect(hrefler()).toContain('/tr/arama?q=lineo&tur=kanal&marka=vortice&sayfa=2')
  })

  it('tek grup ve tek çipte panel yok (varsayılan fikstür: tek tür, marka bilgisi yok)', async () => {
    await ciz('tr', { q: 'lineo' })
    expect(screen.queryByRole('group', { name: 'Filtrele' })).toBeNull()
  })

  it('EN: panel yazıları İngilizce', async () => {
    suzgecVerisi()
    await ciz('en', { q: 'lineo' })
    expect(screen.getByRole('group', { name: 'Filter' })).toBeTruthy()
    expect(document.body.textContent).toContain('Product type')
  })

  it('axe: süzgeçli sayfada ihlal yok', async () => {
    suzgecVerisi()
    const { container } = await ciz('tr', { q: 'lineo', tur: 'konut' })
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('sayaç, ızgara, sayfalama, sayfalar (AR-7, AR-16, AR-26, AR-27)', () => {
  it('sayaç görünenle eşit: doğrudan git kartı dahil (1 kart + 1 seri + 30 model = 32)', async () => {
    await ciz('tr', { q: 'kanal fan' })
    expect(document.querySelector('[data-tur="arama"]')?.textContent).toContain('Doğrudan git')
    expect(document.body.textContent).toContain('32 sonuç')
  })

  it('seri ızgarası: telefonda 2 sütun, 1280 üstü 6 sütun (sınıfla; satır içi display yok)', async () => {
    await ciz('tr', { q: 'lineo' })
    const izgara = screen.getByRole('heading', { level: 2, name: 'Ürünler' }).closest('section')?.querySelector('ul')
    expect(izgara?.className).toContain('grid-cols-2')
    expect(izgara?.className).toContain('xl:grid-cols-6')
    expect(izgara?.className).toContain('gap-bosluk-10')
    expect(izgara?.className).toContain('md:gap-bosluk-14')
    expect(izgara?.getAttribute('style') ?? '').not.toContain('display')
  })

  it('sayfalama: 31 modelde var, ≤24 modelde çizilmez; telefon biçimi "Sayfa 1 / 2"; numaralar md altında gizli sınıflı', async () => {
    await ciz('tr', { q: 'lineo' })
    const nav = screen.getByRole('navigation', { name: 'Sayfalar' })
    expect(nav.textContent).toContain('Sayfa 1 / 2')
    expect(within(nav).getByRole('link', { name: '2' }).className).toContain('hidden')
    cleanup()
    await ciz('tr', { q: 'lineo quiet model 1' })
    expect(screen.queryByRole('navigation', { name: 'Sayfalar' })).toBeNull()
  })

  it('telefon sayfalaması prototip DS Pagination kisa ölçüsünde: düğme aralığı 8 (masaüstü 6), "Sayfa n / N" kutusu en az 120 px (URN-410)', async () => {
    await ciz('tr', { q: 'lineo' })
    const nav = screen.getByRole('navigation', { name: 'Sayfalar' })
    expect(nav.className).toContain('gap-bosluk-8')
    expect(nav.className).toContain('md:gap-bosluk-6')
    const kutu = [...nav.querySelectorAll('span')].find((s) => (s.textContent ?? '').includes('Sayfa 1 / 2'))
    expect(kutu?.style.minWidth).toBe('120px')
    // Prototip Pagination kisa metni `--size-body-small` (15 px); 16 px devralınan boyut 20,9 satır veriyordu.
    expect(kutu?.style.fontSize).toBe('var(--size-body-small)')
  })

  it('URN-189 (TSR-308): sayfalama okları prototip DS Pagination ölçüsünde: --size-h3 (masaüstü 18, telefon 16) ve 400; sayfa numaraları 600 kalır', async () => {
    await ciz('tr', { q: 'lineo' })
    const nav = screen.getByRole('navigation', { name: 'Sayfalar' })
    const onceki = within(nav).getByLabelText('Önceki sayfa')
    const sonraki = within(nav).getByLabelText('Sonraki sayfa')
    for (const ok of [onceki, sonraki]) {
      expect(ok.style.fontSize).toBe('var(--size-h3)')
      expect(ok.style.fontWeight).toBe('400')
    }
    expect(within(nav).getByRole('link', { name: '2' }).style.fontWeight).toBe('600')
  })

  it('URN-429: etkin ok --primary-navy (prototip ok(pasif=false)), pasif ok --text-muted, numara --text-strong; telefon "Sayfa n / N" --text-strong', async () => {
    await ciz('tr', { q: 'lineo' })
    const nav = screen.getByRole('navigation', { name: 'Sayfalar' })
    expect(within(nav).getByLabelText('Sonraki sayfa').style.color).toBe('hsl(var(--primary-navy))')
    expect(within(nav).getByLabelText('Önceki sayfa').style.color).toBe('hsl(var(--text-muted))')
    expect(within(nav).getByRole('link', { name: '2' }).style.color).toBe('hsl(var(--text-strong))')
    const kutu = [...nav.querySelectorAll('span')].find((s) => (s.textContent ?? '').includes('Sayfa 1 / 2'))
    expect(kutu?.style.color).toBe('hsl(var(--text-strong))')
  })

  it('telefonda sonuç sütunu ile alt bilgi arası prototipteki yüzen filtre düğmesi payını taşır: 0 yükseklikli, md üstünde gizli kardeş; sonuçsuz sayfada yok (URN-410)', async () => {
    await ciz('tr', { q: 'lineo' })
    const aralik = document.querySelector('[data-arama-yuzen-aralik]') as HTMLElement
    expect(aralik).not.toBeNull()
    expect(aralik.className).toContain('md:hidden')
    expect(aralik.getAttribute('aria-hidden')).toBe('true')
    // Sayfa kabının sütun aralığı (telefonda 18) ile prototipin 20 px'i arasındaki fark; kabın aralığı değişirse pay onunla birlikte ayarlanır.
    expect(aralik.style.height).toBe('calc(var(--bosluk-20) - var(--space-block))')
    expect(aralik.parentElement?.getAttribute('class') ?? '').toContain('gap-block')
    cleanup()
    await ciz('tr', { q: 'zzzzzzzz' })
    expect(document.querySelector('[data-arama-yuzen-aralik]')).toBeNull()
  })

  it('Sayfalar grubu: "kanal" → Oda için fan → (HS3-25: kanal hesabı aracın kendi adresine gider)', async () => {
    await ciz('tr', { q: 'kanal' })
    expect(screen.getByRole('heading', { level: 2, name: 'Sayfalar' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Oda için fan' }).getAttribute('href')).toBe('/tr/hesapla/oda-icin-fan')
  })

  it('model kodu sorgusu (AR-31): tek model satırı; Ürünler, süzgeç ve sayfalama yok; "1 sonuç"; kod tek satırda', async () => {
    await ciz('tr', { q: 'VRT-17160' })
    expect(document.body.textContent).toContain('1 sonuç')
    expect(screen.queryByRole('heading', { level: 2, name: 'Ürünler' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Filtrele' })).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Sayfalar' })).toBeNull()
    const satir = screen.getByRole('link', { name: /VRT-17160/ })
    expect(within(satir).getAllByText(/VRT-17160/).length).toBeGreaterThan(0)
  })

  // AR-22 iki hâl (prototip Arama.dc.html:67-71): tür bulunduysa satırda debi + ses, model kodu/adı aranınca (isabet) değer sütunu ve motor yok.
  it('AR-21/AR-22 tür hâli: satırda debi değeri birimiyle, ses yoksa "—"; alt satırda "kod · motor"', async () => {
    await ciz('tr', { q: 'Kanal Fanları' })
    const satir = screen.getByRole('link', { name: /VRT-17160/ })
    expect((within(satir).getByText('260').parentElement?.textContent ?? '').replace(/\u00a0/g, ' ')).toContain('260 m³/h') /* URN-422: değer ve birim bölünmez boşlukla bağlı */
    expect(within(satir).getAllByText('—').length).toBeGreaterThan(0)
    expect(satir.textContent).toContain('VRT-17160 · EC')
  })

  it('AR-22 isabet hâli: model kodu aranınca satırda değer ve motor yok', async () => {
    await ciz('tr', { q: 'VRT-17160' })
    const satir = screen.getByRole('link', { name: /VRT-17160/ })
    expect(satir.textContent).not.toContain('m³/h')
    expect(satir.textContent).not.toContain('—')
    expect(satir.textContent).not.toContain('· EC')
  })
})

describe('sonuçsuz ekran (AR-28)', () => {
  it('teklif bağlantısı sarılır: nowrap yok, kabın genişliğini aşmaz', async () => {
    await ciz('tr', { q: 'xqzvwk' })
    const cta = document.querySelector('a[data-arama-teklif]') as HTMLElement
    expect(cta.getAttribute('href')).toBe('/tr/teklif-iste')
    expect(cta.style.whiteSpace).toBe('normal')
    expect(cta.style.maxWidth).toBe('100%')
    expect(cta.getAttribute('style') ?? '').not.toContain('nowrap')
    // Prototip: DS Button tur="cerceveli" (petrol kenar ve yazı, Arama.dc.html:23); elle yazılmış nötr düğme değil (Tasarım ölçümü 26 Aralık).
    expect(cta.getAttribute('style') ?? '').toContain('--primary-navy')
  })

  it('URN-429: teklif bağlantısı prototipteki gibi sonunda "→" taşır (aria-hidden, erişilebilir ad değişmez) ve yatay boşluk --dugme-yan (22)', async () => {
    await ciz('tr', { q: 'xqzvwk' })
    const cta = document.querySelector('a[data-arama-teklif]') as HTMLElement
    expect(cta.textContent).toBe('Ne gerektiğini bilmiyorsanız teklif isteyin; ihtiyacınızı formda tarif edersiniz. →')
    const oklar = [...cta.querySelectorAll('span[aria-hidden="true"]')].filter((e) => e.textContent === '→')
    expect(oklar).toHaveLength(1)
    expect(cta.style.padding).toContain('var(--dugme-yan)')
    expect(cta.getAttribute('style') ?? '').not.toContain('--bosluk-20')
  })

  it('URN-428: 375 sarılan teklif bağlantısı prototipteki dikey boşluğu taşır (--bosluk-10, Tasarım 30 Aralık ölçümü: 6 → 10)', async () => {
    await ciz('tr', { q: 'xqzvwk' })
    const cta = document.querySelector('a[data-arama-teklif]') as HTMLElement
    expect(cta.style.padding).toBe('var(--bosluk-10) var(--dugme-yan)')
  })

  it('URN-429: boş aramada (H1 "Ne arıyorsunuz?") başlık bloğu da yalnız md+ üst kenar taşır', async () => {
    await ciz('tr', { q: '' })
    const blok = document.querySelector('main [class~="md:-mt-bosluk-10"]') as HTMLElement
    expect(blok).not.toBeNull()
    expect(blok.contains(screen.getByRole('heading', { level: 1 }))).toBe(true)
    expect(blok.style.marginTop).toBe('')
  })
})

describe('EN çizim ve erişilebilir adlar (EK-1b, EK-1d)', () => {
  const TR_HARF = /[ğüşöçıİĞÜŞÖÇ]/u

  it('EN: adı İngilizce boş seri, model ve kategori ekrana TR kalıntı olarak girmez; sorgusuz EN metin', async () => {
    const yalnizTr = aile({ id: 'a-tr', kategori_id: 'k-tr', kod: 'tr-seri', ad_tr: 'Yalnız Türkçe Fanı', ad_en: '', slug_tr: 'yalniz-turkce-fani', slug_en: '' })
    sahte.kategoriAgaciYukle.mockResolvedValue([...AGAC, kategori({ id: 'k-tr', kod: 'trk', ad_tr: 'Şömine ve Baca Fanları', ad_en: '' })])
    sahte.yayindakiSerilerYukle.mockResolvedValue([LINEO, yalnizTr])
    sahte.aileModelleriYukle.mockImplementation(async (id: string) => (id === 'a-tr' ? [model({ id: 'm-tr', aile_id: 'a-tr', sku: 'TR-1', ad_tr: 'Yalnız Türkçe Model', ad_en: '' })] : MODELLER))
    await ciz('en', { q: 'fan' })
    const govde = document.querySelector('main#icerik')?.textContent ?? ''
    expect(govde).not.toContain('Yalnız')
    expect(govde).not.toContain('Şömine')
    expect(TR_HARF.test(govde)).toBe(false)
  })

  it('EN: başlık ve sekme başlığı kesilmez (uzun sorgu tam yazılır)', async () => {
    const uzun = 'quiet-running mixed-flow inline duct fan'
    await ciz('en', { q: uzun })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`No product matches “${uzun}”.`)
    const ust = await generateMetadata({ params: Promise.resolve({ lang: 'en' }), searchParams: Promise.resolve({ q: uzun }) })
    expect(ust.title).toBe(`No product matches “${uzun}”.`)
  })

  it.each(['tr', 'en'])('%s: her düğme, bağlantı ve onay kutusunun erişilebilir adı var (adsız düğme yok)', async (dil) => {
    suzgecVerisi()
    await ciz(dil, { q: 'lineo', tur: 'konut' })
    for (const rol of ['button', 'link', 'checkbox'] as const) {
      for (const oge of screen.queryAllByRole(rol)) {
        const ad = oge.getAttribute('aria-label') ?? oge.getAttribute('title') ?? oge.textContent ?? ''
        expect(ad.trim(), `${rol} ${oge.outerHTML.slice(0, 80)}`).not.toBe('')
      }
    }
  })
})

describe('model satırı eylemleri (AR-24, AR-25)', () => {
  beforeEach(() => window.localStorage.clear())

  async function kabukta(sorgu: Sorgu) {
    const sayfa = await AramaRotasi({ params: Promise.resolve({ lang: 'tr' }), searchParams: Promise.resolve(sorgu) })
    return render(<TeklifKabugu dil="tr" adresler={{ karsilastir: '/tr/karsilastir' }}>{sayfa}</TeklifKabugu>)
  }

  it('"Teklif listesine ekle" kabuğun liste deposuna (vh-liste) yazar: sku, iki dilin adı, iki dilin adresi, seri görseli', async () => {
    await kabukta({ q: 'VRT-17160' })
    const ekle = screen.getByRole('button', { name: /Teklif listesine ekle/ })
    act(() => ekle.click())
    const depo = JSON.parse(window.localStorage.getItem('vh-liste') ?? '[]') as { sku: string; adet: number; ad_tr: string | null; ad_en: string | null }[]
    expect(depo).toHaveLength(1)
    expect(depo[0]).toMatchObject({ sku: 'VRT-17160', adet: 1, ad_tr: 'Lineo 100 Quiet Kanal Tipi Fan', ad_en: 'Lineo 100 Quiet Inline Duct Fan' })
    expect(JSON.stringify(depo[0])).toContain('/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160')
  })

  it('"Karşılaştır" kabuğun kıyas listesine (vh-kiyas) yazar; sayfa değişmez', async () => {
    await kabukta({ q: 'VRT-17160' })
    const kiyas = screen.getByRole('checkbox', { name: /Karşılaştır/ })
    expect(kiyas.getAttribute('aria-checked')).toBe('false')
    act(() => kiyas.click())
    expect(window.localStorage.getItem('vh-kiyas') ?? '').toContain('VRT-17160')
    expect(git.push).not.toHaveBeenCalled()
  })

  it('kabuk yoksa düğme çökmez (liste bağlamı yok)', async () => {
    await ciz('tr', { q: 'VRT-17160' })
    expect(() => act(() => screen.getByRole('button', { name: /Teklif listesine ekle/ }).click())).not.toThrow()
  })
})

describe('sayfa aralıkları ve model kapsayıcısı (kabul turu D2: AR-15, AR-18, AR-19, AR-31)', () => {
  it('AR-15: bölümler 24 px aralıklı tek sütun; başlık bloğu 760 px ve 8 px aralıklı, sayaç satır yüksekliği 1,5 (prototip, 24 px)', async () => {
    await ciz('tr', { q: 'lineo' })
    const baslik = screen.getByRole('heading', { level: 1 }).closest('main > div > div > div') as HTMLElement
    // URN-189: sayfa kabının ilk çocuğu artık kırıntı şeridi; sütun başlık bloğunun üst öğesidir ve üst kenarı şeritten sonra `--kapak-ust` aralığını tamamlar.
    const sutun = baslik.parentElement as HTMLElement
    expect(sutun.style.gap).toBe('var(--bosluk-24)')
    // URN-429: üst kenar yalnız md+ (telefonda şerit çizilmez, 375'te başlık 2 px'e çekiliyordu; prototip 10); masaüstü 20 - 30 = -10 aynı.
    expect(sutun.style.marginTop).toBe('')
    expect(sutun.className).toContain('md:-mt-bosluk-10')
    expect(sutun.className).not.toMatch(/(^|\s)-mt-/)
    expect(baslik.style.maxWidth).toBe('760px')
    expect(baslik.style.gap).toBe('var(--bosluk-8)')
    const sayac = [...baslik.querySelectorAll('p')].find((p) => /sonuç/.test(p.textContent ?? '')) as HTMLElement
    expect(sayac).toBeTruthy()
    expect(sayac.style.lineHeight).toBe('1.5')
  })

  it('AR-18/19: model satırları bordürlü tek kapsayıcıda bitişik (köşe 16, boşluk yok); bölüm başlık-gövde aralığı 10 px', async () => {
    await ciz('tr', { q: 'lineo' })
    const bolum = document.querySelector('section[aria-labelledby="arama-modeller"]') as HTMLElement
    expect(bolum.style.gap).toBe('var(--bosluk-10)')
    const liste = bolum.querySelector('ul') as HTMLElement
    expect(liste.style.borderRadius).toBe('var(--bosluk-16)')
    expect(liste.style.overflow).toBe('hidden')
    expect(liste.style.border).toContain('var(--cizgi-ince)')
    expect(liste.style.gap).toBe('')
    expect(liste.querySelectorAll(':scope > li').length).toBeGreaterThan(1)
  })

  it('AR-31: model kodu sorgusunda da satır kapsayıcıdadır (tek satır)', async () => {
    await ciz('tr', { q: 'VRT-17160' })
    const liste = document.querySelector('section[aria-labelledby="arama-modeller"] ul') as HTMLElement
    expect(liste.style.overflow).toBe('hidden')
    expect(liste.querySelectorAll(':scope > li')).toHaveLength(1)
  })
})
