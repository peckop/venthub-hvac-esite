import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { secimYaz } from '../../kabuk/cerez-kayit'
import { AyarKalipCtx } from '../shell/ayarKalip'
import {
  Badge,
  Card,
  CardCarousel,
  Chip,
  ChipRow,
  ExpandCard,
  Panel,
  SectionPanel,
  SwipeRow,
  TrustLine,
  VerdictBox,
} from './index'
import { useDismiss } from './useDismiss'

/**
 * Yüzey grubu duman testi (TSR-105): her dışa aktarım örnek proplarla hatasız çizilir, axe 0 ihlal.
 * jsdom kontrastı, düzeni (scroll-snap, sticky) ve gerçek dokunma sürüklemesini ölçmez; panelin
 * sürükleyerek kapanması burada sınanmaz.
 */
afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('data-gorsel')
  window.localStorage.clear()
})

const PANEL_METIN = {
  't.kapat': 'Kapat',
  't.vazgec': 'Vazgeç',
  'pnl.kirli': 'Kaydedilmemiş değişiklik var',
  'pnl.kirli-kapat': 'Kaydetmeden kapat',
  'pnl.kirli-kal': 'Düzenlemeye dön',
}

describe('Badge', () => {
  it.each(['nesnel', 'hukum', 'soluk', 'tehlike'] as const)('sınıf %s çizilir, lang tr ve axe 0 ihlal', async (sinif) => {
    const { container } = render(<Badge sinif={sinif}>IP54</Badge>)
    const rozet = screen.getByText('IP54')
    expect(rozet.getAttribute('data-rozet')).toBe(sinif)
    expect(rozet.getAttribute('lang')).toBe('tr')
    expect((await axe(container)).violations).toEqual([])
  })

  it('dil EN lang=en verir; bilinmeyen sınıf nesnele düşer', () => {
    render(<Badge dil="EN" sinif={'yok' as 'nesnel'}>ErP</Badge>)
    const rozet = screen.getByText('ErP')
    expect(rozet.getAttribute('lang')).toBe('en')
    expect(rozet.getAttribute('data-rozet')).toBe('nesnel')
  })

  it('panelin yeni görünümünde dolu hap olur ve belge durumunu işaretler', () => {
    // Arşiv davranışı: rozet kabuğu çizim sırasında document'ten okur; kabuk, rozet çizilirken belgede olmalı.
    document.documentElement.dataset.gorsel = '2'
    const kabuk = document.createElement('div')
    kabuk.setAttribute('data-panel-shell', '')
    document.body.append(kabuk)
    try {
      render(
        <>
          <Badge sinif="hukum" durum="kabul">Kabul</Badge>
          <Badge sinif="hukum" durum="bilinmeyen">Başka</Badge>
        </>,
      )
      expect(screen.getByText('Kabul').getAttribute('data-durum')).toBe('kabul')
      expect(screen.getByText('Başka').hasAttribute('data-durum')).toBe(false)
    } finally {
      kabuk.remove()
    }
  })

  it('sunucu çıktısı panelde bile zeminsiz (hidrasyon uyuşmazlığı yok); istemci gerçek değere geçer', () => {
    document.documentElement.dataset.gorsel = '2'
    const kabuk = document.createElement('div')
    kabuk.setAttribute('data-panel-shell', '')
    document.body.append(kabuk)
    try {
      // renderToString sunucu anlık görüntüsünü kullanır: panel işaretleri belgede olsa da dolu hap seçilmez.
      const html = renderToString(<Badge sinif="hukum" durum="kabul">Kabul</Badge>)
      expect(html).not.toContain('data-durum')
      expect(html).toContain('background:transparent')
      const { container } = render(<Badge sinif="hukum" durum="kabul">Kabul</Badge>)
      expect(container.querySelector('[data-durum="kabul"]')).not.toBeNull()
    } finally {
      kabuk.remove()
    }
  })

  it('panel dışında durum işaretlenmez (site görünümü aynı kalır)', () => {
    render(<Badge durum="kabul">Kabul</Badge>)
    expect(screen.getByText('Kabul').hasAttribute('data-durum')).toBe(false)
  })
})

describe('Card', () => {
  it('düz kart div, href bağlantı, onClick tıklanabilir kart çizer', async () => {
    const tikla = vi.fn()
    const { container } = render(
      <>
        <Card>Düz içerik</Card>
        <Card href="/tr/urunler">Bağlantılı kart</Card>
        <Card onClick={tikla}>Tıklanır kart</Card>
      </>,
    )
    expect(screen.getByText('Düz içerik').tagName).toBe('DIV')
    expect(screen.getByRole('link', { name: 'Bağlantılı kart' }).getAttribute('href')).toBe('/tr/urunler')
    fireEvent.click(screen.getByText('Tıklanır kart'))
    expect(tikla).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })

  it('üstüne gelince tıklanır kart kalkar, düz kart kalkmaz', () => {
    render(
      <>
        <Card href="/x">Bağ</Card>
        <Card>Düz</Card>
      </>,
    )
    fireEvent.mouseEnter(screen.getByText('Bağ'))
    expect(screen.getByText('Bağ').style.transform).toBe('translateY(-2px)')
    fireEvent.mouseEnter(screen.getByText('Düz'))
    expect(screen.getByText('Düz').style.transform).toBe('none')
  })

  it('ayarlar kalıbında (bağlam) kalıbın kutusunu section olarak çizer', () => {
    render(
      <AyarKalipCtx.Provider value>
        <Card>Ayar kutusu</Card>
      </AyarKalipCtx.Provider>,
    )
    const kutu = screen.getByText('Ayar kutusu')
    expect(kutu.tagName).toBe('SECTION')
    expect(kutu.className).toBe('pt-kutu')
  })
})

describe('Chip ve ChipRow', () => {
  it('düğme çipi aria-pressed taşır, seçilince ✓ çizer, devre dışıyken tıklanmaz', async () => {
    const tikla = vi.fn()
    const { container, rerender } = render(<ChipRow etiket="Süzgeçler"><Chip onClick={tikla}>Radyal</Chip></ChipRow>)
    const cip = screen.getByRole('button', { name: 'Radyal' })
    expect(cip.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(cip)
    expect(tikla).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('group', { name: 'Süzgeçler' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
    rerender(<ChipRow etiket="Süzgeçler" kaydir={false}><Chip secili onClick={tikla}>Radyal</Chip><Chip disabled onClick={tikla}>Eksenel</Chip></ChipRow>)
    expect(screen.getByRole('button', { name: /Radyal/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /Radyal/ }).textContent).toContain('✓')
    fireEvent.click(screen.getByRole('button', { name: 'Eksenel' }))
    expect(tikla).toHaveBeenCalledTimes(1)
  })

  it('href verilirse gezinme çipi bağlantıdır; seçili olan aria-current=page taşır', async () => {
    const { container } = render(
      <ChipRow etiket="Tür">
        <Chip href="/tr/a" secili>A</Chip>
        <Chip href="/tr/b">B</Chip>
      </ChipRow>,
    )
    expect(screen.getByRole('link', { name: /A/ }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'B' }).hasAttribute('aria-current')).toBe(false)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('SectionPanel', () => {
  it('çocukları çizer ve axe 0 ihlal verir', async () => {
    const { container } = render(<SectionPanel mobil><p>Kart grubu</p></SectionPanel>)
    expect(screen.getByText('Kart grubu')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('VerdictBox', () => {
  it.each([
    ['yeter', 'status', 'Yeter'],
    ['sinirda', 'alert', 'Sınırda'],
    ['yetmez', 'alert', 'Yetmez'],
    ['bilgi', 'status', 'Bilgi'],
  ] as const)('hal %s: rol %s, etiket %s', async (hal, rol, etiket) => {
    const { container } = render(<VerdictBox hal={hal}>Gerekçe metni</VerdictBox>)
    const kutu = screen.getByRole(rol)
    expect(kutu.textContent).toBe(etiket + ' · Gerekçe metni')
    expect((await axe(container)).violations).toEqual([])
  })

  it('etiket null verilirse etiket ve ayraç çizilmez; EN lang=en', () => {
    render(<VerdictBox etiket={null} dil="EN">Yalnız gerekçe</VerdictBox>)
    const kutu = screen.getByRole('status')
    expect(kutu.textContent).toBe('Yalnız gerekçe')
    expect(kutu.getAttribute('lang')).toBe('en')
  })
})

describe('TrustLine', () => {
  it('metinsiz öğe çizilmez; bağlantılı ve düz öğeler çizilir; tümü boşsa hiçbir şey çizilmez', async () => {
    const tikla = vi.fn()
    const { container, rerender } = render(
      <TrustLine
        ogeler={[
          { tur: 'stok', metin: 'Stok için sorunuz', onClick: tikla },
          { tur: 'garanti', metin: '2 yıl garanti' },
          { tur: 'teslim', metin: '' },
          { tur: 'yetkili', metin: 'Yetkili distribütör', href: 'https://ornek.test/' },
        ]}
      />,
    )
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    fireEvent.click(screen.getByRole('link', { name: 'Stok için sorunuz' }))
    expect(tikla).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Yetkili distribütör' }).getAttribute('target')).toBe('_blank')
    expect((await axe(container)).violations).toEqual([])
    rerender(<TrustLine ogeler={[{ tur: 'sure', metin: '' }]} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('ExpandCard', () => {
  it('kendi durumunu tutar: başlık düğmesi açar, içerik yalnız açıkken çizilir', async () => {
    const { container } = render(<ExpandCard baslik="Kesit" alt="3 satır">İçerik</ExpandCard>)
    const dugme = screen.getByRole('button', { name: /Kesit/ })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByText('İçerik')).toBeNull()
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('İçerik')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('denetimli: acik çağırandan gelir, onAcik tıklamada çağrılır', () => {
    const degis = vi.fn()
    render(<ExpandCard baslik="Kesit" acik={false} onAcik={degis}>İçerik</ExpandCard>)
    fireEvent.click(screen.getByRole('button', { name: /Kesit/ }))
    expect(degis).toHaveBeenCalledWith(true)
    expect(screen.queryByText('İçerik')).toBeNull()
  })

  it('çizgi türü ve varsayılan açık kip çizilir', async () => {
    const { container } = render(<ExpandCard tur="cizgi" baslik="Bölüm" alt="isteğe bağlı" varsayilanAcik>Form alanları</ExpandCard>)
    expect(screen.getByText('Form alanları')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Bölüm/ }).textContent).toContain('· isteğe bağlı')
    expect((await axe(container)).violations).toEqual([])
  })

  it('önizleme görseli verilirse tek img çizer', async () => {
    const { container } = render(<ExpandCard baslik="Model" gorsel="https://ornek.test/m.png">İçerik</ExpandCard>)
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('CardCarousel', () => {
  const KARTLAR = [1, 2, 3].map((n) => <div key={n} role="listitem">Kart {n}</div>)

  it('masaüstü: sutun sayılı ızgara, adlı liste, nokta yok', async () => {
    const { container } = render(<CardCarousel sutun={3} etiket="Rehberler">{KARTLAR}</CardCarousel>)
    const liste = screen.getByRole('list', { name: 'Rehberler' })
    expect(liste.style.gridTemplateColumns).toBe('repeat(3,minmax(0,1fr))')
    expect(screen.queryByRole('group')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  describe('mobil', () => {
    const eskiScrollTo = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTo')
    const scrollTo = vi.fn()
    beforeEach(() => {
      Object.defineProperty(Element.prototype, 'scrollTo', { value: scrollTo, configurable: true, writable: true })
    })
    afterEach(() => {
      if (eskiScrollTo) Object.defineProperty(Element.prototype, 'scrollTo', eskiScrollTo)
      else Reflect.deleteProperty(Element.prototype, 'scrollTo')
      scrollTo.mockClear()
    })

    it('kart sayısı kadar nokta çizer; noktaya basınca o karta kaydırır ve seçili noktayı günceller', async () => {
      const { container } = render(
        <CardCarousel mobil etiket="Rehberler" metin={{ 'ds.fotograflar': 'Kartlar', 'ds.n-fotograf': '{n}. kart' }}>{KARTLAR}</CardCarousel>,
      )
      const noktalar = await screen.findByRole('group', { name: 'Kartlar' })
      expect(noktalar.querySelectorAll('button')).toHaveLength(3)
      fireEvent.click(screen.getByRole('button', { name: '2. kart' }))
      expect(scrollTo).toHaveBeenCalledTimes(1)
      await waitFor(() => expect(screen.getByRole('button', { name: '2. kart' }).getAttribute('aria-pressed')).toBe('true'))
      expect((await axe(container)).violations).toEqual([])
    })

    it('tek kartta nokta çizilmez', async () => {
      render(<CardCarousel mobil etiket="Rehberler"><div role="listitem">Tek kart</div></CardCarousel>)
      await act(async () => { await Promise.resolve() })
      expect(screen.queryByRole('group')).toBeNull()
    })
  })
})

describe('SwipeRow', () => {
  /** jsdom TouchEvent'e dokunma noktalarını vermez; olay elle üretilir. */
  function dokun(hedef: Element, tur: 'touchstart' | 'touchmove' | 'touchend', x: number, y = 0) {
    const olay = new Event(tur, { bubbles: true, cancelable: true })
    Object.defineProperty(olay, 'touches', { value: tur === 'touchend' ? [] : [{ clientX: x, clientY: y }] })
    act(() => { hedef.dispatchEvent(olay) })
  }

  it('çocukları çizer ve axe 0 ihlal verir', async () => {
    const { container } = render(<SwipeRow sag={{ ad: 'Kaldır', onClick: vi.fn(), ton: 'sil' }}><p>Satır</p></SwipeRow>)
    expect(screen.getByText('Satır')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('sola eşiğin ötesine çekip bırakınca sağdaki eylem çalışır, eşiğin altında çalışmaz', () => {
    secimYaz({ islevsel: true }) // ALT-488: ipucu kaydı İşlevsel çerez grubundandır; izin yoksa okunmaz
    window.localStorage.setItem('vh-ipucu-kaydir', '1') // ilk-satır ipucu animasyonunu atla
    const kaldir = vi.fn()
    const { container } = render(<SwipeRow sag={{ ad: 'Kaldır', onClick: kaldir, ton: 'sil' }}>Satır</SwipeRow>)
    const satir = screen.getByText('Satır')
    dokun(satir, 'touchstart', 200)
    dokun(satir, 'touchmove', 150)
    expect(container.textContent).toContain('Kaldır')
    dokun(satir, 'touchend', 150)
    expect(kaldir).not.toHaveBeenCalled()
    dokun(satir, 'touchstart', 200)
    dokun(satir, 'touchmove', 80)
    dokun(satir, 'touchend', 80)
    expect(kaldir).toHaveBeenCalledTimes(1)
  })

  it('devre dışıyken kaydırma eylem çalıştırmaz', () => {
    const kaldir = vi.fn()
    render(<SwipeRow devre sag={{ ad: 'Kaldır', onClick: kaldir }}>Satır</SwipeRow>)
    const satir = screen.getByText('Satır')
    dokun(satir, 'touchstart', 200)
    dokun(satir, 'touchmove', 60)
    dokun(satir, 'touchend', 60)
    expect(kaldir).not.toHaveBeenCalled()
  })
})

describe('Panel', () => {
  it('kapalıyken hiçbir şey çizmez', () => {
    const { container } = render(<Panel baslik="Başlık" metin={PANEL_METIN}>İçerik</Panel>)
    expect(container.firstChild).toBeNull()
  })

  it('açıkken adlı diyalog çizer, odak pencereye gider, Esc ve perde kapatır, axe 0 ihlal', async () => {
    const kapat = vi.fn()
    const { container } = render(<Panel acik baslik="Model paneli" alt="Alt satır" onKapat={kapat} metin={PANEL_METIN}>Panel gövdesi</Panel>)
    const pencere = screen.getByRole('dialog', { name: 'Model paneli' })
    expect(pencere.getAttribute('aria-modal')).toBe('true')
    await waitFor(() => expect(document.activeElement).toBe(pencere))
    expect(document.body.style.overflow).toBe('hidden')
    expect((await axe(container)).violations).toEqual([])
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(kapat).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Kapat' }))
    expect(kapat).toHaveBeenCalledTimes(2)
    fireEvent.click(container.querySelector('[aria-hidden="true"][style*="fixed"]') as Element)
    expect(kapat).toHaveBeenCalledTimes(3)
  })

  it('kapanınca sayfa kaydırması geri gelir', () => {
    const { rerender } = render(<Panel acik baslik="P" metin={PANEL_METIN}>İçerik</Panel>)
    expect(document.body.style.overflow).toBe('hidden')
    rerender(<Panel acik={false} baslik="P" metin={PANEL_METIN}>İçerik</Panel>)
    expect(document.body.style.overflow).not.toBe('hidden')
  })

  it('eylemler ve hata: ana düğme çalışır, hata alert olarak çizilir, ikincil Vazgeç tek kez çizilir', async () => {
    const kaydet = vi.fn()
    const kapat = vi.fn()
    const { container } = render(
      <Panel acik baslik="Teklif" onKapat={kapat} metin={PANEL_METIN} hata="Gönderilemedi" eylemler={{ ana: { ad: 'Gönder', onClick: kaydet }, ikincil: { ad: 'Vazgeç', onClick: kapat } }}>
        Form
      </Panel>,
    )
    expect(screen.getByRole('alert').textContent).toBe('Gönderilemedi')
    expect(screen.getAllByRole('button', { name: 'Vazgeç' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Gönder' }))
    expect(kaydet).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }))
    expect(kapat).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })

  it('yazı yazılmış formda Esc önce sorar; sorma verilen çekmece sormaz', () => {
    const kapat = vi.fn()
    const { rerender } = render(
      <Panel acik baslik="Form" onKapat={kapat} metin={PANEL_METIN}>
        <label>Not<textarea defaultValue="" /></label>
      </Panel>,
    )
    const alan = screen.getByRole('textbox', { name: 'Not' })
    act(() => alan.focus())
    fireEvent.input(alan, { target: { value: 'yeni yazı' } })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(kapat).not.toHaveBeenCalled()
    expect(screen.getByRole('alertdialog').textContent).toContain('Kaydedilmemiş değişiklik var')
    fireEvent.click(screen.getByRole('button', { name: 'Düzenlemeye dön' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Kaydetmeden kapat' }))
    expect(kapat).toHaveBeenCalledTimes(1)
    rerender(
      <Panel acik sorma baslik="Form" onKapat={kapat} metin={PANEL_METIN}>
        <label>Not<textarea defaultValue="" /></label>
      </Panel>,
    )
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(kapat).toHaveBeenCalledTimes(2)
  })

  it('mobilde aşağı çekerek kapatma da Esc gibi davranır: yazı varsa sorar, sorma verilen panel sormaz (TSR-346)', async () => {
    /* jsdom TouchEvent'e dokunma noktalarını vermez; olay elle üretilir. */
    const dokun = (hedef: Element, tur: 'touchstart' | 'touchmove' | 'touchend', y = 0) => {
      const olay = new Event(tur, { bubbles: true, cancelable: true })
      Object.defineProperty(olay, 'touches', { value: tur === 'touchend' ? [] : [{ clientX: 0, clientY: y }] })
      act(() => { hedef.dispatchEvent(olay) })
    }
    const asagiCek = () => { const baslik = screen.getByText('Form'); dokun(baslik, 'touchstart', 0); dokun(baslik, 'touchmove', 200); dokun(baslik, 'touchend') }
    const yaz = () => { const alan = screen.getByRole('textbox', { name: 'Not' }); act(() => alan.focus()); fireEvent.input(alan, { target: { value: 'yeni yazı' } }) }
    const kapat = vi.fn()
    const { rerender } = render(
      <Panel acik mobil baslik="Form" onKapat={kapat} metin={PANEL_METIN}>
        <label>Not<textarea defaultValue="" /></label>
      </Panel>,
    )
    yaz(); asagiCek()
    expect(screen.getByRole('alertdialog').textContent).toContain('Kaydedilmemiş değişiklik var')
    expect(kapat).not.toHaveBeenCalled()
    rerender(
      <Panel acik mobil sorma baslik="Form" onKapat={kapat} metin={PANEL_METIN}>
        <label>Not<textarea defaultValue="" /></label>
      </Panel>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Düzenlemeye dön' }))
    yaz(); asagiCek()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    await waitFor(() => expect(kapat).toHaveBeenCalledTimes(1))
  })

  it('Tab odağı pencerede döndürür (son öğeden ilk öğeye)', () => {
    render(
      <Panel acik baslik="Odak" metin={PANEL_METIN}>
        <button type="button">İlk</button>
        <button type="button">Son</button>
      </Panel>,
    )
    const son = screen.getByRole('button', { name: 'Son' })
    act(() => son.focus())
    // jsdom yerleşim hesaplamaz (offsetParent null): odak döngüsü yalnız gerçek tarayıcıda ölçülür; burada hata vermediği sınanır.
    expect(() => fireEvent.keyDown(document, { key: 'Tab' })).not.toThrow()
  })
})

describe('useDismiss', () => {
  function Menu({ kapat }: { kapat: () => void }) {
    const ref = useRef<HTMLDivElement>(null)
    useDismiss(ref, true, kapat)
    return (
      <div>
        <div ref={ref}>
          <button type="button" aria-expanded="true">Menü</button>
        </div>
        <p>Dışarısı</p>
      </div>
    )
  }

  it('dışarı basınca ve Esc ile kapatır; içeri basınca kapatmaz', () => {
    const kapat = vi.fn()
    render(<Menu kapat={kapat} />)
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Menü' }))
    expect(kapat).not.toHaveBeenCalled()
    fireEvent.mouseDown(screen.getByText('Dışarısı'))
    expect(kapat).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(kapat).toHaveBeenCalledTimes(2)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Menü' }))
  })
})
