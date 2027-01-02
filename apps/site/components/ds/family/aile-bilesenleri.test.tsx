import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { SoundCompare } from '../product/SoundCompare'
import { SeriesArticle } from './SeriesArticle'

/** Aile sayfası bileşenleri (TSR-203, AL-28..30, AL-37/38): davranış ve axe. jsdom yerleşim ölçmez. */
afterEach(cleanup)

const SAYILAR = [
  { v: '260–2.890 m³/h', e: 'Debi' },
  { v: '526 Pa', e: 'Basınç' },
  { v: '25,0 dB(A)', e: 'Ses' },
]

describe('SeriesArticle', () => {
  it('ad, özet, üç sayı ve incele bağlantısını çizer; çapa id verilir', () => {
    const git = vi.fn()
    const { container } = render(<SeriesArticle id="seri-lineo-quiet" no="03" ad="Lineo Quiet" ozet="Ses emici kaplamalı seri." sayilar={SAYILAR} incele={{ etiket: 'Seriyi incele →', href: '/tr/urunler/vortice-lineo-quiet', onClick: git }} mobil={false} />)
    expect(container.querySelector('article#seri-lineo-quiet')).not.toBeNull()
    expect(screen.getByText('Lineo Quiet')).toBeTruthy()
    expect(screen.getByText('Ses emici kaplamalı seri.')).toBeTruthy()
    expect(screen.getByText('526 Pa')).toBeTruthy()
    const a = screen.getByRole('link', { name: 'Seriyi incele →' })
    expect(a.getAttribute('href')).toBe('/tr/urunler/vortice-lineo-quiet')
  })

  it('ters yalnız masaüstünde satır sırasını çevirir; telefonda çevirmez', () => {
    const { container, rerender } = render(<SeriesArticle ad="Lineo" ters foto={<img alt="" src="/x.webp" />} mobil={false} />)
    expect((container.querySelector('article') as HTMLElement).style.flexDirection).toBe('row-reverse')
    rerender(<SeriesArticle ad="Lineo" ters foto={<img alt="" src="/x.webp" />} mobil />)
    expect((container.querySelector('article') as HTMLElement).style.flexDirection).toBe('row')
  })

  it('fotoğraf yoksa panel çizilmez; sayılar en çok üç; href yoksa bağlantı yok', () => {
    const { container } = render(<SeriesArticle ad="Lineo ES" sayilar={[...SAYILAR, { v: 'x', e: 'Dördüncü' }]} incele={{ etiket: 'İncele', href: '' }} mobil={false} />)
    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByText('Dördüncü')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('özet telefonda küçük yazı; fotoğraf 0,8 ölçekli, çizimde ölçek yok', () => {
    const { container, rerender } = render(<SeriesArticle ad="L" ozet="Özet." foto={<img alt="" src="/x.webp" />} mobil />)
    expect((container.querySelector('[data-al-ozet]') as HTMLElement).style.fontSize).toBe('var(--size-body-small)')
    expect((container.querySelector('[data-al-foto]') as HTMLElement).style.transform).toBe('scale(0.8)')
    rerender(<SeriesArticle ad="L" ozet="Özet." foto={<img alt="" src="/x.webp" />} fotoTur="cizim" mobil={false} />)
    expect((container.querySelector('[data-al-ozet]') as HTMLElement).style.fontSize).toBe('var(--size-editorial)')
    expect((container.querySelector('[data-al-foto]') as HTMLElement).style.transform).toBe('none')
  })

  it('URN-422 (10, 17): değer ile birim bölünmez boşlukla bağlı; telefonda üç sayı içerik genişliğine göre sütunlanır (eşit üçte bir birimi tek başına bırakıyordu)', () => {
    const { container, rerender } = render(<SeriesArticle ad="Lineo" sayilar={SAYILAR} mobil />)
    const degerler = Array.from(container.querySelectorAll('b')).map((b) => b.textContent)
    expect(degerler).toEqual(['260–2.890\u00a0m³/h', '526\u00a0Pa', '25,0\u00a0dB(A)'])
    const izgara = container.querySelector('b')!.parentElement!.parentElement as HTMLElement
    expect(izgara.style.gridTemplateColumns).toBe('repeat(3, auto)')
    rerender(<SeriesArticle ad="Lineo" sayilar={SAYILAR} mobil={false} />)
    expect((container.querySelector('b')!.parentElement!.parentElement as HTMLElement).style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))')
  })

  it('axe: ihlal yok', async () => {
    const { container } = render(<SeriesArticle ad="Lineo" no="01" ozet="Kısa." sayilar={SAYILAR} incele={{ etiket: 'İncele', href: '/a' }} mobil={false} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('SoundCompare', () => {
  const KART = (b: string) => ({ baslik: b, satirlar: [{ ad: 'Lineo', deger: '37,9 dB(A)', oran: 0.47 }, { ad: 'Lineo Quiet', deger: '25,0 dB(A)', oran: 0.31, enSessiz: true }] })

  it('OPS-965: kartın bütün satırları TEK ızgarada (satır display: contents), değer sütunu max-content; farklı uzunlukta iki değer aynı sütunu paylaşır', () => {
    const kart = { baslik: 'Ø100', satirlar: [{ ad: 'A', deger: '9,8 dB(A)', oran: 0.2 }, { ad: 'B', deger: '39,4 dB(A)', oran: 0.5 }] }
    const { container } = render(<SoundCompare kartlar={[kart]} />)
    const izgaralar = container.querySelectorAll('[data-al-sesfark-izgara]')
    expect(izgaralar.length).toBe(1)
    expect((izgaralar[0] as HTMLElement).style.gridTemplateColumns).toBe('var(--kolon-mini) minmax(0, 1fr) max-content')
    const satirlar = Array.from(izgaralar[0]!.querySelectorAll('[data-al-sesfark-satir]')) as HTMLElement[]
    expect(satirlar).toHaveLength(2)
    for (const s of satirlar) expect(s.style.display).toBe('contents')
    expect(satirlar.map((s) => s.querySelector('b')?.textContent)).toEqual(['9,8 dB(A)', '39,4 dB(A)'])
  })

  it('en çok iki kart; çubuk adı ve değeri erişilebilir etiketle gelir', () => {
    const { container } = render(<SoundCompare kartlar={[KART('Ø100 · 3 m, serbest alan'), KART('Ø125 · 3 m, serbest alan'), KART('Ø150 · 3 m, serbest alan')]} />)
    expect(screen.getByText('Ø100 · 3 m, serbest alan')).toBeTruthy()
    expect(screen.getByText('Ø125 · 3 m, serbest alan')).toBeTruthy()
    expect(screen.queryByText('Ø150 · 3 m, serbest alan')).toBeNull()
    expect(container.querySelectorAll('svg[role="img"]').length).toBe(4)
    expect(screen.getAllByLabelText('Lineo Quiet: 25,0 dB(A)').length).toBe(2)
  })

  it('en sessiz çubuk lacivert, öteki nötr; oran 0-1 dışı kırpılır', () => {
    const { container } = render(<SoundCompare kartlar={[{ baslik: 'Ø100', satirlar: [{ ad: 'A', deger: '1', oran: 2 }, { ad: 'B', deger: '2', oran: -1, enSessiz: true }] }]} />)
    const dolgu = [...container.querySelectorAll('svg')].map((s) => s.querySelectorAll('rect')[1] as Element)
    expect(dolgu[0]?.getAttribute('width')).toBe('100')
    expect(dolgu[1]?.getAttribute('width')).toBe('0')
    expect(dolgu[1]?.getAttribute('fill')).toContain('--primary-navy')
    expect(dolgu[0]?.getAttribute('fill')).toContain('--text-body')
  })

  it('kart yoksa ya da satırsızsa hiçbir şey çizmez', () => {
    const { container } = render(<SoundCompare kartlar={[{ baslik: 'Ø100', satirlar: [] }]} />)
    expect(container.firstChild).toBeNull()
  })

  it('axe: ihlal yok', async () => {
    const { container } = render(<SoundCompare kartlar={[KART('Ø100')]} />)
    expect((await axe(container)).violations).toEqual([])
  })
})
