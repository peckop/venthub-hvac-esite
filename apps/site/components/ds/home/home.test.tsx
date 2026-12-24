import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ApplicationTile } from './ApplicationTile'
import { BrandTile } from './BrandTile'
import { GuideCard } from './GuideCard'
import { GuideShowcase } from './GuideShowcase'
import { OlcuBaglam } from '../shell/KiyasBaglam'
import { HomeHero, type HomeHeroUrun } from './HomeHero'
import { SpaceStory } from './SpaceStory'
import { StepCard } from './StepCard'
import { WelcomeGuide } from './WelcomeGuide'

/** TSR-111, Dalga 2 `home`: sunucu çıktısında içerik ve bağlantı, klavye, erişilebilirlik, adres şeması, hydrate, temizlik. */
afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const METIN: Record<string, string> = {
  't.onceki': 'Önceki', 't.sonraki': 'Sonraki', 'ds.sahne-on-teklif': 'İhtiyacınız olan', 'ds.sahne-son-teklif': 'için teklif alın',
  'ds.sahne-on-satis': 'İhtiyacınız olan', 'ds.sahne-son-satis': 'sepetinizde', 'tx.teklifIsteKisa': 'Teklif iste', 't.sepetim': 'Sepetim', 'tx.incele': 'İncele',
  'ds.sahne-kelime-fan': 'fanlar', 'ds.sahne-kelime-perde': 'hava perdesi',
}

const hareketAz = (deger: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: deger && q.includes('reduced-motion'), media: q, addEventListener: () => {}, removeEventListener: () => {} }))

async function hidrat(oge: React.ReactElement): Promise<string[]> {
  const kap = document.createElement('div')
  kap.innerHTML = renderToString(oge)
  document.body.appendChild(kap)
  const hatalar: string[] = []
  const hata = vi.spyOn(console, 'error').mockImplementation((...a) => { hatalar.push(a.join(' ')) })
  let kok: ReturnType<typeof hydrateRoot> | undefined
  await act(async () => { kok = hydrateRoot(kap, oge, { onRecoverableError: (e) => { hatalar.push(String(e)) } }) })
  await act(async () => { kok?.unmount() })
  hata.mockRestore()
  kap.remove()
  return hatalar
}

it("'use client' yalnız durum, olay ya da bağlam kullanan dosyada; dangerouslySetInnerHTML yok", () => {
  const dosyalar = ['ApplicationTile', 'BrandTile', 'GuideCard', 'GuideShowcase', 'HomeHero', 'SpaceStory', 'StepCard', 'WelcomeGuide']
  for (const ad of dosyalar) {
    const kaynak = readFileSync(path.join(__dirname, `${ad}.tsx`), 'utf8')
    expect(/^\s*['"]use client['"]/.test(kaynak), ad).toBe(true)
    expect(kaynak.includes('dangerouslySetInnerHTML'), ad).toBe(false)
  }
})

describe('ApplicationTile', () => {
  it('bağlantı kutusu; yalnız onClick varsa klavyeyle basılan düğme; axe ihlali yok', async () => {
    const tikla = vi.fn()
    const { container } = render(<><ApplicationTile ad="Mutfak" alt="Davlumbaz" sayi="3 seri" href="/mutfak" ikon="/i.svg" /><ApplicationTile ad="Banyo" onClick={tikla} /></>)
    expect(screen.getByRole('link', { name: /Mutfak/ }).getAttribute('href')).toBe('/mutfak')
    const dugme = screen.getByRole('button', { name: /Banyo/ })
    expect(dugme.getAttribute('tabindex')).toBe('0')
    fireEvent.keyDown(dugme, { key: 'Enter' })
    fireEvent.keyDown(dugme, { key: ' ' })
    expect(tikla).toHaveBeenCalledTimes(2)
    expect((await axe(container)).violations).toEqual([])
  })
  it('mobil seçici: adres varsa aria-current bağlantı, yoksa aria-pressed düğme; axe ihlali yok', async () => {
    const { container } = render(<><ApplicationTile ad="A" mobil secili href="/a" /><ApplicationTile ad="B" mobil secili={false} onClick={() => {}} /></>)
    expect(screen.getByRole('link', { name: 'A' }).getAttribute('aria-current')).toBe('true')
    expect(screen.getByRole('button', { name: 'B' }).getAttribute('aria-pressed')).toBe('false')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('BrandTile', () => {
  it('logo alt metni bağlantı adıdır; kötü şema yazılmaz; axe ihlali yok', async () => {
    const { container } = render(<><BrandTile ad="Vortice" logo="/v.png" href="/marka/vortice" /><BrandTile ad="Kötü" logo="/k.png" href="javascript:alert(1)" /></>)
    expect(screen.getByRole('link', { name: 'Vortice' }).getAttribute('href')).toBe('/marka/vortice')
    expect(container.innerHTML).not.toContain('javascript:')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('GuideCard ve GuideShowcase', () => {
  const rehberler = [1, 2, 3].map((n) => ({ id: 'r' + n, ad: 'Yazı ' + n, ozet: 'Özet ' + n, tur: 'Seçim', tarih: '2026-01-0' + n, href: '/rehber/' + n, gorsel: '/g.png' }))
  it('bütün yazılar ve bağlantılar sunucu çıktısında; tarih çizilmez; hydrate hatasız', async () => {
    for (const oge of [<GuideShowcase key="a" rehberler={rehberler} />, <GuideShowcase key="b" rehberler={rehberler} mobil />, <GuideShowcase key="c" rehberler={rehberler} serit metin={METIN} />]) {
      const html = renderToString(oge)
      for (const n of [1, 2, 3]) expect(html).toContain('href="/rehber/' + n + '"')
      expect(html).not.toContain('2026-01')
      expect(await hidrat(oge)).toEqual([])
    }
  })
  it('kart biçimleri çizilir; axe ihlali yok', async () => {
    const { container } = render(
      <>
        {(['kart', 'one', 'satir', 'kapak'] as const).map((b) => <GuideCard key={b} bicim={b} ad={'Belge ' + b} eylem="İndir" okuma="3 dk okuma" href={'/b/' + b} gorsel="/g.png" />)}
      </>,
    )
    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect((await axe(container)).violations).toEqual([])
  })
  it('taşan şeritte oklar kaydırır', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(900)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
    const kay = vi.fn()
    Element.prototype.scrollBy = kay
    hareketAz(false)
    render(<GuideShowcase rehberler={rehberler} serit metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki' }))
    expect(kay).toHaveBeenCalledWith({ left: 240, behavior: 'smooth' })
  })
  it('yazı yoksa çizilmez', () => {
    const { container } = render(<GuideShowcase rehberler={[]} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('StepCard', () => {
  it('numara ve durum; bitti adımı etiketiyle okunur; axe ihlali yok', async () => {
    const { container } = render(<><StepCard no={1} baslik="Seçin" metin="Ürün seçin" /><StepCard no={2} durum="bitti" durumEtiketi="Tamamlandı" metin="Gönderildi" /></>)
    expect(screen.getByText('1')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Tamamlandı' }).textContent).toBe('✓')
    expect((await axe(container)).violations).toEqual([])
  })

  it('TL-32 (kabul turu D2, 375): numara yazısı telefonda da 17 px (28 px daire); önceden telefonda 13 px', () => {
    const { rerender } = render(<StepCard no={1} metin="Ürün seçin" />)
    const sayi = () => screen.getByText('1') as HTMLElement
    expect(sayi().style.fontSize).toBe('var(--size-editorial)')
    expect(sayi().style.width).toBe('40px')
    rerender(
      <OlcuBaglam.Provider value={true}>
        <StepCard no={1} metin="Ürün seçin" />
      </OlcuBaglam.Provider>,
    )
    expect(sayi().style.fontSize).toBe('var(--size-editorial)')
    expect(sayi().style.width).toBe('28px')
    expect(sayi().style.fontWeight).toBe('700')
  })
})

describe('SpaceStory', () => {
  it('h2, düğme bağlantısı, yer tutucu; kötü şema "#"; axe ihlali yok', async () => {
    const { container, rerender } = render(<SpaceStory baslik="Mutfakta koku" metin="Çözüm" dugme={{ ad: 'İncele', href: '/mutfak' }} yerTutucu="Mekân fotoğrafı" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Mutfakta koku' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'İncele' }).getAttribute('href')).toBe('/mutfak')
    expect(screen.getByText('Mekân fotoğrafı')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
    rerender(<SpaceStory tam gorsel="/g.jpg" baslik="X" dugme={{ ad: 'Git', href: 'javascript:alert(1)' }} />)
    expect(screen.getByRole('link', { name: 'Git' }).getAttribute('href')).toBe('#')
  })

  it('UA-73: tam kipte metin kutusu masaüstünde content-box (max-width yalnız içeriği sınırlar), telefonda varsayılan', () => {
    const { container, rerender } = render(<SpaceStory tam gorsel="/g.jpg" baslik="Mağaza" metin="Metin" />)
    const kutu = () => container.querySelector('h2')?.parentElement as HTMLElement
    expect(kutu().style.boxSizing).toBe('content-box')
    rerender(<SpaceStory tam mobil gorsel="/g.jpg" baslik="Mağaza" metin="Metin" />)
    expect(kutu().style.boxSizing).toBe('')
  })
})

describe('HomeHero', () => {
  const urunler: HomeHeroUrun[] = [
    { id: 'fan', ad: 'Fanlar', foto: '/f.png', alt: ['Kanal', 'Çatı'], href: '/fanlar' },
    { id: 'perde', ad: 'Hava Perdeleri', foto: '/p.png', href: '/perdeler' },
  ]
  it('sunucu çıktısında tek h1 ve grup bağlantısı; hydrate hatasız; axe ihlali yok', async () => {
    hareketAz(true)
    const oge = <HomeHero urunler={urunler} metin={METIN} teklifHref="/teklif" />
    const html = renderToString(oge)
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(html).toContain('href="/fanlar"')
    expect(html).toContain('href="/teklif"')
    expect(await hidrat(oge)).toEqual([])
    const { container } = render(oge)
    expect((await axe(container)).violations).toEqual([])
  })
  it('nokta ile grup seçilir ve İncele geçişten sonra onAc çağırır', () => {
    vi.useFakeTimers()
    hareketAz(true)
    const onAc = vi.fn()
    const teklif = vi.fn()
    render(<HomeHero urunler={urunler.map((u) => ({ ...u, href: undefined, onAc }))} metin={METIN} onTeklif={teklif} />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Hava Perdeleri' }).at(-1)!)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('hava perdesi')
    fireEvent.click(screen.getByRole('button', { name: 'Teklif iste' }))
    expect(teklif).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'İncele' }))
    expect(onAc).toHaveBeenCalledWith('perde')
  })
  it('kendiliğinden döner; odak içerideyken ve hareketi azaltta durur; söküldüğünde zamanlayıcı kalmaz', () => {
    vi.useFakeTimers()
    hareketAz(false)
    const { unmount } = render(<HomeHero urunler={urunler} metin={METIN} />)
    const h1 = () => screen.getByRole('heading', { level: 1 }).textContent
    act(() => { vi.advanceTimersByTime(4100) })
    expect(h1()).toContain('hava perdesi')
    fireEvent.focus(screen.getByRole('link', { name: 'İncele' }))
    act(() => { vi.advanceTimersByTime(9000) })
    expect(h1()).toContain('hava perdesi')
    unmount()
    expect(vi.getTimerCount()).toBe(0)
    hareketAz(true)
    render(<HomeHero urunler={urunler} metin={METIN} />)
    act(() => { vi.advanceTimersByTime(9000) })
    expect(h1()).toContain('fanlar')
  })
  it('mobilde yalnız öndeki grup sekme sırasında; ürün yoksa çizilmez', () => {
    hareketAz(true)
    const { container, rerender } = render(<HomeHero urunler={urunler} metin={METIN} mobil />)
    expect(container.querySelectorAll('[data-sahne-urun][tabindex="0"]')).toHaveLength(1)
    rerender(<HomeHero urunler={[]} metin={METIN} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('WelcomeGuide', () => {
  const mahaller = [{ id: 'genel', ad: 'Genel', href: '/', secili: true }, { id: 'mutfak', ad: 'Mutfak', href: '/mutfak' }]
  const temel = {
    baslik: 'Havalandırmada doğru ürün',
    alt: 'Açıklama',
    mahaller,
    mahalEtiket: 'Mekân',
    mekanlar: { etiket: 'Sık aranan', liste: [{ id: 'wc', ad: 'WC', href: '/wc' }] },
    roller: [{ id: 'ev', ad: 'Ev sahibi' }],
    rolEtiket: 'Size göre başlayalım',
    sabitYol: true,
    kisaYollar: [{ ad: 'Teklif iste', href: '/teklif', kisa: 'Teklif' }, { ad: 'Ürünler', href: '/urunler' }],
    atla: { etiket: 'Aşağıda', liste: [{ ad: 'Fanlar', onClick: () => {} }], tumu: { ad: 'Tüm çözümler', href: '/cozumler' } },
  }
  it('tek h1, mekân bağlantıları aria-current ile; sunucu çıktısı ve hydrate hatasız; axe ihlali yok', async () => {
    const oge = <WelcomeGuide {...temel} />
    const html = renderToString(oge)
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(html).toContain('href="/mutfak"')
    expect(html).toContain('href="/cozumler"')
    expect(await hidrat(oge)).toEqual([])
    const { container } = render(oge)
    expect(screen.getAllByRole('link', { name: 'Genel' })[0]?.getAttribute('aria-current')).toBe('true')
    expect((await axe(container)).violations).toEqual([])
  })
  it('telefonda "Sık aranan" çip satırı negatif kenar boşluğu taşımaz (kap zaten kenara taşıyor; 375\'te yatay taşma 391 idi)', () => {
    render(<WelcomeGuide {...temel} mobil />)
    const grup = screen.getByRole('group', { name: 'Sık aranan' })
    expect(grup.style.marginLeft).not.toContain('calc(-1')
    expect(grup.style.marginRight).not.toContain('calc(-1')
  })
  it('onClick verilen mekân yerinde döner (gezinme kesilir); verilmeyen bağlantı normal gezinir', () => {
    const sec = vi.fn()
    render(<WelcomeGuide {...temel} mahaller={[mahaller[0]!, { ...mahaller[1]!, onClick: sec }]} />)
    expect(fireEvent.click(screen.getAllByRole('link', { name: 'Mutfak' })[0]!)).toBe(false)
    expect(sec).toHaveBeenCalled()
    expect(fireEvent.click(screen.getByRole('link', { name: 'WC' }))).toBe(true)
  })
  it('rol düğmesi ve alçak pencerede liste kısalır; mobilde kısa ad', async () => {
    const tikla = vi.fn()
    const { container, rerender } = render(<WelcomeGuide {...temel} roller={[{ id: 'ev', ad: 'Ev sahibi', secili: true, onClick: tikla }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ev sahibi' }))
    expect(tikla).toHaveBeenCalled()
    rerender(<WelcomeGuide {...temel} mobil />)
    expect(screen.getByRole('link', { name: 'Teklif iste' }).textContent).toBe('Teklif')
    expect((await axe(container)).violations).toEqual([])
  })
  it('gözlemciler sökülürken bırakılır', () => {
    const birak = vi.fn()
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect = birak })
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect = birak })
    const { unmount } = render(<WelcomeGuide {...temel} />)
    unmount()
    expect(birak).toHaveBeenCalledTimes(2)
  })
})

describe('WelcomeGuide: hikaye ve atlaBicim (URN-212, prototip AnaSayfa.dc.html)', () => {
  const sec = vi.fn()
  const ortak = {
    baslik: 'Mutfak',
    mahaller: [{ id: 'm', ad: 'Mutfak', href: '/mutfak', secili: true }],
    hikaye: { baslik: 'Koku içeride kalmasın', metin: 'Davlumbaz tek başına yetmez.' },
    atla: { etiket: 'Bu seçimde, aşağıda', liste: [{ ad: 'Davlumbaz fanı', onClick: sec }], tumu: { ad: 'Tüm çözümler', href: '/mutfak' } },
  }

  it('prop verilmezse çıktı atlaBicim="liste" ile birebir aynıdır ve hikâye çizilmez', () => {
    const varsayilan = renderToString(<WelcomeGuide {...ortak} />)
    expect(varsayilan).toBe(renderToString(<WelcomeGuide {...ortak} atlaBicim="liste" />))
    expect(varsayilan).toBe(renderToString(<WelcomeGuide {...ortak} hikaye={undefined} />))
    expect(varsayilan).not.toContain('Koku içeride kalmasın')
    expect(varsayilan).toContain('Davlumbaz fanı')
  })

  it('atlaBicim="serit": hikâye kutusu ve hap şeridi çizilir, atlama çağrılır', () => {
    render(<WelcomeGuide {...ortak} atlaBicim="serit" />)
    expect(screen.getByText('Koku içeride kalmasın')).toBeTruthy()
    expect(screen.getByText('Davlumbaz tek başına yetmez.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Davlumbaz fanı/ }))
    expect(sec).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Tüm çözümler' }).getAttribute('href')).toBe('/mutfak')
  })

  it('serit: mekân sekmesi varken hikâye yoksa yuva görünmez yer tutar', () => {
    const { container } = render(<WelcomeGuide {...ortak} hikaye={undefined} atlaBicim="serit" />)
    const yuva = container.querySelector('[data-hikaye]') as HTMLElement
    expect(yuva.getAttribute('aria-hidden')).toBe('true')
    expect(yuva.style.visibility).toBe('hidden')
  })
})
