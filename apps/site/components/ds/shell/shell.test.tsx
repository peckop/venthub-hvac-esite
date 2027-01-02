import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { bantMetniDilden } from '../../kabuk/dilden-metin'
import { AyarKalipCtx } from './ayarKalip'
import { CanliBelge } from './BelgePencere'
import { FullMenu } from './FullMenu'
import { KalipKabuk } from './KalipKabuk'
import { BaslikBaglam, DurumCubuguBaglam, FiltreBaglam, GoruntuBaglam, KiyasBaglam, ListeBaglam, OlcuBaglam, OnizlemeBaglam, SecimBaglam, ToastBaglam } from './KiyasBaglam'
import { MegaMenu } from './MegaMenu'
import { OnayPenceresi } from './OnayPenceresi'
import { PanelShell } from './PanelShell'
import { QuotePanel } from './QuotePanel'
import { SectionRail } from './SectionRail'
import { ShellBand } from './ShellBand'

/**
 * Shell grubu duman testi (TSR-105 Dalga 1): her dışa aktarılan bileşen örnek proplarla hatasız çizilir, temel davranışı çalışır,
 * axe 0 ihlal (jsdom'un ölçemediği kontrast hariç). Her bağlam için tanımlı + varsayılan değer + sağlayıcı testi.
 * Dosyalar tek tek içe aktarılır, SiteShell dinamik: gezinme (navigation) grubu başka uygulayıcıdadır; yazılana dek yalnız SiteShell testleri kırmızı olur.
 */
afterEach(cleanup)

const METIN: Record<string, string> = {
  'js.MENÜ': 'Menü', 'js.SİTE GEZİNTİSİ': 'Site gezintisi', 'js.ÜRÜN GRUPLARI': 'Ürün grupları', 'js.Kapat': 'Kapat', 'js.Dil': 'Dil', 'js.Teklif iste': 'Teklif iste',
  'f.urunler': 'Ürünler', 't.tumunu-gor': 'Tümünü gör', 'ds.n-model': '{n} model', 'ds.n-tur-model': '{t} tür · {n} model', 'ds.mega-kisa-yol': 'Kısa yol', 't.temizle': 'Temizle',
  'pn.sil-sor-b': 'Silinsin mi?', 'pn.sil-sor-m': '{n} kayıt silinecek', 'pn.sil-sor-evet': 'Evet', 'pn.sor-vazgec': 'Vazgeç', 'pn.kapat': 'Kapat',
}

/** Bağlam değerini okuyan küçük tüketici: varsayılan ve sağlanan değeri sınar. */
function Oku<T>({ baglam }: { baglam: React.Context<T> }) {
  const v = React.useContext(baglam)
  return <output data-testid="deger">{v === null ? 'bos' : JSON.stringify(v)}</output>
}

describe('bağlamlar', () => {
  it('on bağlam ve AyarKalipCtx tanımlı, Provider taşır', () => {
    const hepsi: ReadonlyArray<{ Provider: unknown }> = [KiyasBaglam, FiltreBaglam, OlcuBaglam, BaslikBaglam, GoruntuBaglam, OnizlemeBaglam, ListeBaglam, ToastBaglam, SecimBaglam, DurumCubuguBaglam, AyarKalipCtx]
    expect(hepsi).toHaveLength(11)
    for (const b of hepsi) {
      expect(b).toBeTruthy()
      expect(b.Provider).toBeTruthy()
    }
  })

  it('KiyasBaglam varsayılan boş, sağlayıcı değeri iletir', () => {
    const { unmount } = render(<Oku baglam={KiyasBaglam} />)
    expect(screen.getByTestId('deger').textContent).toBe('bos')
    unmount()
    render(
      <KiyasBaglam.Provider value={{ skular: ['A-1'], cevir: () => {} }}>
        <Oku baglam={KiyasBaglam} />
      </KiyasBaglam.Provider>,
    )
    expect(screen.getByTestId('deger').textContent).toBe('{"skular":["A-1"]}')
  })

  it('FiltreBaglam, BaslikBaglam, GoruntuBaglam, OnizlemeBaglam, ListeBaglam, ToastBaglam, SecimBaglam, DurumCubuguBaglam varsayılanı boş', () => {
    const bos = [
      <Oku key="f" baglam={FiltreBaglam} />, <Oku key="b" baglam={BaslikBaglam} />, <Oku key="g" baglam={GoruntuBaglam} />, <Oku key="o" baglam={OnizlemeBaglam} />,
      <Oku key="l" baglam={ListeBaglam} />, <Oku key="t" baglam={ToastBaglam} />, <Oku key="s" baglam={SecimBaglam} />, <Oku key="d" baglam={DurumCubuguBaglam} />,
    ]
    for (const b of bos) {
      const { unmount } = render(b)
      expect(screen.getByTestId('deger').textContent).toBe('bos')
      unmount()
    }
  })

  it('OlcuBaglam varsayılan false, true sağlanınca true', () => {
    const { unmount } = render(<Oku baglam={OlcuBaglam} />)
    expect(screen.getByTestId('deger').textContent).toBe('false')
    unmount()
    render(
      <OlcuBaglam.Provider value={true}>
        <Oku baglam={OlcuBaglam} />
      </OlcuBaglam.Provider>,
    )
    expect(screen.getByTestId('deger').textContent).toBe('true')
  })

  it('AyarKalipCtx varsayılan false', () => {
    render(<Oku baglam={AyarKalipCtx} />)
    expect(screen.getByTestId('deger').textContent).toBe('false')
  })
})

describe('FullMenu', () => {
  const baglantilar = [{ ad: 'Hakkımızda', href: '/h' }, { ad: 'Destek', alt: 'Yardım', href: '/d' }]
  const gruplar = [{ id: 'g1', ad: 'Fanlar', href: '/f' }]

  it('açıkken dialog, iki gezinti ve dil düğmeleri çizilir; axe 0', async () => {
    const { container } = render(<FullMenu acik metin={METIN} baglantilar={baglantilar} gruplar={gruplar} onTeklif={() => {}} />)
    expect(screen.getByRole('dialog', { name: 'Site gezintisi' })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Site gezintisi' })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Ürün grupları' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'TR' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Teklif iste' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('satırlar content-box: alt sınır dolgu ve ayraç hariç sayılır (prototip satır yüksekliği)', () => {
    for (const mobil of [false, true]) {
      const { container } = render(<FullMenu acik mobil={mobil} metin={METIN} baglantilar={baglantilar} gruplar={gruplar} />)
      const satirlar = [...container.querySelectorAll<HTMLElement>('nav a')]
      expect(satirlar).toHaveLength(3)
      satirlar.forEach((a) => expect(a.style.boxSizing, a.textContent ?? '').toBe('content-box'))
      cleanup()
    }
  })

  it('Esc kapatır, dil düğmesi onDil çağırır; kapalıyken dialog erişilebilir ağaçta yok', () => {
    const kapat = vi.fn(), dil = vi.fn()
    const { rerender } = render(<FullMenu acik onKapat={kapat} onDil={dil} metin={METIN} baglantilar={baglantilar} />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(kapat).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'EN' }))
    expect(dil).toHaveBeenCalledWith('EN')
    rerender(<FullMenu acik={false} metin={METIN} baglantilar={baglantilar} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('MegaMenu tekil sayı (TSR-144)', () => {
  it('tek modelli tür gerçek menü sözlüğüyle EN\'de tekil yazılır', () => {
    const metin = bantMetniDilden('en')
    render(<MegaMenu gruplar={[{ id: 'g', ad: 'Fans', model: 1, turler: [{ id: 't', ad: 'Axial', model: 1 }] }]} metin={metin} />)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(metin['f.urunler'] ?? '') }))
    /* Tür satırı. Grup başlığı birleşik anahtardır (ds.n-tur-model); sözlükte tekil karşılığı yok. */
    const yazi = screen.getByRole('dialog').textContent
    expect(yazi).toContain('Axial1 model')
    expect(yazi).not.toContain('Axial1 models')
  })
})

describe('MegaMenu', () => {
  const gruplar = [
    { id: 'g1', ad: 'Fanlar', model: 12, href: '/f', turler: [{ id: 't1', ad: 'Aksiyal', model: 7, href: '/a' }, { id: 't2', ad: 'Boş tür', model: 0 }] },
    { id: 'g2', ad: 'Menfezler', model: 3, turler: [{ id: 't3', ad: 'Kare', model: 3 }] },
  ]

  it('kapalıyken yalnız düğme; basınca grup, tür ve kısa yol çizilir; axe 0', async () => {
    const { container } = render(<MegaMenu gruplar={gruplar} kisaYollar={[{ ad: 'Modeli ara', alt: 'Kodla' }]} tumu={{ ad: 'Tüm ağaç →' }} metin={METIN} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Ürünler/ }))
    expect(screen.getByRole('dialog', { name: 'Ürünler' })).toBeTruthy()
    expect(screen.getByText('Aksiyal')).toBeTruthy()
    expect(screen.queryByText('Boş tür')).toBeNull()
    expect(screen.getByText('Modeli ara →')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('son baktıklarınız doluyken ürün satırı ve Temizle çizilir', () => {
    const temizle = vi.fn()
    render(<MegaMenu gruplar={gruplar} metin={METIN} sonBakilan={[{ sku: 'ABC-1', ad: 'Fan 1' }]} sonTemizle={temizle} />)
    fireEvent.click(screen.getByRole('button', { name: /Ürünler/ }))
    expect(screen.getByText('ABC-1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Temizle' }))
    expect(temizle).toHaveBeenCalledTimes(1)
  })

  it('boş grup listesinde panel açılmaz (hata yolu: boş veri)', () => {
    render(<MegaMenu gruplar={[]} metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: /Ürünler/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('KalipKabuk', () => {
  it('yuvalar yerine konur: ust, sekmeler, govde, sag, alt; sarmal çizilmez', async () => {
    const { container } = render(
      <KalipKabuk govdeEtiket="Gövde" sagEtiket="Sağ">
        <div data-yuva="ust"><span>Üst</span></div>
        <div data-yuva="sekmeler"><span>Sekmeler</span></div>
        <div data-yuva="komut"><span>Komut</span></div>
        <div data-yuva="govde"><p>Gövde içi</p></div>
        <div data-yuva="sag"><p>Sağ içi</p></div>
        <div data-yuva="alt"><span>Alt</span></div>
      </KalipKabuk>,
    )
    expect(container.querySelector('header.pt-ust-serit')).toBeTruthy()
    expect(container.querySelector('main')).toBeTruthy()
    expect(container.querySelector('footer')).toBeTruthy()
    expect(screen.getByRole('complementary', { name: 'Sağ' })).toBeTruthy()
    expect(screen.getByText('Gövde içi')).toBeTruthy()
    expect(container.querySelector('[data-yuva]')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('icerik yuvası main içine olduğu gibi girer; boş yuva çizilmez', () => {
    const { container } = render(
      <KalipKabuk icerikSinif="pt-urun-cerceve">
        <div data-yuva="icerik"><p>Kart</p></div>
      </KalipKabuk>,
    )
    expect(container.querySelector('main.pt-urun-cerceve')?.textContent).toBe('Kart')
    expect(container.querySelector('header')).toBeNull()
    expect(container.querySelector('footer')).toBeNull()
  })

  it('ham kipinde çocuklar .vh-gem içinde olduğu gibi', () => {
    const { container } = render(<KalipKabuk ham><p>Ham</p></KalipKabuk>)
    expect(container.querySelector('.vh-gem')?.textContent).toBe('Ham')
  })
})

describe('OnayPenceresi', () => {
  it('olay gelene dek hiçbir şey çizmez; vh-onay-sor gelince sorar, Evet onEvet çağırır', () => {
    const evet = vi.fn()
    render(<OnayPenceresi metin={METIN} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => { window.dispatchEvent(new CustomEvent('vh-onay-sor', { detail: { n: 3, onEvet: evet } })) })
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('3 kayıt silinecek')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Evet' }))
    expect(evet).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('CanliBelge', () => {
  it('çerçeve adres ve başlıkla çizilir', () => {
    const { container } = render(<CanliBelge href="/belge?gom=1" tur="teklif" veri={{ a: 1 }} ad="Teklif önizleme" />)
    const f = container.querySelector('iframe')
    expect(f?.getAttribute('src')).toBe('/belge?gom=1')
    expect(f?.getAttribute('title')).toBe('Teklif önizleme')
    expect(f?.hasAttribute('data-canli-belge')).toBe(true)
  })
})

describe('SectionRail', () => {
  it('masaüstünde bölüm bağlantıları çizilir; axe 0', async () => {
    const { container } = render(
      <SectionRail
        metin={METIN}
        konum={[{ ad: 'Ana sayfa', href: '/' }, { ad: 'Fanlar' }]}
        bolumler={[{ id: 'b1', ad: 'Genel' }, { id: 'b2', ad: 'Teknik' }]}
      />,
    )
    expect(screen.getAllByText('Genel').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Teknik').length).toBeGreaterThan(0)
    expect((await axe(container)).violations).toEqual([])
  })

  it('telefonda sayfanın verdiği üst/alt boşluk uygulanır (kısa `margin` ile çakışmaz; kabul 375)', () => {
    const { container } = render(
      <SectionRail mobil metin={METIN} bolumler={[{ id: 'b1', ad: 'Genel' }]} style={{ marginTop: '-10px', marginBottom: '-14px' }} />,
    )
    const serit = container.querySelector('[data-vh-rail]') as HTMLElement
    expect(serit.style.marginTop).toBe('-10px')
    expect(serit.style.marginBottom).toBe('-14px')
    expect(serit.style.marginLeft).toContain('--space-page-mobile')
    expect(serit.style.marginRight).toContain('--space-page-mobile')
  })

  it('masaüstünden telefona geçişte sayfanın üst boşluğu korunur (aynı kap yeniden kullanılırsa `margin` silinirken marginTop da silinirdi; kabul 375)', () => {
    const stil = { marginTop: '-10px', marginBottom: '-14px' }
    const bolumler = [{ id: 'b1', ad: 'Genel' }]
    const { container, rerender } = render(<SectionRail metin={METIN} bolumler={bolumler} style={stil} />)
    rerender(<SectionRail mobil metin={METIN} bolumler={bolumler} style={stil} />)
    const serit = container.querySelector('[data-vh-rail]') as HTMLElement
    expect(serit.style.marginTop).toBe('-10px')
    expect(serit.style.marginBottom).toBe('-14px')
  })

  it('bölümsüz çizilir (hata yolu: boş veri)', () => {
    const { container } = render(<SectionRail bolumler={[]} />)
    expect(container).toBeTruthy()
  })

  describe('URN-336: ölçüm bitene kadar tek satır (sunucu çıktısı ikinci satıra inmez)', () => {
    const bolumler = Array.from({ length: 9 }, (_, i) => ({ id: `b${i}`, ad: `Bölüm ${i}` }))
    const konum = [{ ad: 'Ana sayfa', href: '/' }, { ad: 'Fanlar' }]

    it('sunucu çıktısı (ölçüm yok): sarma yok, taşan kırpılır, sekme düğmeleri görünmez', () => {
      const html = renderToString(<SectionRail metin={METIN} konum={konum} bolumler={bolumler} />)
      const kok = new DOMParser().parseFromString(html, 'text/html').querySelector<HTMLElement>('[data-vh-olcumsuz]')
      expect(kok, 'ölçümsüz kök işaretli').not.toBeNull()
      expect(kok?.style.flexWrap).toBe('nowrap')
      expect(kok?.style.overflow).toBe('hidden')
      const sekmeNav = kok?.querySelector<HTMLElement>('nav:not([data-vh-konum])')
      expect(sekmeNav?.querySelectorAll('button').length, 'tüm sekmeler sunucu çıktısında durur (metin korunur)').toBe(9)
      expect(sekmeNav?.style.visibility).toBe('hidden')
    })

    it('ölçüm bitince (istemci) sarma ve görünürlük eski haline döner', () => {
      const { container } = render(<SectionRail metin={METIN} konum={konum} bolumler={bolumler} />)
      const kok = container.firstElementChild as HTMLElement
      expect(kok.hasAttribute('data-vh-olcumsuz')).toBe(false)
      expect(kok.style.flexWrap).toBe('wrap')
      expect(kok.style.overflow).toBe('')
      expect([...container.querySelectorAll<HTMLElement>('nav')].every((n) => n.style.visibility === '')).toBe(true)
    })

    it('`sigan` sayısı verilen şerit (n baştan belli) etkilenmez: sunucu çıktısında da sarma ve görünürlük değişmez', () => {
      const html = renderToString(<SectionRail metin={METIN} konum={konum} bolumler={bolumler} sigan={3} />)
      const kok = new DOMParser().parseFromString(html, 'text/html').body.firstElementChild as HTMLElement
      expect(kok.hasAttribute('data-vh-olcumsuz')).toBe(false)
      expect(kok.style.flexWrap).toBe('wrap')
    })
  })
})

describe('ShellBand', () => {
  it('header banner, footer contentinfo landmark verir; axe 0', async () => {
    const { container } = render(
      <>
        <ShellBand rol="header" logoSrc="/logo.svg" logoHref="/" metin={METIN}>{null}</ShellBand>
        <ShellBand rol="footer" logoSrc="/logo-koyu.svg" metin={METIN}><p>Alt bilgi</p></ShellBand>
      </>,
    )
    expect(screen.getByRole('banner')).toBeTruthy()
    expect(screen.getByRole('contentinfo')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('QuotePanel', () => {
  const urunler = [{ sku: 'AB-1', ad: 'Fan AB-1', adet: 2 }, { sku: 'CD-2', ad: 'Fan CD-2', adet: 1 }]

  it('açıkken liste ürünleri çizilir; kapalıyken dialog yok', () => {
    const { rerender } = render(<QuotePanel acik urunler={urunler} metin={METIN} />)
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText('Fan AB-1')).toBeTruthy()
    rerender(<QuotePanel acik={false} urunler={urunler} metin={METIN} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('boş liste hatasız çizilir', () => {
    render(<QuotePanel acik urunler={[]} metin={METIN} />)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  const nasil = { baslik: 'Nasıl çalışır', adimlar: ['Ürünleri listeye ekleyin', 'Bilgilerinizi yazın', 'Talebiniz alınır'] }

  it('nasil verilmezse hiçbir şey çizilmez', () => {
    const { container } = render(<QuotePanel acik urunler={urunler} metin={METIN} />)
    expect(container.ownerDocument.querySelector('[data-qp-nasil]')).toBeNull()
  })

  it('nasil: boş listede 3 adım açık, dolu listede kapalı açılır kart (aria-expanded)', () => {
    const { rerender } = render(<QuotePanel acik urunler={[]} nasil={nasil} metin={METIN} />)
    expect(screen.getByRole('region', { name: 'Nasıl çalışır' })).toBeTruthy()
    for (const a of nasil.adimlar) expect(screen.getByText(a)).toBeTruthy()
    expect(screen.getByText('1')).toBeTruthy()
    expect(screen.getByText('3')).toBeTruthy()
    rerender(<QuotePanel acik urunler={urunler} nasil={nasil} metin={METIN} />)
    const dugme = screen.getByRole('button', { name: /Nasıl çalışır/ })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Bilgilerinizi yazın')).toBeTruthy()
  })

  it('nasil.not verilirse adımların altında çizilir', () => {
    render(<QuotePanel acik urunler={[]} nasil={{ ...nasil, not: 'Teklif hazırlanınca e-postanıza gelir.' }} metin={METIN} />)
    expect(screen.getByText('Teklif hazırlanınca e-postanıza gelir.')).toBeTruthy()
  })

  it('gonderimUyari: alanlar tamam, Gönder uyarıyı role=alert ile gösterir; onGonder çağrılmaz, alanlar ve KVKK korunur', () => {
    const onGonder = vi.fn(() => 'TLP-1')
    const metin = { ...METIN, 't.talebi-tamamla': 'Talebi tamamla', 'tf.gonder': 'Gönder' }
    render(<QuotePanel acik urunler={urunler} metin={metin} onGonder={onGonder} iller={['İstanbul']} bilgi={{ ad: 'Ali Veli', eposta: 'ali@ornek.com', sehir: 'İstanbul' }} gonderimUyari="Gönderim şu an kapalı." />)
    fireEvent.click(screen.getByRole('button', { name: 'Talebi tamamla' }))
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Gönder' }))
    expect(screen.getByRole('alert').textContent).toContain('Gönderim şu an kapalı.')
    expect(onGonder).not.toHaveBeenCalled()
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByDisplayValue('Ali Veli') as HTMLInputElement).value).toBe('Ali Veli')
  })

  it('gonderimUyari verilmezse onGonder çağrılır ve Alındı adımına geçilir (mevcut davranış)', () => {
    const onGonder = vi.fn(() => 'TLP-1')
    const metin = { ...METIN, 't.talebi-tamamla': 'Talebi tamamla', 'tf.gonder': 'Gönder' }
    render(<QuotePanel acik urunler={urunler} metin={metin} onGonder={onGonder} iller={['İstanbul']} bilgi={{ ad: 'Ali Veli', eposta: 'ali@ornek.com', sehir: 'İstanbul' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Talebi tamamla' }))
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Gönder' }))
    expect(onGonder).toHaveBeenCalledTimes(1)
  })

  describe('TSR-248: eşzamansız onGonder', () => {
    const metin = { ...METIN, 't.talebi-tamamla': 'Talebi tamamla', 'tf.gonder': 'Gönder', 'teklifIste.gonderiliyor': 'Gönderiliyor…', 'qp.adim-alindi': 'Alındı', 'tx.e_alindi': 'Talebiniz alındı' }
    const hazirla = (onGonder: () => Promise<{ no: string } | { hata: string } | null>) => {
      render(<QuotePanel acik urunler={urunler} metin={metin} onGonder={onGonder} iller={['İstanbul']} bilgi={{ ad: 'Ali Veli', eposta: 'ali@ornek.com', sehir: 'İstanbul' }} />)
      fireEvent.click(screen.getByRole('button', { name: 'Talebi tamamla' }))
      fireEvent.click(screen.getByRole('checkbox'))
    }

    it('cevap gelmeden Alındı yok, düğme kilitli ve "Gönderiliyor…"; çift tık tek çağrı; {no} gelince Alındı', async () => {
      let coz: (v: { no: string }) => void = () => {}
      const onGonder = vi.fn(() => new Promise<{ no: string }>((r) => { coz = r }))
      hazirla(onGonder)
      fireEvent.click(screen.getByRole('button', { name: 'Gönder' }))
      const bekleyen = screen.getByRole('button', { name: 'Gönderiliyor…' }) as HTMLButtonElement
      expect(bekleyen.disabled).toBe(true)
      fireEvent.click(bekleyen)
      expect(onGonder).toHaveBeenCalledTimes(1)
      expect(screen.queryByText('TLP-9')).toBeNull()
      coz({ no: 'TLP-9' })
      expect(await screen.findByText('TLP-9')).toBeTruthy()
    })

    it('{hata}: uyarı çıkar, alanlar ve KVKK korunur, düğme yeniden açılır', async () => {
      const onGonder = vi.fn(async () => ({ hata: 'Sunucu cevap vermedi.' }))
      hazirla(onGonder)
      fireEvent.click(screen.getByRole('button', { name: 'Gönder' }))
      expect((await screen.findByRole('alert')).textContent).toContain('Sunucu cevap vermedi.')
      expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
      expect((screen.getByDisplayValue('Ali Veli') as HTMLInputElement).value).toBe('Ali Veli')
      expect((screen.getByRole('button', { name: 'Gönder' }) as HTMLButtonElement).disabled).toBe(false)
    })

    it('Promise reddedilirse de hata yolu çalışır ve düğme yeniden açılır', async () => {
      const onGonder = vi.fn(() => Promise.reject(new Error('Bağlantı koptu.')))
      hazirla(onGonder)
      fireEvent.click(screen.getByRole('button', { name: 'Gönder' }))
      expect((await screen.findByRole('alert')).textContent).toContain('Bağlantı koptu.')
      expect((screen.getByRole('button', { name: 'Gönder' }) as HTMLButtonElement).disabled).toBe(false)
    })
  })
})

describe('PanelShell', () => {
  it('landmark yapısı (navigation, main, h1) ve axe 0; çocuk çizilir', async () => {
    const { container } = render(
      <PanelShell
        metin={METIN}
        menu={[{ id: 'masa', ad: 'Masa', ana: true }, { id: 'teklifler', ad: 'Teklifler' }]}
        secili="masa"
        baslik="Masa"
        alt="Günün özeti"
      >
        <p>Panel gövdesi</p>
      </PanelShell>,
    )
    expect(screen.getByText('Panel gövdesi')).toBeTruthy()
    expect(container.querySelector('main')).toBeTruthy()
    expect(screen.getAllByRole('navigation').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('heading', { level: 1 }).length).toBeGreaterThan(0)
    expect((await axe(container)).violations).toEqual([])
  })

  it('hesap menüsünde Siteyi gör aynı sekmede açılır: target/rel yok, ↗ yok (STS-142)', () => {
    render(
      <PanelShell metin={{ ...METIN, 'pn.siteyi-gor': 'Siteyi gör', 'pn.hesap-menu': 'Hesap menüsü' }} menu={[{ id: 'masa', ad: 'Masa', ana: true }]} secili="masa" baslik="Masa" kullanici={{ ad: 'Ali', soyad: 'Veli' }} siteHref="/tr">
        <p>Gövde</p>
      </PanelShell>,
    )
    fireEvent.click(screen.getByRole('button', { name: /AV/ }))
    const site = screen.getAllByRole('link', { name: /Siteyi gör/ }).find((a) => a.closest('[role="dialog"]'))
    expect(site).toBeTruthy()
    expect(site?.getAttribute('href')).toBe('/tr')
    expect(site?.hasAttribute('target')).toBe(false)
    expect(site?.textContent).toBe('Siteyi gör')
  })

  it('menüde olmayan sayfa erişim yok durumuna düşer, içerik çizilmez', () => {
    render(
      <PanelShell metin={{ ...METIN, 'pn.erisim-yok': 'Erişim yok' }} menu={[{ id: 'masa', ad: 'Masa', ana: true }]} secili="gizli" baslik="Gizli">
        <p>Gizli gövde</p>
      </PanelShell>,
    )
    expect(screen.queryByText('Gizli gövde')).toBeNull()
    expect(screen.getAllByText('Erişim yok').length).toBeGreaterThan(0)
  })

  it('VE-151: 1280 → 390 → 1280 geçişinde ve erişim yok ↔ açık geçişinde kanca sırası bozulmaz (React #310 yok)', () => {
    const hata = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const menu = [{ id: 'masa', ad: 'Masa', ana: true }]
      const ciz = (mobil: boolean, secili: string, onizleme = false) => (
        <PanelShell metin={{ ...METIN, 'pn.erisim-yok': 'Erişim yok' }} menu={menu} secili={secili} baslik="Masa" mobil={mobil} onizleme={onizleme}>
          <p>Panel gövdesi</p>
        </PanelShell>
      )
      const { rerender } = render(ciz(false, 'masa'))
      expect(screen.getByText('Panel gövdesi')).toBeTruthy()
      rerender(ciz(true, 'masa'))
      expect(screen.getByText('Panel gövdesi')).toBeTruthy()
      rerender(ciz(true, 'masa', true))
      rerender(ciz(true, 'gizli'))
      expect(screen.queryByText('Panel gövdesi')).toBeNull()
      rerender(ciz(false, 'masa'))
      expect(screen.getByText('Panel gövdesi')).toBeTruthy()
      expect(hata).not.toHaveBeenCalled()
    } finally {
      hata.mockRestore()
    }
  })
})

describe('SiteShell', () => {
  it('landmark yapısı (banner, main, contentinfo) ve axe 0; çocuk çizilir', async () => {
    const { SiteShell } = await import('./SiteShell')
    const { container } = render(
      <SiteShell metin={METIN} logoAcik="/a.svg" logoKoyu="/k.svg" anaHref="/" gruplar={[{ id: 'g1', ad: 'Fanlar', href: '/f' }]}>
        <h1>Sayfa</h1>
        <p>Sayfa gövdesi</p>
      </SiteShell>,
    )
    expect(screen.getByText('Sayfa gövdesi')).toBeTruthy()
    expect(screen.getAllByRole('banner').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('contentinfo').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect((await axe(container)).violations).toEqual([])
  })

  describe('sosyal bağlantılar (TSR-128)', () => {
    const SOZLUK = { ...METIN, 'ds.sosyal': 'Sosyal medya', 'ds.yeni-sekme': 'yeni sekmede açılır' }
    const SOSYAL = [{ k: 'instagram', ad: 'Instagram', href: 'https://www.instagram.com/venthub' }, { k: 'linkedin', ad: 'LinkedIn', href: 'http://linkedin.com/company/venthub' }]
    const ESKI_SEMA = ['java', 'script'].join('') + ':alert(1)' // lint kuralına takılmasın diye parçalardan

    it('dizi doluysa alt bilgide nav çizilir; her bağlantı yeni sekmede, noopener noreferrer, görsel gizli yeni-sekme notuyla', async () => {
      const { SiteShell } = await import('./SiteShell')
      const { container } = render(<SiteShell metin={SOZLUK} sosyal={SOSYAL} />)
      const nav = container.querySelector('nav[data-ds-sosyal]')
      expect(nav?.getAttribute('aria-label')).toBe('Sosyal medya')
      expect(nav?.closest('footer, [role="contentinfo"]')).toBeTruthy()
      const baglar = Array.from(nav!.querySelectorAll('a'))
      expect(baglar).toHaveLength(2)
      expect(baglar.map((a) => a.getAttribute('data-sosyal'))).toEqual(['instagram', 'linkedin'])
      expect(baglar.map((a) => a.getAttribute('href'))).toEqual(['https://www.instagram.com/venthub', 'http://linkedin.com/company/venthub'])
      for (const a of baglar) {
        expect(a.getAttribute('target')).toBe('_blank')
        expect(a.getAttribute('rel')).toBe('noopener noreferrer')
      }
      expect(baglar[0]!.textContent).toBe('Instagram ↗ (yeni sekmede açılır)')
      expect(baglar[0]!.textContent).not.toContain('⟦')
    })

    it('dizi verilmezse ya da boşsa hiçbir şey çizilmez', async () => {
      const { SiteShell } = await import('./SiteShell')
      const yok = render(<SiteShell metin={SOZLUK} />)
      expect(yok.container.querySelector('[data-ds-sosyal]')).toBeNull()
      yok.unmount()
      const bos = render(<SiteShell metin={SOZLUK} sosyal={[]} />)
      expect(bos.container.querySelector('[data-ds-sosyal]')).toBeNull()
    })

    it('yalnız http ve https kabul: tehlikeli şema, data:, mailto:, göreli ve protokol-göreli adresli öğe atlanır; hiç geçerli kalmazsa nav yok', async () => {
      const { SiteShell } = await import('./SiteShell')
      const kotu = [
        { k: 'js', ad: 'Kötü', href: ESKI_SEMA },
        { k: 'js2', ad: 'Kötü', href: ' JaVa\nScRiPt:alert(1)' },
        { k: 'veri', ad: 'Kötü', href: 'data:text/html,x' },
        { k: 'posta', ad: 'Kötü', href: 'mailto:a@b.c' },
        { k: 'goreli', ad: 'Kötü', href: '/instagram' },
        { k: 'pgoreli', ad: 'Kötü', href: '//evil.example/x' },
        { k: 'bos', ad: 'Kötü', href: '' },
        { k: 'kullanici', ad: 'Kötü', href: 'https://kullanici:parola@instagram.example/x' },
        { k: 'kullanici2', ad: 'Kötü', href: 'https://kullanici@instagram.example/x' },
      ]
      const karisik = render(<SiteShell metin={SOZLUK} sosyal={[kotu[0]!, SOSYAL[0]!, ...kotu.slice(1)]} />)
      const baglar = Array.from(karisik.container.querySelectorAll('[data-ds-sosyal] a'))
      expect(baglar.map((a) => a.getAttribute('data-sosyal'))).toEqual(['instagram'])
      expect(karisik.container.innerHTML).not.toMatch(/script:/i)
      karisik.unmount()
      const hepsiKotu = render(<SiteShell metin={SOZLUK} sosyal={kotu} />)
      expect(hepsiKotu.container.querySelector('[data-ds-sosyal]')).toBeNull()
    })

    it('mobilde alt bilgi çizilmediği için sosyal alan da çizilmez', async () => {
      const { SiteShell } = await import('./SiteShell')
      const { container } = render(<SiteShell metin={SOZLUK} sosyal={SOSYAL} mobil />)
      expect(container.querySelector('[data-ds-sosyal]')).toBeNull()
    })

    it('axe: sosyal alanlı kabukta ihlal yok', async () => {
      const { SiteShell } = await import('./SiteShell')
      const { container } = render(<SiteShell metin={SOZLUK} sosyal={SOSYAL} logoAcik="/a.svg" logoKoyu="/k.svg" anaHref="/"><h1>Sayfa</h1></SiteShell>)
      expect((await axe(container)).violations).toEqual([])
    })
  })

  it('çocuksuz da hatasız çizilir (boş veri yolu)', async () => {
    const { SiteShell } = await import('./SiteShell')
    const { container } = render(<SiteShell metin={METIN} />)
    expect(container.firstChild).toBeTruthy()
  })
})

describe('MegaMenu grup satırı ölçüsü (TSR-136)', () => {
  it('prototip kutu modeli: hedef-min yüksekliği dolguya eklenir (44 + 8 = 52); flex-shrink prototipteki gibi varsayılan 1 (TSR-303: 0 olunca üç satırlık ad satırı 64,2 px yapıyordu)', () => {
    render(<MegaMenu gruplar={[{ id: 'g1', ad: 'Korozyona ve Aside Dayanıklı Fanlar', model: 80, turler: [] }]} metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: /Ürünler/ }))
    const satir = screen.getByRole('link', { name: /^Korozyona/ })
    expect(satir.style.boxSizing).toBe('content-box')
    expect(satir.style.minHeight).toBe('var(--hedef-min)')
    expect(satir.style.padding).toBe('var(--bosluk-4) var(--bosluk-10)')
    expect(satir.style.flexShrink).not.toBe('0')
  })
})
