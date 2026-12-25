import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FaturaIndir } from './fatura-indir'
import type { HesapMetni } from './metin'

const METIN: HesapMetni = { 'hf.fatura-indir': 'Faturayı indir', 'odeme.henuz-acik-degil': 'Henüz açık değil' }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Faturayı indir (STS-82): çizilir, basınca "Henüz açık değil", ağ çağrısı yok', () => {
  it('düğme çizilir; basmadan önce ileti yok', () => {
    render(<FaturaIndir metin={METIN} />)
    expect(screen.getByRole('button', { name: 'Faturayı indir' })).toBeTruthy()
    expect(screen.queryByText('Henüz açık değil')).toBeNull()
  })

  it('basınca sözlükten "Henüz açık değil" der; fetch çağrılmaz', () => {
    const ag = vi.fn()
    vi.stubGlobal('fetch', ag)
    render(<FaturaIndir metin={METIN} />)
    fireEvent.click(screen.getByRole('button', { name: 'Faturayı indir' }))
    expect(document.querySelector('[data-fatura-indir-iletisi]')?.textContent).toBe('Henüz açık değil')
    expect(ag).not.toHaveBeenCalled()
  })
})
