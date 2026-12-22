import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MarkaSayfasi } from '@/lib/katalog/sayfa/marka'
import { MarkaSayfasiGovdesi } from './marka-bolumleri'
import { MarkaTanitimi } from './marka-tanitim'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }))

afterEach(cleanup)

const SAYFA: MarkaSayfasi = {
  ad: 'Vortice',
  kunye: [],
  seriler: [],
  gruplar: [],
  grupsuz: [],
  dallar: [],
  urunVar: false,
}

/**
 * Kabul turu D3 · MRK-22/36: marka sayfasının bölümleri (kapak, "Kimdir?", Seriler, telefon bandı) prototipteki gibi `--sayfa-ara` ile ayrılır;
 * sayfa kabının `--space-block` aralığı (masaüstü 30, telefon 18) yerine tek sütun kökü aralığı kurar.
 */
describe('MarkaSayfasiGovdesi bölüm aralığı (MRK-22/36)', () => {
  it('kök tek sütundur ve bölümleri --sayfa-ara ile ayırır (--space-block değil)', () => {
    const { container } = render(<MarkaSayfasiGovdesi dil="tr" sayfa={SAYFA} />)
    const kok = container.querySelector('[data-marka-sayfa]') as HTMLElement
    expect(kok).not.toBeNull()
    expect(kok.style.display).toBe('flex')
    expect(kok.style.flexDirection).toBe('column')
    expect(kok.style.gap).toBe('var(--sayfa-ara)')
  })

  it('masaüstünde "Sırada ne var?" bandı DOM üretmez (boş çocuk ek aralık doğurmaz)', () => {
    const { container } = render(<MarkaSayfasiGovdesi dil="tr" sayfa={SAYFA} />)
    expect(container.querySelector('[data-marka-sirada]')).toBeNull()
  })
})

/** Kabul turu E · MRK-40…48: grup başlığı (h3) telefonda da prototipteki 18 px'tir (grup ve tür sayfalarında 16; yalnız marka sayfası). */
describe('MarkaSayfasiGovdesi grup başlığı boyu (MRK-40…48)', () => {
  it('seri grubu başlığı sabit 18px ile çizilir: --size-h3 (telefonda 16) ve --size-h2-mobil (kökte 20) jetonlarına bağlı değildir, iki kipte de 18', () => {
    const seri = { slug: 'ca-rm', ad: 'CA-RM', href: '/tr/urunler/ca-rm' }
    const sayfa: MarkaSayfasi = { ...SAYFA, seriler: [seri], gruplar: [{ id: 'mrk-g-konut', ad: 'Konut Havalandırma Ürünleri', seriler: [seri] }], urunVar: true }
    const { container } = render(<MarkaSayfasiGovdesi dil="tr" sayfa={sayfa} />)
    const baslik = container.querySelector('#mrk-g-konut h3') as HTMLElement
    expect(baslik).not.toBeNull()
    expect(baslik.style.fontSize).toBe('18px')
    expect(baslik.style.fontSize).not.toContain('var(')
  })
})

const P = {
  baslik: 'Vortice hakkında',
  ust: 'Kimdir?',
  kaynakBaslik: 'Kaynaklar',
  ad: 'Vortice',
  paragraf: [{ m: 'Kuruluş öyküsü', k: ['https://www.ornek.com/a'] }],
  kilometre: [],
}

describe('MarkaTanitimi Kaynaklar (MRK-31)', () => {
  it('"Kaynaklar · N" prototipteki gibi KAPALI gelir ve düğmeyle açılıp kapanır', () => {
    const { getByRole } = render(<MarkaTanitimi {...P} />)
    const dugme = getByRole('button', { name: /Kaynaklar/ })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(dugme)
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
  })
})
