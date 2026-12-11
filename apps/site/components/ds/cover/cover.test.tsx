import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { PageTitle } from './PageTitle'

/** Kapak grubu duman testi (TSR-105): PageTitle çizilir, axe 0 ihlal. */
afterEach(cleanup)

describe('PageTitle', () => {
  it('h1, açıklama paragrafı ve eylem alanı çizilir', async () => {
    const { container } = render(
      <PageTitle baslik="Teklif formu" alt="Tek paragraf açıklama">
        <button type="button">Eylem</button>
      </PageTitle>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Teklif formu' })).toBeTruthy()
    expect(screen.getByText('Tek paragraf açıklama').tagName).toBe('P')
    expect(screen.getByRole('button', { name: 'Eylem' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('açıklama ve eylem yoksa yalnız başlık çizilir; kart kipinde de h1 kalır', () => {
    const { container } = render(<PageTitle baslik="Hesap" kart mobil />)
    expect(container.querySelector('p')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Hesap' })).toBeTruthy()
  })
})
