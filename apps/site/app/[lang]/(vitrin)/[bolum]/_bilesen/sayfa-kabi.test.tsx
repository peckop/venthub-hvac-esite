import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { SayfaKabi } from './liste-bolumleri'

afterEach(cleanup)

/**
 * Kabul turu D · R8 (ürün türü, 375): prototipte sekme şeridi başlığın hemen altında başlar (üst dolgu 0) ve şerit ile kapak arası
 * 10 px'tir; yeni sitede 10 px üst dolgu ve 18 px aralık +9 / +8 px fazlalık veriyordu. Masaüstü değişmez.
 */
describe('SayfaKabi telefonBitisik', () => {
  it('varsayılan: üst dolgu `--kapak-ust` satır içi, iç aralık blok (diğer sayfalar değişmez)', () => {
    const { container } = render(
      <SayfaKabi tur="kategori">
        <p>içerik</p>
      </SayfaKabi>,
    )
    const main = container.querySelector('main') as HTMLElement
    expect(main.style.paddingTop).toBe('var(--kapak-ust)')
    expect(main.className.split(' ')).not.toContain('pt-0')
    expect((main.firstElementChild as HTMLElement).className.split(' ')).toContain('gap-block')
  })

  it('telefonBitisik: telefonda dolgu 0 ve aralık 10 px; masaüstünde dolgu 20 px ve blok aralığı', () => {
    const { container } = render(
      <SayfaKabi tur="kategori" telefonBitisik>
        <p>içerik</p>
      </SayfaKabi>,
    )
    const main = container.querySelector('main') as HTMLElement
    expect(main.style.paddingTop).toBe('')
    const kap = main.className.split(' ')
    expect(kap).toContain('pt-0')
    expect(kap).toContain('md:pt-bosluk-20')
    const ic = (main.firstElementChild as HTMLElement).className.split(' ')
    expect(ic).toContain('gap-bosluk-10')
    expect(ic).toContain('md:gap-block')
    expect(ic).not.toContain('gap-block')
  })
})
