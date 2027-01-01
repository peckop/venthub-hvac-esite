import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DuyuruSeridi } from './DuyuruSeridi'

afterEach(cleanup)

/** Duyuru şeridi (TSR-341): telefonda da tek satır. jsdom yerleşim ölçmez; satır yüksekliği ve kesme tarayıcıda ölçülür, burada onları sağlayan stiller sınanır. */
const METIN = 'Projenizin listesini gönderin, teklifinizi hazırlayalım'
function ciz(mobil: boolean) {
  const onKapat = vi.fn()
  render(<DuyuruSeridi metin={METIN} bag={{ ad: 'Nasıl çalışır', href: '/tr/destek' }} mobil={mobil} bolgeAdi="Duyuru" kapatAdi="Duyuruyu kapat" onKapat={onKapat} />)
  const serit = screen.getByRole('region', { name: 'Duyuru' })
  return { onKapat, metin: screen.getByText(METIN), bag: within(serit).getByRole('link'), kapat: within(serit).getByRole('button', { name: 'Duyuruyu kapat' }) }
}
/** Görünen boydan büyük, görünmez basma alanı. */
const basma = (e: HTMLElement): HTMLElement | null => e.querySelector('span[aria-hidden="true"]')

describe('DuyuruSeridi', () => {
  it.each([[true], [false]])('tek satır (telefon: %s): metin sarmaz, "…" ile kesilir; bağlantı kısalmaz ve metinle aynı satırdadır', (mobil) => {
    const { metin, bag } = ciz(mobil), kap = metin.parentElement as HTMLElement
    expect(kap.style.whiteSpace).toBe('nowrap')
    expect(kap.style.flexWrap).toBe('')
    expect(kap.style.minWidth).toMatch(/^0(px)?$/)
    expect(metin.style.minWidth).toMatch(/^0(px)?$/)
    expect(metin.style.overflow).toBe('hidden')
    expect(metin.style.textOverflow).toBe('ellipsis')
    expect(metin.getAttribute('style')).not.toMatch(/line-clamp|box-orient/i)
    expect(bag.parentElement).toBe(kap)
    expect(bag.style.flex).toMatch(/^(none|0 0 auto)$/)
    expect(bag.textContent).toBe('Nasıl çalışır →')
    expect(bag.getAttribute('href')).toBe('/tr/destek')
  })

  it('bağlantı ve kapatma düğmesinin basma alanı 44 px; üst kap onu kesmez; düğmenin adı korunur ve çalışır', () => {
    const { bag, kapat, onKapat } = ciz(true)
    for (const e of [bag, kapat]) expect(basma(e)?.style.height).toContain('var(--hedef-dokunma, 44px)')
    expect(bag.parentElement?.style.overflow).toBe('')
    expect(kapat.style.width).toBe('var(--hedef-min)')
    fireEvent.click(kapat)
    expect(onKapat).toHaveBeenCalledTimes(1)
  })
})
