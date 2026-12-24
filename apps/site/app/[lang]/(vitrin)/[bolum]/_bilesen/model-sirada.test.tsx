import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KabukKiyasSaglayici, type KabukKiyasi } from '@/components/kabuk/kiyas-saglayici'
import { ModelSirada, type ModelSiradaProps } from './model-sirada'

const itme = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: itme, back: vi.fn() }) }))
vi.mock('@/components/ds/shell/SectionRail', async (asil) => ({ ...(await asil<object>()), bolumeKaydir: vi.fn() }))

afterEach(() => {
  cleanup()
  itme.mockReset()
})

const P: ModelSiradaProps = {
  baslik: 'Sırada ne var?',
  durum: 'Baktığınız: Model 1.',
  basaDon: 'Başa dön',
  sku: 'A-1',
  bilgi: { adlar: { tr: 'Model 1', en: null }, adresler: { tr: '/tr/a-1', en: null } },
  seriHref: '/tr/urunler/seri',
  seriKarti: 'Seri serisi',
  kiyaslaKarti: 'Kıyasla',
  kiyaslaNKarti: 'Kıyasla ({n} model)',
  altKiyas: 'yan yana',
  altKiyasSec: 'kıyasa girer',
  altSeri: 'serinin modelleri',
  kardesVar: true,
  modellerHedefi: 'k-modeller',
}

const sar = (skular: string[], ek: Partial<KabukKiyasi> = {}, p: ModelSiradaProps = P) => {
  const cevir = vi.fn()
  render(
    <KabukKiyasSaglayici kiyas={{ ogeler: skular.map((sku) => ({ sku, ad: sku })), cevir, temizle: vi.fn(), ...ek }}>
      <ModelSirada {...p} />
    </KabukKiyasSaglayici>,
  )
  return cevir
}

describe('ModelSirada (MD-53)', () => {
  it('Kıyasla ve seri kartı çizilir; kıyas boşken bu modeli ekler ve model listesine kaydırır', () => {
    const cevir = sar([])
    fireEvent.click(screen.getByRole('button', { name: /^Kıyasla/ }))
    expect(cevir).toHaveBeenCalledWith('A-1', P.bilgi)
    expect(screen.getByRole('button', { name: /Seri serisi/ })).toBeTruthy()
  })
  it('kıyasta başka model varsa "Kıyasla (2 model)" karşılaştır sayfasına gider', () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })
    const cevir = sar(['B-2'], { panelAdres: (l) => `/tr/karsilastir?m=${l.join(',')}` })
    fireEvent.click(screen.getByRole('button', { name: /Kıyasla \(2 model\)/ }))
    expect(cevir).toHaveBeenCalledWith('A-1', P.bilgi)
    expect(assign).toHaveBeenCalledWith('/tr/karsilastir?m=B-2,A-1')
    vi.unstubAllGlobals()
  })
  it('seri kartı sayfa geçişiyle açılır', () => {
    sar([])
    fireEvent.click(screen.getByRole('button', { name: /Seri serisi/ }))
    expect(itme).toHaveBeenCalledWith('/tr/urunler/seri')
  })
  it('tek modelli seride yol kartı çizilmez', () => {
    sar([], {}, { ...P, kardesVar: false })
    expect(screen.queryByRole('button', { name: /^Kıyasla/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Seri serisi/ })).toBeNull()
  })
})
