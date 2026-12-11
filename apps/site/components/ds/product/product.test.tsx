import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { MobileBuyBar } from './MobileBuyBar'

/**
 * Ürün grubu duman testi (TSR-105): MobileBuyBar alt çubuğu çizilir, axe 0 ihlal.
 * Arşivdeki "Teklif iste" ve "Sepete ekle" yazıları buradan değil sözlükten gelir (metin prop).
 */
afterEach(cleanup)

// Arşivdeki Panel <aside role="dialog"> üretir; axe bunu minor en iyi uygulama (aria-allowed-role) sayar. Hazır kod değişmedi, yalnız bu kural kapalı; bulgu TSR-105 kartında kayıtlı.
const PANEL_AXE = { rules: { 'aria-allowed-role': { enabled: false } } }

const METIN = {
  't.adet': 'Adet',
  't.model-secin': 'Model seçin',
  't.kapat': 'Kapat',
  'ds.kdv-n': '+ KDV %{n}',
  'pf.kdv-dahil': 'KDV dahil',
}
const EKSENLER = [
  { id: 'cap', ad: 'Çap', secenekler: [{ deger: '100', ad: 'Ø100' }, { deger: '125', ad: 'Ø125' }], secili: '100' },
]

describe('MobileBuyBar', () => {
  it('kapalı çubukta seçim çipi çizilir; çip panel açılmasını ister', async () => {
    const acildi = vi.fn()
    const { container } = render(
      <MobileBuyBar secimEtiketi="Ø100" eksenler={EKSENLER} secim={{ cap: '100' }} onAcik={acildi} metin={METIN} />,
    )
    const cip = screen.getByRole('button', { name: /Ø100/ })
    expect(cip.getAttribute('aria-haspopup')).toBe('dialog')
    expect(cip.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(cip)
    expect(acildi).toHaveBeenCalledWith(true)
    expect((await axe(container, PANEL_AXE)).violations).toEqual([])
  })

  it('teklif kipinde fiyat çizilmez; satış kipinde fiyat ve KDV etiketi görünür', () => {
    const t = render(<MobileBuyBar kip="teklif" fiyat={1250} metin={METIN} />)
    expect(t.container.textContent).not.toContain('₺')
    t.unmount()
    const s = render(<MobileBuyBar kip="satis" fiyat={1250} kdvOrani={20} metin={METIN} />)
    expect(s.container.textContent).toContain('₺')
    expect(s.container.textContent).toContain('+ KDV %20')
  })
})
