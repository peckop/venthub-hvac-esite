import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AtlaBaglantisi, ICERIK_KIMLIGI } from './atla-baglantisi'

afterEach(cleanup)

/**
 * Kabul turu H · O-2: "İçeriğe geç" bağlantısı akışa girmez. taban.css'teki `a { position: relative }` kuralı `sr-only`in absolute'unu
 * eziyordu; bağlantı -1 px kenar boşluğuyla akışa girip içeriği 1 px yukarı çekiyordu (main y 155,8 ↔ prototip 156,8). `!absolute` bunu sabitler,
 * odakta `!fixed` ile sol üstte belirir.
 */
describe('AtlaBaglantisi (O-2)', () => {
  it('içeriğe bağlanır, odaksızken !absolute (akış dışı) ve odakta !fixed sınıflarını taşır', () => {
    const { container } = render(<AtlaBaglantisi />)
    const a = container.querySelector('a') as HTMLAnchorElement
    expect(a.getAttribute('href')).toBe(`#${ICERIK_KIMLIGI}`)
    const siniflar = a.className.split(/\s+/)
    expect(siniflar).toContain('sr-only')
    expect(siniflar).toContain('!absolute')
    expect(siniflar).toContain('focus-visible:!fixed')
    expect(siniflar).not.toContain('relative')
  })
})
