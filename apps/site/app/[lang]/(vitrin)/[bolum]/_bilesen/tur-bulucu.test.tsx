import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TurBulucuPaneli } from './tur-bulucu'

/**
 * TSR-205 (kabul ikinci tur): prototip `UrunTuru.dc` `bulucuVar: !!(donVar || secKos.length || adayCip.length)` — iş seçimi, seçili koşul ve aday çip
 * yoksa "Seçiminiz" paneli hiç çizilmez (Isıtıcısız Hava Perdeleri'nde boş başlık 59 px fazladan yer tutuyordu).
 */
const ortak = { kosul: {}, onKosul: vi.fn(), onTemizle: vi.fn(), onDon: vi.fn(), metin: {}, yerel: 'tr', mobil: false }

describe('TurBulucuPaneli: boş panel çizilmez', () => {
  it('hiçbir soru değer ayırmıyor ve iş seçimi yok: hiçbir şey çizilmez', () => {
    const { container } = render(<TurBulucuPaneli {...ortak} modeller={[{ bul: { motor: 'AC' } }, { bul: { motor: 'AC' } }]} isVar={false} />)
    expect(container.innerHTML).toBe('')
  })

  it('iki farklı değer varsa panel (çipli) çizilir', () => {
    const { container } = render(<TurBulucuPaneli {...ortak} modeller={[{ bul: { motor: 'AC' } }, { bul: { motor: 'EC' } }]} isVar={false} />)
    expect(container.querySelector('section')).not.toBeNull()
  })

  it('iş seçimi varken çip olmasa da panel çizilir ("Seçimi kaldır")', () => {
    const { container } = render(<TurBulucuPaneli {...ortak} modeller={[{ bul: { motor: 'AC' } }]} isVar />)
    expect(container.querySelector('section')).not.toBeNull()
  })
})
