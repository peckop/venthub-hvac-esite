import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bantAyariDilden } from './dilden-metin'
import { katalogKipiniYaz, ustSayfayiYaz } from './geri-kaydi'
import { SiteShell } from './site-shell'

/**
 * TSR-134: prototipin başlık davranışı (DS `SiteShell` ile aynı kurallar): telefonda iç sayfada geri oku; aşağı kaydırınca
 * başlık ve alt sekme çubuğu gizlenir, yukarı kaydırınca döner. Gerçek düzen, gerçek sözlük.
 */
const yol = vi.hoisted(() => ({ deger: '/tr' as string | null }))
vi.mock('next/navigation', async (gercek) => ({
  ...(await gercek<typeof import('next/navigation')>()),
  usePathname: () => yol.deger,
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  yol.deger = '/tr'
})

const TEMEL = bantAyariDilden('tr')
const ciz = (bant = TEMEL) =>
  render(
    <SiteShell bant={bant}>
      <main id="icerik">Sayfa</main>
    </SiteShell>,
  )
const basliklar = () => screen.getAllByRole('banner') as [HTMLElement, HTMLElement]
const GERI = { name: 'Geri · Anasayfa' }

describe('telefon geri oku', () => {
  it('ana sayfada çizilmez', () => {
    ciz()
    expect(screen.queryByRole('link', GERI)).toBeNull()
  })

  it('iç sayfada yalnız telefon başlığında, 44x44', () => {
    yol.deger = '/tr/urunler'
    ciz()
    const [telefon, masaustu] = basliklar()
    const geri = within(telefon).getByRole('link', GERI)
    expect(geri.style.width).toBe('var(--hedef-min)')
    expect(geri.style.height).toBe('var(--hedef-min)')
    expect(within(masaustu).queryByRole('link', GERI)).toBeNull()
  })

  it('EN ana sayfada çizilmez, iç sayfada çizilir', () => {
    const en = bantAyariDilden('en')
    const ad = { name: `${en.metin['ds.geri']} · ${en.metin['tx.e_anasayfa']}` }
    yol.deger = '/en'
    ciz(en)
    expect(screen.queryByRole('link', ad)).toBeNull()
    cleanup()
    yol.deger = '/en/products'
    ciz(en)
    expect(screen.getByRole('link', ad)).toBeTruthy()
  })

  it('site içinden gelindiyse önceki sayfaya döner; adı yalnız "Geri" (gidilecek sayfa bilinmiyor)', () => {
    yol.deger = '/tr/urunler'
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(`${window.location.origin}/tr`)
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2)
    const geriDon = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    ciz()
    expect(screen.queryByRole('link', GERI)).toBeNull()
    const geri = screen.getByRole('link', { name: 'Geri' })
    expect(geri.title).toBe('Geri')
    fireEvent.click(geri)
    expect(geriDon).toHaveBeenCalledOnce()
  })

  it('doğrudan açıldıysa ana sayfaya gider', () => {
    yol.deger = '/tr/urunler'
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('')
    const geriDon = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const assign = vi.fn()
    vi.stubGlobal('location', { origin: window.location.origin, assign })
    ciz()
    fireEvent.click(screen.getByRole('link', GERI))
    expect(assign).toHaveBeenCalledWith('/tr')
    expect(geriDon).not.toHaveBeenCalled()
  })

  it('sayfa üst sayfasını bildirdiyse ‹ onun adını taşır ve geçmişe değil oraya gider (SR-12, prototip serit.geri)', () => {
    yol.deger = '/tr/urunler/vortice-lineo-serisi'
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(`${window.location.origin}/tr`)
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2)
    const geriDon = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const assign = vi.fn()
    vi.stubGlobal('location', { origin: window.location.origin, assign })
    ciz()
    act(() => ustSayfayiYaz({ ad: 'Ürünler', href: '/tr/urunler' }))
    const geri = screen.getByRole('link', { name: 'Geri · Ürünler' })
    fireEvent.click(geri)
    expect(assign).toHaveBeenCalledWith('/tr/urunler')
    expect(geriDon).not.toHaveBeenCalled()
    act(() => ustSayfayiYaz(null))
    expect(screen.queryByRole('link', { name: 'Geri · Ürünler' })).toBeNull()
  })

  it('URN-398: katalog kipi açıkken ‹ üst sayfa adını taşımaz: "Geri · Anasayfa", önceki sayfa aynı kaynaktansa geri (prototip bundle.js:51946-51952); kip kapanınca üst sayfa döner', () => {
    yol.deger = '/tr/urunler/vortice-lineo-serisi'
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(`${window.location.origin}/tr`)
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2)
    const geriDon = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    const assign = vi.fn()
    vi.stubGlobal('location', { origin: window.location.origin, assign })
    ciz()
    act(() => ustSayfayiYaz({ ad: 'Lineo serisi', href: '/tr/urunler/lineo' }))
    expect(screen.getByRole('link', { name: 'Geri · Lineo serisi' })).toBeTruthy()
    act(() => katalogKipiniYaz(true))
    expect(screen.queryByRole('link', { name: 'Geri · Lineo serisi' })).toBeNull()
    const geri = screen.getByRole('link', GERI)
    fireEvent.click(geri)
    expect(geriDon).toHaveBeenCalledOnce()
    expect(assign).not.toHaveBeenCalled()
    // Doğrudan açılışta (önceki sayfa yok) aynı ad, tıklama ana sayfaya.
    vi.spyOn(document, 'referrer', 'get').mockReturnValue('')
    fireEvent.click(screen.getByRole('link', GERI))
    expect(assign).toHaveBeenCalledWith('/tr')
    act(() => katalogKipiniYaz(false))
    expect(screen.getByRole('link', { name: 'Geri · Lineo serisi' })).toBeTruthy()
    act(() => ustSayfayiYaz(null))
  })
})

/** jsdom yerleşim hesaplamaz: kaydırma konumu ve sayfa boyu elle verilir. */
function kaydir(y: number, boy = 5000) {
  vi.spyOn(window, 'scrollY', 'get').mockReturnValue(y)
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(boy)
  fireEvent.scroll(window)
}
const sarmal = (b: HTMLElement) => b.closest('[data-kabuk-baslik]') as HTMLElement
const altCubuk = () => screen.getByRole('navigation', { name: TEMEL.metin['ds.tab-menu'] })
const kokDeger = (ad: string) => (document.querySelector('[data-kabuk="vitrin"]') as HTMLElement).style.getPropertyValue(ad)
const gizliMi = () => basliklar().map((b) => sarmal(b).style.transform)
const GIZLI = ['translateY(-100%)', 'translateY(-100%)']
const ACIK = ['none', 'none']

describe('kaydırınca başlık', () => {
  it('aşağı kaydırınca iki başlık varyantı ve alt çubuk gizlenir, yukarı kaydırınca döner', () => {
    ciz()
    const cubukAcik = altCubuk().style.transform
    expect(gizliMi()).toEqual(ACIK)
    kaydir(400)
    expect(gizliMi()).toEqual(GIZLI)
    expect(altCubuk().style.transform).not.toBe(cubukAcik)
    kaydir(300)
    expect(gizliMi()).toEqual(ACIK)
    expect(altCubuk().style.transform).toBe(cubukAcik)
  })

  it('4 px altı oynama durumu değiştirmez; ilk 80 px ve sayfa dibinde görünür', () => {
    ciz()
    kaydir(400)
    kaydir(397)
    expect(gizliMi()).toEqual(GIZLI)
    kaydir(60)
    expect(gizliMi()).toEqual(ACIK)
    kaydir(500)
    kaydir(5000 - window.innerHeight)
    expect(gizliMi()).toEqual(ACIK)
  })

  it('yapışkan alt öğeler için --kabuk-ust gizliyken 0, görünürken başlık boyu; --kabuk-tam sabit', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(121)
    ciz()
    expect(kokDeger('--kabuk-ust')).toBe('121px')
    kaydir(400)
    expect(kokDeger('--kabuk-ust')).toBe('0px')
    expect(kokDeger('--kabuk-tam')).toBe('121px')
  })

  it('başlık boyu ölçülemeden (0) değişkenler 0 değil CSS başlangıç değerine bağlanır; --capa-pay başlığı saymayı bırakmaz (TSR-181)', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(0)
    ciz()
    expect(kokDeger('--kabuk-tam')).toBe('var(--kabuk-tam-ilk, 0px)')
    expect(kokDeger('--kabuk-ust')).toBe('var(--kabuk-tam-ilk, 0px)')
  })

  it('--capa-pay kabuk kökünde yeniden tanımlıdır ve --kabuk-tam ile --rail-boy\'u orada çözer: kökteki tanım başlığı görmez (TSR-184)', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(156)
    ciz()
    const pay = kokDeger('--capa-pay')
    expect(pay).toContain('var(--kabuk-tam')
    expect(pay).toContain('var(--rail-boy)')
    expect(pay).not.toContain('NaN')
    expect(kokDeger('--kabuk-tam')).toBe('156px')
  })

  it('başlangıç değeri kökte masaüstü ve telefon için tanımlı ve gerçek başlıktan küçük kalmaz', () => {
    ciz()
    const css = document.querySelector('[data-kabuk="vitrin"] > style')?.textContent ?? ''
    expect(css).toMatch(/\[data-kabuk="vitrin"\]\{--kabuk-tam-ilk:(\d+)px\}/)
    expect(css).toMatch(/@media \(max-width:767\.98px\)\{\[data-kabuk="vitrin"\]\{--kabuk-tam-ilk:(\d+)px\}\}/)
    expect(Number(/--kabuk-tam-ilk:(\d+)px/.exec(css)?.[1])).toBeGreaterThanOrEqual(121)
  })

  it('gizli başlığa odak gelince başlık döner; sonraki aşağı kaydırma yine gizler (odak başlıkta kalsa da)', () => {
    ciz()
    kaydir(400)
    fireEvent.focus(within(basliklar()[1]).getAllByRole('button')[0]!)
    expect(gizliMi()).toEqual(ACIK)
    kaydir(600)
    expect(gizliMi()).toEqual(GIZLI)
  })
})

describe('başlık gizlenirken açık katmanlar', () => {
  const ARAMALI = { ...TEMEL, adresler: { ...TEMEL.adresler, arama: '/tr/arama' } }
  const GRUPLU = {
    ...TEMEL,
    urunGruplari: [{ id: 'ornek-grup', ad: 'Örnek grup', model: 3, href: '/tr/urunler/ornek-grup', turler: [] }],
  }

  it('Tara penceresi başlık sarmalının dışında, kabuk kökünün (ölçü jetonları) içinde açılır', () => {
    ciz(ARAMALI)
    fireEvent.click(within(basliklar()[1]).getByRole('button', { name: TEMEL.metin['ds.tara'] }))
    const pencere = screen.getByRole('dialog', { name: TEMEL.metin['ds.tara'] })
    expect(pencere.closest('[data-kabuk-baslik]')).toBeNull()
    expect(pencere.closest('[data-kabuk="vitrin"]')).not.toBeNull()
  })

  it('alt sekme çubuğuna odak gelince çubuk ve başlık döner', () => {
    ciz()
    const cubukAcik = altCubuk().style.transform
    kaydir(400)
    fireEvent.focus(within(altCubuk()).getAllByRole('link')[0]!)
    expect(altCubuk().style.transform).toBe(cubukAcik)
    expect(gizliMi()).toEqual(ACIK)
  })

  it('"Ürünler" menüsü açıkken aşağı kaydırma başlığı gizlemez; kapanınca kural döner', () => {
    ciz(GRUPLU)
    const urunler = within(sarmal(basliklar()[1])).getByRole('button', { name: TEMEL.metin['f.urunler'] })
    fireEvent.click(urunler)
    expect(urunler.getAttribute('aria-expanded')).toBe('true')
    kaydir(400)
    expect(gizliMi()).toEqual(ACIK)
    fireEvent.click(urunler)
    kaydir(600)
    expect(gizliMi()).toEqual(GIZLI)
  })
})
