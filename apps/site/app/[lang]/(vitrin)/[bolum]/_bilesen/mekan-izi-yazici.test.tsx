import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mekanIziOku } from '@/lib/katalog/sayfa/mekan-izi'
import { MekanIziYazici } from './mekan-izi-yazici'

beforeEach(() => window.sessionStorage.clear())
afterEach(cleanup)

/** UA-65, UA-146: mekân izi sayfa açılışında yazılır (tıklamada değil). */
describe('MekanIziYazici (UA-65)', () => {
  it('açılışta izi yazar ve hiçbir şey çizmez', () => {
    const { container } = render(<MekanIziYazici kod="banyo-tuvalet" ad="Banyo ve tuvalet" dil="tr" />)
    expect(container.innerHTML).toBe('')
    expect(mekanIziOku('tr')).toEqual({ id: 'banyo-tuvalet', ad: 'Banyo ve tuvalet' })
  })

  it('iz yazıldığı dilde okunur, başka dilde okunmaz', () => {
    render(<MekanIziYazici kod="konut" ad="Residential" dil="en" />)
    expect(mekanIziOku('en')).toEqual({ id: 'konut', ad: 'Residential' })
    expect(mekanIziOku('tr')).toBeNull()
  })

  it('başka mekâna geçilince izi günceller', () => {
    const { rerender } = render(<MekanIziYazici kod="konut" ad="Konut" dil="tr" />)
    rerender(<MekanIziYazici kod="ofis" ad="Ofis" dil="tr" />)
    expect(mekanIziOku('tr')).toEqual({ id: 'ofis', ad: 'Ofis' })
  })

  it('depo kapalıysa sayfa bozulmaz', () => {
    const asil = Object.getOwnPropertyDescriptor(window, 'sessionStorage')
    Object.defineProperty(window, 'sessionStorage', { configurable: true, get: () => { throw new Error('kapalı') } })
    try {
      expect(() => render(<MekanIziYazici kod="konut" ad="Konut" dil="tr" />)).not.toThrow()
    } finally {
      if (asil !== undefined) Object.defineProperty(window, 'sessionStorage', asil)
    }
  })
})
