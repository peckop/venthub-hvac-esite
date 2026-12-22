import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CompareTable } from './CompareTable'

afterEach(cleanup)

const KOLONLAR = [{ kisa: 'Ne için' }, { kisa: 'Nerede durur' }]
const SATIRLAR = [{ ad: 'Kanal tipi', degerler: ['Yatay kanal', 'Tavan arası'] }]

/**
 * Kabul turu D3 · GR-54…56: prototip `CompareTable` hücrelerini `<span>` ile kurar ve kutu modeli tarayıcı varsayılanı (content-box) kalır:
 * yazı hücresi `minHeight 48` İÇERİK + 2×10 dolgu = 68 px; tek satırlı hücrede satır 68. Yeni tabloda hücre border-box idi (48). Başlık düğmesinde
 * kenarlık prototipte düğmenin kendisinde (toplam 64); burada kenarlık `th`de olduğundan düğme 2 px eksik çizilir (toplam 64, önceden 66).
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

  it('başlık düğmesi: kenarlık th\'de olduğundan alt sınır 64 − kenarlık (toplam 64, 66 değil)', () => {
    const { container } = render(<CompareTable kolonlar={KOLONLAR} satirlar={SATIRLAR} />)
    const baslik = container.querySelector('thead th[scope="col"]:not(:first-child) ') as HTMLElement
    expect(baslik.style.borderBottom).toContain('var(--cizgi-kalin)')
    const dugme = baslik.querySelector('button') as HTMLElement
    expect(dugme.style.minHeight).toBe('calc(var(--bosluk-64) - var(--cizgi-kalin))')
  })
})
