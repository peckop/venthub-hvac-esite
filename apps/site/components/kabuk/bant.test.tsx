import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import VitrinDuzeni from '@/app/[lang]/(vitrin)/layout'
import { sozluk } from '@/i18n'
import { BANT_ANAHTARLARI } from './bant-menu'
import { CEREZ_ANAHTARLARI, CEREZ_DEPO_ANAHTARI, CEREZ_SURUMU, kayitCoz } from './cerez-kayit'
import { bantAdresleriDilden, cerezMetniDilden } from './dilden-metin'
import { CerezBandi } from './index'
import { cerezBandiniAc } from './cerez-olayi'

/**
 * TSR-105 Dalga 1: vitrin bandı (gerçek düzen + gerçek sözlük + gerçek rota tablosu) ve çerez bandı. Boyutlar (276×44 /
 * 166×44) jsdom'da ölçülmez; gerçek tarayıcı ölçümü ayrı iştir.
 */
const DILLER = ['tr', 'en'] as const
const SAYFA = <main id="icerik">Sayfa gövdesi</main>
const duzen = (lang: string) => VitrinDuzeni({ children: SAYFA, params: Promise.resolve({ lang }) })

/** `matchMedia` sahtesi: telefon sorgusu (max-width) `mobil`, geniş sorgu (min-width 1180) `genis`. */
function ekran(mobil: boolean, genis = !mobil) {
  vi.stubGlobal('matchMedia', (sorgu: string) => ({
    matches: sorgu.includes('max-width') ? mobil : sorgu.includes('min-width') ? genis : false,
    media: sorgu,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

beforeEach(() => {
  window.localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('bant: sözlük', () => {
  it.each(DILLER)('%s: bandın ve çerez bandının her anahtarı dolu ve anahtarın kendisi değil', (dil) => {
    const kaynak: Readonly<Record<string, string>> = sozluk(dil)
    const eksik = [...BANT_ANAHTARLARI, ...CEREZ_ANAHTARLARI].filter((a) => !kaynak[a]?.trim() || kaynak[a] === a)
    expect(eksik).toEqual([])
  })
})

describe('bant: gerçek vitrin düzeni (masaüstü)', () => {
  it.each(DILLER)('%s: axe 0, tek header ve footer, kabuk main üretmez, gezinme adlı', async (dil) => {
    const { container } = render(await duzen(dil))
    expect(container.querySelectorAll('header')).toHaveLength(1)
    expect(container.querySelectorAll('footer')).toHaveLength(1)
    expect(container.querySelectorAll('main')).toHaveLength(1)
    expect(screen.getByRole('banner')).toBeTruthy()
    expect(screen.getByRole('contentinfo')).toBeTruthy()
    for (const nav of container.querySelectorAll('nav')) expect(nav.getAttribute('aria-label')?.trim()).toBeTruthy()
    expect(container.textContent).not.toContain('⟦')
    expect((await axe(container)).violations).toEqual([])
  })

  it.each(DILLER)('%s: ölü "#" bağlantısı yok; her adres dil önekli ya da atla bağlantısı', async (dil) => {
    const { container } = render(await duzen(dil))
    const hrefler = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '')
    expect(hrefler.length).toBeGreaterThan(10)
    expect(hrefler.filter((h) => h !== '#icerik' && h !== `/${dil}` && !h.startsWith(`/${dil}/`))).toEqual([])
    expect(container.textContent).not.toContain(sozluk(dil)['f.nasil'])
  })

  it('TR adresleri rota tablosundan gelir', () => {
    const a = bantAdresleriDilden('tr')
    expect(a.urunler).toBe('/tr/urunler')
    expect(a.cerez).toBe('/tr/yasal/cerez')
    expect(a.sss).toBe('/tr/destek#sss')
    expect(a['nasil-teklif']).toBeUndefined()
  })

  it('grup verisi yokken "Ürünler" açılmayan düğme değil düz bağlantıdır', async () => {
    render(await duzen('tr'))
    const nav = screen.getByRole('navigation', { name: 'Ürünler' })
    expect(within(nav).getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/urunler')
    expect(within(nav).queryByRole('button')).toBeNull()
  })

  it('alt bilgide "Çerez politikası" yasal sayfaya gider', async () => {
    render(await duzen('tr'))
    const alt = screen.getByRole('contentinfo')
    expect(within(alt).getByRole('link', { name: 'Çerez politikası' }).getAttribute('href')).toBe('/tr/yasal/cerez')
    expect(within(alt).getByRole('button', { name: 'Çerez tercihleri' })).toBeTruthy()
  })
})

describe('bant: telefon', () => {
  it('alt sekme çubuğu çizilir; ☰ tam ekran menüyü açar; axe 0', async () => {
    ekran(true)
    const { container } = render(await duzen('tr'))
    expect(screen.getByRole('navigation', { name: sozluk('tr')['ds.tab-menu'] })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: sozluk('tr')['t.menu-2'] }))
    await waitFor(() => expect(screen.getByRole('dialog', { name: sozluk('tr')['js.MENÜ'] })).toBeTruthy())
    expect(container.textContent).not.toContain('⟦')
    expect((await axe(container)).violations).toEqual([])
  })

  it('masaüstünde alt sekme çubuğu yok', async () => {
    ekran(false)
    render(await duzen('tr'))
    expect(screen.queryByRole('navigation', { name: sozluk('tr')['ds.tab-menu'] })).toBeNull()
  })
})

describe('bant: hidrasyon (ilk istemci çıktısı sunucuyla aynı)', () => {
  it.each([
    ['telefon', true, false],
    ['dar masaüstü (1180 altı)', false, false],
    ['geniş masaüstü', false, true],
  ])('%s: hidrasyon uyarısı yok', async (_ad, mobil, genis) => {
    const agac = await duzen('tr')
    const sunucu = renderToString(agac)
    const kap = document.createElement('div')
    kap.innerHTML = sunucu
    document.body.appendChild(kap)
    ekran(mobil, genis)
    const hatalar: unknown[] = []
    vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => void hatalar.push(a[0]))
    const kok = await act(async () => hydrateRoot(kap, agac, { onRecoverableError: (e) => void hatalar.push(e) }))
    expect(hatalar).toEqual([])
    await act(async () => kok.unmount())
  })
})

describe('çerez bandı', () => {
  const bandi = (dil: 'tr' | 'en' = 'tr') => <CerezBandi metin={cerezMetniDilden(dil)} politikaHref={`/${dil}/yasal/cerez`} />
  const T = (dil: 'tr' | 'en', anahtar: string) => (sozluk(dil) as Readonly<Record<string, string>>)[anahtar] ?? ''
  const kayit = () => kayitCoz(window.localStorage.getItem(CEREZ_DEPO_ANAHTARI))
  const bant = (dil: 'tr' | 'en' = 'tr') => screen.queryByRole('region', { name: T(dil, 't.cerez-tercihleri') })
  const bas = (ad: string) => fireEvent.click(screen.getByRole('button', { name: ad }))

  it('sunucu çıktısında bant yoktur', () => {
    expect(renderToString(bandi())).toBe('')
  })

  it.each(DILLER)('%s: kayıt yokken görünür, axe 0, "Reddet" ve "Kabul et" aynı türde; odak çalınmaz', async (dil) => {
    const { container } = render(bandi(dil))
    expect(bant(dil)).toBeTruthy()
    expect(document.activeElement).toBe(document.body)
    const reddet = screen.getByRole('button', { name: T(dil, 'bb.reddet') })
    const kabul = screen.getByRole('button', { name: T(dil, 'ge.kabul') })
    expect(reddet.getAttribute('style')).toBe(kabul.getAttribute('style'))
    expect((await axe(container)).violations).toEqual([])
  })

  it('"Reddet" ikisini de kapalı kaydeder ve bandı kapatır; yeniden bağlanınca görünmez', () => {
    render(bandi())
    bas('Reddet')
    expect(kayit()).toEqual({ analitik: false, pazarlama: false })
    expect(bant()).toBeNull()
    cleanup()
    render(bandi())
    expect(bant()).toBeNull()
  })

  it('"Kabul et" ikisini de açık kaydeder; hiçbir istek ya da betik eklenmez', () => {
    const istek = vi.fn()
    vi.stubGlobal('fetch', istek)
    const betik = document.scripts.length
    render(bandi())
    bas('Kabul et')
    expect(kayit()).toEqual({ analitik: true, pazarlama: true })
    expect(istek).not.toHaveBeenCalled()
    expect(document.scripts.length).toBe(betik)
  })

  it('Tercihler: Zorunlu kapatılamaz ve işaretli; Analitik ve Pazarlama varsayılan işaretsiz; seçim kaydedilir', async () => {
    render(bandi())
    bas('Tercihleri yönet')
    const pencere = screen.getByRole('dialog', { name: 'Çerez tercihleri' })
    const [zorunlu, analitik, pazarlama] = within(pencere).getAllByRole<HTMLInputElement>('checkbox')
    expect(zorunlu?.checked).toBe(true)
    expect(zorunlu?.disabled).toBe(true)
    expect(analitik?.checked).toBe(false)
    expect(pazarlama?.checked).toBe(false)
    expect((await axe(pencere)).violations).toEqual([])
    if (analitik) fireEvent.click(analitik)
    fireEvent.click(within(pencere).getByRole('button', { name: 'Kaydet' }))
    expect(kayit()).toEqual({ analitik: true, pazarlama: false })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bant()).toBeNull()
  })

  it('Esc pencereyi kaydetmeden kapatır ve odağı "Tercihleri yönet" düğmesine döndürür', async () => {
    render(bandi())
    const yonet = screen.getByRole('button', { name: 'Tercihleri yönet' })
    yonet.focus()
    fireEvent.click(yonet)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('dialog')))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(yonet)
    expect(kayit()).toBeNull()
    expect(bant()).toBeTruthy()
  })

  it('"Çerez tercihleri" bandı yeniden açar; pencere kayıtlı seçimle gelir', () => {
    render(bandi())
    bas('Kabul et')
    act(() => cerezBandiniAc())
    expect(bant()).toBeTruthy()
    bas('Tercihleri yönet')
    const kutular = within(screen.getByRole('dialog')).getAllByRole<HTMLInputElement>('checkbox')
    expect(kutular.map((k) => k.checked)).toEqual([true, true, true])
  })

  it.each([
    ['eski sürüm', JSON.stringify({ surum: CEREZ_SURUMU - 1, analitik: true, pazarlama: true })],
    ['bozuk metin', '{'],
    ['eksik alan', JSON.stringify({ surum: CEREZ_SURUMU })],
  ])('%s kayıt geçersizdir: bant yeniden görünür', (_ad, ham) => {
    window.localStorage.setItem(CEREZ_DEPO_ANAHTARI, ham)
    render(bandi())
    expect(bant()).toBeTruthy()
  })

  it('depo okunamaz ve yazılamazsa bant görünür, seçim sonrası kapanır', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('engelli')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('engelli')
    })
    render(bandi())
    expect(bant()).toBeTruthy()
    bas('Reddet')
    expect(bant()).toBeNull()
  })
})
