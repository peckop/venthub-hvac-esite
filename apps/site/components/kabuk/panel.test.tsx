import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { modulMetniDilden } from './dilden-metin'
import { PanelShell, type PanelModul, type PanelModulKaydi } from './index'
import { PANEL_MODUL_ANAHTARLARI } from './metin'

/**
 * Panel kabuğunun ERP modül menüsü (TSR-105 PanelShell): DS `ModuleShell` mount edilir, kabuk YALNIZ verilen modülleri
 * çizer (rol ∩ abonelik hesabı sunucuda, Dalga 2). Tam modül listesi yalnız burada, test fikstürü olarak durur.
 */
const gezinme = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', async (gercek) => ({
  ...(await gercek<Record<string, unknown>>()),
  useRouter: () => ({ push: gezinme.push }),
}))

const TUM_MODULLER: PanelModulKaydi[] = [
  { id: 'masa', ad: 'Masa', ana: true, href: '/tr/panel' },
  {
    id: 'satis',
    ad: 'Satış',
    menu: [
      { id: 'teklifler', ad: 'Teklifler', href: '/tr/panel/teklifler' },
      { id: 'siparisler', ad: 'Siparişler', href: '/tr/panel/siparisler' },
      { id: 'g-kayit', ad: 'Kayıtlar', alti: [{ id: 'sablonlar', ad: 'Şablonlar', href: '/tr/panel/sablonlar' }] },
    ],
  },
  { id: 'stok', ad: 'Stok', menu: [{ id: 'urunler', ad: 'Ürünler', href: '/tr/panel/urunler' }] },
  { id: 'muhasebe', ad: 'Ön muhasebe', menu: [{ id: 'kasa', ad: 'Kasa', href: '/tr/panel/kasa' }] },
  { id: 'servis', ad: 'Servis', href: '/tr/panel/servis' },
]

/** Kabuğa yalnız bunlar verilir; diğerleri DOM'a hiçbir biçimde düşmemeli. */
const VERILEN = TUM_MODULLER.filter((m) => ['masa', 'satis', 'stok'].includes(m.id))
const VERILMEYEN = ['muhasebe', 'servis']

function modul(dil: 'tr' | 'en', moduller: PanelModulKaydi[] = VERILEN): PanelModul {
  return { moduller, secili: 'teklifler', metin: modulMetniDilden(dil) }
}

const SAYFA = (
  <main id="icerik">
    <h1>Teklifler</h1>
  </main>
)

const kabuk = (m: PanelModul) => <PanelShell modul={m}>{SAYFA}</PanelShell>

/** `matchMedia` ve `innerWidth`: jsdom ölçmez; genişlik testte elle verilir. `null`: sunucu gibi, matchMedia yok. */
function genislik(px: number | null) {
  const medya =
    px === null
      ? undefined
      : (sorgu: string) => ({
          matches: sorgu === '(max-width: 767px)' && px <= 767,
          media: sorgu,
          addEventListener: () => {},
          removeEventListener: () => {},
        })
  if (px !== null) Object.defineProperty(window, 'innerWidth', { configurable: true, value: px })
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: medya })
}

beforeEach(() => genislik(1280))
afterEach(() => {
  cleanup()
  gezinme.push.mockReset()
  delete document.documentElement.dataset.gorsel
})

describe('PanelShell: modül menüsü yalnız verilen listeyi çizer', () => {
  it('masaüstü: verilen modüller açılır listede; verilmeyen modül DOM’un hiçbir yerinde yok', () => {
    const { container } = render(kabuk(modul('tr')))
    fireEvent.click(screen.getByRole('button', { name: /Satış/ }))
    // Ad, simgesiz modülde baş harf (aria-hidden) ile çizilir; erişilebilir ad yalın addır.
    expect(screen.getAllByRole('menuitem')).toHaveLength(2)
    expect(screen.getByRole('menuitem', { name: 'Satış' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Stok' })).toBeTruthy()
    for (const id of VERILMEYEN) expect(container.querySelector(`[data-erp-modul="${id}"]`), id).toBeNull()
    expect(container.innerHTML).not.toContain('Ön muhasebe')
    expect(container.innerHTML).not.toContain('Servis')
    expect(container.innerHTML).not.toContain('Kasa')
    expect(screen.getByRole('link', { name: 'Teklifler' }).getAttribute('aria-current')).toBe('page')
  })

  it('negatif çapa: tam liste verilince gizlenenler gerçekten çizilir (dedektör çalışıyor)', () => {
    const { container } = render(kabuk(modul('tr', TUM_MODULLER)))
    fireEvent.click(screen.getByRole('button', { name: /Satış/ }))
    expect(container.innerHTML).toContain('Ön muhasebe')
    expect(container.innerHTML).toContain('Servis')
  })

  it('masaüstü: sol şerit ve sol menü yok (üst menü), görsel 2 işareti yalnız html üstünde (prototip)', () => {
    const { container, unmount } = render(kabuk(modul('tr')))
    expect(container.querySelector('[data-erp-ust-menu]')).toBeTruthy()
    expect(container.querySelector('[data-erp-serit]')).toBeNull()
    expect(container.querySelector('aside')).toBeNull()
    const kok = container.querySelector('[data-panel-shell]')
    expect(kok?.getAttribute('data-olcu')).toBe('panel')
    expect(kok?.getAttribute('data-gorsel')).toBeNull()
    expect(document.documentElement.dataset.gorsel).toBe('2')
    unmount()
    expect(document.documentElement.dataset.gorsel).toBeUndefined()
  })

  it('menüsüz modül (Masa) tıklanınca yönlendirilir; menülü modül kendi menüsünü açar, yönlendirmez', () => {
    render(kabuk(modul('tr')))
    fireEvent.click(screen.getByRole('link', { name: 'Masa' }))
    expect(gezinme.push).toHaveBeenCalledWith('/tr/panel')
    gezinme.push.mockReset()
    fireEvent.click(screen.getByRole('button', { name: /Satış/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Stok' }))
    expect(gezinme.push).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Ürünler' })).toBeTruthy()
  })

  it('modül verilmezse bugünkü iskelet: ModuleShell ve yeni görünüm yok', () => {
    const { container } = render(<PanelShell>{SAYFA}</PanelShell>)
    expect(container.querySelector('[data-erp-shell]')).toBeNull()
    expect(container.querySelector('header')).toBeTruthy()
    expect(document.documentElement.dataset.gorsel).toBeUndefined()
  })
})

describe('PanelShell modül: erişilebilirlik ve yer işaretleri', () => {
  it.each([1280, 390])('%i px: axe 0, en çok tek header, her nav adlı, kabuk main üretmez', async (px) => {
    genislik(px)
    const { container } = render(kabuk(modul('tr')))
    expect((await axe(container)).violations).toEqual([])
    expect(container.querySelectorAll('header').length).toBeLessThanOrEqual(1)
    const navlar = container.querySelectorAll('nav')
    expect(navlar.length).toBeGreaterThan(0)
    for (const nav of navlar) expect(nav.getAttribute('aria-label')).toBeTruthy()
    expect(container.querySelectorAll('main')).toHaveLength(1)
    expect(container.querySelector('main')?.id).toBe('icerik')
  })
})

describe('PanelShell modül: metin iki dilde dolu', () => {
  it.each(['tr', 'en'] as const)('%s: her anahtar sözlükte dolu', (dil) => {
    const metin = modulMetniDilden(dil)
    expect(Object.keys(metin).sort()).toEqual([...PANEL_MODUL_ANAHTARLARI, 'pn.kapat'].sort())
    for (const [anahtar, deger] of Object.entries(metin)) {
      expect(deger.trim(), anahtar).not.toBe('')
      expect(deger, anahtar).not.toBe(anahtar)
    }
  })

  it.each([
    ['tr', 1280],
    ['en', 1280],
    ['tr', 390],
    ['en', 390],
  ] as const)('%s %i px: çizimde eksik anahtar işareti yok (kısayol paneli dahil)', (dil, px) => {
    genislik(px)
    render(kabuk({ ...modul(dil, TUM_MODULLER), siteHref: '/', kullaniciHarf: 'AB' }))
    fireEvent.keyDown(window, { key: '?' })
    expect(document.body.innerHTML).not.toContain('⟦')
    for (const oge of document.body.querySelectorAll('[aria-label]')) expect(oge.getAttribute('aria-label')).not.toBe('')
  })
})

describe('PanelShell modül: hidrasyon', () => {
  it.each([390, 1280])('%i px: sunucu çıktısı istemcinin ilk çizimiyle aynı', async (px) => {
    const agac = kabuk(modul('tr'))
    genislik(null)
    const html = renderToString(agac)
    genislik(px)
    const kap = document.createElement('div')
    kap.innerHTML = html
    document.body.appendChild(kap)
    const hatalar: unknown[] = []
    const konsol = vi.spyOn(console, 'error').mockImplementation((...a) => void hatalar.push(a.join(' ')))
    let kokReact: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => {
      kokReact = hydrateRoot(kap, agac, { onRecoverableError: (h) => void hatalar.push(h) })
    })
    expect(hatalar).toEqual([])
    if (px <= 767) {
      expect(kap.querySelector('[data-erp-mobil-ust]')).toBeTruthy()
      expect(kap.querySelector('[data-erp-ust-menu]')).toBeNull()
      expect(kap.querySelector('[data-olcu="mobil"]')).toBeTruthy()
    } else {
      expect(kap.querySelector('[data-erp-ust-menu]')).toBeTruthy()
    }
    konsol.mockRestore()
    await act(async () => kokReact?.unmount())
    kap.remove()
  })
})

describe('PanelShell modül: telefona geçiş ve başlık alanı (TSR-107)', () => {
  const agac = (
    <PanelShell modul={modul('tr')}>
      <main id="icerik">
        <input aria-label="not" />
      </main>
    </PanelShell>
  )

  it('390 px: hidrasyonda telefon kabuğuna geçilirken sayfa içeriği sökülmez, yazılan değer kalır', async () => {
    genislik(null)
    const html = renderToString(agac)
    expect(html).toContain('max-md:invisible')
    genislik(390)
    const kap = document.createElement('div')
    kap.innerHTML = html
    document.body.appendChild(kap)
    const kutu = kap.querySelector('input') as HTMLInputElement
    kutu.value = 'yarım not'
    let kokReact: ReturnType<typeof hydrateRoot> | undefined
    await act(async () => {
      kokReact = hydrateRoot(kap, agac)
    })
    expect(kap.querySelector('[data-erp-mobil-ust]')).toBeTruthy()
    expect(kap.querySelector('input')).toBe(kutu)
    expect(kutu.value).toBe('yarım not')
    expect(kap.querySelector('[data-panel-shell]')?.className).not.toContain('max-md:invisible')
    await act(async () => kokReact?.unmount())
    kap.remove()
  })

  it('masaüstü üst menü tek bir header (banner) içindedir', () => {
    const { container } = render(agac)
    const basliklar = container.querySelectorAll('header')
    expect(basliklar).toHaveLength(1)
    expect(basliklar[0]?.querySelector('[data-erp-ustnav]')).toBeTruthy()
  })
})
