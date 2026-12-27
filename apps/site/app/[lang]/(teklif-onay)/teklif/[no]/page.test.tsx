import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ORNEK } from '@/components/teklif-onay/teklif-onay.fikstur'
import type { TeklifOkumaSonucu } from '@/lib/teklif/onay/oku'
import TeklifOnayYok from './not-found'
import TeklifOnayRotasi, { dynamic, generateMetadata } from './page'

/**
 * STS-52 (TSR-200): `/tr/teklif/{no}` ve `/en/quote/{no}` (EN adres içeride bu klasöre yazılır, `lib/rota/ic-yazim.ts`).
 * Sayfa gerçek çağrılır; yalnız `next/navigation` (404 atış olur), satış kipi okuması ve sağlayıcı sınırı sahtedir. GERÇEK
 * `teklifOku` HER istekte `yok` döner (sağlayıcı bu PR'da bağlı değil): ucu olmayan sayfa canlıda 404 verir; bulunan teklifin
 * çizimi görünüm testlerinde (`components/teklif-onay`) ve burada sahte sağlayıcı sonucuyla kanıtlanır.
 */
const durum = vi.hoisted(() => ({
  params: { lang: 'tr' } as { lang: string },
  satisKipiAcik: false,
  sonuc: null as unknown,
  gercekOku: true,
}))

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useParams: () => durum.params,
}))

vi.mock('@/lib/kip/satis-kipi', () => ({
  satisKipiYukle: vi.fn(async () => ({ acik: durum.satisKipiAcik, damga: null })),
}))

vi.mock('@/lib/teklif/onay/oku', async (aslinda) => {
  const gercek = await aslinda<typeof import('@/lib/teklif/onay/oku')>()
  return {
    ...gercek,
    teklifOku: vi.fn(async (girdi: Parameters<typeof gercek.teklifOku>[0]) => (durum.gercekOku ? gercek.teklifOku(girdi) : (durum.sonuc as TeklifOkumaSonucu))),
  }
})

vi.setConfig({ testTimeout: 30_000 })

beforeEach(() => {
  durum.params = { lang: 'tr' }
  durum.satisKipiAcik = false
  durum.sonuc = null
  durum.gercekOku = true
  vi.stubGlobal('fetch', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const ozellikler = (lang: string, no = 'TK-2026-0001', sorgu: Record<string, string | string[] | undefined> = { k: 'belirtec' }) => ({
  params: Promise.resolve({ lang, no }),
  searchParams: Promise.resolve(sorgu),
})

describe('TO-25: bulunamadı (HTTP 404) — sağlayıcı bağlı değilken sayfa her istekte 404 verir', () => {
  it('geçerli numara ve belirteçle bile notFound atar (ucu olmayan sayfa canlıda 404)', async () => {
    await expect(TeklifOnayRotasi(ozellikler('tr'))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(TeklifOnayRotasi(ozellikler('en'))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('belirteçsiz, bozuk numaralı ve geçersiz dilli istek de 404; ağ çağrısı yok', async () => {
    await expect(TeklifOnayRotasi(ozellikler('tr', 'TK-2026-0001', {}))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(TeklifOnayRotasi(ozellikler('tr', '../x'))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(TeklifOnayRotasi(ozellikler('de'))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('kayıtsız bir teklifin sayfası 404 gövdesinde "Teklif bulunamadı" + açıklama + "Destek" düğmesi çizer (TR)', () => {
    render(<TeklifOnayYok />)
    expect(screen.getByRole('heading', { level: 1, name: 'Teklif bulunamadı' })).toBeTruthy()
    expect(screen.getByText('Bağlantı eksik ya da geçersiz olabilir. Teklifi gönderen firmaya sorun.')).toBeTruthy()
    const destek = screen.getByRole('link', { name: 'Destek' })
    expect(destek.getAttribute('href')).toBe('/tr/destek')
  })

  it('EN: "Quotation not found" ve /en/support', () => {
    durum.params = { lang: 'en' }
    render(<TeklifOnayYok />)
    expect(screen.getByRole('heading', { level: 1, name: 'Quotation not found' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Support' }).getAttribute('href')).toBe('/en/support')
  })

  it('404 gövdesi erişilebilir (axe)', async () => {
    const { container } = render(<TeklifOnayYok />)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('sayfa ayarları', () => {
  it('her istekte çizilir (kişisel, belirteçli) ve arama motoruna girmez', async () => {
    expect(dynamic).toBe('force-dynamic')
    const meta = await generateMetadata({ params: Promise.resolve({ lang: 'tr', no: 'TK-1' }) })
    expect(meta.robots).toEqual({ index: false, follow: false })
    expect(meta.title).toBe('Teklifiniz')
    const en = await generateMetadata({ params: Promise.resolve({ lang: 'en', no: 'TK-1' }) })
    expect(en.title).toBe('Your quotation')
    expect(await generateMetadata({ params: Promise.resolve({ lang: 'xx', no: 'TK-1' }) })).toEqual({})
  })
})

describe('sağlayıcı bağlandığında (sahte sonuçla): sayfa görünümü çizer', () => {
  beforeEach(() => {
    durum.gercekOku = false
  })

  it('bulunan teklif çizilir; satış kipi kapalıyken tüketici onayları çıkmaz (B2B akışı)', async () => {
    durum.sonuc = { tur: 'bulundu', gorunum: { ...ORNEK, tuketiciMi: true } } satisfies TeklifOkumaSonucu
    const sayfa = await TeklifOnayRotasi(ozellikler('tr'))
    render(sayfa)
    const kutu = document.querySelector('[data-onay-kutu]') as HTMLElement
    expect(within(kutu).getByRole('button', { name: 'Teklifi kabul et' })).toBeTruthy()
    expect(document.querySelector('header[data-parca="MusteriPortalBaslik"]')).toBeNull()
    expect(document.querySelector('[data-tuketici-onay]')).toBeNull()
  })

  it('S-7 (TO3-30): belge dili rota dilini ezer: /tr rotasında belgeDil "en" ise sayfa İngilizce çizilir ve kök lang en olur; belgeDil yoksa rota dili kalır', async () => {
    durum.sonuc = { tur: 'bulundu', gorunum: { ...ORNEK, belgeDil: 'en' } } satisfies TeklifOkumaSonucu
    render(await TeklifOnayRotasi(ozellikler('tr')))
    expect(document.querySelector('[data-teklif-onay]')?.getAttribute('lang')).toBe('en')
    expect(screen.getByRole('button', { name: 'Accept quotation' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Your quotation' })).toBeTruthy()
    cleanup()
    durum.sonuc = { tur: 'bulundu', gorunum: { ...ORNEK, belgeDil: null } } satisfies TeklifOkumaSonucu
    render(await TeklifOnayRotasi(ozellikler('tr')))
    expect(document.querySelector('[data-teklif-onay]')?.getAttribute('lang')).toBe('tr')
    expect(screen.getByRole('heading', { level: 1, name: 'Teklifiniz' })).toBeTruthy()
  })

  it('kırıntıdaki Anasayfa bağlantısı sayfa diline göredir', async () => {
    durum.sonuc = { tur: 'bulundu', gorunum: ORNEK } satisfies TeklifOkumaSonucu
    render(await TeklifOnayRotasi(ozellikler('en')))
    expect(screen.getAllByRole('link', { name: 'Home' })[0]?.getAttribute('href')).toBe('/en')
  })

  it('satış kipi AÇIKKEN tüketici alıcıya iki onay ve yasal bağlantılar (rota tablosundan) çizilir', async () => {
    durum.satisKipiAcik = true
    durum.sonuc = { tur: 'bulundu', gorunum: { ...ORNEK, tuketiciMi: true } } satisfies TeklifOkumaSonucu
    render(await TeklifOnayRotasi(ozellikler('tr')))
    fireEvent.click(screen.getByRole('button', { name: 'Teklifi kabul et' }))
    const onay = document.querySelector('[data-tuketici-onay]') as HTMLElement
    expect(within(onay).getAllByRole('checkbox')).toHaveLength(2)
    expect(within(onay).getByRole('link', { name: 'Ön bilgilendirme formunu' }).getAttribute('href')).toBe('/tr/yasal/on-bilgilendirme')
    expect(within(onay).getByRole('link', { name: 'Mesafeli satış sözleşmesini' }).getAttribute('href')).toBe('/tr/yasal/mesafeli-satis')
  })

  it('EN sayfa: İngilizce metin; bugünün tarihi Türkiye gününden gelir (süre hesabı sayfada)', async () => {
    durum.sonuc = { tur: 'bulundu', gorunum: { ...ORNEK, gecerlilik: '2999-01-01' } } satisfies TeklifOkumaSonucu
    render(await TeklifOnayRotasi(ozellikler('en')))
    expect(screen.getByRole('button', { name: 'Accept quotation' })).toBeTruthy()
    expect(document.querySelector('[data-onay-kutu] [data-uyari-bandi]')).toBeNull()
  })

  it('süresi geçmiş teklif sayfada gerçek saatle kapalı görünür (bugün prop değil sayfa hesabıdır)', async () => {
    durum.sonuc = { tur: 'bulundu', gorunum: { ...ORNEK, gecerlilik: '2000-01-01' } } satisfies TeklifOkumaSonucu
    render(await TeklifOnayRotasi(ozellikler('tr')))
    const kutu = document.querySelector('[data-onay-kutu]') as HTMLElement
    expect(kutu.textContent).toContain('Bu teklif işlem almıyor')
  })

  it('sayfa uç bayrağını kapalı geçirir ve eylem vermez: kabul formundan kod gönderilirse kapalı uyarısı çıkar', async () => {
    durum.sonuc = { tur: 'bulundu', gorunum: ORNEK } satisfies TeklifOkumaSonucu
    render(await TeklifOnayRotasi(ozellikler('tr')))
    fireEvent.click(screen.getByRole('button', { name: 'Teklifi kabul et' }))
    fireEvent.change(screen.getByLabelText(/Adınız soyadınız/), { target: { value: 'Ali Veli' } })
    fireEvent.click(screen.getByRole('button', { name: 'Kod gönder' }))
    expect(await screen.findByText('Gönderim henüz açık değil')).toBeTruthy()
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('STS-84: önizleme örneği (?ornek=1), yalnız canlı olmayan yayında', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  const ornekSorgu = { ornek: '1' }

  it('önizlemede ?ornek=1 prototipin örnek teklifini çizer; sağlayıcı ÇAĞRILMAZ, ağ çağrısı yok, satış kipi okunmaz', async () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    const { teklifOku } = await import('@/lib/teklif/onay/oku')
    const { satisKipiYukle } = await import('@/lib/kip/satis-kipi')
    vi.mocked(teklifOku).mockClear()
    vi.mocked(satisKipiYukle).mockClear()
    render(await TeklifOnayRotasi(ozellikler('tr', 'TK20260002', ornekSorgu)))
    expect(screen.getAllByText(/TK20260002/).length).toBeGreaterThan(0)
    expect(screen.getAllByText('14.976,58 ₺').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/14 gün/).length).toBeGreaterThan(0)
    expect(teklifOku).not.toHaveBeenCalled()
    expect(satisKipiYukle).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('örnekte A4 belge prototipteki gibi ÇİZİLİR (yer tutucu yok): örnek künye, fiyatsız kalem 0,00; gerçek yolda belge künyesiz kapalı kalır', async () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    const { container } = render(await TeklifOnayRotasi(ozellikler('tr', 'TK20260002', ornekSorgu)))
    expect(container.querySelector('[data-belge-yok]')).toBeNull()
    expect(container.querySelector('[data-belge-onizleme]')?.textContent).toContain('VentHub Havalandırma Sistemleri A.Ş.')
    expect(container.querySelector('[data-belge-onizleme]')?.textContent).toContain('Genel toplam')
  })

  it('adresteki {no} örnekte YANSIMAZ: farklı numara aynı örnek çıktıyı verir (numara varlığı sızmaz)', async () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    render(await TeklifOnayRotasi(ozellikler('tr', 'BASKA-NO-77', ornekSorgu)))
    expect(document.body.textContent).not.toContain('BASKA-NO-77')
    expect(screen.getAllByText(/TK20260002/).length).toBeGreaterThan(0)
  })

  it('EN örnek: İngilizce metinle çizilir; sağlayıcı çağrılmaz', async () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    const { teklifOku } = await import('@/lib/teklif/onay/oku')
    vi.mocked(teklifOku).mockClear()
    render(await TeklifOnayRotasi(ozellikler('en', 'TK20260002', ornekSorgu)))
    expect(screen.getByRole('button', { name: 'Accept quotation' })).toBeTruthy()
    expect(teklifOku).not.toHaveBeenCalled()
  })

  it('örnekte kabul düğmesi "Gönderim henüz açık değil" der; sahte başarı yok', async () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    render(await TeklifOnayRotasi(ozellikler('tr', 'TK20260002', ornekSorgu)))
    fireEvent.click(screen.getByRole('button', { name: 'Teklifi kabul et' }))
    fireEvent.change(screen.getByLabelText(/Adınız soyadınız/), { target: { value: 'Ali Veli' } })
    fireEvent.click(screen.getByRole('button', { name: 'Kod gönder' }))
    expect(await screen.findByText('Gönderim henüz açık değil')).toBeTruthy()
    expect(screen.queryByText('Teklifi kabul ettiniz')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('CANLI yayında ?ornek=1 de 404 verir: belirteç yokken sağlayıcıya hiç gidilmez, belirteç varken bile örnek çizilmez', async () => {
    vi.stubEnv('VENTHUB_YAYIN', 'canli')
    const { teklifOku } = await import('@/lib/teklif/onay/oku')
    vi.mocked(teklifOku).mockClear()
    await expect(TeklifOnayRotasi(ozellikler('tr', 'TK20260002', ornekSorgu))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(teklifOku).toHaveBeenCalledTimes(0)
    // Belirteç verilirse gerçek akış işler (sağlayıcı bağlı değil: 404); örnek dalı yine devreye GİRMEZ.
    await expect(TeklifOnayRotasi(ozellikler('tr', 'TK20260002', { ornek: '1', k: 'belirtec' }))).rejects.toThrow('NEXT_NOT_FOUND')
    expect(teklifOku).toHaveBeenCalledTimes(1)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('önizlemede de parametresiz, ornek=0/2/true ya da dizi değerli istek örneğe girmez: 404', async () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    await expect(TeklifOnayRotasi(ozellikler('tr', 'TK20260002', {}))).rejects.toThrow('NEXT_NOT_FOUND')
    for (const ornek of ['0', '2', 'true', ''] as const) {
      await expect(TeklifOnayRotasi(ozellikler('tr', 'TK20260002', { ornek }))).rejects.toThrow('NEXT_NOT_FOUND')
    }
    await expect(TeklifOnayRotasi(ozellikler('tr', 'TK20260002', { ornek: ['1', '1'] }))).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(TeklifOnayRotasi(ozellikler('de', 'TK20260002', ornekSorgu))).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('STS-92 + OPS kararı 26 Aralık: örnek sayfada belge önizleme ALANI sağ sütunda durur ve prototipteki gibi ÇİZİLİR (örnek künye, belgenin kendi künye şeridiyle); TR ve EN', async () => {
    vi.stubEnv('VENTHUB_YAYIN', '')
    for (const [lang, ad] of [['tr', 'Teklif belgesi'], ['en', 'Quotation document']] as const) {
      render(await TeklifOnayRotasi(ozellikler(lang, 'TK20260002', ornekSorgu)))
      const onizleme = document.querySelector('[data-belge-onizleme]') as HTMLElement
      expect(onizleme.getAttribute('aria-label')).toBe(ad)
      expect(onizleme.querySelector('.vh-bc-onizle')).not.toBeNull()
      expect(onizleme.querySelector('[data-belge-yok]')).toBeNull()
      expect(onizleme.querySelector('iframe')).toBeNull()
      expect(onizleme.textContent).toContain('VentHub Havalandırma Sistemleri A.Ş.')
      cleanup()
    }
  })

  it('STS-92: bulunan (sahte sağlayıcı) teklifte de künye gelene dek belge çizilmez ("Henüz açık değil")', async () => {
    durum.gercekOku = false
    durum.sonuc = { tur: 'bulundu', gorunum: ORNEK } satisfies TeklifOkumaSonucu
    render(await TeklifOnayRotasi(ozellikler('tr')))
    expect(document.querySelector('[data-belge-onizleme] .vh-bc-onizle')).toBeNull()
    expect(document.querySelector('[data-belge-onizleme]')?.textContent).toContain('Henüz açık değil')
  })

  it('sayfa her durumda noindex (meta robots)', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ lang: 'tr', no: 'TK20260002' }) })
    expect(meta.robots).toEqual({ index: false, follow: false })
  })
})
