import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AtlaBaglantisi, ICERIK_KIMLIGI } from './atla-baglantisi'

afterEach(cleanup)

/**
 * Kabul turu H · O-2: "İçeriğe geç" bağlantısı akışa girmez. taban.css `position: relative !important` kuralını yalnız satır içi stilinde
 * absolute/fixed/sticky olan öğeye uygulamaz; sınıf (`!absolute`) o kuralı yenemez (#3392). Bu yüzden konum satır içi yazılır; odakta
 * `!fixed` satır içi değeri ezip bağlantıyı sol üstte gösterir.
 */
describe('AtlaBaglantisi (O-2)', () => {
  it('içeriğe bağlanır, konumu satır içi absolute (taban.css atlar) ve odakta !fixed sınıfını taşır', () => {
    const { container } = render(<AtlaBaglantisi />)
    const a = container.querySelector('a') as HTMLAnchorElement
    expect(a.getAttribute('href')).toBe(`#${ICERIK_KIMLIGI}`)
    expect(a.style.position).toBe('absolute')
    expect(a.getAttribute('style')).toMatch(/position:\s*absolute/)
    const siniflar = a.className.split(/\s+/)
    expect(siniflar).toContain('sr-only')
    expect(siniflar).toContain('focus-visible:!fixed')
    expect(siniflar).not.toContain('relative')
  })
})
