import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import VitrinBulunamadi from './not-found'

const parametreler = vi.hoisted(() => ({ lang: 'tr' as string | undefined, yol: '/tr/urunler/yok' }))
vi.mock('next/navigation', () => ({ useParams: () => ({ lang: parametreler.lang }), usePathname: () => parametreler.yol }))

/* Kabul ölçümü EK-1d: bilinmeyen grup/tür adresi başlıksız, çıkışsız İngilizce varsayılan 404 veriyordu. */
describe('vitrin 404 sayfası', () => {
  afterEach(cleanup)

  beforeEach(() => {
    parametreler.lang = 'tr'
    parametreler.yol = '/tr/urunler/yok'
  })

  it('Türkçe: başlık, mesaj ve iki çıkış bağlantısı; adsız bağlantı ve ham anahtar yok', () => {
    const { container } = render(<VitrinBulunamadi />)
    expect(screen.getByRole('heading', { level: 1, name: 'Sayfa bulunamadı' })).toBeTruthy()
    expect(screen.getByText('Aradığınız sayfa yayında değil ya da kaldırılmış.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ana sayfaya dön' }).getAttribute('href')).toBe('/tr')
    expect(screen.getByRole('link', { name: 'Ürünlere dön' }).getAttribute('href')).toBe('/tr/urunler')
    expect(container.textContent).not.toContain('⟦')
    expect(container.querySelector('[lang="tr"]')).not.toBeNull()
    // Sayfa kabı (yan boşluk, içerik genişliği sınırı) ve düğmeler başlığın ALTINDA (prototip Sayfa.dc.html `sy.yok`).
    expect(container.querySelector('main#icerik[data-tur="bulunamadi"]')).not.toBeNull()
    const baslik = screen.getByRole('heading', { level: 1 })
    const cikis = screen.getByRole('link', { name: 'Ana sayfaya dön' })
    expect(baslik.compareDocumentPosition(cikis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    for (const dugme of container.querySelectorAll('a,button')) expect((dugme.textContent ?? '').trim() !== '' || dugme.getAttribute('aria-label')).toBeTruthy()
  })

  it('İngilizce: EN başlık ve /en/products çıkışı, Türkçe kalıntı yok', () => {
    parametreler.lang = 'en'
    const { container } = render(<VitrinBulunamadi />)
    expect(screen.getByRole('link', { name: /products/i }).getAttribute('href')).toBe('/en/products')
    expect(screen.getAllByRole('link', { name: /\bhome\b/i }).map((a) => a.getAttribute('href'))).toEqual(['/en', '/en'])
    expect(container.textContent).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/)
    expect(container.querySelector('[lang="en"]')).not.toBeNull()
  })
  // URN-303 (prototip Urun.dc.html sayfaYokM): adres model biçimindeyse modele özel gövde; durum kodu 404 kalır (notFound() sayfa katmanında).
  it('model biçimli adres (-p-<sku>): "Model bulunamadı" başlığı, Bulunamadı rozeti, tek "Ürünler" düğmesi', () => {
    parametreler.yol = '/tr/urunler/lineo-quiet-p-vrt-99999'
    const { container } = render(<VitrinBulunamadi />)
    expect(screen.getByRole('heading', { level: 1, name: 'Model bulunamadı' })).toBeTruthy()
    expect(container.textContent).toContain('Bulunamadı')
    expect(container.textContent).toContain('Bu adresteki model bulunamadı')
    expect(screen.getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/urunler')
    expect(screen.queryByRole('link', { name: 'Ürünlere dön' })).toBeNull()
    expect(container.querySelectorAll('[data-sayfa-yok] a')).toHaveLength(1)
    expect(container.textContent).not.toContain('⟦')
  })

  it('model biçimli adres İngilizce: EN başlık ve /en/products çıkışı', () => {
    parametreler.lang = 'en'
    parametreler.yol = '/en/products/lineo-quiet-p-vrt-99999'
    const { container } = render(<VitrinBulunamadi />)
    expect(screen.getByRole('heading', { level: 1, name: 'Model not found' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Products' }).getAttribute('href')).toBe('/en/products')
    expect(container.textContent).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/)
  })

  it('model biçimli olmayan adres genel 404 gövdesini korur', () => {
    parametreler.yol = '/tr/urunler/yok-sayfa'
    render(<VitrinBulunamadi />)
    expect(screen.getByRole('heading', { level: 1, name: 'Sayfa bulunamadı' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ana sayfaya dön' })).toBeTruthy()
  })
})
