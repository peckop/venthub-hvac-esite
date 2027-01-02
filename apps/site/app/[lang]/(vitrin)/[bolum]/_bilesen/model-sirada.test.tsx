import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KIYAS_PANELI_AC, KabukKiyasSaglayici, type KabukKiyasi, type KiyasPaneliAcDetay } from '@/components/kabuk/kiyas-saglayici'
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
  it('URN-434: kıyasta başka model varsa "Kıyasla (2 model)" GERÇEK bağlantıdır (karşılaştır adresi) ve düz tıkta kabuğun kıyas panelini açar; adres değişmez', () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })
    const olaylar: KiyasPaneliAcDetay[] = []
    const dinle = (e: Event) => {
      const d = (e as CustomEvent<KiyasPaneliAcDetay>).detail
      d.ustlenildi = true
      olaylar.push({ ...d })
    }
    window.addEventListener(KIYAS_PANELI_AC, dinle)
    const cevir = sar(['B-2'], { panelAdres: (l) => `/tr/karsilastir?m=${l.join(',')}` })
    const kart = screen.getByRole('link', { name: /Kıyasla \(2 model\)/ })
    expect(kart.getAttribute('href')).toBe('/tr/karsilastir?m=B-2,A-1')
    fireEvent.click(kart)
    expect(cevir).toHaveBeenCalledWith('A-1', P.bilgi)
    expect(olaylar).toEqual([{ skular: ['B-2', 'A-1'], ustlenildi: true }])
    expect(assign).not.toHaveBeenCalled()
    window.removeEventListener(KIYAS_PANELI_AC, dinle)
    vi.unstubAllGlobals()
  })
  it('URN-434: Ctrl ve orta tık varsayılanı bozmaz (yeni sekme karşılaştır sayfasına gider): panel açılmaz', () => {
    const dinle = vi.fn()
    window.addEventListener(KIYAS_PANELI_AC, dinle)
    sar(['B-2'], { panelAdres: (l) => `/tr/karsilastir?m=${l.join(',')}` })
    const kart = screen.getByRole('link', { name: /Kıyasla \(2 model\)/ })
    fireEvent.click(kart, { ctrlKey: true })
    fireEvent.click(kart, { button: 1 })
    expect(dinle).not.toHaveBeenCalled()
    window.removeEventListener(KIYAS_PANELI_AC, dinle)
  })

  it('URN-434: panel olayını üstlenen yoksa (kabuk tepsisi yok) düz tık karşılaştır sayfasına gider; odak karta verilir', () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })
    sar(['B-2'], { panelAdres: (l) => `/tr/karsilastir?m=${l.join(',')}` })
    const kart = screen.getByRole('link', { name: /Kıyasla \(2 model\)/ })
    fireEvent.click(kart)
    expect(assign).toHaveBeenCalledWith('/tr/karsilastir?m=B-2,A-1')
    expect(document.activeElement).toBe(kart)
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
