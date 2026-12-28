import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ListeBosKart, ListeKartBasligi, ListeKartlari } from './liste-parcalari'
import { ListeSayfasi, ListeSuzgecSatiri } from './liste-sayfasi'

const itici = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: itici.push }) }))
afterEach(() => {
  cleanup()
  itici.push.mockReset()
})

describe('ListeSayfasi kırıntı', () => {
  it('kirinti verilince "Ana sayfa /" bağlantısı başlıkla aynı satırda çizilir, verilmeyince çizilmez', () => {
    const { rerender } = render(<ListeSayfasi depoKapsami={null} baslik="Ürünler">{null}</ListeSayfasi>)
    expect(screen.queryByRole('link', { name: /Ana sayfa/ })).toBeNull()
    rerender(
      <ListeSayfasi depoKapsami={null} baslik="Ürünler" kirinti={{ ad: 'Ana sayfa', adres: '/tr/panel', geriAd: 'Geri: Ana sayfa' }}>
        {null}
      </ListeSayfasi>,
    )
    const bag = screen.getByRole('link', { name: /Ana sayfa/ })
    expect(bag.getAttribute('href')).toBe('/tr/panel')
    expect(screen.getByRole('heading', { name: 'Ürünler' })).toBeTruthy()
  })
})

describe('ListeSayfasi telefonBaslikAraligi (TSR-307)', () => {
  const kirinti = { ad: 'Ana sayfa', adres: '/tr/panel', geriAd: 'Geri: Ana sayfa' }
  const genislik = (w: number) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w })
    window.dispatchEvent(new Event('resize'))
  }
  afterEach(() => genislik(1024))

  it('telefonda varsayılan "normal": ‹ oku satırı 4 px üst boşluk; "dar": boşluk yok ve başlık bloğunun altı 8', () => {
    genislik(375)
    const { rerender } = render(<ListeSayfasi depoKapsami={null} baslik="Ürün ilişkileri" kirinti={kirinti}>{null}</ListeSayfasi>)
    const ilk = (): { ust: string; alt: string } => {
      let blok = screen.getByRole('heading', { name: 'Ürün ilişkileri' }).parentElement as HTMLElement
      while (blok.style.marginBottom === '') blok = blok.parentElement as HTMLElement
      return { ust: blok.innerHTML.includes('padding-top: var(--bosluk-4)') ? 'var(--bosluk-4)' : '', alt: blok.style.marginBottom }
    }
    expect(ilk()).toEqual({ ust: 'var(--bosluk-4)', alt: 'var(--bosluk-12)' })
    rerender(<ListeSayfasi depoKapsami={null} baslik="Ürün ilişkileri" kirinti={kirinti} telefonBaslikAraligi="dar">{null}</ListeSayfasi>)
    expect(ilk()).toEqual({ ust: '', alt: 'var(--bosluk-8)' })
    expect(screen.getByRole('heading', { name: 'Ürün ilişkileri' }).closest('div[style*="margin-bottom"]')?.getAttribute('style') ?? '').toContain('padding-top: var(--bosluk-10)')
  })
})

const SEKMELER = [
  { id: 'acik', ad: 'Açık · 3' },
  { id: 'kapanan', ad: 'Kapanan · 0' },
  { id: 'hepsi', ad: 'Hepsi · 3' },
]
const ADRESLER = { acik: '/tr/panel-olcum/x?s=acik', kapanan: '/tr/panel-olcum/x?s=kapanan', hepsi: '/tr/panel-olcum/x?s=hepsi' }
const HAD = 'Henüz açık değil'

const satir = (eylem?: { ad: string; onClick?: () => void }) => (
  <ListeSuzgecSatiri secenekler={SEKMELER} secili="acik" adresler={ADRESLER} etiket="Süzgeç" eylem={eylem} henuzAcik={HAD} />
)

describe('ListeSayfasi', () => {
  it('H1 ve alt yazıyı çizer, kırıntı çizmez, gövdeyi içerir', () => {
    render(
      <ListeSayfasi depoKapsami={null} baslik="İadeler" alt="Alt yazı">
        <p>gövde</p>
      </ListeSayfasi>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'İadeler' })).toBeTruthy()
    expect(screen.getByText('Alt yazı')).toBeTruthy()
    expect(screen.getByText('gövde')).toBeTruthy()
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('masaüstünde yan boşluk 24, üst 0, alt 40 (token); başlık bloğunun altı 8', () => {
    render(<ListeSayfasi depoKapsami={null} baslik="İadeler">x</ListeSayfasi>)
    expect(screen.getByRole('main').style.padding).toBe('0 var(--bosluk-24) var(--bosluk-40)')
    const baslikBlogu = screen.getByRole('heading', { level: 1 }).closest('main')?.firstElementChild as HTMLElement
    expect(baslikBlogu.style.marginBottom).toBe('var(--bosluk-8)')
  })

  it('baslikEylem verilirse düğmeler başlık satırında, başlıkla AYNI kapsayıcıda ve sağa yaslı çizilir (TSR-282; prototip PanelShell eylemler)', () => {
    render(
      <ListeSayfasi depoKapsami={null} baslik="Ürünler" baslikEylem={<button type="button">Yeni ürün</button>}>
        <p>gövde</p>
      </ListeSayfasi>,
    )
    const eylem = screen.getByRole('button', { name: 'Yeni ürün' })
    const yuva = eylem.closest('[data-baslik-eylem]') as HTMLElement
    expect(yuva).toBeTruthy()
    expect(yuva.style.marginInlineStart).toBe('auto')
    expect(yuva.style.justifyContent).toBe('flex-end')
    // Başlık satırı ile aynı üst kapsayıcı (süzgeç satırı ya da gövde değil).
    const baslikBlogu = screen.getByRole('heading', { level: 1 }).closest('main')?.firstElementChild as HTMLElement
    expect(baslikBlogu.contains(eylem)).toBe(true)
    expect(screen.getByText('gövde').closest('[data-baslik-eylem]')).toBeNull()
  })

  it('baslikEylem verilmezse eylem yuvası çizilmez', () => {
    render(<ListeSayfasi depoKapsami={null} baslik="İadeler">x</ListeSayfasi>)
    expect(document.querySelector('[data-baslik-eylem]')).toBeNull()
  })
})

describe('ListeSuzgecSatiri', () => {
  it('seçili sekme verilen (ilk) sekmedir; etiketler "<ad> · <sayı>" kalır', () => {
    render(satir())
    const sekmeler = screen.getAllByRole('tab')
    expect(sekmeler.map((s) => s.textContent)).toEqual(['Açık · 3', 'Kapanan · 0', 'Hepsi · 3'])
    expect(sekmeler[0]?.getAttribute('aria-selected')).toBe('true')
    expect(sekmeler[2]?.getAttribute('aria-selected')).toBe('false')
  })

  it('sekme tıklaması verilen adrese gider (ölçüm kökünde kalır)', () => {
    render(satir())
    fireEvent.click(screen.getByRole('tab', { name: 'Hepsi · 3' }))
    expect(itici.push).toHaveBeenCalledWith('/tr/panel-olcum/x?s=hepsi')
  })

  it('eylemsiz ana düğme çizilmez', () => {
    render(satir())
    expect(screen.queryByRole('button', { name: '+ Yeni' })).toBeNull()
  })

  it('eylem verilmezse düğme ETKİN görünür; basılınca "Henüz açık değil" iletisi çıkar (role=status, aria-live)', () => {
    render(satir({ ad: '+ Yeni' }))
    const dugme = screen.getByRole('button', { name: '+ Yeni' }) as HTMLButtonElement
    expect(dugme.disabled).toBe(false)
    expect(screen.queryByRole('status')).toBeNull()
    fireEvent.click(dugme)
    const durum = screen.getByRole('status')
    expect(durum.textContent).toBe(HAD)
    expect(durum.getAttribute('aria-live')).toBe('polite')
  })

  it('eylem.onClick verilirse o çağrılır ve ileti çıkmaz', () => {
    const tikla = vi.fn()
    render(satir({ ad: '+ Yeni', onClick: tikla }))
    fireEvent.click(screen.getByRole('button', { name: '+ Yeni' }))
    expect(tikla).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('liste parçaları', () => {
  it('boş hâl kart içinde: başlık ve açıklama', () => {
    const { container } = render(<ListeBosKart baslik="Bu süzgeçte iade yok." aciklama="Açıklama" />)
    expect(screen.getByText('Bu süzgeçte iade yok.')).toBeTruthy()
    expect(screen.getByText('Açıklama')).toBeTruthy()
    // Kartsız düz metin değil: DS Card sarmalayıcısı vardır.
    expect(container.firstElementChild?.tagName).toBe('DIV')
    expect(container.querySelector('p')?.parentElement?.parentElement).toBe(container.firstElementChild)
  })

  it('boş hâlde açıklama yoksa yalnız başlık çizilir', () => {
    const { container } = render(<ListeBosKart baslik="Boş" />)
    expect(container.querySelectorAll('p')).toHaveLength(1)
  })

  it('kart yığını kartlar arası 16 (token) boşlukla etiketli liste çizer', () => {
    render(
      <ListeKartlari etiket="İadeler">
        <li>
          <ListeKartBasligi>IA1</ListeKartBasligi>
        </li>
      </ListeKartlari>,
    )
    const liste = screen.getByRole('list', { name: 'İadeler' })
    expect(liste.style.gap).toBe('var(--bosluk-16)')
    expect(screen.getByText('IA1').style.textDecoration).toBe('underline')
  })
})
