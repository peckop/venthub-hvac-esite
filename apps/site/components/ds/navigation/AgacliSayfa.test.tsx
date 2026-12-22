import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { AgacliSayfa } from './AgacliSayfa'
import type { MobileTreeDugum } from './MobileTree'

afterEach(cleanup)

const METIN: Record<string, string> = new Proxy({}, { get: (_h, ad) => (typeof ad === 'string' ? ad : undefined) })

const AGAC: MobileTreeDugum[] = [
  {
    id: 'urunler',
    ad: 'Ürünler',
    seviye: 'urunler',
    href: '/tr/urunler',
    cocuklar: [{ id: 'g:fan', ad: 'Fanlar', seviye: 'urun-grubu', href: '/tr/urunler/fanlar' }],
  },
]

describe('AgacliSayfa', () => {
  it('ağaç verisi varsa yan ağaç ve içerik birlikte çizilir; axe 0', async () => {
    const { container } = render(
      <AgacliSayfa dugumler={AGAC} bulunulan="g:fan" metin={METIN}>
        <h1>Fanlar</h1>
      </AgacliSayfa>,
    )
    expect(screen.getByRole('complementary', { name: 'ds.kategoriler' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Fanlar' })).toBeTruthy()
    expect(container.querySelector('[data-vh-agac]')).not.toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('ilkDar=false (ürün grubu, GR-20): kayıtsız ziyaretçide 1366 genişlikte ağaç AÇIK başlar; varsayılan daralmış ray', () => {
    const onceki = window.innerWidth
    window.innerWidth = 1366
    window.localStorage.removeItem('vh-agac-dar')
    try {
      const { unmount } = render(
        <AgacliSayfa dugumler={AGAC} bulunulan="g:fan" metin={METIN} ilkDar={false}>
          <h1>Fanlar</h1>
        </AgacliSayfa>,
      )
      expect(screen.getByPlaceholderText('ds.agacta-ara')).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'ds.genislet' })).toBeNull()
      unmount()
      render(
        <AgacliSayfa dugumler={AGAC} bulunulan="g:fan" metin={METIN}>
          <h1>Fanlar</h1>
        </AgacliSayfa>,
      )
      expect(screen.getByRole('button', { name: 'ds.genislet' })).toBeTruthy()
    } finally {
      window.innerWidth = onceki
    }
  })

  it('yan sütun sütun boyuna uzanır (items-start yok) ve ağaç kabuk değişkeniyle yapışır: yoksa ağaç kaydırınca yapışmaz (TSR-182)', () => {
    const { container } = render(
      <AgacliSayfa dugumler={AGAC} bulunulan="g:fan" metin={METIN}>
        <p>İçerik</p>
      </AgacliSayfa>,
    )
    expect(container.querySelector('[data-vh-agacli]')?.className).not.toContain('items-start')
    const aside = container.querySelector('[data-vh-agac] aside') as HTMLElement
    expect(aside.style.position).toBe('sticky')
    expect(aside.style.top).toContain('--kabuk-ust')
  })

  it('ağaç verisi boşsa yan sütun çizilmez, içerik kalır (veri boş yolu)', () => {
    const { container } = render(
      <AgacliSayfa dugumler={[]} bulunulan="" metin={METIN}>
        <p>İçerik</p>
      </AgacliSayfa>,
    )
    expect(container.querySelector('[data-vh-agac]')).toBeNull()
    expect(screen.getByText('İçerik')).toBeTruthy()
  })
})
