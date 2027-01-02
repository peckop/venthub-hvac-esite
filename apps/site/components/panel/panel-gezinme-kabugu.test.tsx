import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { kabukMetniDilden, modulMetniDilden } from '@/components/kabuk/dilden-metin'
import { panelModulleri } from '@/lib/panel/menu'
import { PanelGezinmeKabugu } from './panel-gezinme-kabugu'

/** TSR-257: panel düzeninin modül menüsü, bulunulan adrese göre seçili satırla. */
const gezinme = vi.hoisted(() => ({ adres: '/tr/panel/plan/s-rapor', sorgu: '', push: vi.fn() }))
vi.mock('next/navigation', async (gercek) => ({
  ...(await gercek<Record<string, unknown>>()),
  useRouter: () => ({ push: gezinme.push }),
  usePathname: () => gezinme.adres,
  useSearchParams: () => new URLSearchParams(gezinme.sorgu),
}))

function genislik(px: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: px })
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (sorgu: string) => ({ matches: sorgu === '(max-width: 767px)' && px <= 767, media: sorgu, addEventListener: () => {}, removeEventListener: () => {} }),
  })
}

const goster = (dil: 'tr' | 'en' = 'tr') =>
  render(
    <PanelGezinmeKabugu metin={kabukMetniDilden(dil)} modul={{ moduller: panelModulleri(dil), metin: modulMetniDilden(dil) }}>
      <main id="icerik">
        <h1>Sayfa</h1>
      </main>
    </PanelGezinmeKabugu>,
  )

beforeEach(() => {
  genislik(1280)
  gezinme.adres = '/tr/panel/plan/s-rapor'
})
afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.gorsel
})

describe('PanelGezinmeKabugu', () => {
  it('Satış: ilk grup satırda, plan satırları iskelet adresine, kurulu Talepler gerçek rotaya gider; seçili sayfa açılır gruptadır', () => {
    const { container } = goster()
    const bag = (kimlik: string) => container.querySelector(`a[href$="/panel/plan/${kimlik}"]`)
    for (const kimlik of ['takip', 'siparisler', 'mu-fatura', 'mu-tahsilat']) expect(bag(kimlik)?.getAttribute('href'), kimlik).toBe(`/tr/panel/plan/${kimlik}`)
    expect(container.querySelector('a[href="/tr/panel/talepler"]')).toBeTruthy()
    expect(container.querySelector('a[href="/tr/panel/teklifler"]')).toBeTruthy()
    expect(bag('teklifler')).toBeNull()
    // Raporlar açılır grup: kapalıyken satır yok, açılınca bulunulan sayfa işaretli.
    expect(bag('s-rapor')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Raporlar/ }))
    const secili = container.querySelector('a[href="/tr/panel/plan/s-rapor"]')
    expect(secili?.getAttribute('role')).toBe('menuitem')
    expect(secili?.getAttribute('aria-current')).toBe('page')
  })

  it('aynı yolu paylaşan Ürünler ve Seriler satırları sorguya göre işaretlenir (TSR-264)', () => {
    gezinme.adres = '/tr/panel/urunler'
    gezinme.sorgu = ''
    const bir = goster()
    expect(bir.container.querySelector('a[href="/tr/panel/urunler"]')?.getAttribute('aria-current')).toBe('page')
    expect(bir.container.querySelector('a[href="/tr/panel/urunler?seviye=seri"]')?.getAttribute('aria-current')).not.toBe('page')
    cleanup()
    gezinme.sorgu = 'seviye=seri'
    const iki = goster()
    expect(iki.container.querySelector('a[href="/tr/panel/urunler?seviye=seri"]')?.getAttribute('aria-current')).toBe('page')
    expect(iki.container.querySelector('a[href="/tr/panel/urunler"]')?.getAttribute('aria-current')).not.toBe('page')
    gezinme.sorgu = ''
  })

  it('başka modülün sayfasında o modülün menüsü açılır (Ön muhasebe › Kasa); Satış satırları çizilmez', () => {
    gezinme.adres = '/tr/panel/plan/mu-kasa'
    const { container } = goster()
    expect(container.querySelector('a[href="/tr/panel/plan/mu-kasa"]')?.getAttribute('aria-current')).toBe('page')
    expect(container.querySelector('a[href$="/panel/plan/takip"]')).toBeNull()
  })

  it('ERP uygulamasında Modüller listesi sekiz ERP modülünü ve Ayarlar satırını sayar; Mağaza uygulamasında Ürün, Mağaza ve Ayarlar (TSR-268 uygulama süzgeci)', () => {
    goster()
    fireEvent.click(screen.getByRole('button', { name: /Satış/ }))
    expect(screen.getAllByRole('menuitem')).toHaveLength(9)
    cleanup()
    gezinme.adres = '/tr/panel/yazilar'
    goster()
    fireEvent.click(screen.getByRole('button', { name: /^Mağaza/ }))
    expect(screen.getAllByRole('menuitem').map((a) => a.textContent)).toHaveLength(3)
  })

  it('Masa adresinde menüsüz Masa seçili; tıklanınca panel girişine gider', () => {
    gezinme.adres = '/tr/panel'
    goster()
    fireEvent.click(screen.getByRole('link', { name: 'Masa' }))
    expect(gezinme.push).toHaveBeenCalledWith('/tr/panel')
  })

  it('EN: adresler /en/panel, modül adı İngilizce', () => {
    gezinme.adres = '/en/panel/plan/takip'
    const { container } = goster('en')
    expect(container.querySelector('a[href="/en/panel/plan/takip"]')?.getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('button', { name: /Sales/ })).toBeTruthy()
  })
})
