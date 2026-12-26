import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { filtreMetniDilden } from '@/lib/katalog/sayfa/arama-metin'
import { FiltrePaneli, type SuzgecCipi } from './filtre-paneli'

const itme = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: itme }) }))

/** URN-203 AR-10, AR-34, AR-35: satır içi panel (masaüstü) ve yüzen Filtrele düğmesi + alttan panel (telefon). */

const METIN = {
  'ds.filtrele': 'Filtrele',
  'ds.urun-turu': 'Ürün türü',
  't.marka': 'Marka',
  't.temizle': 'Temizle',
  't.kapat': 'Kapat',
  't.sonuclari-goster': 'Sonuçları göster',
}
const TURLER: SuzgecCipi[] = [
  { deger: 'banyo', ad: 'Banyo', sayi: 4, secili: true, href: '/tr/arama?q=fan' },
  { deger: 'kanal', ad: 'Kanal', sayi: 31, secili: false, href: '/tr/arama?q=fan&tur=kanal' },
]
const MARKALAR: SuzgecCipi[] = [
  { deger: 'vortice', ad: 'Vortice', sayi: 2, secili: false, href: '/tr/arama?q=fan&marka=vortice' },
  { deger: 'casals', ad: 'Casals', sayi: 2, secili: false, href: '/tr/arama?q=fan&marka=casals' },
]

afterEach(() => {
  cleanup()
  itme.mockClear()
})

describe('FiltrePaneli: alt yığın (AR-34)', () => {
  it('Filtrele düğmesinin alt kenarı kabuğun --alt-yigin değişkenine bağlıdır ve DS alt çubuk üstünden (96) aşağı inmez', () => {
    const { container } = render(<FiltrePaneli turler={TURLER} markalar={MARKALAR} temizleAdresi={null} sonucSayisi={35} metin={METIN} />)
    const kap = container.querySelector('[data-arama-filtre-mobil] > div')
    const stil = kap?.getAttribute('style') ?? ''
    expect(stil).toContain('--alt-yigin')
    expect(stil).toContain('96px')
    expect(stil).not.toMatch(/bottom:\s*96px;/)
  })
})

describe('FiltrePaneli', () => {
  it('bir grupta bile 2 çip yoksa hiçbir yüzey çizilmez', () => {
    const { container } = render(<FiltrePaneli turler={TURLER.slice(0, 1)} markalar={[]} temizleAdresi={null} sonucSayisi={3} metin={METIN} />)
    expect(container.innerHTML).toBe('')
  })

  it('AR-10: satır içi panel yalnız md ve üstünde görünür; grup etiketi çiplerin ÜSTÜNDEDİR (prototip yerleşimi)', () => {
    const { container } = render(<FiltrePaneli turler={TURLER} markalar={MARKALAR} temizleAdresi="/tr/arama?q=fan" sonucSayisi={35} metin={METIN} />)
    const panel = container.querySelector('[data-arama-filtre]')
    expect(panel?.className).toContain('hidden')
    expect(panel?.className).toContain('md:flex')
    const grup = within(panel as HTMLElement).getByRole('group', { name: 'Ürün türü' })
    expect(grup.style.flexDirection).toBe('column')
    // Etiket grubun ilk çocuğu, çipler ondan sonraki kapta.
    expect(grup.children[0]?.textContent).toBe('Ürün türü')
    expect(grup.children[1]?.querySelectorAll('button')).toHaveLength(2)
    // TSR-292: prototip gibi başlık değil grup etiketi (span); h2 yok, panel adlı grup.
    expect(within(panel as HTMLElement).queryByRole('heading', { level: 2 })).toBeNull()
    expect((panel as HTMLElement).getAttribute('role')).toBe('group')
    expect((panel as HTMLElement).getAttribute('aria-label')).toBe('Filtrele')
    // URN-410: prototipte satır yüksekliği yazılı değil (normal); 1,3 yazılırsa panel 1,7 px uzar.
    expect(within(panel as HTMLElement).getByText('Filtrele').style.lineHeight).toBe('')
  })

  it('AR-34: yüzen Filtrele düğmesi yalnız md altında; seçili çip sayısı rozette', () => {
    const { container } = render(<FiltrePaneli turler={TURLER} markalar={MARKALAR} temizleAdresi="/tr/arama?q=fan" sonucSayisi={35} metin={METIN} />)
    const mobil = container.querySelector('[data-arama-filtre-mobil]') as HTMLElement
    expect(mobil.className).toContain('md:hidden')
    // Tasarım 23 Aralık: yüksekliği 0 olan kap sütunun 24 px aralığını eklemesin (kutu üretmez).
    expect(mobil.className).toContain('contents')
    const dugme = within(mobil).getByRole('button', { name: /Filtrele/u })
    expect(dugme.textContent).toContain('1')
  })

  it('AR-35: düğme paneli açar; çip adrese gider; "Sonuçları göster (N)" kapatır; Temizle adrese gider', () => {
    const { container } = render(<FiltrePaneli turler={TURLER} markalar={MARKALAR} temizleAdresi="/tr/arama?q=fan" sonucSayisi={35} metin={METIN} />)
    const mobil = container.querySelector('[data-arama-filtre-mobil]') as HTMLElement
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(within(mobil).getByRole('button', { name: /Filtrele/u }))
    const pencere = screen.getByRole('dialog')
    fireEvent.click(within(pencere).getByRole('button', { name: /Kanal/u }))
    expect(itme).toHaveBeenCalledWith('/tr/arama?q=fan&tur=kanal', { scroll: false })
    fireEvent.click(within(pencere).getByRole('button', { name: 'Temizle' }))
    expect(itme).toHaveBeenLastCalledWith('/tr/arama?q=fan', { scroll: false })
    fireEvent.click(within(pencere).getByRole('button', { name: 'Sonuçları göster (35)' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('AR-35: seçim yokken Temizle düğmesi yoktur', () => {
    const { container } = render(<FiltrePaneli turler={TURLER} markalar={MARKALAR} temizleAdresi={null} sonucSayisi={35} metin={METIN} />)
    const mobil = container.querySelector('[data-arama-filtre-mobil]') as HTMLElement
    fireEvent.click(within(mobil).getByRole('button', { name: /Filtrele/u }))
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: 'Temizle' })).toBeNull()
  })

  it('AR-35: gerçek sözlük parçasıyla telefon paneli ham ⟦anahtar⟧ yazmaz; "Vazgeç" düğmesi okunur (t.vazgec filtre anahtarlarında)', () => {
    const { container } = render(<FiltrePaneli turler={TURLER} markalar={MARKALAR} temizleAdresi="/tr/arama?q=fan" sonucSayisi={35} metin={filtreMetniDilden('tr')} />)
    const mobil = container.querySelector('[data-arama-filtre-mobil]') as HTMLElement
    fireEvent.click(within(mobil).getByRole('button', { name: /Filtrele/u }))
    const pencere = screen.getByRole('dialog')
    expect(pencere.textContent).not.toContain('⟦')
    expect(within(pencere).getByRole('button', { name: 'Vazgeç' })).toBeTruthy()
  })
})
