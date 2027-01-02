import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { AgacliSayfa } from './AgacliSayfa'
import { MobileTree, type MobileTreeDugum } from './MobileTree'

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
    expect(aside.style.maxHeight).not.toContain('NaN')
    expect(aside.style.maxHeight).toContain('--kabuk-ust')
  })

  it('ustBosluk verilince üst ve en çok yükseklik eski sabit değerle kalır', () => {
    const { container } = render(<MobileTree yan dugumler={AGAC} bulunulan="g:fan" metin={METIN} ustBosluk={130} />)
    const aside = container.querySelector('aside') as HTMLElement
    expect(aside.style.top).toBe('130px')
    // jsdom'un CSS ayrıştırıcısı yalın calc(100vh - 150px) değerini bozuyor; eski değerin kabuk değişkenine geçmediğini ve NaN olmadığını ölçeriz.
    expect(aside.style.maxHeight).not.toContain('--kabuk-ust')
    expect(aside.style.maxHeight).not.toContain('NaN')
  })

  it('bölüm aralığı: varsayılan blok (30 px), bolumAraligi="dar" prototip ürün türü aralığı 20 px (kabul turu D · R1)', () => {
    const { container, rerender } = render(
      <AgacliSayfa dugumler={AGAC} bulunulan="g:fan" metin={METIN}>
        <p>İçerik</p>
      </AgacliSayfa>,
    )
    const icerik = () => container.querySelector('[data-vh-agacli-icerik]') as HTMLElement
    expect(icerik().className).toContain('gap-block')
    expect(icerik().className).not.toContain('gap-bosluk-20')
    rerender(
      <AgacliSayfa dugumler={AGAC} bulunulan="g:fan" metin={METIN} bolumAraligi="dar">
        <p>İçerik</p>
      </AgacliSayfa>,
    )
    // Prototip ürün türü: 375'te 24 px, 1366'da 20 px (md); blok aralığı (telefonda 18 px) bu sayfada kullanılmaz.
    expect(icerik().className).toContain('md:gap-bosluk-20')
    expect(icerik().className.split(' ')).toContain('gap-bosluk-24')
    expect(icerik().className.split(' ')).not.toContain('gap-block')
    expect(icerik().className.split(' ')).not.toContain('gap-bosluk-20')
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
