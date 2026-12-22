import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { MarkaSirada } from './marka-sirada'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }))
vi.mock('@/components/ds/shell/SectionRail', async (asil) => ({ ...(await asil<object>()), bolumeKaydir: vi.fn() }))

afterEach(cleanup)

const P = { baslik: 'Sırada ne var?', basaDon: 'Başa dön', markalarAd: 'Markalar', markalarHref: '/tr/markalar', listeAd: 'Teklif listesine git ({n} ürün)', listeAlt: 'alt' }

describe('MarkaSirada (MRK-55/56)', () => {
  it('masaüstünde hiçbir şey çizmez (boş sarmalayıcı sayfa aralığını bozmaz)', () => {
    const { container } = render(<OlcuBaglam.Provider value={false}><MarkaSirada {...P} /></OlcuBaglam.Provider>)
    expect(container.innerHTML).toBe('')
  })

  it('telefonda bant, sayfa kabının bölüm aralığına prototipin --sayfa-ara farkını ekler (18 → 24)', () => {
    const { container } = render(<OlcuBaglam.Provider value><MarkaSirada {...P} /></OlcuBaglam.Provider>)
    const bant = container.querySelector('[data-vh-sonraki]') as HTMLElement
    expect(bant).not.toBeNull()
    expect((bant.parentElement as HTMLElement).style.marginTop).toBe('calc(var(--sayfa-ara) - var(--space-block))')
  })
})
