import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Sayfa, { generateMetadata, generateStaticParams } from '@/app/[lang]/(vitrin)/[bolum]/page'
import { ListeBaglam, type ListeDeger } from '@/components/ds/shell/KiyasBaglam'
import { ListePaneliBaglam } from '@/components/kabuk/liste-saglayici'
import type { KarsilastirVerisi } from '@/lib/katalog/sayfa/karsilastir'
import { KIYAS_ANAHTARI } from '@/lib/teklif/kiyas-deposu'

/**
 * URN-270 (KS-1, KS-5, KS-6, KS-7, KS-18, KS-19, KS-20, KS-21): `/tr/karsilastir` ve `/en/compare` gerçek sayfa olarak çağrılır. Sahte olan yalnız
 * ağ (`/api/karsilastir` yanıtı) ve yönlendirici; seçim kuralı, kıyas deposu, gövde ve sözlük GERÇEKTİR.
 */

const sahte = vi.hoisted(() => ({
  katalogHazirMi: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  sorgu: { deger: '' },
}))
vi.mock('@/lib/katalog/sayfa/hazirlik', () => ({ katalogHazirMi: sahte.katalogHazirMi }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: sahte.push, replace: sahte.replace, back: sahte.back }),
  useSearchParams: () => new URLSearchParams(sahte.sorgu.deger),
}))

const ozellik = (lang: string, bolum = 'karsilastir') => ({ params: Promise.resolve({ lang, bolum }) })

const MODELLER: Record<string, { ad: string; en: string; deger: string }> = {
  'VRT-1': { ad: 'Lineo A', en: 'Lineo A EN', deger: '260 m³/h' },
  'VRT-2': { ad: 'Lineo B', en: 'Lineo B EN', deger: '320 m³/h' },
  'VRT-3': { ad: 'Lineo C', en: 'Lineo C EN', deger: '400 m³/h' },
  'VRT-4': { ad: 'Lineo D', en: 'Lineo D EN', deger: '500 m³/h' },
}

/** Ucun gerçek yanıt biçimi: `lang` ve `skuler` sorgudan okunur. */
function yanit(url: string): KarsilastirVerisi {
  const u = new URL(url, 'http://yerel.test')
  const en = u.searchParams.get('lang') === 'en'
  const skuler = (u.searchParams.get('skuler') ?? '').split(',').filter((s) => MODELLER[s] !== undefined)
  const modeller = skuler.map((sku) => ({ sku, ad: en ? (MODELLER[sku]?.en ?? sku) : (MODELLER[sku]?.ad ?? sku), adlar: { tr: MODELLER[sku]?.ad ?? null, en: MODELLER[sku]?.en ?? null }, adresler: { tr: `/tr/urunler/${sku}`, en: `/en/products/${sku}` }, marka: 'Vortice' }))
  return {
    modeller,
    grup: { ad: en ? 'Residential' : 'Konut Havalandırma', href: '/tr/urunler/konut' },
    satirlar: modeller.length >= 2 ? [{ grup: en ? 'Electrical' : 'Elektrik', ad: en ? 'Airflow' : 'Debi', degerler: skuler.map((s) => MODELLER[s]?.deger ?? null) }] : [],
    farkYok: false,
    oneri: modeller.length === 1 ? [{ sku: 'VRT-2', ad: 'Lineo B', ozet: '320 m³/h', adlar: { tr: 'Lineo B', en: 'Lineo B EN' } }] : [],
    ...(modeller.length === 1 ? { seri: { ad: 'Lineo Quiet', href: '/tr/urunler/lineo' } } : {}),
  }
}

const cekilen: string[] = []
/** Fan eğrisi istekleri (`&parca=egri`, URN-447): tablodan SONRA gider, ana isteklerden ayrı sayılır. */
const cekilenEgri: string[] = []
/** VRT-4'ün eğrisi kayıtlı değil. */
const egriYaniti = (url: string): Response =>
  Response.json({
    durum: 'ok',
    egriler: (new URL(url, 'http://yerel.test').searchParams.get('skuler') ?? '')
      .split(',')
      .map((sku, i) => ({ sku, kademeler: sku === 'VRT-4' ? [] : [{ ad: 'en yüksek hız', pq: [[0, 300], [300 * (i + 1), 200], [500 * (i + 1), 0]] }] })),
  })
function agKur(tepki: (url: string) => Response | Promise<Response> = (url) => Response.json({ durum: 'ok', veri: yanit(url) }), egriTepki: (url: string) => Response | Promise<Response> = egriYaniti) {
  const f = vi.fn(async (girdi: RequestInfo | URL) => {
    const url = String(girdi)
    if (url.includes('parca=egri')) {
      cekilenEgri.push(url)
      return egriTepki(url)
    }
    cekilen.push(url)
    return tepki(url)
  })
  vi.stubGlobal('fetch', f)
  return f
}

const depoyaYaz = (skuler: string[]) => window.localStorage.setItem(KIYAS_ANAHTARI, JSON.stringify({ t: Date.now(), L: skuler, B: {} }))
const depodakiler = (): string[] => {
  const ham = window.localStorage.getItem(KIYAS_ANAHTARI)
  return ham === null ? [] : (JSON.parse(ham) as { L: string[] }).L
}

beforeEach(() => {
  vi.resetAllMocks()
  sahte.katalogHazirMi.mockResolvedValue(false)
  sahte.sorgu.deger = ''
  cekilen.length = 0
  cekilenEgri.length = 0
  window.localStorage.clear()
  Object.defineProperty(window.history, 'length', { value: 2, configurable: true })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('karşılaştır sayfası: rota ve üst veri', () => {
  it('statik parametre listesinde iki dilde bir kez; sayfasız (404) listesinde değil', async () => {
    for (const lang of ['tr', 'en']) {
      const bolumler = (await generateStaticParams({ params: { lang } })).map((p: { bolum: string }) => p.bolum)
      expect(bolumler.filter((b: string) => b === 'karsilastir')).toHaveLength(1)
    }
    sahte.sorgu.deger = ''
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByText('Karşılaştırılacak model seçilmedi')).toBeTruthy())
  })

  it('KS-1: noindex,follow; noindex sayfada canonical ve hreflang yazılmaz (URN-356)', async () => {
    const tr = await generateMetadata(ozellik('tr'))
    expect(tr.robots).toEqual({ index: false, follow: true })
    expect(tr.alternates).toBeUndefined()
    const en = await generateMetadata(ozellik('en'))
    expect(en.alternates).toBeUndefined()
    expect(en.robots).toEqual({ index: false, follow: true })
  })
})

describe('karşılaştır sayfası: model seçimi (KS-5, KS-6)', () => {
  it('liste boşsa ağa çıkılmaz ve boş durum çizilir', async () => {
    const f = agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByText('Karşılaştırılacak model seçilmedi')).toBeTruthy())
    expect(f).not.toHaveBeenCalled()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('URN-336: veri gelene dek yer tutucu en az ekran boyundadır (altbilgi yukarı çıkıp inmez); veri gelince sınıf kalkar', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    let ver: () => void = () => {}
    const bekle = new Promise<void>((coz) => { ver = coz })
    agKur(async (url) => { await bekle; return Response.json({ durum: 'ok', veri: yanit(url) }) })
    render(await Sayfa(ozellik('tr')))
    const yukleniyor = document.querySelector<HTMLElement>('main[data-tur="karsilastir"]')
    expect(yukleniyor?.hasAttribute('data-yukleniyor')).toBe(true)
    expect(yukleniyor?.className).toContain('min-h-screen')
    ver()
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(document.querySelector('main[data-tur="karsilastir"]')?.className ?? '').not.toContain('min-h-screen')
  })

  it('adreste ?skuler= varsa o kullanılır (depo yok sayılır); en çok 8 aday ağa gider (KS-6: bilinmeyen düştükten sonra 4 model)', async () => {
    depoyaYaz(['VRT-4'])
    sahte.sorgu.deger = 'skuler=vrt-1,VRT-2,VRT-3,VRT-4,VRT-5,VRT-6'
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(cekilen).toEqual(['/api/karsilastir?skuler=VRT-1%2CVRT-2%2CVRT-3%2CVRT-4%2CVRT-5%2CVRT-6&lang=tr'])
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('4 modeli karşılaştır')
  })

  it('KS-6: 9 kod gelirse ağa en çok 8 aday gider', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2,VRT-3,VRT-4,VRT-5,VRT-6,VRT-7,VRT-8,VRT-9'
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(cekilen).toEqual(['/api/karsilastir?skuler=VRT-1%2CVRT-2%2CVRT-3%2CVRT-4%2CVRT-5%2CVRT-6%2CVRT-7%2CVRT-8&lang=tr'])
  })

  it('tepsinin ?m= bağlantısı da okunur', async () => {
    sahte.sorgu.deger = 'm=VRT-1,VRT-2'
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(cekilen[0]).toContain('skuler=VRT-1%2CVRT-2')
  })

  it('adres yoksa kullanıcının kıyas listesi (vh-kiyas) kullanılır', async () => {
    depoyaYaz(['VRT-3', 'VRT-1'])
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(cekilen).toEqual(['/api/karsilastir?skuler=VRT-3%2CVRT-1&lang=tr'])
  })

  it('KS-7 ve KS-21: Türkçe sayfada TR ad, İngilizce sayfada EN ad ve EN metin; ham ⟦ anahtar yok', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur()
    const tr = render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(screen.getAllByText('Lineo A').length).toBeGreaterThan(0)
    expect(tr.container.textContent).not.toContain('⟦')
    cleanup()
    cekilen.length = 0
    const en = render(await Sayfa(ozellik('en')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(cekilen[0]).toContain('lang=en')
    expect(screen.getAllByText('Lineo A EN').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Compare 2 models')
    expect(screen.getByRole('button', { name: 'Clear selection' })).toBeTruthy()
    expect(en.container.textContent).not.toContain('⟦')
  })
})

describe('karşılaştır sayfası: kaldır ve temizle (KS-18, KS-19, KS-20)', () => {
  it('depodan gelen listede Kaldır: model depodan düşer, adres yazılmaz', async () => {
    depoyaYaz(['VRT-1', 'VRT-2', 'VRT-3'])
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    fireEvent.click(screen.getAllByRole('button', { name: /^Kaldır: / })[1] as HTMLElement)
    expect(depodakiler()).toEqual(['VRT-1', 'VRT-3'])
    expect(sahte.replace).not.toHaveBeenCalled()
    await waitFor(() => expect(cekilen.at(-1)).toBe('/api/karsilastir?skuler=VRT-1%2CVRT-3&lang=tr'))
  })

  it('adresten gelen listede Kaldır: depo ve adres aynı kalan listeyle güncellenir; sonuncuyu bırakırken adres sade yola döner', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    fireEvent.click(screen.getAllByRole('button', { name: /^Kaldır: / })[0] as HTMLElement)
    expect(depodakiler()).toEqual(['VRT-2'])
    expect(sahte.replace).toHaveBeenCalledWith('/tr/karsilastir?skuler=VRT-2', { scroll: false })
  })

  it('Seçimi temizle: depo boşalır, adresten gelmişse adres sade yola döner (boş duruma)', async () => {
    depoyaYaz(['VRT-1', 'VRT-2'])
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur()
    render(await Sayfa(ozellik('en')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(depodakiler()).toEqual([])
    expect(sahte.replace).toHaveBeenCalledWith('/en/compare', { scroll: false })
  })

  it('depodan gelen listede temizle: depo boşalır ve sayfa boş duruma döner', async () => {
    depoyaYaz(['VRT-1', 'VRT-2'])
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Seçimi temizle' }))
    expect(depodakiler()).toEqual([])
    await waitFor(() => expect(screen.getByText('Karşılaştırılacak model seçilmedi')).toBeTruthy())
  })

  it('1 model: seriye dön bağlantısı ve öneri; öneriye basınca model kıyas listesine eklenir', async () => {
    depoyaYaz(['VRT-1'])
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByText('Bir model daha seçin')).toBeTruthy())
    expect(screen.getByRole('link', { name: '← Lineo Quiet serisi' }).getAttribute('href')).toBe('/tr/urunler/lineo')
    fireEvent.click(screen.getByRole('button', { name: '+ Lineo B · 320 m³/h' }))
    expect(depodakiler()).toEqual(['VRT-1', 'VRT-2'])
  })

  it('KS-20: Geri dön geçmiş varsa geri gider, yoksa ürünler sayfasına', async () => {
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByText('Karşılaştırılacak model seçilmedi')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '← Geri dön' }))
    expect(sahte.back).toHaveBeenCalledTimes(1)
    Object.defineProperty(window.history, 'length', { value: 1, configurable: true })
    fireEvent.click(screen.getByRole('button', { name: '← Geri dön' }))
    expect(sahte.push).toHaveBeenCalledWith('/tr/urunler')
  })
})

describe('karşılaştır sayfası: hata yolları', () => {
  it('ağ yok: hata iletisi ve Yeniden dene; yeniden denemede veri gelir', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    let dus = true
    agKur((url) => {
      if (dus) throw new TypeError('fetch failed')
      return Response.json({ durum: 'ok', veri: yanit(url) })
    })
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByText(/Karşılaştırma verisi şu anda alınamadı/)).toBeTruthy())
    expect(screen.queryByRole('table')).toBeNull()
    dus = false
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }))
    })
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
  })

  it('uç 500 verirse hata iletisi (EN): sayfa çökmez', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur(() => Response.json({ durum: 'hata' }, { status: 500 }))
    render(await Sayfa(ozellik('en')))
    await waitFor(() => expect(screen.getByText(/could not be loaded right now/)).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('SKU bulunamadı (hepsi bilinmiyor): boş durum, hata değil', async () => {
    sahte.sorgu.deger = 'skuler=YOK-1,YOK-2'
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByText('Karşılaştırılacak model seçilmedi')).toBeTruthy())
    expect(screen.queryByText(/alınamadı/)).toBeNull()
  })

  it('tek model: tablo çizilmez, "bir model daha seçin" durumu', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1'
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByText('Bir model daha seçin')).toBeTruthy())
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('karşılaştır sayfası: fan eğrileri (URN-447)', () => {
  const debi = () => screen.findByRole('textbox', { name: 'Debi' })
  const basinc = () => screen.getByRole('textbox', { name: 'Statik basınç' })

  it('eğriler tablo çizildikten SONRA ayrı istenir; tablo eğriyi beklemez', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    let ver: () => void = () => {}
    const bekle = new Promise<void>((coz) => { ver = coz })
    agKur(undefined, async (url) => { await bekle; return egriYaniti(url) })
    render(await Sayfa(ozellik('tr')))
    expect(cekilenEgri).toEqual([])
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    await waitFor(() => expect(cekilenEgri).toEqual(['/api/karsilastir?skuler=VRT-1%2CVRT-2&lang=tr&parca=egri']))
    expect(screen.getByText('Fan eğrileri yükleniyor…')).toBeTruthy()
    ver()
    expect(await debi()).toBeTruthy()
  })

  it('debi ve basınç BOŞ açılır, hüküm verilmez; girilince model başına hüküm yazılır', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2,VRT-4'
    agKur()
    render(await Sayfa(ozellik('tr')))
    expect(((await debi()) as HTMLInputElement).value).toBe('')
    expect((basinc() as HTMLInputElement).value).toBe('')
    expect(screen.queryByText('YETER')).toBeNull()
    fireEvent.change(await debi(), { target: { value: '500' } })
    fireEvent.change(basinc(), { target: { value: '200' } })
    expect([...document.querySelectorAll('.kars-hk')].map((e) => e.getAttribute('data-h'))).toEqual(['yetmez', 'yeter', 'egriyok'])
    expect(screen.getByText('500 m³/h ve 200 Pa için yeten: Lineo B.')).toBeTruthy()
  })

  it('model kaldırılınca yazılan debi ve basınç kalır; okunmuş eğri yeniden istenmez', async () => {
    depoyaYaz(['VRT-1', 'VRT-2', 'VRT-3'])
    agKur()
    render(await Sayfa(ozellik('tr')))
    fireEvent.change(await debi(), { target: { value: '400' } })
    fireEvent.click(screen.getByRole('button', { name: 'Kaldır: Lineo B' }))
    await waitFor(() => expect(document.querySelectorAll('.kars-hk')).toHaveLength(2))
    expect(((await debi()) as HTMLInputElement).value).toBe('400')
    expect(cekilenEgri).toHaveLength(1)
  })

  it('eğri isteği düşerse tablo ve kıyas listesi durur; "Yeniden dene" yalnız eğriyi ister', async () => {
    depoyaYaz(['VRT-1', 'VRT-2'])
    let dus = true
    agKur(undefined, (url) => (dus ? new Response('hata', { status: 500 }) : egriYaniti(url)))
    render(await Sayfa(ozellik('tr')))
    expect(await screen.findByText(/Fan eğrileri şu anda alınamadı/)).toBeTruthy()
    expect(screen.getByRole('table')).toBeTruthy()
    expect(depodakiler()).toEqual(['VRT-1', 'VRT-2'])
    dus = false
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden dene' }))
    expect(await debi()).toBeTruthy()
    expect(cekilen).toHaveLength(1)
    expect(cekilenEgri).toHaveLength(2)
  })

  it('1 modelde eğri istenmez', async () => {
    depoyaYaz(['VRT-1'])
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByText('Bir model daha seçin')).toBeTruthy())
    expect(cekilenEgri).toEqual([])
  })
})

/** Kabuğun liste bağlamı: yalnız sayfanın dokunduğu parça (adet, ekle, onSil) sahte; liste = `varOlan` SKU'ları. */
function listeKur(varOlan: string[] = []) {
  const urunler = new Set(varOlan)
  const ekle = vi.fn((u: { sku: string }) => {
    urunler.add(u.sku)
  })
  const onSil = vi.fn()
  const deger: ListeDeger = { adet: (sku) => (urunler.has(sku) ? 1 : 0), onAdet: vi.fn(), onSil, ekle }
  const ayarla = vi.fn()
  const sar = (govde: ReactNode) => (
    <ListeBaglam.Provider value={deger}>
      <ListePaneliBaglam.Provider value={{ acik: false, ayarla }}>{govde}</ListePaneliBaglam.Provider>
    </ListeBaglam.Provider>
  )
  return { ekle, onSil, ayarla, sar }
}

describe('karşılaştır sayfası: konum şeridi (KS-3, OPS 24 Aralık)', () => {
  it('veri grup döndürse de konum "Anasayfa › Karşılaştırma"dır; prototip bu modellerde grubu çizmiyor', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur()
    const l = listeKur()
    render(l.sar(await Sayfa(ozellik('tr'))))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(screen.queryByText('Konut Havalandırma')).toBeNull()
  })
})

describe('karşılaştır sayfası: sayfa sonu "Sırada ne var" bandı (KS-17)', () => {
  it('2+ modelde başlık, "Başa dön", "Ürünler" yol kartı (alt satırıyla) çizilir; Ürünler ürün gruplarına gider', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur()
    const l = listeKur()
    render(l.sar(await Sayfa(ozellik('tr'))))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(screen.getByRole('heading', { level: 2, name: 'Sırada ne var?' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Başa dön/ })).toBeTruthy()
    const urunler = screen.getByRole('button', { name: /^Ürünler\s+Bütün ürün grupları\./ })
    fireEvent.click(urunler)
    expect(sahte.push).toHaveBeenCalledWith('/tr/urunler')
  })

  it('boş durumda da çizilir; kıyas listesi boşken "listeye ekle" kartı YOKTUR', async () => {
    agKur()
    const l = listeKur()
    render(l.sar(await Sayfa(ozellik('tr'))))
    await waitFor(() => expect(screen.getByText('Karşılaştırılacak model seçilmedi')).toBeTruthy())
    expect(screen.getByRole('heading', { level: 2, name: 'Sırada ne var?' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /teklif listesine ekle/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /Seçilenleri teklif listesine ekle/ })).toBeNull()
  })

  it('URN-387 K2: kıyas deposu BOŞKEN (yalnız adresten gelen ziyaretçi) "Seçilenleri teklif listesine ekle" çizilmez; depo dolunca çizilir (prototip katalog.js:788)', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur()
    const l = listeKur()
    const { unmount } = render(l.sar(await Sayfa(ozellik('tr'))))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(screen.getByRole('heading', { level: 2, name: 'Sırada ne var?' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Seçilenleri teklif listesine ekle/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Ürünler\s+Bütün ürün grupları\./ })).toBeTruthy()
    unmount()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(l.sar(await Sayfa(ozellik('tr'))))
    await waitFor(() => expect(screen.getByRole('button', { name: /^Seçilenleri teklif listesine ekle/ })).toBeTruthy())
  })

  it('2+ modelde "Seçilenleri teklif listesine ekle": hepsini iki dilin adı ve adresiyle listeye ekler, listede olanı yinelemez, paneli açar', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2,VRT-3'
    depoyaYaz(['VRT-1', 'VRT-2', 'VRT-3'])
    agKur()
    const l = listeKur(['VRT-2'])
    render(l.sar(await Sayfa(ozellik('tr'))))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /^Seçilenleri teklif listesine ekle\s+Kıyastaki modelleri listenize ekleyin\./ }))
    expect(l.ekle.mock.calls.map(([u]) => u.sku)).toEqual(['VRT-1', 'VRT-3'])
    expect(l.ekle).toHaveBeenNthCalledWith(1, expect.objectContaining({ adlar: { tr: 'Lineo A', en: 'Lineo A EN' }, adresler: { tr: '/tr/urunler/VRT-1', en: '/en/products/VRT-1' } }))
    expect(l.ayarla).toHaveBeenCalledWith(true)
  })

  it('1 modelde kart tekil adlıdır ("Teklif listesine ekle"); İngilizce sayfada EN metin', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1'
    depoyaYaz(['VRT-1'])
    agKur()
    const l = listeKur()
    render(l.sar(await Sayfa(ozellik('en'))))
    await waitFor(() => expect(screen.getByText('Select one more model')).toBeTruthy())
    expect(screen.getByRole('heading', { level: 2, name: "What's next?" })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Add to quote list\s+Add the compared models to your list\./ }))
    expect(l.ekle).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /^Products\s+All product groups\./ })).toBeTruthy()
  })

  it('kabuk liste bağlamı yoksa (sağlayıcısız) "listeye ekle" kartı çizilmez, öteki kart durur', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    expect(screen.queryByRole('button', { name: /^Seçilenleri teklif listesine ekle/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Ürünler\s+Bütün ürün grupları\./ })).toBeTruthy()
  })
})

describe('karşılaştır sayfası: tablodaki "Ekle" eylemi (KS-14)', () => {
  it('her sütunda "Teklif listesine ekle" ve "Kaldır"; Ekle yalnız o modeli iki dilin adı ve adresiyle listeye ekler', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur()
    const l = listeKur()
    render(l.sar(await Sayfa(ozellik('tr'))))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    const tablo = within(screen.getByRole('table'))
    expect(tablo.getAllByRole('button', { name: /^Kaldır: Lineo [AB]$/ })).toHaveLength(2)
    const eklemeler = tablo.getAllByRole('button', { name: 'Teklif listesine ekle' })
    expect(eklemeler).toHaveLength(2)
    fireEvent.click(eklemeler[1] as HTMLElement)
    expect(l.ekle).toHaveBeenCalledTimes(1)
    expect(l.ekle).toHaveBeenCalledWith(expect.objectContaining({ sku: 'VRT-2', adlar: { tr: 'Lineo B', en: 'Lineo B EN' }, adresler: { tr: '/tr/urunler/VRT-2', en: '/en/products/VRT-2' } }))
    expect(depodakiler()).toEqual([])
  })

  it('listedeki model "Listede" yazar; basınca ikinci kez eklenmez, liste paneli açılır', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur()
    const l = listeKur(['VRT-1'])
    render(l.sar(await Sayfa(ozellik('tr'))))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    const tablo = within(screen.getByRole('table'))
    expect(tablo.getAllByRole('button', { name: 'Listede' })).toHaveLength(1)
    expect(tablo.getAllByRole('button', { name: 'Teklif listesine ekle' })).toHaveLength(1)
    fireEvent.click(tablo.getByRole('button', { name: 'Listede' }))
    expect(l.ekle).not.toHaveBeenCalled()
    expect(l.ayarla).toHaveBeenCalledWith(true)
  })

  it('kabuk liste bağlamı yoksa tabloda yalnız "Kaldır" kalır (ölü düğme çizilmez)', async () => {
    sahte.sorgu.deger = 'skuler=VRT-1,VRT-2'
    agKur()
    render(await Sayfa(ozellik('tr')))
    await waitFor(() => expect(screen.getByRole('table')).toBeTruthy())
    const tablo = within(screen.getByRole('table'))
    expect(tablo.queryByRole('button', { name: 'Teklif listesine ekle' })).toBeNull()
    expect(tablo.getAllByRole('button', { name: /^Kaldır: Lineo [AB]$/ })).toHaveLength(2)
  })
})
