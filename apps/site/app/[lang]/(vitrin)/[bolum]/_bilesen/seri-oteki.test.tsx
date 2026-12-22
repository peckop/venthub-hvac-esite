import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { SeriOteki } from './seri-oteki'

afterEach(cleanup)

const KARTLAR = [
  { slug: 'lineo-es', ad: 'Lineo ES Kanal Tipi Fanlar', kisaAd: 'Lineo ES', href: '/tr/urunler/vortice-lineo-es-kanal-tipi-fanlar', modelSayisi: 8 },
  { slug: 'lineo', ad: 'Lineo', href: '/tr/urunler/vortice-lineo-kanal-fanlari', foto: '/lineo.webp', modelSayisi: 7 },
]

describe('SeriOteki: prototip kutulu bölüm (SR-87, SR-88; Aile.dc.html:42)', () => {
  it('etiket + başlık ve her seri için kısa ad bağlantısı; "n model" yazılmaz', () => {
    const { container } = render(<SeriOteki kartlar={KARTLAR} etiket="Bu ürün Lineo serisinden" baslik="Lineo serisinin öteki ürünleri" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Lineo serisinin öteki ürünleri' })).toBeTruthy()
    expect(screen.getByText('Bu ürün Lineo serisinden')).toBeTruthy()
    const baglar = screen.getAllByRole('link')
    expect(baglar.map((a) => a.getAttribute('href'))).toEqual(['/tr/urunler/vortice-lineo-es-kanal-tipi-fanlar', '/tr/urunler/vortice-lineo-kanal-fanlari'])
    expect(baglar[0]?.textContent).toContain('Lineo ES')
    expect(baglar[0]?.textContent).not.toContain('Kanal Tipi')
    expect(container.textContent).not.toMatch(/model/i)
    expect(container.querySelector('#k-oteki')).not.toBeNull()
  })

  it('kart yokken bölüm çizilmez', () => {
    const { container } = render(<SeriOteki kartlar={[]} etiket="e" baslik="b" />)
    expect(container.firstChild).toBeNull()
  })

  it('adresi güvensiz ya da olmayan kart bağlantı olmadan çizilir', () => {
    render(<SeriOteki kartlar={[{ slug: 'x', ad: 'X', href: 'javascript:alert(1)' }, { slug: 'y', ad: 'Y' }]} etiket="e" baslik="b" />)
    expect(screen.queryAllByRole('link')).toHaveLength(0)
    expect(screen.getByText('X')).toBeTruthy()
    expect(screen.getByText('Y')).toBeTruthy()
  })

  it('erişilebilirlik ihlali yok', async () => {
    const { container } = render(<SeriOteki kartlar={KARTLAR} etiket="e" baslik="b" />)
    expect((await axe(container)).violations).toEqual([])
  })
})
