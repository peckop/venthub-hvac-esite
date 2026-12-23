import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { sozluk } from '@/i18n'
import type { ModelKomsusu } from '@/lib/katalog/sayfa/model-sayfasi'
import { ModelSeriListesi, komsuPenceresi, type ModelSeriTablosu } from './model-seri-listesi'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }) }))

afterEach(cleanup)

const s = sozluk('tr')
const MODELLER: ModelKomsusu[] = Array.from({ length: 8 }, (_, i) => ({
  sku: `VRT-${i + 1}`,
  ad: `Model ${i + 1}`,
  cap: 100 + i * 25,
  tablo: { debi: String(100 + i), basinc: null, guc: null, ses: null, sesMesafe: null },
  href: `/tr/urunler/vrt-${i + 1}`,
  degerler: [{ v: String(100 + i), birim: 'm³/h' }],
  adlar: { tr: `Model ${i + 1}`, en: null },
  adresler: { tr: `/tr/urunler/vrt-${i + 1}`, en: null },
}))
const TABLO = (secili: number, adet = 8): ModelSeriTablosu => ({
  kolonlar: MODELLER.slice(0, adet).map((m) => ({ kisa: `Ø${m.cap}`, tam: m.ad, ...(m.href === undefined ? {} : { href: m.href }) })),
  satirlar: [{ ad: 'Debi', birim: 'm³/h', degerler: MODELLER.slice(0, adet).map((m) => m.tablo.debi) }],
  secili,
  seciliEtiketi: 'bu model',
  not: 'not',
})

describe('komsuPenceresi (MD-46)', () => {
  it('sığan tabloyu olduğu gibi verir', () => {
    const t = TABLO(1, 4)
    expect(komsuPenceresi(t, 5)).toBe(t)
  })
  it('seçili modeli ortalar: 5 sütun, iki yanında ikişer; sütun ve değerler birlikte kayar', () => {
    const p = komsuPenceresi(TABLO(4), 5)
    expect(p.kolonlar.map((k) => k.tam)).toEqual(['Model 3', 'Model 4', 'Model 5', 'Model 6', 'Model 7'])
    expect(p.satirlar[0]?.degerler).toEqual(['102', '103', '104', '105', '106'])
    expect(p.secili).toBe(2)
  })
  it('başta ve sonda pencere kenara dayanır, telefonda 3 sütun', () => {
    expect(komsuPenceresi(TABLO(0), 5).kolonlar[0]?.tam).toBe('Model 1')
    expect(komsuPenceresi(TABLO(0), 5).secili).toBe(0)
    const son = komsuPenceresi(TABLO(7), 5)
    expect(son.kolonlar.map((k) => k.tam)).toEqual(['Model 4', 'Model 5', 'Model 6', 'Model 7', 'Model 8'])
    expect(son.secili).toBe(4)
    expect(komsuPenceresi(TABLO(3), 3).kolonlar.map((k) => k.tam)).toEqual(['Model 3', 'Model 4', 'Model 5'])
  })
  it('seçili yoksa (-1) baştan keser ve -1 kalır; girdi değişmez', () => {
    const t = TABLO(-1)
    const p = komsuPenceresi(t, 5)
    expect(p.secili).toBe(-1)
    expect(p.kolonlar).toHaveLength(5)
    expect(t.kolonlar).toHaveLength(8)
  })
})

const ciz = (adet: number, mobil: boolean) =>
  render(
    <OlcuBaglam.Provider value={mobil}>
      <ModelSeriListesi
        dil="tr"
        baslik="Serideki modeller"
        tumu={{ metin: `${s['tx.e_tumu']} →`, aria: 'Ürünün bütün modelleri' }}
        modeller={MODELLER.slice(0, adet)}
        tablo={TABLO(0, adet)}
        sutunlar={['Debi']}
        metin={{}}
      />
    </OlcuBaglam.Provider>,
  )

describe('ModelSeriListesi: Tümü + çekmece (MD-45, MD-47)', () => {
  it('pencereye sığmayan modelde "Tümü →" çıkar, sayfada ikinci liste yok, tıklayınca çekmece açılır', () => {
    ciz(8, false)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText('Modeller')).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Ürünün bütün modelleri' }))
    const cekmece = screen.getByRole('dialog')
    expect(within(cekmece).getByText('Model 8')).toBeTruthy()
  })
  it('çekmece başlığı seri adı, altı "n model" (prototip tumPanel; bölüm altı satırdaki "· Seri adı" eki çekmecede yok)', () => {
    render(
      <OlcuBaglam.Provider value={false}>
        <ModelSeriListesi
          dil="tr"
          baslik="Serideki modeller"
          altBaslik="8 model · Lineo Quiet"
          cekmeceAlt="8 model"
          seriAdi="Lineo Quiet"
          tumu={{ metin: `${s['tx.e_tumu']} →`, aria: 'Ürünün bütün modelleri' }}
          modeller={MODELLER.slice(0, 8)}
          tablo={TABLO(0, 8)}
          sutunlar={['Debi']}
          metin={{}}
        />
      </OlcuBaglam.Provider>,
    )
    fireEvent.click(screen.getByRole('link', { name: 'Ürünün bütün modelleri' }))
    const cekmece = screen.getByRole('dialog')
    expect(cekmece.getAttribute('aria-label')).toBe('Lineo Quiet')
    expect(within(cekmece).getByText('8 model')).toBeTruthy()
    expect(within(cekmece).queryByText('Serideki modeller')).toBeNull()
    expect(within(cekmece).queryByText('8 model · Lineo Quiet')).toBeNull()
  })
  it('masaüstünde 5 modelde Tümü yok, telefonda 5 modelde var (pencere 3)', () => {
    ciz(5, false)
    expect(screen.queryByRole('link', { name: 'Ürünün bütün modelleri' })).toBeNull()
    cleanup()
    ciz(5, true)
    expect(screen.getByRole('link', { name: 'Ürünün bütün modelleri' })).toBeTruthy()
  })
})
