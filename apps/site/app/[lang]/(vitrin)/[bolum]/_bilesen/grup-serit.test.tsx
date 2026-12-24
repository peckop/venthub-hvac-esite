import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { GrupIcerigi } from '@/lib/katalog/sayfa/grup'
import { GrupGovdesi, type GrupSayfaVerisi } from './grup-govdesi'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ push: () => undefined }) }))
beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

const ICERIK: GrupIcerigi = {
  id: 'k-ticari',
  kod: 'ticari-fan',
  ad: 'Ticari ve Endüstriyel Fanlar',
  tanim: 'Ticari binalar için fanlar.',
  turSayisi: 1,
  modelSayisi: 1,
  sutunlar: ['debi', 'basinc', 'ses'],
  turAdlari: { 'k-kanal': 'Kanal Tipi Fanlar' },
  turler: [{ id: 'k-kanal', kod: 'duct-fans', slug: 'kanal-tipi-fanlar', ad: 'Kanal Tipi Fanlar', href: '/tr/urunler/kanal-tipi-fanlar', modelSayisi: 1, markalar: '', seriler: [] }],
  ilgili: [],
  modeller: [],
  sss: [],
}
const VERI: GrupSayfaVerisi = { icerik: ICERIK, agac: { dugumler: [], bulunulan: '' }, bulucu: null, adres: '/tr/urunler/fanlar' }

function ciz(mobil: boolean) {
  return render(
    <OlcuBaglam.Provider value={mobil}>
      <GrupGovdesi dil="tr" veri={VERI} />
    </OlcuBaglam.Provider>,
  )
}

/**
 * Kabul turu D3 · GR-17/18/24: ürün grubunda kırıntı satırı ağaç + içerik satırının ÜSTÜNDE ve sayfa içeriği kadar geniştir (prototip x=40);
 * içerik sütununun içine konmaz (yeni sitede x=332 idi) ve ağaç başlığı h1 ile aynı hizada başlar.
 */
describe('GrupGovdesi kırıntı şeridi (GR-17/18/24)', () => {
  it('masaüstü: kırıntı ağaçlı yerleşimin dışında ve ondan ÖNCE gelir; yerleşimin içinde kırıntı yok', () => {
    const { container } = ciz(false)
    const konum = container.querySelectorAll('[data-vh-konum]')
    expect(konum).toHaveLength(1)
    const yerlesim = container.querySelector('[data-vh-agacli]') as HTMLElement
    expect(yerlesim).not.toBeNull()
    expect(yerlesim.contains(konum[0] as Element)).toBe(false)
    expect(konum[0]!.compareDocumentPosition(yerlesim) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('şerit alt kenarı sayfa sütunu aralığına göre ayarlanır (--kapak-ust − --space-block): başlık konumu değişmez', () => {
    const { container } = ciz(false)
    const serit = (container.querySelector('[data-vh-konum]') as HTMLElement).parentElement as HTMLElement
    expect(serit.style.marginTop).toBe('calc(-1 * var(--kapak-ust))')
    expect(serit.style.marginBottom).toBe('calc(var(--kapak-ust) - var(--space-block))')
  })

  it('telefon: yerleşimin içinde kırıntı satırı çizilmez, tek h1 kalır', () => {
    const { container } = ciz(true)
    const yerlesim = container.querySelector('[data-vh-agacli]') as HTMLElement
    expect(yerlesim.querySelector('[data-vh-konum]')).toBeNull()
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })
})
