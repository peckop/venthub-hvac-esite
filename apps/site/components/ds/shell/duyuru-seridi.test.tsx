// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { DuyuruSeridi } from './DuyuruSeridi'

const uzun = 'Teklif isteyin, aynı gün içinde dönüş alın ve ürün seçiminde uzmanımızdan destek isteyin'

function seritKur(mobil: boolean) {
  render(<DuyuruSeridi metin={uzun} mobil={mobil} bolgeAdi="Duyuru" kapatAdi="Kapat" onKapat={vi.fn()} />)
  return screen.getByText(uzun)
}

afterEach(cleanup)

describe('DuyuruSeridi: telefonda da prototip gibi tek satır ve üç nokta', () => {
  it('375 (mobil) metin tek satır, taşan kısım üç noktayla kesilir, iki satıra sarmaz', () => {
    const metin = seritKur(true)
    expect(metin.style.textOverflow).toBe('ellipsis')
    expect(metin.style.overflow).toBe('hidden')
    expect(metin.parentElement?.style.whiteSpace).toBe('nowrap')
    expect(metin.parentElement?.style.flexWrap).toBe('')
    expect(metin.style.display).toBe('')
  })

  it('masaüstü ile aynı kesme kuralı', () => {
    const metin = seritKur(false)
    expect(metin.style.textOverflow).toBe('ellipsis')
    expect(metin.parentElement?.style.whiteSpace).toBe('nowrap')
  })
})
