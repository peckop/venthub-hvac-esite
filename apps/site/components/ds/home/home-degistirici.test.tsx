import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TermText } from '../content/TermText'
import { ProductCover } from '../cover/ProductCover'
import { SeriesHeader } from '../cover/SeriesHeader'
import { ApplicationTile } from './ApplicationTile'
import { HomeHero, type HomeHeroUrun } from './HomeHero'
import { SpaceStory } from './SpaceStory'
import { WelcomeGuide } from './WelcomeGuide'

/** TSR-111 doğrulayıcı bulguları: değiştiricili tık, adsız denetim, ayrı duraklatma bayrakları, EN küçültme. */
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const DEGISTIRICI = [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]

/** onClick varken: düz tık sayfada kalır, değiştiricili tık tarayıcıya bırakılır. */
function sina(baglanti: HTMLElement, onClick: ReturnType<typeof vi.fn>) {
  for (const d of DEGISTIRICI) expect(fireEvent.click(baglanti, d), JSON.stringify(d)).toBe(true)
  expect(onClick).not.toHaveBeenCalled()
  expect(fireEvent.click(baglanti)).toBe(false)
  expect(onClick).toHaveBeenCalledTimes(1)
}

describe('değiştiricili tık tarayıcıya kalır', () => {
  it('WelcomeGuide: mekân, atla satırı, tümü, kısa yol', () => {
    const f = [vi.fn(), vi.fn(), vi.fn(), vi.fn()] as const
    render(
      <WelcomeGuide
        baslik="Başlık"
        sabitYol
        mahaller={[{ id: 'm', ad: 'Mutfak', href: '/mutfak', onClick: f[0] }]}
        atla={{ etiket: 'Aşağıda', liste: [{ ad: 'Fanlar', href: '/fanlar', onClick: f[1] }], tumu: { ad: 'Tümü', href: '/tumu', onClick: f[2] } }}
        kisaYollar={[{ ad: 'Ürünler', href: '/urunler', onClick: f[3] }]}
      />,
    )
    sina(screen.getAllByRole('link', { name: 'Mutfak' })[0]!, f[0])
    sina(screen.getByRole('link', { name: /Fanlar/ }), f[1])
    sina(screen.getByRole('link', { name: 'Tümü' }), f[2])
    sina(screen.getByRole('link', { name: /Ürünler/ }), f[3])
  })
  it('HomeHero teklif', () => {
    const teklif = vi.fn()
    render(<HomeHero urunler={[{ id: 'fan', ad: 'Fanlar', foto: '/f.png' }]} metin={{ 'tx.teklifIsteKisa': 'Teklif iste' }} teklifHref="/teklif" onTeklif={teklif} />)
    sina(screen.getByRole('link', { name: 'Teklif iste' }), teklif)
  })
  it('ApplicationTile mobil', () => {
    const sec = vi.fn()
    render(<ApplicationTile ad="Mutfak" href="/mutfak" secili={false} mobil onClick={sec} />)
    sina(screen.getByRole('link'), sec)
  })
  it('SpaceStory', () => {
    const git = vi.fn()
    render(<SpaceStory baslik="X" dugme={{ ad: 'İncele', href: '/x', onClick: git }} />)
    sina(screen.getByRole('link', { name: 'İncele' }), git)
  })
})

describe('adsız denetim yok', () => {
  it('ProductCover: metin yoksa kod görünür, adsız kopyala düğmesi çizilmez', () => {
    const { container } = render(<ProductCover ad="Lineo" kod="17001" altSatir="17001" />)
    expect(container.textContent).toContain('17001')
    const kodSatiri = [...container.querySelectorAll("span")].find((x) => x.textContent === "17001")
    expect(kodSatiri).toBeDefined()
    expect(kodSatiri?.querySelector("button")).toBeNull()
  })
  it('SeriesHeader: marka yoksa logo bağlantı olmaz', () => {
    const { container } = render(<SeriesHeader markaLogo="/v.png" markaHref="/marka/vortice" seriAdi="Lineo" />)
    expect(container.querySelector('a[href="/marka/vortice"]')).toBeNull()
    expect(container.querySelector('img[src="/v.png"]')).not.toBeNull()
  })
  it('WelcomeGuide mobil kısa yol: erişilebilir ad görünen yazıyı içerir', () => {
    render(<WelcomeGuide baslik="B" sabitYol mobil kisaYollar={[{ ad: 'Teklif iste', kisa: 'Teklif', href: '/a' }, { ad: 'Ürün kataloğu', kisa: 'Katalog', href: '/b' }]} />)
    for (const a of screen.getAllByRole('link')) {
      const ad = a.getAttribute('aria-label') || a.textContent || ''
      expect(ad.toLocaleLowerCase('tr')).toContain((a.textContent || '').toLocaleLowerCase('tr'))
    }
  })
})

describe('HomeHero duraklatma bayrakları ayrı', () => {
  const urunler: HomeHeroUrun[] = [{ id: 'fan', ad: 'Fanlar', foto: '/f.png', href: '/f' }, { id: 'perde', ad: 'Perdeler', foto: '/p.png', href: '/p' }]
  const METIN = { 'tx.incele': 'İncele', 'ds.sahne-kelime-fan': 'fanlar', 'ds.sahne-kelime-perde': 'perdeler' }
  it('odak içerideyken fare çıkınca dönme başlamaz; fare üstteyken odak çıkınca da başlamaz', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} }))
    const { container } = render(<HomeHero urunler={urunler} metin={METIN} />)
    const sahne = container.querySelector('[data-vh-sahne]')!
    const bag = screen.getByRole('link', { name: 'İncele' })
    const h1 = () => screen.getByRole('heading', { level: 1 }).textContent
    fireEvent.mouseEnter(sahne)
    fireEvent.focus(bag)
    fireEvent.mouseLeave(sahne)
    act(() => { vi.advanceTimersByTime(4100) })
    expect(h1()).toContain('fanlar')
    fireEvent.mouseEnter(sahne)
    fireEvent.blur(bag)
    act(() => { vi.advanceTimersByTime(4100) })
    expect(h1()).toContain('fanlar')
    fireEvent.mouseLeave(sahne)
    act(() => { vi.advanceTimersByTime(4100) })
    expect(h1()).toContain('perdeler')
  })
})

describe('TermText EN küçültme indeksleri kaydırmaz', () => {
  it("'İ' içeren metinde terim doğru yerden kesilir ve İ'li yazım eşleşir", () => {
    const { container } = render(<TermText dil="EN" metin="İzmir İİ fan curve" terimler={[{ terim: 'fan', tanim: 'x' }]} />)
    expect(container.querySelector('button')?.textContent).toBe('fan')
    cleanup()
    const ikinci = render(<TermText dil="EN" metin="İNVERTER drive" terimler={[{ terim: 'inverter', tanim: 'y' }]} />)
    expect(ikinci.container.querySelector('button')?.textContent).toBe('İNVERTER')
  })
})
