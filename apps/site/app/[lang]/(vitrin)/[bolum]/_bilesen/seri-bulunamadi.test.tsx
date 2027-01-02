import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { SeriBulunamadi } from './seri-govdesi'

afterEach(cleanup)

describe('SeriBulunamadi: SR-103 prototip yerleşimi (TSR-183)', () => {
  it('h1 + VerdictBox (bilgi, "Bulunamadı" etiketi, açıklama) + "Ürünler" düğmesi, bu sırada', () => {
    const { container } = render(<SeriBulunamadi dil="tr" />)
    const kok = container.querySelector('[data-sayfa-yok]') as HTMLElement
    expect(kok).toBeTruthy()
    const sira = Array.from(kok.children).map((c) => c.tagName + ':' + (c.textContent ?? '').slice(0, 80))
    expect(sira[0]).toContain('Seri bulunamadı')
    expect(sira[1]).toContain('Bulunamadı')
    expect(sira[1]).toContain('Bu adresteki')
    expect(sira[2]).toContain('Ürünler')
    expect(within(kok).getByRole('link', { name: 'Ürünler' }).getAttribute('href')).toBe('/tr/urunler')
    expect(kok.style.alignItems).toBe('flex-start')
  })

  it('İngilizce: etiket ve açıklama sözlükten, sessiz boş sayfa yok', () => {
    render(<SeriBulunamadi dil="en" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Series not found' })).toBeTruthy()
    expect(within(document.body).getByRole('link', { name: 'Products' }).getAttribute('href')).toBe('/en/products')
  })

  it('erişilebilirlik ihlali yok', async () => {
    const { container } = render(<SeriBulunamadi dil="tr" />)
    expect((await axe(container)).violations).toEqual([])
  })
})
