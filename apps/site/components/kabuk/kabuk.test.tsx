import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { KABUK_ANAHTARLARI, PanelShell, SiteShell, kabukMetni, type KabukMetni } from './index'

/**
 * Kabuk kapısı (ALT-261 Dalga 0, parça F): iki kabuk erişilebilirlik (axe 0 ihlal), landmark yapısı, çocukların
 * çizilmesi ve metin anahtarı davranışı. Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §2.4.
 */
afterEach(cleanup)

/** Kabuğun mantığını sınamak için elle verilen sözlük (gerçek sözlük bağlantısı kabuk-sozluk.test.tsx'te). */
const SOZLUK: KabukMetni = {
  [KABUK_ANAHTARLARI.icerigeAtla]: 'İçeriğe atla',
  [KABUK_ANAHTARLARI.menu]: 'Menü',
  [KABUK_ANAHTARLARI.vitrinGezinme]: 'Ana gezinme',
  [KABUK_ANAHTARLARI.dilSecici]: 'Dil',
  [KABUK_ANAHTARLARI.panelGezinme]: 'Panel menüsü',
  [KABUK_ANAHTARLARI.panelKirinti]: 'Kırıntı',
  [KABUK_ANAHTARLARI.panelAraclar]: 'Araçlar',
}

const SAYFA = (
  <main id="icerik">
    <h1>Sayfa başlığı</h1>
    <p>Sayfa gövdesi</p>
  </main>
)

function vitrinTam() {
  return (
    <SiteShell
      metin={SOZLUK}
      marka={<a href="/tr">Marka</a>}
      menu={
        <ul>
          <li>
            <a href="/tr/urunler">Ürünler</a>
          </li>
        </ul>
      }
      dilSecici={<a href="/en" lang="en">EN</a>}
      altBilgi={<p>Alt bilgi</p>}
      ekler={<aside aria-label="Çerez">Çerez bandı</aside>}
    >
      {SAYFA}
    </SiteShell>
  )
}

function panelTam() {
  return (
    <PanelShell
      metin={SOZLUK}
      marka={<span>Panel</span>}
      menu={
        <ul>
          <li>
            <a href="/tr/panel/teklifler">Teklifler</a>
          </li>
        </ul>
      }
      araclar={<button type="button">Bildirimler</button>}
      kirinti={
        <ol>
          <li>Panel</li>
        </ol>
      }
    >
      {SAYFA}
    </PanelShell>
  )
}

describe('SiteShell (vitrin kabuğu)', () => {
  it('çocukları çizer ve tüm yuvalar doluyken axe ihlali vermez', async () => {
    const { container } = render(vitrinTam())
    expect(screen.getByRole('heading', { level: 1, name: 'Sayfa başlığı' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('yalnız children ile (korunan imza) çizilir ve axe ihlali vermez', async () => {
    const { container } = render(<SiteShell>{SAYFA}</SiteShell>)
    expect(screen.getByText('Sayfa gövdesi')).toBeTruthy()
    expect(container.querySelector('footer')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('landmark yapısı: banner, adlı gezinme, contentinfo ve TEK main (kabuk main üretmez)', () => {
    const { container } = render(vitrinTam())
    expect(screen.getByRole('banner')).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Ana gezinme' })).toBeTruthy()
    expect(screen.getByRole('contentinfo')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Dil' })).toBeTruthy()
    expect(container.querySelectorAll('main')).toHaveLength(1)
    expect(container.querySelectorAll('main#icerik')).toHaveLength(1)
  })

  it('children main vermese kabuk main üretmez', () => {
    const { container } = render(
      <SiteShell>
        <p>Main yok</p>
      </SiteShell>,
    )
    expect(container.querySelectorAll('main')).toHaveLength(0)
  })

  it('içeriğe atla bağlantısı main#icerik hedefine gider ve hedef sayfada vardır', () => {
    const { container } = render(vitrinTam())
    const atla = screen.getByRole('link', { name: 'İçeriğe atla' })
    expect(atla.getAttribute('href')).toBe('#icerik')
    expect(container.querySelector(atla.getAttribute('href') ?? '')?.tagName).toBe('MAIN')
  })
})

describe('PanelShell (ERP kabuğu)', () => {
  it('çocukları çizer ve tüm yuvalar doluyken axe ihlali vermez', async () => {
    const { container } = render(panelTam())
    expect(screen.getByRole('heading', { level: 1, name: 'Sayfa başlığı' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('yalnız children ile (korunan imza) çizilir ve axe ihlali vermez', async () => {
    const { container } = render(<PanelShell>{SAYFA}</PanelShell>)
    expect(screen.getByText('Sayfa gövdesi')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('landmark yapısı: banner, adlı menü, adlı kırıntı, araç grubu ve TEK main', () => {
    const { container } = render(panelTam())
    expect(screen.getByRole('banner')).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Panel menüsü' })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Kırıntı' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Araçlar' })).toBeTruthy()
    expect(container.querySelectorAll('main')).toHaveLength(1)
  })

  it('vitrin kabuğunun yuvalarını çizmez (iki kabuk birbirine girmez)', () => {
    const { container } = render(panelTam())
    expect(container.querySelector('footer')).toBeNull()
    expect(container.querySelector('[data-kabuk="vitrin"]')).toBeNull()
    expect(container.querySelector('[data-kabuk="panel"]')).not.toBeNull()
  })
})

describe('menü düğmesi (tek etkileşimli uç)', () => {
  it('aria-expanded açılıp kapanır ve aria-controls var olan içeriği gösterir', () => {
    const { container } = render(vitrinTam())
    const dugme = screen.getByRole('button', { name: 'Menü' })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    const hedef = dugme.getAttribute('aria-controls') ?? ''
    expect(hedef).not.toBe('')
    expect(container.ownerDocument.getElementById(hedef)).not.toBeNull()
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
  })

  it('Esc menüyü kapatır ve odağı düğmeye verir', () => {
    render(vitrinTam())
    const dugme = screen.getByRole('button', { name: 'Menü' })
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(screen.getByRole('link', { name: 'Ürünler' }), { key: 'Escape' })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(dugme)
  })

  it('menü yuvası boşsa düğme ve gezinme çizilmez', () => {
    const { container } = render(<SiteShell>{SAYFA}</SiteShell>)
    expect(container.querySelector('nav')).toBeNull()
    expect(container.querySelector('button')).toBeNull()
  })
})

describe('metin anahtarı (sözlük verilmezse)', () => {
  it('sözlük verilmezse düz Türkçe sabit değil anahtarın kendisi görünür', () => {
    render(<SiteShell>{SAYFA}</SiteShell>)
    expect(screen.getByRole('link', { name: KABUK_ANAHTARLARI.icerigeAtla })).toBeTruthy()
  })

  it('boş ya da boşluk değeri anahtara düşer, dolu değer çeviriyi verir', () => {
    const menu = KABUK_ANAHTARLARI.menu
    expect(kabukMetni(undefined, menu)).toBe(menu)
    expect(kabukMetni({ [menu]: '' }, menu)).toBe(menu)
    expect(kabukMetni({ [menu]: '   ' }, menu)).toBe(menu)
    expect(kabukMetni({ [menu]: 'Menü' }, menu)).toBe('Menü')
  })

  it('anahtar nesnesi tutarlıdır: her değer dolu bir sözlük kimliği (noktalı) ve benzersizdir', () => {
    const degerler = Object.values(KABUK_ANAHTARLARI)
    expect(new Set(degerler).size).toBe(degerler.length)
    for (const d of degerler) expect(d).toMatch(/^[A-Za-z]+\.\S+$/)
  })

  it('anahtarlarla çizilen kabuk da axe ihlali vermez (adsız öğe kalmaz)', async () => {
    const { container } = render(
      <SiteShell menu={<a href="/tr">Bağlantı</a>} dilSecici={<a href="/en">EN</a>}>
        {SAYFA}
      </SiteShell>,
    )
    expect((await axe(container)).violations).toEqual([])
  })
})
