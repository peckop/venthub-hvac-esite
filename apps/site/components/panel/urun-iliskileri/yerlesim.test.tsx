import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { IliskiYerlesimi } from './yerlesim'

/**
 * URN-413 ÜI-12: masaüstünde tür kartları tablonun üstünde, telefonda (700 px ve altı) listenin ALTINDA. Sıra CSS `order` ile verilir (JS yok, ilk çizimde
 * kayma yok): DOM sırası her zaman kartlar, liste; telefon kuralı bir medya sorgusudur. jsdom medya sorgusu çalıştırmaz, bu yüzden kural metni ölçülür.
 */
afterEach(cleanup)

function ac() {
  render(<IliskiYerlesimi kartlar={<section data-iliski-turler="" data-bolum="kartlar" />} liste={<section data-bolum="liste" />} />)
}

const kuralMetni = (): string => document.querySelector('style')?.textContent ?? ''

describe('IliskiYerlesimi (ÜI-12)', () => {
  it('DOM sırası masaüstü sırasıdır: kartlar, liste (ilk çizimde kayma yok)', () => {
    ac()
    const sira = Array.from(document.querySelector('[data-iliski-yerlesim]')?.children ?? []).filter((c) => c.tagName !== 'STYLE').map((c) => c.getAttribute('data-bolum'))
    expect(sira).toEqual(['kartlar', 'liste'])
  })

  it('telefon kuralı: 700 px ve altında tür kartlarına order 9 (listenin altına); kural yalnız yerleşimin doğrudan çocuğuna işler', () => {
    ac()
    const css = kuralMetni()
    expect(css).toContain('@media (max-width:700px)')
    expect(css).toContain('[data-iliski-yerlesim]>[data-iliski-turler]{order:9}')
  })

  it('JS ile ölçüm yok: yerleşim işaretinde "telefon" ya da "masaustu" değeri taşınmaz', () => {
    ac()
    expect(document.querySelector('[data-iliski-yerlesim]')?.getAttribute('data-iliski-yerlesim')).toBe('')
  })

  it('masaüstü kuralı order yazmaz: medya sorgusu dışında order kuralı yok', () => {
    ac()
    const dis = kuralMetni().replace(/@media[^{]*\{[^{}]*\{[^}]*\}\}/g, '')
    expect(dis).not.toContain('order')
  })
})
