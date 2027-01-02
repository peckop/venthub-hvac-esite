import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import * as navigation from './index'

const zxKur = vi.hoisted(() => vi.fn())
const zxSifirla = vi.hoisted(() => vi.fn())
const zxAkis = vi.hoisted(() => ({ soz: () => Promise.resolve() }))
vi.mock('@zxing/library', () => ({
  BrowserMultiFormatReader: class {
    constructor() {
      zxKur()
    }
    decodeFromConstraints = () => zxAkis.soz()
    decodeFromImageUrl = () => Promise.resolve(null)
    reset = () => zxSifirla()
  },
}))
import { basaKaydir } from './basaKaydir'
import {
  BottomTabBar,
  FloatingNav,
  MobileTree,
  NextSteps,
  ProductFinder,
  ProductMap,
  ScanSheet,
  ScrollArrows,
  SearchBox,
} from './index'
import { ALT_CUBUK_USTU } from './FloatingNav'
import type { MobileTreeDugum } from './MobileTree'

/**
 * Navigation grubu duman testi (TSR-105, Dalga 1): her dışa aktarılan bileşen örnek proplarla hatasız çizilir, temel davranışı çalışır,
 * axe 0 ihlal (jsdom kontrastı ölçemez). Beklentiler arşivdeki kalıptan: eksik metin anahtarı ⟦anahtar⟧, metin yoksa boş.
 */
afterEach(cleanup)

/** Her anahtar için kendi adını döndüren sözlük: çizilen yazı anahtardır, eksik anahtar yoktur. */
const METIN = new Proxy<Record<string, string | null>>({}, { get: (_hedef, ad) => (typeof ad === 'string' ? ad : undefined) })

const AGAC: MobileTreeDugum[] = [{
  id: 'k', ad: 'Ürünler', seviye: 'urunler', href: '/urunler', cocuklar: [
    { id: 'g:fan', ad: 'Fanlar', seviye: 'urun-grubu', href: '/fanlar', cocuklar: [
      { id: 't:kanal', ad: 'Kanal Tipi Fanlar', seviye: 'urun-turu', n: 12, href: '/kanal', cocuklar: [
        { id: 's:ca', ad: 'Vortice CA Serisi', seviye: 'seri', marka: 'Vortice', n: 5, href: '/ca' },
      ] },
    ] },
    { id: 'g:hrv', ad: 'Isı Geri Kazanım', seviye: 'urun-grubu', href: '/hrv' },
  ],
}]

describe('dışa aktarımlar', () => {
  it('dokuz bileşen tanımlı; yardımcı dosya (basaKaydir) indekse girmez', () => {
    expect(Object.keys(navigation).sort()).toEqual(['BottomTabBar', 'FloatingNav', 'MobileTree', 'NextSteps', 'ProductFinder', 'ProductMap', 'ScanSheet', 'ScrollArrows', 'SearchBox'])
    for (const ad of Object.keys(navigation)) expect(typeof (navigation as Record<string, unknown>)[ad], ad).toBe('function')
  })
})

describe('basaKaydir', () => {
  it('pencereyi başa kaydırır; kayan ata kutusunu da', () => {
    const pencere = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const ata = document.createElement('div'), dugme = document.createElement('button')
    ata.appendChild(dugme)
    document.body.appendChild(ata)
    const ataKaydir = vi.fn()
    Object.defineProperty(ata, 'scrollTop', { configurable: true, value: 120 })
    Object.defineProperty(ata, 'scrollHeight', { configurable: true, value: 900 })
    Object.defineProperty(ata, 'clientHeight', { configurable: true, value: 300 })
    Object.defineProperty(ata, 'scrollTo', { configurable: true, value: ataKaydir })
    basaKaydir(dugme)
    expect(pencere).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(ataKaydir).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    pencere.mockRestore()
    ata.remove()
  })

  it('öğe verilmezse yalnız pencere kayar', () => {
    const pencere = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    basaKaydir()
    expect(pencere).toHaveBeenCalledTimes(1)
    pencere.mockRestore()
  })
})

describe('BottomTabBar', () => {
  it('beş sütun çizilir, sekme basışı onSec bildirir, ortadaki düğme liste açar, axe 0', async () => {
    const onSec = vi.fn()
    const { container } = render(<BottomTabBar metin={METIN} sayac={3} urunRozet={0} hesapHarf="RV" onSec={onSec} sabit={false} />)
    expect(screen.getByRole('navigation', { name: 'ds.tab-menu' })).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: /ds\.tab-iletisim/ }))
    expect(onSec).toHaveBeenCalledWith('iletisim')
    fireEvent.click(screen.getByRole('button', { name: 't.sepet' }))
    expect(onSec).toHaveBeenLastCalledWith('liste')
    expect(screen.getByText('3')).toBeTruthy()
    expect(screen.getByText('RV')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('teklif kipinde ortadaki düğmenin adı Teklif; seçili sekme aria-current taşır', () => {
    render(<BottomTabBar metin={METIN} kip="teklif" secili="iletisim" sabit={false} />)
    expect(screen.getByRole('button', { name: 'tx.teklif' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /ds\.tab-iletisim/ }).getAttribute('aria-current')).toBe('page')
  })

  it('metin verilmezse yazılar boş çizilir (sözlük yüklenirken)', () => {
    render(<BottomTabBar sabit={false} />)
    expect(screen.queryByText(/⟦/)).toBeNull()
  })

  it('sözlük var ama anahtar yoksa ⟦anahtar⟧ çizilir', () => {
    render(<BottomTabBar metin={{ baska: 'x' }} sabit={false} />)
    expect(screen.getAllByText('⟦ds.tab-iletisim⟧').length).toBeGreaterThan(0)
  })
})

describe('FloatingNav', () => {
  it('onFiltrele yoksa hiçbir şey çizmez', () => {
    const { container } = render(<FloatingNav metin={METIN} />)
    expect(container.innerHTML).toBe('')
  })

  it('Filtrele düğmesi sayıyla çizilir, basış bildirilir, axe 0', async () => {
    const onFiltrele = vi.fn()
    const { container } = render(<FloatingNav metin={METIN} onFiltrele={onFiltrele} filtreSayisi={2} sabit={false} />)
    fireEvent.click(screen.getByRole('button', { name: /ds\.filtrele/ }))
    expect(onFiltrele).toHaveBeenCalledTimes(1)
    expect(screen.getByText('2')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('sabit varsayılan: alt çubuktaki Teklif düğmesinin (üst kenarı alttan 87 px) üstünde durur, onu örtmez (AR-34)', () => {
    const { container } = render(<FloatingNav metin={METIN} onFiltrele={() => {}} />)
    const kap = container.firstElementChild as HTMLElement
    expect(kap.style.position).toBe('fixed')
    expect(parseInt(kap.style.bottom, 10)).toBeGreaterThanOrEqual(87 + 8)
    expect(ALT_CUBUK_USTU).toBe(96)
  })

  it('alt çubuk gizlenince çağıranın verdiği alttan (16) geçerli kalır', () => {
    const { container } = render(<FloatingNav metin={METIN} onFiltrele={() => {}} alttan={16} />)
    expect((container.firstElementChild as HTMLElement).style.bottom).toBe('16px')
  })
})

describe('ScrollArrows', () => {
  it('iki düğme adlarıyla çizilir ve basışları bildirir, axe 0', async () => {
    const onOnceki = vi.fn(), onSonraki = vi.fn()
    const { container } = render(<ScrollArrows oncekiEtiket="Önceki" sonrakiEtiket="Sonraki" onOnceki={onOnceki} onSonraki={onSonraki} />)
    fireEvent.click(screen.getByRole('button', { name: 'Önceki' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sonraki' }))
    expect(onOnceki).toHaveBeenCalledTimes(1)
    expect(onSonraki).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('MobileTree', () => {
  it('düz ağaç: bulunulan satır aria-current, dal açma düğmesi aria-expanded değiştirir, ad onGit çağırır, axe 0', async () => {
    const onGit = vi.fn()
    const { container } = render(<MobileTree dugumler={AGAC} bulunulan="s:ca" onGit={onGit} metin={METIN} />)
    const bulunulan = screen.getAllByRole('treeitem').find((e) => e.getAttribute('aria-current') === 'page')
    expect(bulunulan?.textContent).toContain('Vortice CA Serisi')
    const kanal = screen.getAllByRole('treeitem').find((e) => e.textContent?.startsWith('Kanal Tipi Fanlar'))
    expect(kanal?.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(screen.getAllByRole('button', { name: 'ds.daralt' }).at(-1)!)
    expect(screen.queryByText('Vortice CA Serisi')).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Fanlar' }))
    expect(onGit).toHaveBeenCalledWith(expect.objectContaining({ id: 'g:fan' }))
    expect((await axe(container)).violations).toEqual([])
  })

  it('boş düğüm listesi hatasız çizilir', () => {
    const { container } = render(<MobileTree dugumler={[]} metin={METIN} />)
    expect(container.querySelectorAll('[role="treeitem"]').length).toBe(0)
  })

  it('panel kipi: iki sütun, bulunulan yerde "Buradasınız"; acik=false hiçbir şey çizmez', () => {
    const { unmount } = render(<MobileTree panel dugumler={AGAC} bulunulan="t:kanal" metin={METIN} onKapat={() => {}} />)
    expect(screen.getAllByText('ds.buradasiniz').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Kanal Tipi Fanlar').length).toBeGreaterThan(0)
    unmount()
    const { container } = render(<MobileTree panel acik={false} dugumler={AGAC} metin={METIN} />)
    expect(container.innerHTML).toBe('')
  })

  /* URN-196 (TSR-56 H1): iki sütunda gruba dokununca kayan ata başa dönmezse yeni grubun bağlantıları görünür alanın
   * üstünde kalır ve "dokununca kayıyor, açılmıyor" hatası geri gelir. */
  /* TSR-136: 375 px'te sol sütun 127,5 px kalınca seçili (700) "Havalandırma" (104,8 px) ortadan bölünüyordu.
     Taban: 320'de 7.5rem, büyüyen ekranda 36%, en çok 8.25rem (132 px, prototip ölçümü). jsdom yerleşim yapmaz; kural metni ölçülür. */
  it('panel kipi: sol sütun tabanı 375 px genişlikte 132 px (TSR-136)', () => {
    render(<MobileTree panel dugumler={AGAC} metin={METIN} onKapat={() => {}} />)
    const izgara = screen.getByRole('navigation', { name: METIN['ds.kategoriler'] ?? '' }).parentElement
    expect(izgara?.getAttribute('style')).toContain('grid-template-columns: minmax(clamp(7.5rem, 36%, 8.25rem), 34%) minmax(0,1fr)')
  })
  it('panel kipi: "Ürünler" kök satırı içerik kutusu, 52 + 16 dolgu = 68 (prototip ölçümü, TSR-303)', () => {
    render(<MobileTree panel dugumler={[{ id: 'kok', ad: 'Ürünler', href: '/tr/urunler', cocuklar: AGAC }]} metin={METIN} onKapat={() => {}} />)
    const kok = screen.getByRole('link', { name: 'Ürünler' })
    expect(kok.style.boxSizing).toBe('content-box')
    expect(kok.style.minHeight).toBe('52px')
  })
  it('panel kipi: gruba dokununca kayan ata başa döner (TSR-56 H1)', async () => {
    render(<MobileTree panel dugumler={AGAC} metin={METIN} onKapat={() => {}} />)
    const sol = screen.getByRole('navigation', { name: 'ds.kategoriler' })
    const ata = (sol.parentElement as HTMLElement).parentElement as HTMLElement
    ata.style.overflowY = 'auto'
    Object.defineProperty(ata, 'scrollHeight', { configurable: true, get: () => 1000 })
    Object.defineProperty(ata, 'clientHeight', { configurable: true, get: () => 400 })
    ata.scrollTop = 300
    expect(ata.scrollTop).toBe(300)
    fireEvent.click(screen.getByRole('button', { name: 'Isı Geri Kazanım' }))
    await new Promise((bitti) => setTimeout(bitti, 0))
    expect(ata.scrollTop).toBe(0)
  })

  it('panel kipi: iki sütundaki her bağlantının href değeri dolu (TSR-56)', () => {
    render(<MobileTree panel dugumler={AGAC} metin={METIN} onKapat={() => {}} />)
    const iki = screen.getByRole('navigation', { name: 'ds.kategoriler' }).parentElement as HTMLElement
    fireEvent.click(screen.getByRole('button', { name: /Kanal Tipi Fanlar/ }))
    const baglantilar = Array.from(iki.querySelectorAll('a'))
    expect(baglantilar.length).toBeGreaterThanOrEqual(4)
    expect(baglantilar.filter((a) => !a.getAttribute('href'))).toEqual([])
  })

  it('yan kipi: açıkken "Ağaçta ara" ve ağaç, dar kayıtta şerit düğmesi; axe 0', async () => {
    window.localStorage.removeItem('vh-agac-dar')
    const { container, unmount } = render(<MobileTree yan genisEsik={100} dugumler={AGAC} bulunulan="g:fan" metin={METIN} />)
    expect(screen.getByRole('complementary', { name: 'ds.kategoriler' })).toBeTruthy()
    expect(screen.getByPlaceholderText('ds.agacta-ara')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
    unmount()
    window.localStorage.setItem('vh-agac-dar', '1')
    render(<MobileTree yan genisEsik={100} dugumler={AGAC} metin={METIN} />)
    expect(screen.getByRole('button', { name: 'ds.genislet' })).toBeTruthy()
    window.localStorage.removeItem('vh-agac-dar')
  })

  it('yan kipi: kayıtlı "dar" seçimle hidrasyon uyuşmazlığı yok, sonra şeride geçer', async () => {
    /* sunucuda depo yoktur: çıktı kayıtsız üretilir, kayıt yalnız tarayıcıda vardır */
    window.localStorage.removeItem('vh-agac-dar')
    /* React 19 uyuşmazlığı console.error ile değil onRecoverableError ile bildirir: asıl kapı bu. */
    const hatalar: unknown[] = []
    const sunucu = renderToString(<MobileTree yan genisEsik={100} dugumler={AGAC} metin={METIN} />)
    window.localStorage.setItem('vh-agac-dar', '1')
    const kap = document.createElement('div')
    kap.innerHTML = sunucu
    document.body.appendChild(kap)
    await act(async () => {
      hydrateRoot(kap, <MobileTree yan genisEsik={100} dugumler={AGAC} metin={METIN} />, { onRecoverableError: (e) => hatalar.push(e) })
    })
    expect(hatalar).toEqual([])
    expect(screen.getByRole('button', { name: 'ds.genislet' })).toBeTruthy()
    kap.remove()
    window.localStorage.removeItem('vh-agac-dar')
  })
})

describe('NextSteps', () => {
  it('hiçbir veri yoksa çizilmez', () => {
    const { container } = render(<NextSteps baslik="Sırada ne var?" />)
    expect(container.innerHTML).toBe('')
  })

  it('yol kartları ve öteki seriler çizilir; basışlar bildirilir; Başa dön pencereyi kaydırır; axe 0', async () => {
    const yolTikla = vi.fn(), seriTikla = vi.fn()
    const pencere = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const { container } = render(
      <NextSteps
        baslik="Sırada ne var?"
        durum="Baktığınız: CA 100 V0 D."
        basaDon="Başa dön"
        eylemler={[{ ad: 'Teklif iste', alt: 'Listeye ekleyin', onClick: yolTikla }, { ad: 'Hesapla' }]}
        satirBaslik="Öteki seriler"
        satirlar={[{ ad: 'Lineo', alt: '12 model', onClick: seriTikla }, { ad: 'Seat' }]}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Teklif iste/ }))
    fireEvent.click(screen.getByRole('button', { name: /Lineo/ }))
    expect(yolTikla).toHaveBeenCalledTimes(1)
    expect(seriTikla).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: /Başa dön/ }))
    expect(pencere).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect((await axe(container)).violations).toEqual([])
    pencere.mockRestore()
  })

  it('href verilen yol ve seri bağlantı (a) olarak çizilir, verilmeyen düğme kalır; axe 0', async () => {
    const { container } = render(
      <NextSteps
        baslik="Sırada ne var?"
        eylemler={[{ ad: 'Teklif iste', href: '/tr/teklif' }, { ad: 'Hesapla' }]}
        satirBaslik="Öteki seriler"
        satirlar={[{ ad: 'Lineo', alt: '12 model', href: '/tr/lineo' }, { ad: 'Seat' }]}
      />,
    )
    expect(screen.getByRole('link', { name: /Teklif iste/ }).getAttribute('href')).toBe('/tr/teklif')
    expect(screen.getByRole('link', { name: /Lineo/ }).getAttribute('href')).toBe('/tr/lineo')
    expect(screen.getByRole('button', { name: /Hesapla/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Seat/ })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('ürün kartları ProductCard ile çizilir; ilk render en çok 4 kart (jsdom ızgara ölçemez)', () => {
    const kartlar = [1, 2, 3, 4, 5].map((n) => ({ urun: { sku: 'VRT-' + n, ad: 'Model ' + n } }))
    render(<NextSteps baslik="Sırada ne var?" kartBaslik="Öteki modeller" kartlar={kartlar} />)
    expect(screen.getByText('Öteki modeller')).toBeTruthy()
    expect(screen.queryByText('Model 5')).toBeNull()
    expect(screen.getByText('Model 1')).toBeTruthy()
  })
})

const GRUPLAR = [
  { id: 'fan', ad: 'Fanlar', model: 40, href: '/fanlar', turler: [{ id: 'kanal', ad: 'Kanal Tipi Fanlar', model: 12, href: '/kanal' }, { id: 'bos', ad: 'Boş tür', model: 0 }] },
  { id: 'hrv', ad: 'Isı Geri Kazanım', model: 8, ikon: '/ikon.svg', turler: [{ id: 'plaka', ad: 'Plakalı', model: 8 }] },
  { id: 'yok', ad: 'Modeli olmayan grup', model: 0, turler: [] },
]

describe('ProductMap', () => {
  it('harita yerleşimi: modeli olan grup ve tür çizilir, olmayan çizilmez (K7); sayı yerel biçimde; axe 0', async () => {
    const { container } = render(<ProductMap gruplar={GRUPLAR} metin={{ 'ds.n-model': '{n} model' }} />)
    expect(screen.getByRole('link', { name: /^Fanlar/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Kanal Tipi Fanlar/ })).toBeTruthy()
    expect(screen.queryByText('Boş tür')).toBeNull()
    expect(screen.queryByText(/Modeli olmayan grup/)).toBeNull()
    expect(screen.getByText('40 model')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('ana sayfa yerleşimi: başlık, grup satırı ve tür kartları; mobilde de çizilir; axe 0', async () => {
    const { container, rerender } = render(<ProductMap gruplar={GRUPLAR} yerlesim="anasayfa" baslik="Ürünler" metin={{ 'ds.n-model': '{n} model' }} />)
    expect(screen.getByRole('heading', { name: 'Ürünler' })).toBeTruthy()
    expect(screen.getByText('Kanal Tipi Fanlar')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
    rerender(<ProductMap gruplar={GRUPLAR} yerlesim="anasayfa" baslik="Ürünler" mobil metin={{ 'ds.n-model': '{n} model' }} />)
    expect(screen.getByText('Plakalı')).toBeTruthy()
  })

  it('hiç grup yoksa ya da hepsi modelsizse çizilmez', () => {
    const { container } = render(<ProductMap gruplar={[GRUPLAR[2]!]} />)
    expect(container.innerHTML).toBe('')
  })

  it('metin verilmezse model sayısı yazısı boş, sözlükte anahtar yoksa ⟦ds.n-model⟧', () => {
    const { rerender } = render(<ProductMap gruplar={[GRUPLAR[0]!]} />)
    expect(screen.queryByText(/⟦/)).toBeNull()
    rerender(<ProductMap gruplar={[GRUPLAR[0]!]} metin={{ baska: 'x' }} />)
    expect(screen.getAllByText('⟦ds.n-model⟧').length).toBeGreaterThan(0)
  })
})

const SORULAR = [
  { id: 'ortam', kat: 1 as const, ad: 'iç mi dış mı', secenekler: [{ id: 'ic', ad: 'İçeride', n: 10 }, { id: 'dis', ad: 'Dışarıda', n: 4 }] },
  { id: 'faz', kat: 2 as const, ad: 'Faz', secenekler: [{ id: '1f', ad: 'Tek fazlı', n: 9 }] },
]

describe('ProductFinder', () => {
  it("kip 'ozet': Seçiminiz satırı, koşul çipleri ve Seçiminize dön; axe 0", async () => {
    const onDon = vi.fn(), cipTikla = vi.fn()
    const { container } = render(<ProductFinder kip="ozet" metin={METIN} ozet="Egzoz için · binanın içine" onDon={onDon} kosullar={[{ id: 'atex', ad: 'ATEX', onClick: cipTikla }, { ad: '60 °C', secili: true }]} />)
    expect(screen.getByText('Egzoz için · binanın içine')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'ds.kosul-don' }))
    expect(onDon).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'ATEX' }))
    expect(cipTikla).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })

  it("kip 'is': ilk boşluk açılır, seçenek seçilince onSecim { t, id, c } bildirir; axe 0 (kapalı)", async () => {
    const onSecim = vi.fn()
    const { container } = render(
      <ProductFinder kip="is" metin={METIN} onSecim={onSecim} gruplar={[{ id: 'g', ad: 'Fanlar', n: 14 }]} isler={[{ id: 'i1', ad: 'Egzoz', n: 9, grup: 'g' }]}
        ihtiyaclar={[{ id: 'h1', ad: 'Havalandırma', n: 7 }]} sorunlar={[{ id: 's1', ad: 'Nem', n: 3 }]} sorular={SORULAR} />,
    )
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: /ds\.bul-e-ilk/ }))
    fireEvent.click(screen.getByRole('option', { name: /Havalandırma/ }))
    expect(onSecim).toHaveBeenCalledWith({ t: 'ihtiyac', id: 'h1', c: {} })
  })

  it("kip 'is': soru seçeneği cevap olarak c içine yazılır, aynı seçeneğe ikinci basış temizler", () => {
    const onSecim = vi.fn()
    render(<ProductFinder kip="is" metin={METIN} onSecim={onSecim} sorular={SORULAR} secim={{ t: 'is', id: 'i1', c: { ortam: 'ic' } }} isler={[{ id: 'i1', ad: 'Egzoz', n: 9, grup: 'g' }]} />)
    fireEvent.click(screen.getByRole('button', { name: /ds\.bul-e-ortam/ }))
    fireEvent.click(screen.getByRole('option', { name: /İçeride/ }))
    expect(onSecim).toHaveBeenCalledWith({ t: 'is', id: 'i1', c: { ortam: null } })
  })

  it("kip 'is': sonuç sayısı ve Temizle; Temizle boş seçim bildirir", () => {
    const onSecim = vi.fn()
    render(<ProductFinder kip="is" gorunum="5" metin={METIN} onSecim={onSecim} sonuc={{ n: 9, turN: 2 }} secim={{ t: 'is', id: 'i1' }} isler={[{ id: 'i1', ad: 'Egzoz', n: 9, grup: 'g' }]} />)
    expect(screen.getByRole('status').textContent).toBe('ds.bul-sonuc')
    fireEvent.click(screen.getAllByRole('button', { name: 't.temizle' })[0]!)
    expect(onSecim).toHaveBeenCalledWith({})
  })

  it("kip 'is' (varsayılan görünüm 2): sonuç varken Temizle seçimi sıfırlar", () => {
    const onSecim = vi.fn()
    render(<ProductFinder kip="is" metin={METIN} onSecim={onSecim} sonuc={{ n: 9, turN: 2 }} secim={{ t: 'is', id: 'i1' }} isler={[{ id: 'i1', ad: 'Egzoz', n: 9, grup: 'g' }]} />)
    fireEvent.click(screen.getByRole('button', { name: 't.temizle' }))
    expect(onSecim).toHaveBeenCalledWith({})
  })

  it("kip 'is': hızlı seçim şeridi iş kartlarını çizer ve seçer", () => {
    const onSecim = vi.fn()
    render(<ProductFinder kip="is" metin={METIN} onSecim={onSecim} hizli={[{ id: 'i1', ad: 'Egzoz', n: 9, grup: 'g' }]} isler={[{ id: 'i1', ad: 'Egzoz', n: 9, grup: 'g' }]} />)
    fireEvent.click(screen.getByRole('option', { name: /Egzoz/ }))
    expect(onSecim).toHaveBeenCalledWith({ t: 'is', id: 'i1', c: {} })
  })

  it("kip 'is': n verilmeyen kart sayı yazmaz, href verilen kart bağlantıdır", () => {
    const hizli = [{ id: 'i2', ad: 'Davlumbaz', grup: 'g', href: '/tr/urunler/davlumbaz' }]
    const { container } = render(<ProductFinder kip="is" metin={METIN} hizli={hizli} isler={hizli} />)
    const kart = screen.getAllByRole('option', { name: /Davlumbaz/ })[0] as HTMLElement
    expect(kart.tagName).toBe('A')
    expect(kart.getAttribute('href')).toBe('/tr/urunler/davlumbaz')
    expect(container.textContent).not.toMatch(/ds\.bul-n-model/)
    expect(container.textContent).not.toMatch(/\b0 model/)
  })

  it("kip 'is' (GR-31): bölmeli çubuk masaüstünde 90 yüksek, telefonda tek sütun; çağıranın `style`ı kökte uygulanır", () => {
    const { container, rerender } = render(<ProductFinder kip="is" metin={METIN} style={{ marginTop: 'calc(var(--bosluk-16) - var(--sayfa-ara))' }} />)
    const kok = container.querySelector('section') as HTMLElement
    expect(kok.style.marginTop).toBe('calc(var(--bosluk-16) - var(--sayfa-ara))')
    const cubuk = kok.firstElementChild as HTMLElement
    expect(cubuk.style.minHeight).toBe('90px')
    /* URN-422 (1): masaüstünde adımlar sığmazsa ikinci satıra iner (flex + wrap); telefonda tek sütun ızgara */
    expect(cubuk.style.display).toBe('flex')
    expect(cubuk.style.flexWrap).toBe('wrap')
    rerender(<ProductFinder kip="is" mobil metin={METIN} />)
    expect(((container.querySelector('section') as HTMLElement).firstElementChild as HTMLElement).style.gridTemplateColumns).toBe('minmax(0,1fr)')
  })

  it("kip 'is': boş veriyle hatasız çizilir (ağ yok, veri boş)", () => {
    const { container } = render(<ProductFinder kip="is" metin={METIN} />)
    expect(container.querySelector('section')).toBeTruthy()
  })
})

const SONUC_GRUPLARI = [{ seviye: 'urun-turu' as const, ad: 'Ürün türleri', sonuclar: [{ ad: 'Kanal Tipi Fanlar', alt: 'Fanlar · 43 model', sag: 'Ürün türü' }] }, { seviye: 'model' as const, ad: 'Modeller', sonuclar: [{ ad: 'VRT-17170', alt: 'Lineo Quiet' }] }]

describe('SearchBox', () => {
  it('açık ve yeterli sorguda sonuçlar gruplu çizilir; ok tuşu seçer, Enter satırı açar; axe 0', async () => {
    const ilkTikla = vi.fn()
    const gruplar = [{ ...SONUC_GRUPLARI[0]!, sonuclar: [{ ad: 'Kanal Tipi Fanlar', alt: 'Fanlar · 43 model', sag: 'Ürün türü', onClick: ilkTikla }] }, SONUC_GRUPLARI[1]!]
    const { container } = render(<SearchBox metin={METIN} deger="kanal" acik gruplar={gruplar} />)
    expect(screen.getByRole('listbox')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Ürün türleri' })).toBeTruthy()
    const kutu = screen.getByRole('searchbox', { name: 't.ara-2' })
    fireEvent.keyDown(kutu, { key: 'ArrowDown' })
    expect(kutu.getAttribute('aria-activedescendant')).toBe('vh-ara-0')
    fireEvent.keyDown(kutu, { key: 'Enter' })
    expect(ilkTikla).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })

  it('kapsam çipleri listenin dışında, her seçenek listbox içinde; axe 0', async () => {
    const kapsam = { secili: 'a', secenekler: [{ deger: 'a', ad: 'Fanlar içinde' }, { deger: 'b', ad: 'Bütün katalogda' }] }
    const { container } = render(<SearchBox metin={METIN} deger="kanal" acik gruplar={SONUC_GRUPLARI} tumSonuc={{ metin: 'Tüm sonuçlar' }} kapsam={kapsam} />)
    expect(screen.getByRole('radiogroup').closest('[role="listbox"]')).toBeNull()
    const liste = screen.getByRole('listbox', { name: 't.ara-2' })
    screen.getAllByRole('option').forEach((o) => expect(liste.contains(o)).toBe(true))
    expect((await axe(container)).violations).toEqual([])
  })

  it('seçenek yoksa listbox çizilmez (sonuçsuz hâl); axe 0', async () => {
    const { container } = render(<SearchBox metin={METIN} deger="zzz" acik gruplar={[]} bos={{ gruplar: [{ ad: 'Fanlar' }], onTeklif: () => {} }} />)
    expect(screen.getByText('ds.arama-yok-baslik')).toBeTruthy()
    expect(screen.queryByRole('listbox')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('boş kutu: son aramalar ve grup çipleri listenin dışında, son bakılanlar içinde; axe 0', async () => {
    const { container } = render(<SearchBox metin={METIN} deger="" acik sonAramalar={{ liste: ['lineo'], onTemizle: () => {} }} sonBakilan={[{ ad: 'VRT-17170' }]} bos={{ gruplar: [{ ad: 'Fanlar' }] }} />)
    const liste = screen.getByRole('listbox')
    expect(liste.contains(screen.getByRole('option', { name: /VRT-17170/ }))).toBe(true)
    expect(liste.querySelectorAll('button')).toHaveLength(0)
    expect((await axe(container)).violations).toEqual([])
  })

  it('mobil pencerede seçenekler listbox içinde; axe 0', async () => {
    const { container } = render(<SearchBox mobil metin={METIN} deger="kanal" acik gruplar={SONUC_GRUPLARI} tumSonuc={{ metin: 'Tüm sonuçlar' }} />)
    const liste = screen.getByRole('listbox', { name: 't.ara-2' })
    screen.getAllByRole('option').forEach((o) => expect(liste.contains(o)).toBe(true))
    expect((await axe(container)).violations).toEqual([])
  })

  it('kapalıyken axe 0', async () => {
    const { container } = render(<SearchBox metin={METIN} gruplar={SONUC_GRUPLARI} />)
    expect((await axe(container)).violations).toEqual([])
  })

  it('yazınca onDeger gecikme sonrası çağrılır; × anında temizler', () => {
    vi.useFakeTimers()
    try {
      const onDeger = vi.fn()
      render(<SearchBox metin={METIN} onDeger={onDeger} gecikme={30} />)
      const kutu = screen.getByRole('searchbox', { name: 't.ara-2' })
      fireEvent.change(kutu, { target: { value: 'fa' } })
      expect(onDeger).not.toHaveBeenCalled()
      vi.advanceTimersByTime(40)
      expect(onDeger).toHaveBeenCalledWith('fa')
      fireEvent.click(screen.getByRole('button', { name: 't.temizle' }))
      expect(onDeger).toHaveBeenLastCalledWith('')
    } finally {
      vi.useRealTimers()
    }
  })

  it('eşleşme yoksa "bulunamadı" bloğu ve teklif yolu çizilir', () => {
    const onTeklif = vi.fn()
    render(<SearchBox metin={METIN} deger="zzz" acik gruplar={[]} bos={{ gruplar: [{ ad: 'Fanlar' }], onTeklif }} />)
    expect(screen.getByText('ds.arama-yok-baslik')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 't.teklif-iste' }))
    expect(onTeklif).toHaveBeenCalledTimes(1)
  })

  it('mobil: ⌕ düğmesi tam ekran arama penceresini açar, geri düğmesi kapatır; axe 0', async () => {
    const { container } = render(<SearchBox mobil metin={METIN} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 't.ara-2' }))
    expect(screen.getByRole('dialog', { name: 't.ara-2' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 't.geri-2' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('boş gruplarla ve metinsiz hatasız çizilir', () => {
    const { container } = render(<SearchBox />)
    expect(container.querySelector('input[type="search"]')).toBeTruthy()
  })
})

describe('ScanSheet', () => {
  it('tam ekran pencere çizilir; kamera yoksa elle kod girişi çalışır, Esc kapatır; axe 0', async () => {
    const onBul = vi.fn(), onKapat = vi.fn()
    const { container } = render(<ScanSheet metin={METIN} onBul={onBul} onKapat={onKapat} />)
    expect(screen.getByRole('dialog', { name: 'ds.tara' })).toBeTruthy()
    expect(screen.getByText('ds.tara-yok')).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: 'ds.tara-elle' }), { target: { value: ' VRT-16108 ' } })
    fireEvent.click(screen.getByRole('button', { name: 'ds.tara-bul' }))
    expect(onBul).toHaveBeenCalledWith('VRT-16108')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onKapat).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })

  it('boş kod gönderilmez; masaüstü eşleme adresi verilince telefon bloğu çizilir', () => {
    const onBul = vi.fn()
    render(<ScanSheet metin={METIN} onBul={onBul} esAdres="https://ornek.test/tara" esTel />)
    fireEvent.click(screen.getByRole('button', { name: 'ds.tara-bul' }))
    expect(onBul).not.toHaveBeenCalled()
    expect(screen.getByRole('img', { name: 'ds.tara-tel' })).toBeTruthy()
    expect(screen.getByText('ds.tara-tel-bagli')).toBeTruthy()
  })

  it('kütüphaneler paketten içe aktarılır: dış betik eklenmez, QR çizilir, okuyucu paketten kurulur', async () => {
    const kamera = vi.fn()
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: kamera } })
    render(<ScanSheet metin={METIN} esAdres="https://ornek.test/tara" />)
    await vi.waitFor(() => expect(screen.getByRole('img', { name: 'ds.tara-tel' }).querySelector('svg')).toBeTruthy())
    await vi.waitFor(() => expect(zxKur).toHaveBeenCalled())
    expect(document.querySelectorAll('script[src]')).toHaveLength(0)
    Reflect.deleteProperty(navigator, 'mediaDevices')
  })

  it('pencere kamera izni beklerken kapanırsa gelen akış durdurulur (BarcodeDetector yolu)', async () => {
    const dur = vi.fn()
    let ver: (a: unknown) => void = () => {}
    const kamera = vi.fn(() => new Promise((c) => { ver = c }))
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: kamera } })
    Object.defineProperty(window, 'BarcodeDetector', { configurable: true, value: class { detect = () => Promise.resolve([]) } })
    const { unmount } = render(<ScanSheet metin={METIN} />)
    await vi.waitFor(() => expect(kamera).toHaveBeenCalled())
    unmount()
    ver({ getTracks: () => [{ stop: dur }] })
    await vi.waitFor(() => expect(dur).toHaveBeenCalled())
    Reflect.deleteProperty(window, 'BarcodeDetector')
    Reflect.deleteProperty(navigator, 'mediaDevices')
  })

  it('pencere okuyucu kamerayı açarken kapanırsa açılan akış sonradan sıfırlanır (paket yolu)', async () => {
    let ac: () => void = () => {}
    const bekleyen = new Promise<void>((c) => { ac = c })
    const soz = vi.fn(() => bekleyen)
    zxAkis.soz = soz
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn() } })
    const { unmount } = render(<ScanSheet metin={METIN} />)
    await vi.waitFor(() => expect(soz).toHaveBeenCalled())
    unmount()
    zxSifirla.mockClear() /* kapanıştaki ilk sıfırlama: akış henüz yok */
    ac()
    await vi.waitFor(() => expect(zxSifirla).toHaveBeenCalledTimes(1))
    zxAkis.soz = () => Promise.resolve()
    Reflect.deleteProperty(navigator, 'mediaDevices')
  })
})
