import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import type { KarsilastirVerisi } from '@/lib/katalog/sayfa/karsilastir'
import { KIYAS_ANAHTARI, kiyasDeposu, type KiyasKalemi } from '@/lib/teklif/kiyas-deposu'
import { bantAyariDilden } from './dilden-metin'
import { KabukKiyasSaglayici, SiteShell, type KabukKiyasi } from './index'
import { kiyasPaneliGenisligi } from './kiyas-paneli'

/**
 * URN-327 (KP-1…KP-20): kabuğun kıyas tepsisi ve sağdan açılan kıyas paneli. Gerçek olan: kabuk, tepsi, DS `Panel`, kıyas sayfasının gövdesi ve veri ucu
 * (panel kipi), tarayıcı kıyas deposu (`vh-kiyas`). Sahte olan yalnız ağ (`/api/karsilastir` yanıtı), yönlendirici ve sayfa adresi.
 */

const sahte = vi.hoisted(() => ({
  yol: { deger: '/tr' },
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  yuklenen: { sayi: 0 },
}))
vi.mock('next/navigation', () => ({
  usePathname: () => sahte.yol.deger,
  useRouter: () => ({ push: sahte.push, replace: sahte.replace, back: sahte.back }),
  useSearchParams: () => new URLSearchParams(''),
}))
// Panel gövdesinin modülü ilk içe aktarıldığında sayar: "açılmadan yüklenmez" (KP-8) bununla ölçülür.
vi.mock('./kiyas-paneli-icerik', async (orijinal) => {
  sahte.yuklenen.sayi += 1
  return await orijinal()
})

const s = sozluk('tr')
/** Kaldır düğmesinin adı modelle birlikte yazılır ("Kaldır: Lineo A"). */
const KALDIR = new RegExp(`^${s['karsilastir.kaldir-ad'].replace('{ad}', '')}`)
// Panel gövdesinin ağır bağımlılık ağacı (kıyas sayfası gövdesi, veri ucu, tablo, eğri) ilk açılışta dönüştürülür; yüklü koşuda bu tek içe aktarma waitFor ve findBy'ın 1 sn sınırını aşıp
// "cekilen [] kaldı" kırmızısı veriyordu (URN-424). Isıtma, panel gövdesi modülünü (KP-8 sayacı) içe aktarmaz; süre yükseltilmedi, beklenti gevşetilmedi.
beforeAll(async () => {
  await import('@/app/[lang]/(vitrin)/[bolum]/_bilesen/karsilastir-ucu')
}, 60_000)

const MODELLER: Record<string, { ad: string; debi: string }> = {
  'VRT-1': { ad: 'Lineo A', debi: '260 m³/h' },
  'VRT-2': { ad: 'Lineo B', debi: '320 m³/h' },
  'VRT-3': { ad: 'Lineo C', debi: '400 m³/h' },
  'VRT-4': { ad: 'Lineo D', debi: '500 m³/h' },
}

/** `/api/karsilastir`ın gerçek yanıt biçimi: iki satır, yalnız "Debi" farklı (fark seçicisi çıkar). */
function yanit(url: string): KarsilastirVerisi {
  const u = new URL(url, 'http://yerel.test')
  const skuler = (u.searchParams.get('skuler') ?? '').split(',').filter((k) => MODELLER[k] !== undefined)
  const modeller = skuler.map((sku) => ({
    sku,
    ad: MODELLER[sku]?.ad ?? sku,
    adlar: { tr: MODELLER[sku]?.ad ?? null, en: null },
    adresler: { tr: `/tr/urunler/${sku}`, en: `/en/products/${sku}` },
    marka: 'Vortice',
  }))
  return {
    modeller,
    grup: { ad: 'Konut Havalandırma', href: '/tr/urunler/konut' },
    satirlar:
      modeller.length >= 2
        ? [
            { grup: 'Elektrik', ad: 'Debi', degerler: skuler.map((k) => MODELLER[k]?.debi ?? null) },
            { grup: 'Elektrik', ad: 'Gerilim', degerler: skuler.map(() => '230 V') },
          ]
        : [],
    farkYok: false,
    oneri:
      modeller.length === 1
        ? Object.keys(MODELLER)
            .filter((k) => !skuler.includes(k))
            .slice(0, 2)
            .map((k) => ({ sku: k, ad: MODELLER[k]?.ad ?? k, ozet: MODELLER[k]?.debi ?? '', adlar: { tr: MODELLER[k]?.ad ?? null, en: null } }))
        : [],
    ...(modeller.length === 1 ? { seri: { ad: 'Lineo Quiet', href: '/tr/urunler/lineo' } } : {}),
  }
}

const cekilen: string[] = []
function agKur(tepki: (url: string) => Response | Promise<Response> = (url) => Response.json({ durum: 'ok', veri: yanit(url) })) {
  const f = vi.fn(async (girdi: RequestInfo | URL) => {
    const url = String(girdi)
    // Fan eğrileri tablodan sonra ayrı istekle gelir (URN-447); ana istek sayımına girmez.
    if (url.includes('parca=egri')) {
      const skuler = (new URL(url, 'http://yerel.test').searchParams.get('skuler') ?? '').split(',')
      return Response.json({ durum: 'ok', egriler: skuler.map((sku) => ({ sku, kademeler: [{ ad: 'en yüksek hız', pq: [[0, 300], [500, 0]] }] })) })
    }
    cekilen.push(url)
    return tepki(url)
  })
  vi.stubGlobal('fetch', f)
  return f
}

function telefon() {
  vi.stubGlobal('matchMedia', (sorgu: string) => ({ matches: sorgu.includes('max-width'), media: sorgu, addEventListener: () => {}, removeEventListener: () => {} }))
}

/** jsdom yerleşim hesaplamaz: Tab tuzağı ve ilk öğeye odak `offsetParent`a bakar; görünür öğe sayılması için üst öğeyi verir. */
const OFFSET_ASIL = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')
function gorunurYap() {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get(this: HTMLElement) {
      return this.parentElement
    },
  })
}

function depoyaYaz(skuler: string[]) {
  localStorage.setItem(
    KIYAS_ANAHTARI,
    JSON.stringify({ t: Date.now() - 1000, L: skuler, B: Object.fromEntries(skuler.map((k) => [k, { ad_tr: MODELLER[k]?.ad ?? k, ad_en: null }])) }),
  )
}
const depoListesi = () => kiyasDeposu().al().map((k) => k.sku)

/** TeklifKabugu gibi: gerçek kıyas deposu kabuğa bağlı; panel ve tepsi aynı depoyu okur ve yazar (KP-13). */
function GercekKabuk({ bant = bantAyariDilden('tr'), ek = {} }: { bant?: ReturnType<typeof bantAyariDilden>; ek?: Partial<KabukKiyasi> }) {
  const [depo] = useState(() => kiyasDeposu())
  const [kalemler, setKalemler] = useState<KiyasKalemi[]>([])
  useEffect(() => {
    const oku = () => setKalemler(depo.al())
    oku()
    return depo.abone(oku)
  }, [depo])
  const kiyas: KabukKiyasi = {
    ogeler: kalemler.map((k) => ({ sku: k.sku, ad: k.ad_tr ?? k.sku })),
    cevir: depo.cevir,
    temizle: depo.temizle,
    ...ek,
  }
  return (
    <KabukKiyasSaglayici kiyas={kiyas}>
      <SiteShell bant={bant}>
        <main id="icerik">
          <h1>Sayfa</h1>
          <section id="k-modeller" hidden />
        </main>
      </SiteShell>
    </KabukKiyasSaglayici>
  )
}
/** "Model bölümü" olmayan sayfa (KP-6: bölüm yoksa modelin serisi açılır). */
function BolumsuzKabuk() {
  const [depo] = useState(() => kiyasDeposu())
  const [kalemler, setKalemler] = useState<KiyasKalemi[]>([])
  useEffect(() => {
    const oku = () => setKalemler(depo.al())
    oku()
    return depo.abone(oku)
  }, [depo])
  return (
    <KabukKiyasSaglayici kiyas={{ ogeler: kalemler.map((k) => ({ sku: k.sku, ad: k.ad_tr ?? k.sku })), cevir: depo.cevir, temizle: depo.temizle }}>
      <SiteShell bant={bantAyariDilden('tr')}>
        <main id="icerik">
          <h1>Sayfa</h1>
        </main>
      </SiteShell>
    </KabukKiyasSaglayici>
  )
}

const tepsi = () => document.querySelector<HTMLElement>('[data-kiyas-tepsi]')
const pay = () => document.querySelector('[data-kiyas-pay]')
const kiyaslaDugmesi = () => within(tepsi()!).getByRole('button', { name: s['ds.kaydir-kiyasla'] })
const panel = () => screen.queryByRole('dialog')
const perde = () => document.querySelector<HTMLElement>('div[aria-hidden="true"][style*="position: fixed"]')

async function paneliAc() {
  const d = kiyaslaDugmesi()
  act(() => d.focus())
  fireEvent.click(d)
  const pencere = await screen.findByRole('dialog')
  return { d, pencere }
}

beforeEach(() => {
  localStorage.clear()
  cekilen.length = 0
  sahte.yol.deger = '/tr'
  sahte.push.mockReset()
  sahte.replace.mockReset()
  sahte.back.mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
  document.body.style.overflow = ''
  if (OFFSET_ASIL) Object.defineProperty(HTMLElement.prototype, 'offsetParent', OFFSET_ASIL)
  else Reflect.deleteProperty(HTMLElement.prototype, 'offsetParent')
})

describe('KP-9: panel genişliği', () => {
  it('boşken ve tek modelde 520; 2+ modelde 48 + 160 + model × 220', () => {
    expect([0, 1].map(kiyasPaneliGenisligi)).toEqual([520, 520])
    expect([2, 3, 4].map(kiyasPaneliGenisligi)).toEqual([648, 868, 1088])
  })
})

describe('KP-8: panel yalnız açılınca yüklenir, adres değişmez', () => {
  it('"Kıyasla"ya basılana kadar panel gövdesi modülü içe aktarılmaz, basınca yüklenir; sayfa adresi ve yönlendirici dokunulmaz', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign, href: 'http://yerel.test/tr' })
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    expect(sahte.yuklenen.sayi).toBe(0)
    expect(panel()).toBeNull()
    expect(cekilen).toEqual([])
    await paneliAc()
    expect(sahte.yuklenen.sayi).toBe(1)
    await waitFor(() => expect(cekilen).toEqual(['/api/karsilastir?skuler=VRT-1%2CVRT-2&lang=tr']))
    expect(assign).not.toHaveBeenCalled()
    expect(sahte.push).not.toHaveBeenCalled()
    expect(sahte.replace).not.toHaveBeenCalled()
    expect(window.location.href).toBe('http://yerel.test/tr')
  })

  it('panel başlığı "n modeli karşılaştır", alt yazısı sözlükten; gövde kıyas sayfasının aynı tablosu (Debi satırı, Kaldır)', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2', 'VRT-3'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    expect(pencere.getAttribute('aria-label')).toBe(s['ds.kars-n-model'].replace('{n}', '3'))
    expect(within(pencere).getByText(s['t.en-cok-4-model-ayni-kategoriden'])).toBeTruthy()
    expect(await within(pencere).findByText('Debi', { selector: 'th' })).toBeTruthy()
    expect(within(pencere).getAllByRole('button', { name: KALDIR })).toHaveLength(3)
    // Panelde sayfa başlığı, konum şeridi, "Geri dön" ve ikinci <main> yok.
    expect(pencere.querySelector('main')).toBeNull()
    expect(within(pencere).queryByRole('button', { name: s['t.geri-don'] })).toBeNull()
  })
})

describe('KP-10: açılış sekmesi', () => {
  it('fark varsa "Yalnız farklar" seçili açılır ve yalnız farklı satır görünür; "Tüm satırlar" hepsini gösterir', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    const fark = await within(pencere).findByRole('tab', { name: s['ds.kars-yalniz-fark'].replace('{n}', '1') })
    expect(fark.getAttribute('aria-selected')).toBe('true')
    expect(within(pencere).getByText('Debi', { selector: 'th' })).toBeTruthy()
    expect(within(pencere).queryByText('Gerilim')).toBeNull()
    fireEvent.click(within(pencere).getByRole('tab', { name: s['ds.kars-tum-satir'].replace('{n}', '2') }))
    expect(within(pencere).getByText('Gerilim')).toBeTruthy()
  })

  it('hiçbir satır farklı değilse sekme çıkmaz ve "kayıtlı değerler aynı" iletisi çıkar', async () => {
    agKur((url) => {
      const v = yanit(url)
      return Response.json({ durum: 'ok', veri: { ...v, farkYok: true, satirlar: v.satirlar.map((x) => ({ ...x, degerler: x.degerler.map(() => '1') })) } })
    })
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    expect(await within(pencere).findByText(s['t.secilen-modellerin-kayitli-degerleri-ayni'])).toBeTruthy()
    expect(within(pencere).queryByRole('tab')).toBeNull()
  })
})

describe('KP-15, KP-16, KP-17: kapatma ve odak', () => {
  it('Esc kapatır; kıyas listesi ve tepsi KALIR; odak "Kıyasla" düğmesine döner', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { d } = await paneliAc()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(panel()).toBeNull())
    expect(depoListesi()).toEqual(['VRT-1', 'VRT-2'])
    expect(tepsi()).not.toBeNull()
    expect(document.activeElement).toBe(d)
    expect(d).toBe(kiyaslaDugmesi())
  })

  it('perdeye (panel dışına) tıklayınca kapatır; liste ve tepsi kalır, odak "Kıyasla"ya döner', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { d } = await paneliAc()
    fireEvent.click(perde()!)
    await waitFor(() => expect(panel()).toBeNull())
    expect(depoListesi()).toEqual(['VRT-1', 'VRT-2'])
    expect(tepsi()).not.toBeNull()
    expect(document.activeElement).toBe(d)
  })

  it('✕ kapatır; liste ve tepsi kalır, odak "Kıyasla"ya döner', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { d, pencere } = await paneliAc()
    fireEvent.click(within(pencere).getByRole('button', { name: s['t.kapat'] }))
    await waitFor(() => expect(panel()).toBeNull())
    expect(depoListesi()).toEqual(['VRT-1', 'VRT-2'])
    expect(tepsi()).not.toBeNull()
    expect(document.activeElement).toBe(d)
  })

  it('açılışta odak panelin kendisine (diyalog kapsayıcısı) geçer (prototip, KP-16)', async () => {
    gorunurYap()
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    await waitFor(() => expect(document.activeElement).toBe(pencere))
  })

  it('Tab panelin içinde döner: son odaklanabilir öğeden Tab ilk öğeye, ilkten Shift+Tab sona gider', async () => {
    gorunurYap()
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    await within(pencere).findByText('Debi', { selector: 'th' })
    const odaklanabilir = [...pencere.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
    const ilk = odaklanabilir[0]!
    const son = odaklanabilir[odaklanabilir.length - 1]!
    expect(ilk).not.toBe(son)
    act(() => son.focus())
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(ilk)
    act(() => ilk.focus())
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(son)
  })
})

describe('URN-447: panelde fan eğrisi girdisi', () => {
  it('debi yazılıyken Esc ve ✕ sormadan kapatır (kaydedilen form değil); kıyas listesi kalır', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    const debi = await within(pencere).findByRole('textbox', { name: s['t.debi'] })
    act(() => debi.focus())
    fireEvent.change(debi, { target: { value: '400' } })
    fireEvent.click(within(pencere).getByRole('button', { name: s['t.kapat'] }))
    await waitFor(() => expect(panel()).toBeNull())
    expect(depoListesi()).toEqual(['VRT-1', 'VRT-2'])
  })

  it('ölçü çizimi büyük açılıyken Esc yalnız çizimi ilgilendirir, panel açık kalır; yeni sekme bağlantısı paneli kapatmaz', async () => {
    agKur((url) =>
      Response.json({
        durum: 'ok',
        veri: {
          ...yanit(url),
          olcu: {
            grup: 'Boyut ve ağırlık',
            sira: 1,
            cizimsiz: [],
            bolumler: [{ cizimler: [{ src: 'https://medya.venthub.com.tr/olcu/a.png', konum: { A: [0.1, 0.2] }, ek: {} }], seriAdi: 'Lineo', birim: 'mm', uye: [0, 1], satirlar: [{ harf: 'A', degerler: ['210', '230'] }] }],
          },
        },
      }),
    )
    depoyaYaz(['VRT-1', 'VRT-2'])
    const gezinme = (e: Event) => e.preventDefault()
    document.addEventListener('click', gezinme)
    try {
      render(<GercekKabuk />)
      await waitFor(() => expect(tepsi()).not.toBeNull())
      const { pencere } = await paneliAc()
      fireEvent.click(await within(pencere).findByRole('button', { name: new RegExp(`^${s['ds.olculer']}`) }))
      fireEvent.click(within(pencere).getByRole('button', { name: s['karsilastir.buyuk-ac'] }))
      const buyuk = pencere.querySelector('dialog')!
      fireEvent.keyDown(buyuk, { key: 'Escape' })
      fireEvent.click(within(buyuk).getByText(s['karsilastir.yeni-sekme']))
      expect(pencere.isConnected).toBe(true)
      expect(document.querySelector('[data-panel-govde]')).not.toBeNull()
    } finally {
      document.removeEventListener('click', gezinme)
    }
  })
})

describe('KP-13: panelde kaldırma tepsiyle eşzamanlı', () => {
  it('2 modelden biri kaldırılınca tepsi 1 modele iner; panel "Bir model daha seçin", aynı seriden öneri ve seriye dön gösterir; öneri 2. modeli ekler', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    await within(pencere).findByText('Debi', { selector: 'th' })
    fireEvent.click(within(pencere).getAllByRole('button', { name: KALDIR })[0]!)
    // Panel ve tepsi aynı depodan: kaldırılan model ikisinde de yok.
    await within(pencere).findByText(s['t.bir-model-daha-secin'])
    expect(depoListesi()).toEqual(['VRT-2'])
    expect(within(tepsi()!).getAllByRole('button', { name: /kıyastan/i })).toHaveLength(1)
    expect(pencere.getAttribute('aria-label')).toBe(s['t.karsilastirma'])
    const oneri = within(pencere).getByRole('button', { name: /^\+ Lineo A/ })
    expect(oneri).toBeTruthy()
    expect(within(pencere).getByRole('link', { name: /Lineo Quiet/ }).getAttribute('href')).toBe('/tr/urunler/lineo')
    // Öneri ikinci modeli ekler: tablo geri gelir.
    fireEvent.click(oneri)
    await within(pencere).findByText('Debi', { selector: 'th' })
    expect(depoListesi()).toEqual(['VRT-2', 'VRT-1'])
  })

  it('"Seçimi temizle" listeyi boşaltır ve paneli kapatır (masaüstü)', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    fireEvent.click(await within(pencere).findByRole('button', { name: s['t.secimi-temizle'] }))
    await waitFor(() => expect(panel()).toBeNull())
    expect(depoListesi()).toEqual([])
    expect(tepsi()).toBeNull()
  })
})

describe('KP-14: panelin sonundaki "Sırada ne var?" bandı', () => {
  it('"Ürünler" eylemi var; tam kıyas sayfasına giden bağlantı yok', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    await within(pencere).findByText('Debi', { selector: 'th' })
    expect(within(pencere).getByText(s['ss.sirada'])).toBeTruthy()
    expect(within(pencere).getByRole('button', { name: new RegExp(s['ss.urunler'].replace(/\s*[→↑]\s*$/, '')) })).toBeTruthy()
    expect(pencere.querySelector('a[href*="karsilastir"], a[href*="compare"]')).toBeNull()
  })

  it('panelden sayfa değişince (yol değişince) panel kendiliğinden kapanır', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    const { rerender } = render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    await paneliAc()
    sahte.yol.deger = '/tr/urunler'
    rerender(<GercekKabuk />)
    await waitFor(() => expect(panel()).toBeNull())
    expect(tepsi()).not.toBeNull()
  })

  it('panelden bir sayfaya gidip tarayıcı Geri ile eski yola dönülünce panel kendiliğinden AÇILMAZ', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    const { rerender } = render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    await paneliAc()
    sahte.yol.deger = '/tr/urunler/vrt-1'
    rerender(<GercekKabuk />)
    await waitFor(() => expect(panel()).toBeNull())
    sahte.yol.deger = '/tr'
    rerender(<GercekKabuk />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(panel()).toBeNull()
    expect(tepsi()).not.toBeNull()
  })

  it('paneldeki bağlantıya basmak (adres aynı sayfaya gitse de) paneli kapatır; ctrl/cmd/orta tık kapatmaz', async () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    const gezinme = (e: Event) => e.preventDefault()
    document.addEventListener('click', gezinme)
    try {
      render(<GercekKabuk />)
      await waitFor(() => expect(tepsi()).not.toBeNull())
      const { pencere } = await paneliAc()
      await within(pencere).findByText('Debi', { selector: 'th' })
      fireEvent.click(within(pencere).getAllByRole('button', { name: KALDIR })[0]!)
      const baglanti = await within(pencere).findByRole('link', { name: /Lineo Quiet/ })
      fireEvent.click(baglanti, { ctrlKey: true })
      fireEvent.click(baglanti, { metaKey: true })
      fireEvent.click(baglanti, { button: 1 })
      expect(panel()).not.toBeNull()
      fireEvent.click(baglanti)
      await waitFor(() => expect(panel()).toBeNull())
      expect(tepsi()).not.toBeNull()
      expect(sahte.yol.deger).toBe('/tr')
    } finally {
      document.removeEventListener('click', gezinme)
    }
  })
})

describe('KP-19: telefon', () => {
  it('2 modelde panel alttan açılır, alt çubuk "Temizle" + "Kapat"; gövdede "Seçimi temizle" yok; "Kapat" listeyi korur', async () => {
    telefon()
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    await within(pencere).findByText('Debi', { selector: 'th' })
    const cubukKab = pencere.querySelector<HTMLElement>('[data-kiyas-alt-cubuk]')!
    // Panelin alt bölümünde TAM iki düğme: "Temizle" ve "Kapat" (Panel.eylemler'in eklediği "Vazgeç" yok).
    // K-L3 (URN-387 ek): prototipte iki düğme ALT ALTA, tam genişlik (343x48 @375): Kapat üstte, Temizle altta.
    expect(within(cubukKab.parentElement!).getAllByRole('button').map((b) => b.textContent)).toEqual([s['js.Kapat'], s['js.Temizle']])
    expect(cubukKab.style.flexDirection).toBe('column')
    for (const b of within(cubukKab).getAllByRole('button')) {
      expect(b.style.width).toBe('100%')
      expect(b.style.minHeight).toBe('var(--bosluk-48)')
    }
    expect(pencere.querySelector('[data-panel-eylem]')).toBeNull()
    expect(within(pencere).queryByRole('button', { name: s['t.vazgec'] })).toBeNull()
    const altCubuk = within(cubukKab)
    expect(altCubuk.getByRole('button', { name: s['js.Temizle'] })).toBeTruthy()
    expect(altCubuk.getByRole('button', { name: s['js.Kapat'] })).toBeTruthy()
    expect(within(pencere).queryByRole('button', { name: s['t.secimi-temizle'] })).toBeNull()
    // Telefonda tablo kolonunda yalnız "Kaldır" (KP-11): "Teklif listesine ekle" yok.
    expect(within(pencere).queryByRole('button', { name: s['t.teklif-listesine-ekle'] })).toBeNull()
    fireEvent.click(altCubuk.getByRole('button', { name: s['js.Kapat'] }))
    await waitFor(() => expect(panel()).toBeNull())
    expect(depoListesi()).toEqual(['VRT-1', 'VRT-2'])
  })

  it('alt çubuk "Temizle" listeyi boşaltır ve paneli kapatır', async () => {
    telefon()
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    await within(pencere).findByText('Debi', { selector: 'th' })
    fireEvent.click(within(pencere.querySelector<HTMLElement>('[data-kiyas-alt-cubuk]')!).getByRole('button', { name: s['js.Temizle'] }))
    await waitFor(() => expect(panel()).toBeNull())
    expect(depoListesi()).toEqual([])
    expect(tepsi()).toBeNull()
  })
})

describe('KP-12 hata yolları: panelde ağ yok', () => {
  it('veri alınamazsa panel hata iletisi ve "Tekrar dene" gösterir; kapatılabilir', async () => {
    agKur(() => new Response('hata', { status: 500 }))
    depoyaYaz(['VRT-1', 'VRT-2'])
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    const { pencere } = await paneliAc()
    expect(await within(pencere).findByText(s['karsilastir.hata'])).toBeTruthy()
    expect(within(pencere).getByRole('button', { name: s['tx.tekrar'] })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(panel()).toBeNull())
  })
})

describe('KP-2: kıyas sayfasında tepsi yok', () => {
  it('kıyas sayfasında tepsi ve alt pay çizilmez; başka sayfada çizilir', () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    sahte.yol.deger = bantAyariDilden('tr').adresler?.karsilastir ?? '/tr/karsilastir'
    const { unmount } = render(<GercekKabuk />)
    expect(tepsi()).toBeNull()
    expect(pay()).toBeNull()
    unmount()
    sahte.yol.deger = '/tr'
    render(<GercekKabuk />)
    return waitFor(() => {
      expect(tepsi()).not.toBeNull()
      expect(pay()).not.toBeNull()
    })
  })

  it('İngilizce kıyas sayfasında da gizli', () => {
    agKur()
    depoyaYaz(['VRT-1', 'VRT-2'])
    const bant = bantAyariDilden('en')
    sahte.yol.deger = bant.adresler?.karsilastir ?? '/en/compare'
    render(<GercekKabuk bant={bant} />)
    expect(tepsi()).toBeNull()
  })
})

describe('KP-6: tek modelde "Model ekle"', () => {
  it('sayfada model bölümü varsa ona kaydırır, ağa gitmez', async () => {
    const f = agKur()
    depoyaYaz(['VRT-1'])
    const git = vi.fn()
    window.addEventListener('vh-bolum-git', git)
    render(<GercekKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    fireEvent.click(within(tepsi()!).getByRole('button', { name: s['ds.kiyas-model-ekle'] }))
    window.removeEventListener('vh-bolum-git', git)
    expect(git).toHaveBeenCalledTimes(1)
    expect(f).not.toHaveBeenCalled()
  })

  it('bölüm yoksa modelin serisini açar', async () => {
    agKur()
    depoyaYaz(['VRT-1'])
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    render(<BolumsuzKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    fireEvent.click(within(tepsi()!).getByRole('button', { name: s['ds.kiyas-model-ekle'] }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/tr/urunler/lineo'))
    expect(cekilen).toEqual(['/api/karsilastir?skuler=VRT-1&lang=tr'])
  })

  it('bölüm yok ve ağ yoksa düğme bir şey yapmaz (yanlış sayfaya gitmez)', async () => {
    agKur(() => new Response('hata', { status: 503 }))
    depoyaYaz(['VRT-1'])
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    render(<BolumsuzKabuk />)
    await waitFor(() => expect(tepsi()).not.toBeNull())
    fireEvent.click(within(tepsi()!).getByRole('button', { name: s['ds.kiyas-model-ekle'] }))
    await waitFor(() => expect(cekilen).toHaveLength(1))
    await act(async () => {
      await Promise.resolve()
    })
    expect(assign).not.toHaveBeenCalled()
  })
})
