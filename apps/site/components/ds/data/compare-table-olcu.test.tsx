import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CompareTable } from './CompareTable'

afterEach(cleanup)

const KOLONLAR = [{ kisa: 'Ne için' }, { kisa: 'Nerede durur' }]
const SATIRLAR = [{ ad: 'Kanal tipi', degerler: ['Yatay kanal', 'Tavan arası'] }]

/**
 * Kabul turu D3 · GR-54…56: prototip `CompareTable` hücrelerini `<span>` ile kurar ve kutu modeli tarayıcı varsayılanı (content-box) kalır:
 * yazı hücresi `minHeight 48` İÇERİK + 2×10 dolgu = 68 px; tek satırlı hücrede satır 68. Yeni tabloda hücre border-box idi (48). Başlık düğmesinde
 * kenarlık prototipte düğmenin kendisinde (toplam 64). Önce kenarlık `th`deydi (düğme 62 ölçülüyordu); TSR-304'te prototipteki gibi düğmeye taşındı (düğme 64).
 */
describe('CompareTable ölçü (GR-54…56)', () => {
  it('yazı hücresi (yaziHucre): içerik kutusu, 48 + dolgu = 68 px', () => {
    const { container } = render(<CompareTable yaziHucre kolonlar={KOLONLAR} satirlar={SATIRLAR} />)
    const hucre = container.querySelector('tbody td') as HTMLElement
    expect(hucre.style.boxSizing).toBe('content-box')
    expect(hucre.style.height).toBe('var(--bosluk-48)')
    expect(hucre.style.padding).toBe('var(--bosluk-10) var(--bosluk-12)')
  })

  it('sayı hücresi (yaziHucre yok): border-box 48 px, dolgu yalnız yatay (öteki tablolar değişmez)', () => {
    const { container } = render(<CompareTable kolonlar={KOLONLAR} satirlar={SATIRLAR} />)
    const hucre = container.querySelector('tbody td') as HTMLElement
    expect(hucre.style.boxSizing).toBe('border-box')
    expect(hucre.style.height).toBe('var(--bosluk-48)')
  })

  it('başlık düğmesi (TSR-304): kenarlık, köşe ve zemin düğmenin kendisinde; border-box alt sınır 64 (kenarlık dahil), th çıplak', () => {
    const { container } = render(<CompareTable kolonlar={KOLONLAR} satirlar={SATIRLAR} />)
    const baslik = container.querySelector('thead th[scope="col"]:not(:first-child) ') as HTMLElement
    expect(baslik.style.borderBottom).toBe('')
    const dugme = baslik.querySelector('button') as HTMLElement
    expect(dugme.style.borderBottom).toContain('var(--cizgi-kalin)')
    expect(dugme.style.boxSizing).toBe('border-box')
    expect(dugme.style.minHeight).toBe('var(--bosluk-64)')
    expect(dugme.style.borderRadius).toBe('var(--radius-kucuk) var(--radius-kucuk) 0 0')
  })

  it('başlık düğmesi üzerine gelince kenarlık petrol ve zemin düğmede değişir (th değişmez)', () => {
    const { container } = render(<CompareTable kolonlar={KOLONLAR} satirlar={SATIRLAR} />)
    const baslik = container.querySelector('thead th[scope="col"]:not(:first-child) ') as HTMLElement
    const dugme = baslik.querySelector('button') as HTMLElement
    expect(dugme.style.borderBottom).toContain('--border-hairline')
    fireEvent.mouseEnter(dugme)
    expect(dugme.style.borderBottom).toContain('--primary-navy')
    expect(dugme.style.background).toContain('--surface-inset')
    expect(baslik.style.background).toBe('')
  })

  it('mobil (≤4 sütun) satır adı: yatay 6 px dolgu, ad sarmal kenarında (TSR-318, prototip x=16)', () => {
    const { container } = render(<CompareTable kartIci mobil kolonlar={KOLONLAR} satirlar={SATIRLAR} />)
    expect(container.innerHTML).toContain('padding: var(--bosluk-10) var(--bosluk-6) var(--bosluk-4)')
  })
})
