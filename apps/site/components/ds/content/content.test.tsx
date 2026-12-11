import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { SectionHeading } from './SectionHeading'

/** İçerik grubu duman testi (TSR-105): SectionHeading kipleri çizilir, axe 0 ihlal. */
afterEach(cleanup)

describe('SectionHeading', () => {
  it('varsayılan h2, seviye 3 h3; başlık yoksa null', async () => {
    const { container, rerender } = render(<SectionHeading baslik="Ürünler" alt="Açıklama" etiket="Etiket" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Ürünler' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
    rerender(<SectionHeading baslik="Alt başlık" seviye={3} ek="3 m" />)
    expect(screen.getByRole('heading', { level: 3, name: 'Alt başlık' })).toBeTruthy()
    rerender(<SectionHeading baslik="" />)
    expect(container.firstChild).toBeNull()
  })

  it('tumu bağlantısı ve vurgu kipi çizilir', async () => {
    const tikla = vi.fn()
    const { container, rerender } = render(<SectionHeading baslik="Seriler" tumu={{ metin: 'Tümü →', onClick: tikla }} />)
    fireEvent.click(screen.getByRole('link', { name: 'Tümü →' }))
    expect(tikla).toHaveBeenCalledTimes(1)
    rerender(<SectionHeading baslik="Seri adı" vurgu etiket="01" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Seri adı' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('katli: başlık düğmesi açık durumu bildirir ve değişimi çağırana iletir', async () => {
    const degis = vi.fn()
    const { container } = render(<SectionHeading baslik="Bölüm" katli={{ acik: false, onDegisim: degis }} />)
    const dugme = screen.getByRole('button', { name: /Bölüm/ })
    expect(dugme.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(dugme)
    expect(degis).toHaveBeenCalledWith(true)
    expect((await axe(container)).violations).toEqual([])
  })
})
