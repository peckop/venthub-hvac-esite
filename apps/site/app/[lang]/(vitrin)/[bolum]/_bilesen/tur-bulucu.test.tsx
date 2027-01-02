import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { turBulucuMetni } from '@/lib/katalog/sayfa/tur-sayfasi-metin'
import { TurBulucuPaneli, secimOzeti } from './tur-bulucu'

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

describe('TurBulucuPaneli: seçim özeti (URN-328, TR-32)', () => {
  const m2 = [{ bul: { motor: 'AC' } }, { bul: { motor: 'EC' } }]

  it('iş seçiliyken başlığın yanında "<iş adı> · N uygun model" (Türkçe)', () => {
    const { container } = render(<TurBulucuPaneli {...ortak} metin={turBulucuMetni('tr')} modeller={m2} isVar on="is.banyo" uygun={193} />)
    expect(container.textContent).toContain('Banyo ve WC · 193 uygun model')
  })

  it('seçili koşul özette etiketiyle yer alır; İngilizce metin sözlükten', () => {
    const { container } = render(<TurBulucuPaneli {...ortak} metin={turBulucuMetni('en')} kosul={{ motor: 'AC', cap: '100' }} modeller={m2} isVar on="is.banyo" uygun={2} yerel="en" />)
    expect(container.textContent).toContain('Bathroom and WC \u00B7 AC')
    expect(container.textContent).toContain('\u00D8100 mm \u00B7 2 matching models')
  })

  it('iş seçimi yoksa ya da ad tanınmıyorsa özet yok', () => {
    const a = render(<TurBulucuPaneli {...ortak} metin={turBulucuMetni('tr')} modeller={m2} isVar={false} on="" uygun={5} />)
    expect(a.container.textContent).not.toContain('uygun model')
    a.unmount()
    const b = render(<TurBulucuPaneli {...ortak} metin={turBulucuMetni('tr')} modeller={m2} isVar on="is.yok-boyle-is" uygun={5} />)
    expect(b.container.textContent).not.toContain('uygun model')
  })

  it('ihtiyaç ve sorun ön parçalarının adı da özette', () => {
    expect(secimOzeti('ihtiyac.egzoz', {}, 3, turBulucuMetni('tr'), 'tr')).toBe('Egzoz \u00B7 3 uygun model')
    expect(secimOzeti('sorun.nem', {}, 3, turBulucuMetni('tr'), 'tr')).toBe('Nem ve küf \u00B7 3 uygun model')
    // SR-102: uygun = null sayı yazmaz (seri sayfasında seçime uyan model yoksa).
    expect(secimOzeti('sorun.nem', {}, null, turBulucuMetni('tr'), 'tr')).toBe('Nem ve küf')
  })
})
