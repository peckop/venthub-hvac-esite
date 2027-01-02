import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { ProductCard, type ProductCardUrun } from './ProductCard'

/** TSR-144: `href` verilince kart gerçek bağlantı verir; verilmezse eski davranış (role="link" + onAc). */
afterEach(cleanup)

const URUN: ProductCardUrun = { sku: 'LQ-150', ad: 'Lineo Quiet 150', marka: 'Vortice', gorseller: ['/a.webp', '/b.webp'] }
const METIN = {
  't.teklif-listesine-ekle': 'Teklif listesine ekle',
  't.karsilastir-2': 'Karşılaştır',
  'ds.teklif-listesinde': 'Teklif listesinde',
  'ds.karsilastirmadan-cikar': 'Karşılaştırmadan çıkar',
}
const HREF = '/tr/urun/lineo-quiet-150'

/** jsdom gezinmeyi uygulamaz; tıklamanın engellenip engellenmediği burada okunur, sonra engellenir. */
function tikla(oge: Element, ek: MouseEventInit = {}) {
  let engellendi = false
  const yakala = (e: Event) => {
    engellendi = e.defaultPrevented
    e.preventDefault()
  }
  window.addEventListener('click', yakala)
  fireEvent.click(oge, ek)
  window.removeEventListener('click', yakala)
  return engellendi
}

describe('ProductCard href', () => {
  it('ad gerçek bağlantıdır; kart role="link"/tabindex taşımaz, düğmeler bağlantının içinde değildir', async () => {
    const { container } = render(<ProductCard urun={URUN} href={HREF} onEkle={vi.fn()} onKarsilastir={vi.fn()} metin={METIN} />)
    const bag = screen.getByRole('link', { name: URUN.ad })
    expect(bag.tagName).toBe('A')
    expect(bag.getAttribute('href')).toBe(HREF)
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(container.firstElementChild?.getAttribute('role')).toBeNull()
    expect(container.firstElementChild?.getAttribute('tabindex')).toBeNull()
    const dugmeler = screen.getAllByRole('button')
    expect(dugmeler.length).toBeGreaterThan(0)
    for (const d of dugmeler) expect(d.closest('a')).toBeNull()
    for (const a of container.querySelectorAll('a')) expect(a.querySelector('a,button')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('fotoğraf da aynı adrese bağlanır ama klavye sırasına ve erişilebilirlik ağacına girmez', () => {
    const { container } = render(<ProductCard urun={URUN} href={HREF} metin={METIN} />)
    const foto = container.querySelector('a[aria-hidden="true"]')
    expect(foto?.getAttribute('href')).toBe(HREF)
    expect(foto?.getAttribute('tabindex')).toBe('-1')
  })

  it('onAc yoksa tıklama tarayıcıya bırakılır', () => {
    render(<ProductCard urun={URUN} href={HREF} metin={METIN} />)
    expect(tikla(screen.getByRole('link', { name: URUN.ad }))).toBe(false)
  })

  it('onAc varsa düz tık onAc çağırır (bir kez); Ctrl tık ve orta tık tarayıcıya bırakılır', () => {
    const onAc = vi.fn()
    const { container } = render(<ProductCard urun={URUN} href={HREF} onAc={onAc} metin={METIN} />)
    const bag = screen.getByRole('link', { name: URUN.ad })
    expect(tikla(bag)).toBe(true)
    expect(onAc).toHaveBeenCalledTimes(1)
    expect(onAc).toHaveBeenCalledWith('LQ-150')
    expect(tikla(bag, { ctrlKey: true })).toBe(false)
    expect(tikla(bag, { button: 1 })).toBe(false)
    expect(onAc).toHaveBeenCalledTimes(1)
    expect(tikla(container.querySelector('a[aria-hidden="true"]')!)).toBe(true)
    expect(onAc).toHaveBeenCalledTimes(2)
  })

  it('teklif düğmesi ürünü açmaz', () => {
    const onAc = vi.fn()
    const onEkle = vi.fn()
    render(<ProductCard urun={URUN} href={HREF} onAc={onAc} onEkle={onEkle} metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: /Teklif listesine ekle/ }))
    expect(onEkle).toHaveBeenCalledWith('LQ-150', 'teklif')
    expect(onAc).not.toHaveBeenCalled()
  })

  it('eklenecek yer ve kıyas yoksa düğme çizilmez (ölü düğme yayına çıkmaz)', () => {
    render(<ProductCard urun={URUN} href={HREF} metin={METIN} />)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('güvensiz adres bağlantı olmaz; onAc da yoksa kart odaklanmaz', () => {
    const { container } = render(<ProductCard urun={URUN} href="javascript:alert(1)" metin={METIN} />)
    expect(container.querySelector('a')).toBeNull()
    expect(container.firstElementChild?.getAttribute('tabindex')).toBeNull()
  })

  it('href verilmezse kart eskisi gibi role="link" ve klavyeyle onAc', () => {
    const onAc = vi.fn()
    const { container } = render(<ProductCard urun={URUN} onAc={onAc} metin={METIN} />)
    const kart = container.firstElementChild as HTMLElement
    expect(kart.getAttribute('role')).toBe('link')
    expect(kart.getAttribute('tabindex')).toBe('0')
    expect(container.querySelector('a')).toBeNull()
    fireEvent.keyDown(kart, { key: 'Enter' })
    fireEvent.click(kart)
    expect(onAc).toHaveBeenCalledTimes(2)
  })
})
