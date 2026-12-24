import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { KokGrubu } from '@/lib/katalog/sayfa/icerik'
import { urunlerKokuGovdesi } from './urunler-koku'

afterEach(cleanup)

const GRUPLAR: KokGrubu[] = [
  {
    slug: 'fanlar',
    ad: 'Fanlar',
    href: '/tr/urunler/fanlar',
    modelSayisi: 12,
    turler: [
      { slug: 'kanal-fanlari', ad: 'Kanal Fanları', href: '/tr/urunler/kanal-fanlari', modelSayisi: 7, seriler: [] },
      { slug: 'aksiyel', ad: 'Aksiyel Fanlar', href: '/tr/urunler/aksiyel', modelSayisi: 5, seriler: [] },
    ],
  },
]

describe('Ürünler kökü gövdesi (şartname UK)', () => {
  it('UK-3: içerik sütunu boşluğu --sayfa-ara (prototip 56/36), --space-block değil', () => {
    const { container } = render(urunlerKokuGovdesi('tr', GRUPLAR))
    const dugum = container.querySelector<HTMLElement>('[data-vh-urunler] > div:last-child')
    expect(dugum).not.toBeNull()
    expect(dugum?.style.gap).toBe('var(--sayfa-ara)')
  })

  it('UK-4: masaüstünde "Anasayfa › Ürünler" konum şeridi sayfa gövdesinin ilk öğesi; telefonda çizilmez', () => {
    const { container } = render(urunlerKokuGovdesi('tr', GRUPLAR))
    const serit = container.querySelector('nav[aria-label]')
    expect(serit).not.toBeNull()
    expect(serit?.textContent).toContain('Anasayfa')
    const { container: tel } = render(<OlcuBaglam.Provider value={true}>{urunlerKokuGovdesi('tr', GRUPLAR)}</OlcuBaglam.Provider>)
    expect(tel.querySelector('nav[aria-label="Konum"]')).toBeNull()
  })

  it('URN-356: kaynakta TEK h1 (telefon ve masaüstü başlığı görsel, aria-hidden); h1 sayfa başlığını taşır', () => {
    for (const telefon of [false, true]) {
      const { container } = render(<OlcuBaglam.Provider value={telefon}>{urunlerKokuGovdesi('tr', GRUPLAR)}</OlcuBaglam.Provider>)
      const h1ler = container.querySelectorAll('h1')
      expect(h1ler).toHaveLength(1)
      expect(h1ler[0]?.textContent).toBe('Ürünler')
      expect(h1ler[0]?.className).toContain('sr-only')
      cleanup()
    }
  })

  it('UK-2/UK-5: ağaç masaüstünde solda, "Ne arıyorsunuz?" bölümü grup kartını çizer', () => {
    const { container } = render(urunlerKokuGovdesi('tr', GRUPLAR))
    expect(container.querySelector('[data-vh-agac]')).not.toBeNull()
    expect(container.querySelector('section[aria-label]')).not.toBeNull()
    expect(container.textContent).toContain('Fanlar')
  })
})
