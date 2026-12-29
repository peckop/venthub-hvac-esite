import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { BrandCover } from './BrandCover'
import { PageCover } from './PageCover'
import { ProductCover } from './ProductCover'
import { SeriesHeader } from './SeriesHeader'

/** TSR-111, Dalga 2 `cover`: kapakların davranışı, erişilebilirlik, adres şeması ve hydrate eşitliği. */
afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.restoreAllMocks()
})

const METIN: Record<string, string> = {
  'ds.tam-ekran-ac': 'Tam ekran aç', 'ds.n-fotograf': '{n}. fotoğraf', 'ds.fotograflar': 'Fotoğraflar',
  'ds.sessiz-modelinizi-bulun': 'Sessiz modelinizi bulun', 'ds.uygun-modeli-bul': 'Uygun modeli bulun',
  'ds.kodu-kopyala': 'Kodu kopyala', 'ds.kopyalandi': 'Kopyalandı', 'ds.seri-gorseli': 'Seri görseli',
  't.model-3': 'Model', 't.adet': 'Adet', 'ds.kdv-n': '+ KDV %{n}', 'pf.kdv-dahil': 'KDV dahil', 'ds.kdv-dahil-fiyat': 'KDV dahil {fiyat}',
  't.kapat': 'Kapat', 't.teklif-listesine-ekle': 'Teklif listesine ekle', 't.karsilastir-2': 'Karşılaştır', 't.onceki-fotograf': 'Önceki', 't.sonraki-fotograf': 'Sonraki',
}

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

describe('BrandCover', () => {
  const dallar = [{ id: 'fan', ad: 'Fanlar', href: '/fanlar' }, { id: 'kotu', ad: 'Perdeler', href: 'javascript:alert(1)' }]
  it('h1 marka adını taşır, dallar gerçek bağlantı, kötü şema düşer; axe ihlali yok', async () => {
    const { container } = render(<BrandCover ad="Vortice" logo="/v.png" cumle="İtalyan üretici" kunye={[{ k: 'Kuruluş', v: '1954' }]} web={{ href: 'https://www.vortice.com' }} dallar={dallar} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Vortice')
    expect(screen.getByRole('link', { name: /Fanlar/ }).getAttribute('href')).toBe('/fanlar')
    expect(screen.getByRole('link', { name: /Perdeler/ }).getAttribute('href')).toBe('#kotu')
    expect(screen.getByRole('link', { name: /vortice\.com/ }).getAttribute('rel')).toBe('noopener noreferrer')
    expect((await axe(container)).violations).toEqual([])
  })
  it('MRK-11: resmî web bağlantısında ad ve ok tek flex öğesindedir ("ad ↗", aradaki boşluk korunur)', () => {
    render(<BrandCover ad="Vortice" web={{ href: 'https://www.vortice.com' }} />)
    const baglanti = screen.getByRole('link', { name: /vortice\.com/ })
    expect(baglanti.children).toHaveLength(1)
    expect(baglanti.firstElementChild?.tagName).toBe('SPAN')
    expect(baglanti.textContent).toBe('www.vortice.com ↗')
  })
  it('mobil kipte künye tanım listesidir', () => {
    const { container } = render(<BrandCover ad="Vortice" mobil kunye={[{ k: 'Kuruluş', v: '1954' }]} />)
    expect(container.querySelector('dt')?.textContent).toBe('Kuruluş')
  })
})

describe('PageCover', () => {
  it('başlık h1, en çok 4 çip ve tümü; axe ihlali yok', async () => {
    const tikla = vi.fn()
    const cipler = [1, 2, 3, 4, 5].map((n) => ({ ad: 'Çip ' + n, onClick: tikla }))
    const { container } = render(<PageCover baslik="Fanlar" altSatir="12 seri" seviye="urun-grubu" cipler={cipler} tumu={{ ad: 'Tümü', href: '#seriler' }} metin={{ ...METIN, 't.urun-grubu-2': 'Ürün grubu' }} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Fanlar' })).toBeTruthy()
    expect(screen.queryByText('Çip 5')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Çip 1' }))
    expect(tikla).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })
  it('fotoğraf büyütme klavyeyle de açılır', () => {
    const onAc = vi.fn()
    render(<PageCover baslik="X" foto={{ src: '/a.png', alt: 'A', onAc }} metin={METIN} />)
    const hedef = screen.getByRole('button', { name: 'Tam ekran aç' })
    expect(hedef.getAttribute('tabindex')).toBe('0')
    fireEvent.keyDown(hedef, { key: 'Enter' })
    fireEvent.keyDown(hedef, { key: ' ' })
    expect(onAc).toHaveBeenCalledTimes(2)
  })
  it('küçük resimler seçimi bildirir', () => {
    const onSec = vi.fn()
    render(<PageCover baslik="X" foto={{ src: '/a.png' }} kucukler={{ gorseller: ['/a.png', '/b.png'], secili: 0, onSec }} metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: '2. fotoğraf' }))
    expect(onSec).toHaveBeenCalledWith(1)
  })
  it('çok küçük resimde şerit kendi sütununda satıra kırılır, 72 px düğme ölçüsü korunur (768-1024 taşması, TSR-308)', () => {
    const gorseller = ['/a.png', '/b.png', '/c.png', '/d.png', '/e.png', '/f.png']
    render(<PageCover baslik="X" foto={{ src: '/a.png' }} kucukler={{ gorseller, secili: 0 }} metin={METIN} />)
    const dugmeler = gorseller.map((_, i) => screen.getByRole('button', { name: `${i + 1}. fotoğraf` }))
    const serit = dugmeler[0]!.parentElement!
    expect(serit.style.flexWrap).toBe('wrap')
    expect(serit.style.maxWidth).toBe('100%')
    expect(serit.style.minWidth).toBe('0px')
    for (const d of dugmeler) expect(d.style.width).toBe('var(--gorsel-72)')
  })
  it('sunucu çıktısı başlığı taşır ve hydrate hatasız', async () => {
    const oge = <PageCover baslik="Fanlar" altSatir="12 seri" akis={500} foto={{ src: '/a.png', alt: 'Fan' }} metin={METIN} />
    expect(renderToString(oge)).toContain('Fanlar')
    expect(await hidrat(oge)).toEqual([])
  })
})

describe('SeriesHeader', () => {
  it('marka adı h1 içinde kalır, boş değer çizilmez, bul düğmesi çalışır; axe ihlali yok', async () => {
    const bul = vi.fn()
    const { container } = render(<SeriesHeader marka="Vortice" markaLogo="/v.png" markaHref="/marka/vortice" seriAdi="Lineo" sessiz onBul={bul} metin={METIN} degerler={[{ e: 'Çap', v: 'Ø100' }, { e: 'Debi', v: '' }]} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Vortice Lineo')
    expect(screen.queryByText('Debi')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sessiz modelinizi bulun' }))
    expect(bul).toHaveBeenCalled()
    expect((await axe(container)).violations).toEqual([])
  })
  it('onBul yoksa işlevsiz düğme çizilmez', () => {
    render(<SeriesHeader seriAdi="Lineo" metin={METIN} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('ProductCover', () => {
  const temel = { marka: 'Vortice', ad: 'Lineo 100', altSatir: 'Kanal fanı · VRT-1', kod: 'VRT-1', metin: METIN, gorseller: ['/a.png'] }
  it('kapak çipi (Ø) prototipin görünen ölçüsünde: --rozet-boy yazı, büyük harfe dönmez (MD-14)', () => {
    render(<ProductCover {...temel} ozellikler={['Ø 150 mm']} />)
    const cip = screen.getByText('Ø 150 mm')
    expect(cip.style.fontSize).toBe('var(--rozet-boy)')
    expect(cip.style.textTransform).toBe('none')
  })
  it('teklif kipinde fiyat yok; ana eylem adetle çağrılır; axe ihlali yok', async () => {
    const ekle = vi.fn()
    const { container } = render(<ProductCover {...temel} fiyat={100} adet={3} onEkle={ekle} degerler={[{ ad: 'Debi', v: 250, birim: 'm³/h' }, { ad: 'Ses', v: '' }]} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Lineo 100')
    expect(container.textContent).not.toContain('₺')
    expect(screen.queryByText('Ses')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Teklif listesine ekle' }))
    expect(ekle).toHaveBeenCalledWith(3)
    expect((await axe(container)).violations).toEqual([])
  })
  it('satış kipinde fiyat ve KDV; kdvDahil prop ile ikinci satır düşer', () => {
    const { container, rerender } = render(<ProductCover {...temel} kip="satis" fiyat={100} />)
    expect(container.textContent).toContain('₺100,00')
    expect(container.textContent).toContain('KDV dahil ₺120,00')
    rerender(<ProductCover {...temel} kip="satis" fiyat={100} kdvDahil />)
    expect(container.textContent).not.toContain('₺120,00')
  })
  it('kod kopyalanınca canlı bölge duyurur', async () => {
    const yaz = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: yaz }, configurable: true })
    render(<ProductCover {...temel} />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Kodu kopyala' })) })
    expect(yaz).toHaveBeenCalledWith('VRT-1')
    expect(screen.getByText('Kopyalandı')).toBeTruthy()
  })
  it('tehlikeli belge adresi yazılmaz; hydrate hatasız', async () => {
    const oge = <ProductCover {...temel} belge={{ ad: 'Katalog', href: 'javascript:alert(1)' }} />
    expect(renderToString(oge)).not.toContain('javascript:alert')
    expect(await hidrat(oge)).toEqual([])
  })
})
