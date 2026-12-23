import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { type ReactElement, useState } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ImageViewer } from '../photo/ImageViewer'
import { GoruntuBaglam, OlcuBaglam, type GoruntuAc } from '../shell/KiyasBaglam'
import { CatalogMode, type CatalogSayfa } from './CatalogMode'
import { CutawayView } from './CutawayView'
import { SeriesPicker } from './SeriesPicker'

/** Aile grubu (TSR-111): davranış, axe, hydrate. jsdom dokunma ve yerleşim ölçmez. */
afterEach(cleanup)

async function hydrateHatalari(eleman: ReactElement): Promise<unknown[]> {
  const kap = document.createElement('div')
  kap.innerHTML = renderToString(eleman)
  document.body.appendChild(kap)
  const hatalar: unknown[] = []
  const casus = vi.spyOn(console, 'error').mockImplementation((...a) => { hatalar.push(a) })
  let kok!: ReturnType<typeof hydrateRoot>
  await act(async () => {
    kok = hydrateRoot(kap, eleman, { onRecoverableError: (e) => { hatalar.push(e) } })
  })
  await act(async () => { kok.unmount() })
  casus.mockRestore()
  kap.remove()
  return hatalar
}

const METIN = {
  'ds.seri-secin': 'Seri seçin',
  'ds.seri-secin-n': 'Seri seçin · {n} seri',
  'ds.icinde-ne-var': 'İçinde ne var',
  'ds.n-parca': '{n} parça',
  'ds.tam-ekran-ac': 'Tam ekran görüntü',
  't.kapat': 'Kapat',
  't.onceki-fotograf': 'Önceki fotoğraf',
  't.sonraki-fotograf': 'Sonraki fotoğraf',
  'pnl.kirli': 'Kaydedilmedi',
  'ds.onceki-katalog-sayfasi': 'Önceki katalog sayfası',
  'ds.sonraki-katalog-sayfasi': 'Sonraki katalog sayfası',
  'ds.katalog-sira': '{i} / {N} · s. {n}',
  'ds.siteye-don': 'Siteye dön',
  'ds.bu-sayfadaki-modeller': 'Bu sayfadaki modeller',
  'ds.kat-kapat': 'Kartı kapat',
  'ds.kat-kiyasta': 'Kıyasta',
  'ss.kiyasla': 'Kıyasla',
  'ds.kat-urun': 'Ürün sayfası',
  't.listede': 'Listede',
  't.teklif-listesine-ekle': 'Teklif listesine ekle',
  'ds.kat-ara': 'Katalogda ara',
  'ds.kat-ara-ipucu': 'Model ya da değer',
  'ds.kat-sonuc': '{n} sayfa',
  'ds.kat-sonuc-yok': 'Sonuç yok',
  'ds.kat-sayfa': 's. {n}',
  'ds.bolumler': 'Bölümler',
  'ds.dogrudan-git': 'Doğrudan git',
  'ds.katalog-atlama': '{ad} s.{n}',
  'ds.katalog-sayfa-ust': 'Katalog sayfası {n}',
  'ds.kat-uygun-n': '{n} uygun model',
}

const SERILER = [
  { id: 'q', ad: 'Lineo Quiet', href: '/aile/quiet' },
  { id: 's', ad: 'Lineo', href: '/aile/lineo' },
]

describe('SeriesPicker', () => {
  it('adresli seriler bağlantıdır, seçili aria-current taşır; axe 0', async () => {
    const sec = vi.fn()
    const { container } = render(<SeriesPicker seriler={SERILER} secili="q" onSec={sec} metin={METIN} />)
    const q = screen.getByRole('link', { name: 'Lineo Quiet' })
    expect(q.getAttribute('href')).toBe('/aile/quiet')
    expect(q.getAttribute('aria-current')).toBe('page')
    expect(fireEvent.click(screen.getByRole('link', { name: 'Lineo' }))).toBe(false)
    expect(sec).toHaveBeenCalledWith('s')
    expect((await axe(container)).violations).toEqual([])
  })

  it('yeni sekmede açma (ctrl) tarayıcıya bırakılır', () => {
    const sec = vi.fn()
    render(<SeriesPicker seriler={SERILER} secili="q" onSec={sec} metin={METIN} />)
    expect(fireEvent.click(screen.getByRole('link', { name: 'Lineo' }), { ctrlKey: true })).toBe(true)
    expect(sec).not.toHaveBeenCalled()
  })

  it('güvensiz adres bağlantı olmaz', () => {
    const { container } = render(<SeriesPicker seriler={[{ id: 'a', ad: 'A', href: 'javascript:alert(1)' }, { id: 'b', ad: 'B', href: '//kotu.test' }]} metin={METIN} />)
    expect(container.querySelector('a')).toBeNull()
    expect(screen.getAllByRole('radio')).toHaveLength(2)
  })

  it('adressiz seriler radyo grubu: ok tuşu seçer ve odağı taşır; axe 0', async () => {
    const sec = vi.fn()
    const { container } = render(<SeriesPicker seriler={[{ id: 'a', ad: 'A' }, { id: 'b', ad: 'B' }]} secili="a" onSec={sec} metin={METIN} />)
    const [a, b] = screen.getAllByRole('radio')
    expect(screen.getByRole('radiogroup', { name: 'Seri seçin' })).toBeTruthy()
    expect([a?.getAttribute('tabindex'), b?.getAttribute('tabindex')]).toEqual(['0', '-1'])
    fireEvent.keyDown(a!, { key: 'ArrowRight' })
    expect(sec).toHaveBeenCalledWith('b')
    expect(document.activeElement).toBe(b)
    expect((await axe(container)).violations).toEqual([])
  })

  it('tek serili ailede çizilmez; hydrate temiz', async () => {
    const { container } = render(<SeriesPicker seriler={[SERILER[0]!]} metin={METIN} />)
    expect(container.firstChild).toBeNull()
    expect(await hydrateHatalari(<SeriesPicker seriler={SERILER} secili="q" metin={METIN} />)).toEqual([])
  })
})

const ISARETLER = [
  { x: 20, y: 30, ad: 'Pervane', aciklama: 'Geriye eğik' },
  { x: 70, y: 60, ad: 'Motor' },
]

describe('CutawayView', () => {
  it('görsel ya da işaret yoksa çizilmez', () => {
    const a = render(<CutawayView gorsel="" isaretler={ISARETLER} metin={METIN} />)
    expect(a.container.firstChild).toBeNull()
    a.unmount()
    const b = render(<CutawayView gorsel="/k.png" isaretler={[]} metin={METIN} />)
    expect(b.container.firstChild).toBeNull()
  })

  it('satır açılır; liste düğmesi işareti vurgular; axe 0 (kapalı ve açık)', async () => {
    const { container } = render(<CutawayView gorsel="/k.png" alt="Kesit" isaretler={ISARETLER} metin={METIN} />)
    const satir = screen.getByRole('button', { name: /2 parça/ })
    expect(screen.queryByText('Pervane')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(satir)
    const oge = screen.getByRole('button', { name: /Pervane\s*Geriye eğik/ })
    fireEvent.click(oge)
    expect(oge.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: '1. Pervane' }).getAttribute('aria-pressed')).toBe('true')
    expect(container.textContent).not.toContain('⟦')
    expect((await axe(container)).violations).toEqual([])
  })

  it('tam ekran düğmesi görüntüleyiciyi açar, Esc kapatır', () => {
    render(<CutawayView gorsel="/k.png" alt="Kesit" isaretler={ISARETLER} acik metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tam ekran görüntü' }))
    expect(screen.getByRole('dialog', { name: 'İçinde ne var' })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('ölçü bağlamı mobilse görsel ve liste tek sütun (SR-56…59: prop verilmese de)', () => {
    const { container, rerender } = render(<CutawayView gorsel="/k.png" isaretler={ISARETLER} acik metin={METIN} />)
    const izgara = () => container.querySelector('ol')!.parentElement as HTMLElement
    expect(izgara().style.gridTemplateColumns).toContain('1.4fr')
    rerender(
      <OlcuBaglam.Provider value>
        <CutawayView gorsel="/k.png" isaretler={ISARETLER} acik metin={METIN} />
      </OlcuBaglam.Provider>,
    )
    expect(izgara().style.gridTemplateColumns).toBe('minmax(0,1fr)')
  })

  it('sunucu ve istemci ilk karesi aynı', async () => {
    expect(await hydrateHatalari(<CutawayView gorsel="/k.png" isaretler={ISARETLER} acik metin={METIN} />)).toEqual([])
  })
})

const SAYFALAR: CatalogSayfa[] = [
  { no: 28, zemin: '/z28.jpg', alt: 'Tablo sayfası', katman: [[10, 10, 2, 'ME 100', 1, '', 0, 'me100'], [10, 20, 2, 'Debi 250', 0, '', 0, '']] },
  { no: 30, zemin: '/z30.jpg', katman: [[10, 10, 2, 'Eğri başlığı', 1, '', 0, '']] },
]
const modelBul = (k: string) => (k === 'me100' ? { sku: 'SKU1', ad: 'ME 100', ozet: '250 m³/h' } : null)

describe('CatalogMode', () => {
  it('sayfa yoksa çizilmez', () => {
    const { container } = render(<CatalogMode baslik="Aile" sayfalar={[]} metin={METIN} />)
    expect(container.firstChild).toBeNull()
  })

  it('sayfalar arasında gezer; var olmayan sayfaya atlama çizilmez; axe 0', async () => {
    const sayfa = vi.fn()
    const { container } = render(
      <CatalogMode baslik="Lineo" sayfalar={SAYFALAR} onSayfa={sayfa} atlamalar={[{ ad: 'Eğri', no: 30 }, { ad: 'Yok', no: 99 }]} metin={METIN} />,
    )
    expect(screen.getByText('1 / 2 · s. 28')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Yok s.99' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki katalog sayfası' }))
    expect(sayfa).toHaveBeenCalledWith(30)
    expect(screen.getByText('2 / 2 · s. 30')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Önceki katalog sayfası' }))
    expect(screen.getByText('1 / 2 · s. 28')).toBeTruthy()
    expect(container.textContent).not.toContain('⟦')
    expect((await axe(container)).violations).toEqual([])
  })

  it('model adı kart açar; kıyas ve teklif bildirilir; Esc kapatır; axe 0', async () => {
    const teklif = vi.fn()
    const urun = vi.fn()
    let kiyasta = false
    const { container } = render(
      <CatalogMode baslik="Lineo" sayfalar={SAYFALAR} modelBul={modelBul} onModel={vi.fn()} onTeklif={teklif} onUrun={urun}
        onKiyas={() => { kiyasta = !kiyasta }} kiyasta={() => kiyasta} metin={METIN} />,
    )
    const grup = screen.getByRole('group', { name: 'Bu sayfadaki modeller' })
    fireEvent.click(within(grup).getByRole('button', { name: 'ME 100' }))
    const kart = screen.getByRole('dialog', { name: 'ME 100' })
    expect(kart.textContent).toContain('250 m³/h')
    expect(document.activeElement).toBe(kart)
    fireEvent.click(within(kart).getByRole('button', { name: 'Kıyasla' }))
    expect(within(kart).getByRole('button', { name: 'Kıyasta' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(kart).getByRole('button', { name: 'Teklif listesine ekle' }))
    expect(teklif).toHaveBeenCalledWith('SKU1')
    expect(within(kart).getByRole('button', { name: 'Listede' })).toBeTruthy()
    fireEvent.click(within(kart).getByRole('button', { name: 'Ürün sayfası' }))
    expect(urun).toHaveBeenCalledWith('SKU1')
    expect((await axe(container)).violations).toEqual([])
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('çok kodlu hücre seçim listesi açar, satır o modelin kartını açar; axe 0', async () => {
    const bul = (k: string) => ({ sku: k, ad: 'Model ' + k })
    const { container } = render(
      <CatalogMode baslik="Lineo" sayfalar={[{ no: 1, katman: [[1, 1, 2, 'a / b', 0, '', 0, 'a,b']] }]} modelBul={bul} onModel={vi.fn()} metin={METIN} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'a / b' }))
    const liste = screen.getByRole('dialog', { name: '2 uygun model' })
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(within(liste).getByRole('button', { name: 'Model b' }))
    expect(screen.getByRole('dialog', { name: 'Model b' })).toBeTruthy()
  })

  it('arama sayfayı bulur ve oraya gider; sayfa değişince kart kapanır', () => {
    render(<CatalogMode baslik="Lineo" sayfalar={SAYFALAR} modelBul={modelBul} onModel={vi.fn()} metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: /Bölümler/ }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Katalogda ara' }), { target: { value: 'eğri' } })
    fireEvent.click(screen.getByRole('button', { name: /Eğri başlığı/ }))
    expect(screen.getByText('2 / 2 · s. 30')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('dışarıdan yazı tipi bağlantısı eklemez', () => {
    render(<CatalogMode baslik="Lineo" sayfalar={SAYFALAR} metin={METIN} />)
    expect(document.head.querySelector('link[href*="fonts.googleapis"]')).toBeNull()
  })

  it('sunucu ve istemci ilk karesi aynı (iki görünüm)', async () => {
    const p = { baslik: 'Lineo', sayfalar: SAYFALAR, modelBul, onModel: () => {}, metin: METIN }
    expect(await hydrateHatalari(<CatalogMode {...p} />)).toEqual([])
    expect(await hydrateHatalari(<CatalogMode {...p} mobil />)).toEqual([])
  })
})

describe('doğrulayıcı bulguları', () => {
  it('kabuk görüntüleyicisinde işaret seçilir, ikinci dokunuş kaldırır, liste senkron; axe 0', async () => {
    function Kabuk() {
      const [o, setO] = useState<GoruntuAc | null>(null)
      return (
        <GoruntuBaglam.Provider value={{ ac: setO }}>
          <CutawayView gorsel="/k.png" alt="Kesit" isaretler={ISARETLER} acik metin={METIN} />
          {o ? <ImageViewer acik gorseller={o.gorseller} baslik={o.baslik} metin={METIN} /> : null}
        </GoruntuBaglam.Provider>
      )
    }
    const { container } = render(<Kabuk />)
    fireEvent.click(screen.getByRole('button', { name: 'Tam ekran görüntü' }))
    const pencere = screen.getByRole('dialog')
    const isaret = within(pencere).getByRole('button', { name: '1. Pervane' })
    const liste = screen.getByRole('button', { name: /Pervane\s*Geriye eğik/ })
    fireEvent.pointerEnter(isaret, { pointerType: 'touch' })
    fireEvent.click(isaret)
    expect(isaret.getAttribute('aria-pressed')).toBe('true')
    expect(within(pencere).getByRole('status').textContent).toContain('Geriye eğik')
    expect(liste.getAttribute('aria-pressed')).toBe('true')
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(isaret)
    expect(isaret.getAttribute('aria-pressed')).toBe('false')
    expect(within(pencere).queryByRole('status')).toBeNull()
    expect(liste.getAttribute('aria-pressed')).toBe('false')
  })

  it('odak ve ardından tıklama (dokunma sırası) seçimi hemen geri almaz', () => {
    render(<CutawayView gorsel="/k.png" isaretler={ISARETLER} acik metin={METIN} />)
    const liste = screen.getByRole('button', { name: /Pervane\s*Geriye eğik/ })
    fireEvent.focus(liste)
    fireEvent.click(liste)
    expect(liste.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(liste)
    expect(liste.getAttribute('aria-pressed')).toBe('false')
  })

  it('telefonda klavyeyle (koordinatsız) tıklama model kartını açar', () => {
    render(<CatalogMode baslik="Lineo" sayfalar={SAYFALAR} modelBul={modelBul} onModel={vi.fn()} mobil metin={METIN} />)
    const kod = screen.getByRole('button', { name: 'ME 100' })
    /* jsdom bütün kutuları 0,0'da verir; gerçek sayfadaki gibi kod (0,0)'dan uzakta olsun. */
    kod.getBoundingClientRect = () => new DOMRect(100, 100, 40, 10)
    fireEvent.click(kod, { detail: 0 })
    expect(screen.getByRole('dialog', { name: 'ME 100' })).toBeTruthy()
  })

  it('açılışta kaydırma yardımcısı ani: true ile çağrılır', () => {
    vi.useFakeTimers()
    const kaydir = vi.fn()
    const W = window as { VHBolumeKaydir?: unknown }
    W.VHBolumeKaydir = kaydir
    render(<CatalogMode baslik="Lineo" sayfalar={SAYFALAR} metin={METIN} />)
    act(() => { vi.advanceTimersByTime(1) })
    expect(kaydir).toHaveBeenCalledWith(expect.any(HTMLElement), { ani: true })
    delete W.VHBolumeKaydir
    vi.useRealTimers()
  })
})
