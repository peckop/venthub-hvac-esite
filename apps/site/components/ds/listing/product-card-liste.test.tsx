import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KiyasBaglam, ListeBaglam, type ListeDeger } from '../shell/KiyasBaglam'
import { ModelRow } from './ModelRow'
import { ProductCard, type ProductCardUrun } from './ProductCard'

/** STS-40: sayfa `onEkle` vermediğinde kart kabuğun listesine iki dilli ad ve adresle ekler. */
afterEach(cleanup)

const URUN: ProductCardUrun = { sku: 'LQ-150', ad: 'Lineo Quiet 150', gorseller: ['/a.webp'] }
const METIN = { 't.teklif-listesine-ekle': 'Teklif listesine ekle', 't.karsilastir-2': 'Karşılaştır' }
const EKLE = { name: /Teklif listesine ekle/ }
const liste = (ekle?: ListeDeger['ekle']): ListeDeger => ({ adet: () => 0, onAdet: () => {}, ekle })

describe('ModelRow, ProductCover ve SoundTable · kıyasa ad ve fotoğraf (STS-42)', () => {
  it('ModelRow: kıyasa ham kod değil ad ve ilk fotoğrafla gider', () => {
    const cevir = vi.fn()
    render(<KiyasBaglam.Provider value={{ skular: [], cevir }}><ModelRow urun={{ sku: 'LQ-150', ad: 'Lineo Quiet 150', gorseller: ['/a.webp'] }} metin={METIN} /></KiyasBaglam.Provider>)
    fireEvent.click(screen.getByRole('checkbox', { name: /Karşılaştır/ }))
    expect(cevir).toHaveBeenCalledWith('LQ-150', { adlar: { tr: 'Lineo Quiet 150', en: 'Lineo Quiet 150' }, foto: '/a.webp' })
  })
})

describe('ProductCard · kabuk listesine ekleme', () => {
  it('onEkle yoksa listeye iki dilli ad, adres ve fotoğrafla ekler', () => {
    const ekle = vi.fn()
    const urun = { ...URUN, adlar: { tr: 'Sessiz fan', en: 'Quiet fan' }, adresler: { tr: '/tr/urun/a', en: '/en/product/a' } }
    render(<ListeBaglam.Provider value={liste(ekle)}><ProductCard urun={urun} metin={METIN} /></ListeBaglam.Provider>)
    fireEvent.click(screen.getByRole('button', EKLE))
    expect(ekle).toHaveBeenCalledWith({ sku: 'LQ-150', adlar: urun.adlar, adresler: urun.adresler, foto: '/a.webp' })
  })

  it('adlar ve adresler yoksa ad iki dile, href yalnız kartın diline yazılır', () => {
    const ekle = vi.fn()
    render(<ListeBaglam.Provider value={liste(ekle)}><ProductCard urun={URUN} metin={METIN} href="/en/product/a" yerel="en-GB" /></ListeBaglam.Provider>)
    fireEvent.click(screen.getByRole('button', EKLE))
    expect(ekle).toHaveBeenCalledWith({ sku: 'LQ-150', adlar: { tr: URUN.ad, en: URUN.ad }, adresler: { tr: null, en: '/en/product/a' }, foto: '/a.webp' })
  })

  it('sayfa onEkle verdiyse kabuk listesine ayrıca eklenmez', () => {
    const ekle = vi.fn()
    const onEkle = vi.fn()
    render(<ListeBaglam.Provider value={liste(ekle)}><ProductCard urun={URUN} metin={METIN} onEkle={onEkle} /></ListeBaglam.Provider>)
    fireEvent.click(screen.getByRole('button', EKLE))
    expect(onEkle).toHaveBeenCalledWith('LQ-150', 'teklif')
    expect(ekle).not.toHaveBeenCalled()
  })

  it('ne onEkle ne liste eklemesi varsa düğme çizilmez', () => {
    render(<ListeBaglam.Provider value={liste()}><ProductCard urun={URUN} metin={METIN} /></ListeBaglam.Provider>)
    expect(screen.queryByRole('button', EKLE)).toBeNull()
  })

  it('kıyasa ad ve fotoğraf bilgisiyle gider', () => {
    const cevir = vi.fn()
    render(<KiyasBaglam.Provider value={{ skular: [], cevir }}><ProductCard urun={URUN} metin={METIN} /></KiyasBaglam.Provider>)
    fireEvent.click(screen.getByRole('checkbox', { name: /Karşılaştır/ }))
    expect(cevir).toHaveBeenCalledWith('LQ-150', { adlar: { tr: URUN.ad, en: URUN.ad }, foto: '/a.webp' })
  })
})
