import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { IliskiYerlesimi } from './yerlesim'

/** URN-383 UI-2: masaüstünde kartlar üstte, telefonda tablonun altında. `matchMedia` yoksa masaüstü sırası kalır. */
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const sira = (): string[] => Array.from(document.querySelector('[data-iliski-yerlesim]')?.children ?? []).map((c) => c.getAttribute('data-bolum') ?? '')

function ac() {
  render(<IliskiYerlesimi kartlar={<section data-bolum="kartlar" />} liste={<section data-bolum="liste" />} />)
}

describe('IliskiYerlesimi', () => {
  it('matchMedia yoksa (eski ortam) masaüstü sırası: kartlar, liste', () => {
    ac()
    expect(document.querySelector('[data-iliski-yerlesim]')?.getAttribute('data-iliski-yerlesim')).toBe('masaustu')
    expect(sira()).toEqual(['kartlar', 'liste'])
  })

  it('telefonda liste önce, kartlar tablonun altında', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(max-width: 700px)', addEventListener: () => undefined, removeEventListener: () => undefined }))
    ac()
    expect(document.querySelector('[data-iliski-yerlesim]')?.getAttribute('data-iliski-yerlesim')).toBe('telefon')
    expect(sira()).toEqual(['liste', 'kartlar'])
  })

  it('masaüstü genişliğinde kartlar üstte', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }))
    ac()
    expect(sira()).toEqual(['kartlar', 'liste'])
  })
})
