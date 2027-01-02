import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'

import { FiyatNot } from '../product/FiyatNot'
import { VariantPicker } from '../product/VariantPicker'
import { formatNumber, formatPrice } from './bicim'
import { debiYaz, oranYaz, YETER_ORAN } from './fanEgrisi'
import type { DataTableSatir, DataTableSutun } from './DataTable'
import {
  BarChart,
  CompareTable,
  DataTable,
  ELEMAN_PA,
  FanEgrisi,
  LoadingSkeleton,
  OrderRow,
  PanoGorunum,
  PanoKart,
  PanoOzet,
  PARCA_ZETA,
  PressureLoss,
  QuantityStepper,
  RowMenu,
  SpecGrid,
  ZincirDugmeleri,
  ZincirNoktalari,
} from './index'
import { onayla } from './onay'

/**
 * data grubu duman testi (TSR-105, Dalga 1): her dışa aktarılan bileşen örnek proplarla hatasız çizilir, axe 0 ihlal
 * (jsdom kontrastı ölçemez). Hesap dışa aktarımlarında beklenen değerler elle çözülmüş örneklerden gelir (formül kopyası değil).
 * Davranış beklentileri arşivdeki kalıptan: boş veri çizilmez (K7), eksik metin anahtarı ⟦anahtar⟧.
 */
afterEach(cleanup)


describe('hesap dışa aktarımları', () => {
  it('PARCA_ZETA ve ELEMAN_PA Recep tablosunun değerlerini taşır', () => {
    expect(PARCA_ZETA).toEqual({ dirsek: 0.35, te: 0.7, damper: 0.6, giris: 0.5, cikis: 1 })
    expect(ELEMAN_PA.davlumbaz).toBe(200)
    expect(ELEMAN_PA.f9Filtre).toBe(200)
    expect(Object.keys(ELEMAN_PA)).toHaveLength(15)
  })

  it('hat kaybı: eleman satırları toplanır, emniyet %15 eklenir (elle: 50 + 30 = 80 → 92)', () => {
    const s = PressureLoss.hatKaybi([{ tur: 'eleman', ad: 'menfez' }, { tur: 'eleman', ad: 'özel', pa: 30 }])
    expect(s.ara).toBe(80)
    expect(s.emniyetPa).toBeCloseTo(12, 10)
    expect(s.toplam).toBeCloseTo(92, 10)
  })

  it('kanal kaybı: Ø315 mm, 3600 m³/h → hız ≈ 12,83 m/s; iki dirsek ζ = 0,7', () => {
    const k = PressureLoss.kanalKaybi({ debi: 3600, cap: 315, dirsek: 2 })
    expect(k.Dh).toBe(315)
    expect(k.hiz).toBeCloseTo(12.83, 2)
    expect(k.zeta).toBeCloseTo(0.7, 10)
    expect(k.Pv).toBeCloseTo(98.79, 1)
    expect(k.parca).toBeCloseTo(69.15, 1)
  })

  it('serbest çıkış bir hız basıncıdır, ikinci geçiş giriştir (ζ 1,0 ve 1,5; TSR-336)', () => {
    const zeta = (girisCikis: number) => PressureLoss.kanalKaybi({ debi: 325, cap: 200, girisCikis }).zeta
    expect([zeta(0), zeta(1), zeta(2)]).toEqual([0, 1, 1.5])
  })

  it('fan eğrisi: doğrusal eğri 200 → 0 Pa, ihtiyaç 500 m³/h · 50 Pa → kesişim ≈ 618 m³/h, hüküm yeter', () => {
    const c = FanEgrisi.calismaNoktasi([{ ad: '1. hız', pq: [[0, 200], [1000, 0]] }], 500, 50)
    expect(c?.ad).toBe('1. hız')
    expect(c?.x.q).toBeCloseTo(618.03, 1)
    expect(c?.h).toBe('yeter')
  })

  it('hüküm eşikleri ve eğrisiz model', () => {
    expect(FanEgrisi.hukum(1.5)).toBe('buyuk')
    expect(FanEgrisi.hukum(1)).toBe('yeter')
    expect(FanEgrisi.hukum(0.95)).toBe('sinirda')
    expect(FanEgrisi.hukum(0.5)).toBe('yetmez')
    expect(FanEgrisi.hukum(null)).toBe('yok')
    expect(FanEgrisi.calismaNoktasi([], 500, 50)).toBeNull()
    expect(FanEgrisi.kesisim([[0, 10]], 500, 50)).toBeNull()
  })

  it('ihtiyaç noktası tam eğri üzerindeyse hüküm yeter; sınırlar 0,98 · 0,90 · 1,30 (ikili arama hatası ≤1,4e-9, URN-447; TSR-349 OPS-1024)', () => {
    /* [0,200]-[1000,0] doğrusu: q = 500'de basınç 100 Pa; ihtiyaç 500 m³/h · 100 Pa tam eğri üstünde. */
    const c = FanEgrisi.calismaNoktasi([{ ad: '1. hız', pq: [[0, 200], [1000, 0]] }], 500, 100)
    expect(c?.r).toBeGreaterThan(1 - 1e-6)
    expect(c?.h).toBe('yeter')
    expect(YETER_ORAN).toBe(0.98)
    expect(FanEgrisi.hukum(0.9995)).toBe('yeter')
    expect(FanEgrisi.hukum(0.998)).toBe('yeter')
    expect(FanEgrisi.hukum(0.98)).toBe('yeter')
    expect(FanEgrisi.hukum(0.98 - 1e-9)).toBe('yeter') /* yalnız sayısal hata payı */
    expect(FanEgrisi.hukum(0.979)).toBe('sinirda')
    expect(FanEgrisi.hukum(0.9)).toBe('sinirda')
    expect(FanEgrisi.hukum(0.8999)).toBe('yetmez')
    expect(FanEgrisi.hukum(1.3)).toBe('yeter')
    expect(FanEgrisi.hukum(1.3001)).toBe('buyuk')
  })

  it('gerçek debi ve oran gizlenmez: 249,6 m³/h "250" olmaz, r 0,9984 "%100" olmaz (aşağı yuvarlanır)', () => {
    expect(debiYaz(249.6)).toBe('249,6')
    expect(debiYaz(250)).toBe('250')
    expect(debiYaz(249.6, 'en-GB')).toBe('249.6')
    expect(oranYaz(249.6 / 250)).toBe('99,8')
    expect(oranYaz(0.98)).toBe('98')
    expect(oranYaz(0.979)).toBe('97,9')
    expect(oranYaz(1)).toBe('100')
    expect(oranYaz(null)).toBe('0')
  })

  it('eğri hat direncini hiç kesmiyorsa çalışma noktası yok (Slimroof 500 T ES, TSR-312)', () => {
    /* Yayında ölçülen örnek: eğri 9.276 m³/h · 640 Pa'da başlıyor; hat 6.000 m³/h · 4.295 Pa → ilk noktada hat 10.265 Pa. */
    const pq: [number, number][] = [[9276, 640], [11000, 520], [13826, 0]]
    expect(FanEgrisi.kesisim(pq, 6000, 4295)).toBeNull()
    expect(FanEgrisi.calismaNoktasi([{ ad: '1. hız', pq }], 6000, 4295)).toBeNull()
    /* Kesişen hat eskisi gibi çalışır. */
    const x = FanEgrisi.kesisim(pq, 11000, 300)
    expect(x).not.toBeNull()
  })
})

describe('bicim ve onay yardımcıları', () => {
  it('para ve sayı yazımı yerel binlik ayracıyla (TR nokta, EN virgül)', () => {
    expect(formatPrice(70977.23)).toBe('₺70.977,23')
    expect(formatNumber(1485, 0)).toBe('1.485')
    expect(formatNumber(1485, 0, 'en-GB')).toBe('1,485')
    expect(formatNumber(null)).toBeNull()
  })

  it('onay yoksa işlem hemen çalışır; onay varken kabuk yoksa tarayıcı sorusu', () => {
    const fn = vi.fn()
    onayla(undefined, fn)
    expect(fn).toHaveBeenCalledTimes(1)
    const sor = vi.spyOn(window, 'confirm').mockReturnValue(false)
    onayla(true, fn)
    expect(fn).toHaveBeenCalledTimes(1)
    sor.mockReturnValue(true)
    onayla({ metin: 'Silinsin mi?' }, fn)
    expect(fn).toHaveBeenCalledTimes(2)
    sor.mockRestore()
  })
})

describe('LoadingSkeleton', () => {
  it('durum bölgesi olarak çizilir, etiketi okunur; axe 0', async () => {
    const { container } = render(<LoadingSkeleton etiket="Yükleniyor" />)
    expect(screen.getByRole('status', { name: 'Yükleniyor' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('kart türü verilen sayıda kart taslağı çizer', () => {
    const { container } = render(<LoadingSkeleton tur="kart" adet={3} etiket="Yükleniyor" />)
    expect(container.querySelector('[data-vh-iskelet]')).toBeTruthy()
  })
})

describe('OrderRow', () => {
  it('sıra numarası ve içerik bir liste satırında; axe 0', async () => {
    const { container } = render(<ul><OrderRow no={1}>Hero bölümü</OrderRow><OrderRow no={2}>Öne çıkanlar</OrderRow></ul>)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('Öne çıkanlar')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('PanoOzet', () => {
  it('düğme öğesi basılır, düz öğe yazıdır; axe 0', async () => {
    const onClick = vi.fn()
    const { container } = render(
      <PanoOzet ozet={[{ ad: 'Gecikmiş', deger: '3', uyari: true, onClick }, { ad: 'Açık', deger: '12' }]} />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Gecikmiş/ }))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/Açık/)).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('özet boşsa pay çubuğu; ad verilen paylar altında açıklanır', async () => {
    const { container } = render(<PanoOzet payAd="Tutar payı" pay={[{ id: 'taslak', oran: 40, ad: 'Taslak', deger: '₺10' }, { id: 'kabul', oran: 60 }]} />)
    expect(screen.getByRole('img', { name: 'Tutar payı' })).toBeTruthy()
    expect(screen.getByText('Taslak')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('özet ve pay boşken hiçbir şey çizmez', () => {
    const { container } = render(<PanoOzet />)
    expect(container.firstChild).toBeNull()
  })
})

describe('QuantityStepper', () => {
  it('kontrolsüz: + ve − adedi değiştirir, sınırda durur; değişimi bildirir; axe 0', async () => {
    const onDegisim = vi.fn()
    const { container } = render(<QuantityStepper varsayilan={2} min={1} max={3} ad="HRV-300" onDegisim={onDegisim} />)
    const kutu = screen.getByRole('textbox', { name: 'Adet' }) as HTMLInputElement
    expect(kutu.value).toBe('2')
    fireEvent.click(screen.getByRole('button', { name: 'Adedi artır · HRV-300' }))
    expect(onDegisim).toHaveBeenLastCalledWith(3)
    expect((screen.getByRole('button', { name: 'Adedi artır · HRV-300' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Adedi azalt · HRV-300' }))
    expect(onDegisim).toHaveBeenLastCalledWith(2)
    expect((await axe(container)).violations).toEqual([])
  })

  it('sözlükten gelen düğme adları kullanılır; rest öznitelikleri kök öğeye geçer', () => {
    render(<QuantityStepper deger={1} metin={{ 't.adedi-azalt': 'Azalt', 't.adedi-artir': 'Artır' }} data-ornek="x" />)
    expect(screen.getByRole('button', { name: 'Azalt' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Artır' })).toBeTruthy()
    expect(screen.getByRole('group').getAttribute('data-ornek')).toBe('x')
  })
})

describe('RowMenu', () => {
  it('açıkken menü satırlarını çizer, seçileni çalıştırıp kapatır; axe 0', async () => {
    const onKapat = vi.fn()
    const onClick = vi.fn()
    const { container } = render(
      <RowMenu acik konum={{ x: 20, y: 20 }} etiket="Eylemler" onKapat={onKapat} eylemler={[{ ad: 'Aç', onClick }, { ad: 'Sil', tehlike: true, onClick: () => {} }]} />,
    )
    expect(screen.getByRole('menu', { name: 'Eylemler' })).toBeTruthy()
    expect(screen.getAllByRole('menuitem')).toHaveLength(2)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Aç' }))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onKapat).toHaveBeenCalled()
    expect((await axe(container)).violations).toEqual([])
  })

  it('numaraKip: menü gövdeye taşınır (panel ölçü kapsamı dışı), en az 220 geniş, Sil üstünde ayırıcı; seçim çalışır', () => {
    const onKapat = vi.fn()
    const onClick = vi.fn()
    const { container } = render(
      <div data-olcu="panel">
        <RowMenu acik numaraKip konum={{ x: 20, y: 20 }} etiket="Numara menüsü" onKapat={onKapat} eylemler={[{ ad: 'Çoğalt', onClick }, { ad: 'Sil', tehlike: true, onClick: () => {} }]} />
      </div>,
    )
    const menu = screen.getByRole('menu', { name: 'Numara menüsü' })
    expect(container.contains(menu)).toBe(false)
    expect(menu.parentElement).toBe(document.body)
    expect(menu.style.minWidth).toBe('var(--kart-min-220)')
    expect(within(menu).getAllByRole('menuitem')).toHaveLength(2)
    expect(within(menu).getAllByRole('separator')).toHaveLength(1)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Çoğalt' }))
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onKapat).toHaveBeenCalled()
  })

  it('Esc kapatır; kapalıyken ya da konumsuzken hiçbir şey çizmez', () => {
    const onKapat = vi.fn()
    const { container, rerender } = render(<RowMenu acik konum={{ x: 0, y: 0 }} onKapat={onKapat} eylemler={[{ ad: 'Aç' }]} />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onKapat).toHaveBeenCalledTimes(1)
    rerender(<RowMenu acik={false} konum={{ x: 0, y: 0 }} eylemler={[{ ad: 'Aç' }]} />)
    expect(container.firstChild).toBeNull()
    rerender(<RowMenu acik eylemler={[{ ad: 'Aç' }]} />)
    expect(container.firstChild).toBeNull()
  })

  it('silme gibi onaylı eylem kabuk yokken tarayıcı sorusuna bağlanır', () => {
    const sor = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const sil = vi.fn()
    render(<RowMenu acik konum={{ x: 0, y: 0 }} eylemler={[{ ad: 'Sil', onay: true, onClick: sil }]} />)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sil' }))
    expect(sor).toHaveBeenCalled()
    expect(sil).not.toHaveBeenCalled()
    sor.mockRestore()
  })
})

describe('SpecGrid', () => {
  it('yalnız dolu değerler çizilir (boş satır yok); axe 0', async () => {
    const { container } = render(
      <SpecGrid satirlar={[{ ad: 'Motor', v: 'EC' }, { ad: 'Güç', v: 0 }, { ad: 'Boş', v: '' }, { ad: 'Yok', v: null }]} />,
    )
    expect(screen.getByText('Motor')).toBeTruthy()
    expect(screen.getByText('Güç')).toBeTruthy()
    expect(screen.queryByText('Boş')).toBeNull()
    expect(screen.queryByText('Yok')).toBeNull()
    expect((await axe(container)).violations).toEqual([])
  })

  it('liste kipinde değer bağlantı olabilir; hiç dolu değer yoksa çizmez', () => {
    const onClick = vi.fn()
    const { container, rerender } = render(<SpecGrid liste satirlar={[{ ad: 'Sipariş', v: 'SP-1', onClick }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'SP-1' }))
    expect(onClick).toHaveBeenCalledTimes(1)
    rerender(<SpecGrid liste satirlar={[{ ad: 'Sipariş', v: null }]} />)
    expect(container.firstChild).toBeNull()
  })
})

const ZINCIR = [
  { durum: 'tamam' as const, ad: 'Teklif', durumAd: 'Kabul', belgeler: [{ id: 't1', no: 'TK-1', ac: () => {} }] },
  { durum: 'sirada' as const, ad: 'Sipariş', durumAd: 'Sırada', belgeler: [{ id: 's1', no: 'SP-1', ac: () => {} }, { id: 's2', no: 'SP-2', ac: () => {} }] },
  { durum: 'bos' as const, ad: 'Fatura', durumAd: 'Yok' },
]

describe('ZincirNoktalari', () => {
  it('belgeli zincir tek düğme olarak çizilir, basınca belge menüsü açılır; axe 0', async () => {
    const { container } = render(<ZincirNoktalari zincir={ZINCIR} belgeleriGosterAd="belgeleri göster" />)
    fireEvent.click(screen.getByRole('button', { name: /belgeleri göster/ }))
    expect(screen.getByRole('menu')).toBeTruthy()
    expect(screen.getAllByRole('menuitem').length).toBeGreaterThanOrEqual(3)
    expect((await axe(container)).violations).toEqual([])
  })

  it('kip a: her adım ayrı düğme, belgesiz adım basılmaz', () => {
    render(<ZincirNoktalari zincir={ZINCIR} kip="a" />)
    const dugmeler = screen.getAllByRole('button')
    expect(dugmeler).toHaveLength(3)
    expect((dugmeler[2] as HTMLButtonElement).disabled).toBe(true)
  })

  it('belgeler hiç verilmediyse yalnız durum görseli (resim rolü); boş zincirde çizmez', () => {
    const { container, rerender } = render(<ZincirNoktalari zincir={[{ durum: 'tamam', ad: 'Teklif', durumAd: 'Kabul' }]} />)
    expect(screen.getByRole('img', { name: 'Teklif: Kabul' })).toBeTruthy()
    rerender(<ZincirNoktalari zincir={[]} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('ZincirDugmeleri', () => {
  it('belgesi olan adım sayaçlı düğme olur; tek belge doğrudan açılır; axe 0', async () => {
    const ac = vi.fn()
    const zincir = [{ durum: 'tamam' as const, ad: 'Sipariş', durumAd: 'Var', belgeler: [{ id: 's1', no: 'SP-1', ac }] }, ...ZINCIR.slice(2)]
    const { container } = render(<ZincirDugmeleri zincir={zincir} etiket="Belge zinciri" />)
    fireEvent.click(screen.getByRole('button', { name: /Sipariş/ }))
    expect(ac).toHaveBeenCalledTimes(1)
    expect((await axe(container)).violations).toEqual([])
  })

  it('belgesi olan adım yoksa hiçbir şey çizmez', () => {
    const { container } = render(<ZincirDugmeleri zincir={[{ durum: 'bos', ad: 'Fatura', durumAd: 'Yok' }]} />)
    expect(container.firstChild).toBeNull()
  })
})

describe('BarChart', () => {
  const SERILER = [{ id: 'teklif', ad: 'Teklif' }, { id: 'siparis', ad: 'Sipariş' }]
  const NOKTALAR = [
    { id: 'k', ad: 'Kas', uzunAd: 'Kasım 2026', degerler: { teklif: 600, siparis: 300 } },
    { id: 'a', ad: 'Ara', degerler: { teklif: 200, siparis: 0 } },
  ]

  it('figür ve gizli veri tablosu birlikte; tablo hücreleri biçimli değerdir; axe 0', async () => {
    const { container } = render(<BarChart etiket="Aylık tutar" seriler={SERILER} noktalar={NOKTALAR} noktaAd="Ay" bicim={(v) => `${v} TL`} />)
    expect(screen.getByLabelText('Aylık tutar')).toBeTruthy()
    expect(screen.getByRole('cell', { name: '600 TL' })).toBeTruthy()
    expect(screen.getByRole('rowheader', { name: 'Kasım 2026' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('bütün değerler 0 ise grafik yerine boş durum yazısı', () => {
    render(<BarChart etiket="Aylık tutar" seriler={SERILER} noktalar={[{ id: 'k', ad: 'Kas', degerler: { teklif: 0, siparis: 0 } }]} bos="Veri yok" />)
    expect(screen.getByText('Veri yok')).toBeTruthy()
  })
})

const KOLONLAR = [{ marka: 'Vortice', kisa: 'Lineo', tam: 'Vortice Lineo' }, { kisa: 'Quiet', onAc: () => {} }]
const SATIRLAR = [
  { ad: 'Debi', birim: 'm³/h', degerler: ['260–2.890', '300'], grup: 'Performans' },
  { ad: 'Güç', birim: 'W', degerler: [null, null] },
  { ad: 'Ses', birim: 'dB(A)', degerler: ['32', undefined] },
]

describe('CompareTable', () => {
  it('başlık, değer ve satır adları; hiç değeri olmayan satır çizilmez (K7); axe 0', async () => {
    const { container } = render(<CompareTable kolonlar={KOLONLAR} satirlar={SATIRLAR} not="Aralıklar katalogdan." />)
    expect(screen.getByText('Debi')).toBeTruthy()
    expect(screen.getByText('260–2.890')).toBeTruthy()
    expect(screen.queryByText('Güç')).toBeNull()
    expect(screen.getByText('Aralıklar katalogdan.')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('kart içi kip ve mobil dar sütun kipi hatasız çizilir', () => {
    const { container, rerender } = render(<CompareTable kartIci kolonlar={KOLONLAR} satirlar={SATIRLAR} secili={0} seciliEtiket="bu model" />)
    expect(container.querySelector('[data-ic-kart]')).toBeTruthy()
    rerender(<CompareTable kartIci mobil kolonlar={KOLONLAR} satirlar={SATIRLAR} secili={0} seciliEtiket="bu model" />)
    expect(screen.getByText('bu model')).toBeTruthy()
  })

  it('VE-152/153: kart içi tabloda genişlik değişimi (masaüstü → mobil ≤4 → mobil 5+ → masaüstü) kanca sırasını bozmaz (React #300/#310 yok)', () => {
    const hata = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const BES = ['A', 'B', 'C', 'D', 'E'].map((kisa) => ({ kisa, onAc: () => {} }))
      const SATIR_BES = [{ ad: 'Debi', degerler: ['1', '2', '3', '4', '5'] }]
      const ciz = (mobil: boolean, bes: boolean) => (
        <CompareTable kartIci mobil={mobil} kolonlar={bes ? BES : KOLONLAR} satirlar={bes ? SATIR_BES : SATIRLAR} secili={0} seciliEtiket="bu model" />
      )
      const { container, rerender } = render(ciz(false, false))
      expect(container.querySelector('[data-ic-kart]')).toBeTruthy()
      rerender(ciz(true, false))
      expect(screen.getByText('bu model')).toBeTruthy()
      rerender(ciz(true, true))
      expect(container.querySelector('table, [role="table"]')).toBeTruthy()
      rerender(ciz(false, true))
      rerender(ciz(false, false))
      expect(container.querySelector('[data-ic-kart]')).toBeTruthy()
      expect(hata).not.toHaveBeenCalled()
    } finally {
      hata.mockRestore()
    }
  })

  it('TSR-170: tablo sığınca (sticky başlık) sütun başlıkları opak yüzey taşır; saydam kalıp satırları üstüne bindirmez', () => {
    class GozlemciSahte { observe() {} disconnect() {} unobserve() {} }
    vi.stubGlobal('ResizeObserver', GozlemciSahte)
    try {
      const KARTLI = [{ marka: 'Vortice', kisa: 'Lineo', kod: 'L-1', eylemler: [{ ad: 'Çıkar', onClick: () => {}, tur: 'kaldir' as const }] }, { kisa: 'Quiet', foto: '/a.png' }]
      for (const kolonlar of [KOLONLAR, KARTLI]) {
        const { container, unmount } = render(<CompareTable kartIci kolonlar={kolonlar} satirlar={SATIRLAR} />)
        const basliklar = Array.from(container.querySelectorAll<HTMLElement>('thead th[scope=col]')).filter((th) => th.style.position === 'sticky')
        expect(basliklar.length).toBeGreaterThan(0)
        for (const th of basliklar) {
          expect(th.style.background).toContain('surface-card')
          expect(th.style.background).not.toBe('transparent')
        }
        unmount()
      }
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('bütün kipler (kart içi, model kartı, mobil, mobil 5+) tablo anlamını korur; axe 0', async () => {
    const BES = ['A', 'B', 'C', 'D', 'E'].map((kisa) => ({ kisa, onAc: () => {} }))
    const KARTLI = [{ marka: 'Vortice', kisa: 'Lineo', kod: 'L-1', eylemler: [{ ad: 'Çıkar', onClick: () => {}, tur: 'kaldir' as const }, { ad: 'Teklif', onClick: () => {} }] }, { kisa: 'Quiet', foto: '/a.png' }]
    const SATIRLAR2 = [...SATIRLAR, { ad: 'Ağırlık', degerler: ['4', '5'], grup: 'Mekanik' }]
    const kipler = [
      <CompareTable key="1" kartIci kolonlar={KOLONLAR} satirlar={SATIRLAR2} secili={0} seciliEtiket="bu model" />,
      <CompareTable key="2" kartIci kolonlar={KARTLI} satirlar={SATIRLAR2} />,
      <CompareTable key="3" kartIci mobil kolonlar={KOLONLAR} satirlar={SATIRLAR2} secili={1} seciliEtiket="bu model" />,
      <CompareTable key="4" kartIci mobil kolonlar={BES} satirlar={[{ ad: 'Debi', degerler: ['1', '2', '3', '4', '5'] }]} secili={1} seciliEtiket="bu model" />,
      <CompareTable key="5" kolonlar={KOLONLAR} satirlar={SATIRLAR2} dil="EN" />,
    ]
    for (const kip of kipler) {
      const { container, unmount } = render(kip)
      expect(container.querySelector('table > thead > tr > th[scope=col]')).toBeTruthy()
      expect((await axe(container)).violations).toEqual([])
      unmount()
    }
  })

  /* TSR-105: gerçek table yapısı (display: contents + role=row sarmalayıcıları yerine). Beş kip aynı sözleşmeyi taşır. */
  const BES_KOLON = ['A', 'B', 'C', 'D', 'E'].map((kisa) => ({ kisa, onAc: () => {} }))
  const KARTLI_KOLON = [{ marka: 'Vortice', kisa: 'Lineo', kod: 'L-1', eylemler: [{ ad: 'Çıkar', onClick: () => {}, tur: 'kaldir' as const }, { ad: 'Teklif', onClick: () => {} }] }, { kisa: 'Quiet', foto: '/a.png' }]
  const SATIR_G = [...SATIRLAR, { ad: 'Ağırlık', degerler: ['4', '5'], grup: 'Mekanik' }]
  const BES_SATIR = [{ ad: 'Debi', degerler: ['1', '2', '3', '4', '5'] }]
  const KIPLER: Array<[string, React.ReactElement]> = [
    ['varsayılan', <CompareTable kolonlar={KOLONLAR} satirlar={SATIR_G} />],
    ['varsayılan EN', <CompareTable kolonlar={KOLONLAR} satirlar={SATIR_G} dil="EN" />],
    ['kart içi', <CompareTable kartIci kolonlar={KOLONLAR} satirlar={SATIR_G} secili={0} seciliEtiket="bu model" />],
    ['model kartı', <CompareTable kartIci kolonlar={KARTLI_KOLON} satirlar={SATIR_G} />],
    ['mobil', <CompareTable kartIci mobil kolonlar={KOLONLAR} satirlar={SATIR_G} secili={1} seciliEtiket="bu model" />],
    ['mobil 5+', <CompareTable kartIci mobil kolonlar={BES_KOLON} satirlar={BES_SATIR} secili={1} seciliEtiket="bu model" />],
  ]

  it('mobil 5+: her model kendi tablosunda ve her tablonun erişilebilir adı model adıdır (adsız tablo yok)', () => {
    const { container } = render(<CompareTable kartIci mobil kolonlar={BES_KOLON} satirlar={BES_SATIR} secili={1} />)
    const adlar = Array.from(container.querySelectorAll('table')).map((t) => t.getAttribute('aria-label'))
    expect(adlar).toEqual(['A', 'B', 'C', 'D', 'E'])
  })

  it.each(KIPLER)('%s: table > thead > tr > th[scope] ve tbody > tr > (th[scope=row|rowgroup] | td) yapısı', (_ad, kip) => {
    const { container } = render(kip)
    const tablolar = container.querySelectorAll('table')
    expect(tablolar.length).toBeGreaterThan(0)
    for (const t of Array.from(tablolar)) {
      const basliklar = t.querySelectorAll(':scope > thead > tr > th')
      expect(basliklar.length).toBeGreaterThan(0)
      for (const th of Array.from(basliklar)) expect(['col', 'colgroup']).toContain(th.getAttribute('scope'))
      const govdeSatir = t.querySelectorAll(':scope > tbody > tr')
      expect(govdeSatir.length).toBeGreaterThan(0)
      for (const tr of Array.from(govdeSatir)) {
        expect(tr.children.length).toBeGreaterThan(0)
        for (const h of Array.from(tr.children)) {
          if (h.tagName === 'TH') expect(['row', 'rowgroup']).toContain(h.getAttribute('scope'))
          else expect(h.tagName).toBe('TD')
        }
      }
    }
  })

  it.each(KIPLER)('%s: gereksiz ARIA rolü yok (native table anlamı yeter)', (_ad, kip) => {
    const { container } = render(kip)
    expect(container.querySelectorAll('[role]')).toHaveLength(0)
  })

  it('masaüstü kiplerinde her veri satırı sütun sayısı kadar td taşır; satır adı th[scope=row]', () => {
    for (const kip of [<CompareTable key="a" kolonlar={KOLONLAR} satirlar={SATIR_G} />, <CompareTable key="b" kartIci kolonlar={KOLONLAR} satirlar={SATIR_G} />]) {
      const { container, unmount } = render(kip)
      const veri = Array.from(container.querySelectorAll('tbody > tr')).filter((tr) => tr.querySelector('th[scope=row]'))
      expect(veri).toHaveLength(3) // Debi, Ses, Ağırlık; Güç hiç değeri olmadığı için çizilmez (K7)
      for (const tr of veri) expect(tr.querySelectorAll(':scope > td')).toHaveLength(2)
      unmount()
    }
  })

  it('satır grubu başlığı th[scope=rowgroup] ve tüm sütunları kaplar', () => {
    const { container } = render(<CompareTable kolonlar={KOLONLAR} satirlar={SATIR_G} />)
    const g = container.querySelector('th[scope=rowgroup]')
    expect(g?.textContent).toBe('Performans')
    expect(g?.getAttribute('colspan')).toBe('3')
  })

  it('görünmez özellik başlığı: dile göre varsayılan ve ozellikEtiketi', () => {
    const tr = render(<CompareTable kolonlar={KOLONLAR} satirlar={SATIRLAR} />)
    expect(tr.container.querySelector('thead th')?.textContent).toBe('Özellik')
    tr.unmount()
    const en = render(<CompareTable kolonlar={KOLONLAR} satirlar={SATIRLAR} dil="EN" />)
    expect(en.container.querySelector('thead th')?.textContent).toBe('Feature')
    en.unmount()
    const ozel = render(<CompareTable kartIci kolonlar={KOLONLAR} satirlar={SATIRLAR} ozellikEtiketi="Teknik alan" />)
    expect(ozel.container.querySelector('thead th')?.textContent).toBe('Teknik alan')
  })

  it('eylem düğmeleri başlık hücresinde button olarak kalır', () => {
    render(<CompareTable kartIci kolonlar={KARTLI_KOLON} satirlar={SATIR_G} />)
    const th = screen.getByRole('button', { name: 'Çıkar' }).closest('th')
    expect(th?.getAttribute('scope')).toBe('col')
    expect(screen.getByRole('button', { name: 'Teklif' }).closest('th')).toBe(th)
  })

  it('mobil kipte değer hücreleri sütun ve satır başlığına headers ile bağlanır', () => {
    const { container } = render(<CompareTable kartIci mobil kolonlar={KOLONLAR} satirlar={SATIRLAR} />)
    const td = container.querySelector('tbody td')
    const ids = (td?.getAttribute('headers') ?? '').split(' ')
    expect(ids).toHaveLength(2)
    for (const id of ids) expect(container.ownerDocument.getElementById(id)?.tagName).toBe('TH')
  })

  it('kaynakta display: contents ve ARIA tablo rolü kalmadı', () => {
    const kaynak = readFileSync(resolve(process.cwd(), 'components/ds/data/CompareTable.tsx'), 'utf8')
    expect(kaynak).not.toMatch(/display\s*:\s*['"]contents['"]/)
    expect(kaynak).not.toMatch(/role=\{?\s*['"](table|row|rowgroup|columnheader|rowheader|cell|grid|gridcell)['"]/)
    expect(kaynak).not.toMatch(/\[role=/)
  })

  it('iki sütundan az ya da dolu satırı olmayan tablo çizilmez', () => {
    const { container, rerender } = render(<CompareTable kolonlar={[KOLONLAR[0]!]} satirlar={SATIRLAR} />)
    expect(container.firstChild).toBeNull()
    rerender(<CompareTable kolonlar={KOLONLAR} satirlar={[{ ad: 'Güç', degerler: [null, null] }]} />)
    expect(container.firstChild).toBeNull()
  })
})

const SUTUNLAR: DataTableSutun[] = [
  { id: 'no', ad: 'No' },
  { id: 'durum', ad: 'Durum' },
  { id: 'tutar', ad: 'Tutar', hiza: 'sag', siralanir: true },
]
const SATIRLAR_DT: DataTableSatir[] = [
  { id: 'a', pano: 'taslak', hucreler: { no: 'TK-1', durum: { rozetler: [{ ad: 'Taslak' }] }, tutar: '₺100,00' }, panoKart: { no: 'TK-1', musteri: 'Acme', tutar: '₺100,00' } },
  { id: 'b', pano: 'kabul', hucreler: { no: 'TK-2', durum: { rozetler: [{ ad: 'Kabul' }] }, tutar: '₺250,00' }, panoKart: { no: 'TK-2', musteri: 'Beta', tutar: '₺250,00' } },
]
const METIN_DT = { 'dt.sutunlar': 'Sütunlar', 'dt.eylemler': 'Eylemler', 'dt.hepsini-sec': 'Hepsini seç', 'dt.satir-sec': 'Satırı seç', 'dt.satir-sec-ad': '{a} seç', 'dt.secili-n': '{n} seçili', 'dt.secili-yok': 'Seçili kayıt yok', 'dt.toplu': 'Toplu işlemler', 'dt.secimi-kaldir': 'Seçimi kaldır', 'dt.islemler': 'İşlemler' }

describe('DataTable', () => {
  it('başlık ve satırlar tablo olarak çizilir, satır seçilince bildirir; axe 0', async () => {
    const onSecili = vi.fn()
    const { container } = render(<DataTable etiket="Teklifler" sutunlar={SUTUNLAR} satirlar={SATIRLAR_DT} secili={[]} onSecili={onSecili} metin={METIN_DT} />)
    expect(screen.getByRole('table', { name: 'Teklifler' })).toBeTruthy()
    expect(screen.getByText('TK-2')).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox', { name: 'TK-1 seç' }))
    expect(onSecili).toHaveBeenCalledWith(['a'])
    expect((await axe(container)).violations).toEqual([])
  })

  it('sabit düzende bütün sütunlar genişlikliyse esnek %100 almaz; artan yer seçim sütunu dahil oransal dağılır (prototip: esneksiz)', () => {
    const tam: DataTableSutun[] = [
      { id: 'no', ad: 'No', esnek: true, genislik: 'var(--tablo-ilk)' },
      { id: 'durum', ad: 'Durum', genislik: 'var(--sutun-rozet)' },
      { id: 'tutar', ad: 'Tutar', hiza: 'sag', genislik: 'var(--sutun-kisa)' },
    ]
    const { container } = render(<DataTable etiket="Teklifler" sutunlar={tam} satirlar={SATIRLAR_DT} secili={[]} onSecili={() => {}} metin={METIN_DT} />)
    const tablo = screen.getByRole('table', { name: 'Teklifler' }) as HTMLTableElement
    expect(tablo.style.tableLayout).toBe('fixed')
    const basliklar = Array.from(container.querySelectorAll('thead th')) as HTMLElement[]
    expect(basliklar.map((th) => th.style.width)).toEqual(['var(--hedef-min)', 'var(--tablo-ilk)', 'var(--sutun-rozet)', 'var(--sutun-kisa)'])
    // Prototip seçim th'si içerik-kutusu: genişlik 36 + dolgu = 44,4 taban; sabit düzende artan pay buna göre dağılır (Talepler 70,8 / 85,6).
    expect(basliklar[0]?.style.boxSizing).toBe('content-box')
  })

  it('genişliksiz sütun varsa esnek sütun %100 kalır (kısmi genişlikli çağıranlar değişmez)', () => {
    const kismi: DataTableSutun[] = [
      { id: 'no', ad: 'No', esnek: true, genislik: 'var(--tablo-ilk)' },
      { id: 'durum', ad: 'Durum', genislik: 'var(--sutun-rozet)' },
      { id: 'tutar', ad: 'Tutar', hiza: 'sag' },
    ]
    const { container } = render(<DataTable etiket="Teklifler" sutunlar={kismi} satirlar={SATIRLAR_DT} secili={[]} onSecili={() => {}} metin={METIN_DT} />)
    const basliklar = Array.from(container.querySelectorAll('thead th')) as HTMLElement[]
    expect(basliklar[1]?.style.width).toBe('100%')
  })

  it('bağlantı hücresi (TSR-304d): altDugmede alt satırı düğmenin İÇİNE alır, vurgu="duz" 400 ve alt çizgisiz; varsayılan değişmez', () => {
    const satir = (b: { altDugmede?: boolean; vurgu?: 'altCizgi' | 'duz' }): DataTableSatir[] => [{ id: 'a', hucreler: { no: { baglanti: { ad: 'Ali', alt: 'TL-1 · Acme', onClick: () => {}, ...b } }, durum: 'x', tutar: '1' } }]
    const dugme = (c: HTMLElement) => c.querySelector('[data-dt-baglanti] button') as HTMLElement
    const a = render(<DataTable etiket="T" sutunlar={SUTUNLAR} satirlar={satir({})} metin={METIN_DT} />)
    expect(dugme(a.container).querySelector('[data-dt-baglanti-alt]')).toBeNull()
    expect(dugme(a.container).style.textDecoration).toBe('underline')
    expect(a.container.querySelector('[data-dt-baglanti-alt]')).not.toBeNull()
    cleanup()
    const b = render(<DataTable etiket="T" sutunlar={SUTUNLAR} satirlar={satir({ altDugmede: true, vurgu: 'duz' })} metin={METIN_DT} />)
    expect(dugme(b.container).querySelector('[data-dt-baglanti-alt]')?.textContent).toBe('TL-1 · Acme')
    // Prototip Talepler "Talep eden" ölçümü (1604): düğme 400, ad aralığı 600, alt satır 400, alt çizgi yok.
    expect(dugme(b.container).style.fontWeight).toBe('400')
    expect((dugme(b.container).firstElementChild as HTMLElement).style.fontWeight).toBe('600')
    expect(dugme(b.container).style.textDecoration).toBe('none')
  })

  it('telefon kartında (mobil) ilk hücre bağlantı düğmesi GERÇEK 44 yüksekliktir (prototip Talepler 375: düğme 44, kart +8,9); masaüstü tablo satırında negatif kenar boşluğu kalır', () => {
    const satir: DataTableSatir[] = [{ id: 'a', hucreler: { no: { baglanti: { ad: 'Ali', alt: 'TL-1', onClick: () => {}, altDugmede: true, vurgu: 'duz' } }, durum: 'x', tutar: '1' } }]
    const m = render(<DataTable etiket="T" mobil sutunlar={SUTUNLAR} satirlar={satir} metin={METIN_DT} />)
    const kart = m.container.querySelector('[data-dt-baglanti] button') as HTMLElement
    expect(kart.style.minHeight).toBe('var(--hedef-dokunma, 44px)')
    expect(kart.style.marginBlock).toBe('')
    cleanup()
    const t = render(<DataTable etiket="T" sutunlar={SUTUNLAR} satirlar={satir} metin={METIN_DT} />)
    const tablo = t.container.querySelector('[data-dt-baglanti] button') as HTMLElement
    expect(tablo.style.minHeight).toBe('')
    expect(tablo.style.marginBlock).not.toBe('')
  })

  it('rozet gorunum="cerceve": panel yeni görünümünde (G2) de ince kenarlı şeffaf çip; varsayılan dolu hap', () => {
    document.documentElement.dataset.gorsel = '2'
    const kabuk = document.createElement('div')
    kabuk.setAttribute('data-panel-shell', '')
    document.body.appendChild(kabuk)
    const satir = (gorunum?: 'otomatik' | 'cerceve'): DataTableSatir[] => [{ id: 'a', hucreler: { no: 'x', durum: { rozetler: [{ ad: 'Yeni', sinif: 'hukum', gorunum }] }, tutar: '1' } }]
    const chip = (c: HTMLElement) => c.querySelector('[data-rozet]') as HTMLElement
    const a = render(<DataTable etiket="T" sutunlar={SUTUNLAR} satirlar={satir('cerceve')} metin={METIN_DT} />)
    expect(chip(a.container).style.background).toBe('transparent')
    expect(chip(a.container).style.borderRadius).toBe('var(--radius-kucuk)')
    cleanup()
    const b = render(<DataTable etiket="T" sutunlar={SUTUNLAR} satirlar={satir()} metin={METIN_DT} />)
    expect(chip(b.container).style.background).not.toBe('transparent')
    kabuk.remove()
    delete document.documentElement.dataset.gorsel
  })

  it('eksik sözlük anahtarı ⟦anahtar⟧ çizer; sözlük hiç yokken boş yazı', () => {
    const { rerender } = render(<DataTable etiket="Teklifler" sutunlar={SUTUNLAR} satirlar={SATIRLAR_DT} secili={[]} onSecili={() => {}} metin={{ 'dt.sutunlar': 'Sütunlar' }} />)
    expect(screen.getByRole('checkbox', { name: '⟦dt.hepsini-sec⟧' })).toBeTruthy()
    rerender(<DataTable etiket="Teklifler" sutunlar={SUTUNLAR} satirlar={SATIRLAR_DT} secili={[]} onSecili={() => {}} />)
    expect(screen.queryByText(/⟦/)).toBeNull()
  })

  it('bağlantı hücresi (TSR-265): basınca yalnız kendi eylemi çalışır, satırı açmaz ve hızlı bakışı tetiklemez; ilk sütunda onSatir düğmesine sarılmaz; axe 0', async () => {
    vi.useFakeTimers()
    const ac = vi.fn(), onSatir = vi.fn(), onBak = vi.fn()
    const satirlar: DataTableSatir[] = [{ id: 'a', hucreler: { no: { baglanti: { ad: 'TK-1', onClick: ac, ipucu: 'Ürünü aç' } }, durum: { baglanti: { ad: 'Acme', onClick: () => {} } }, tutar: '₺1' } }]
    const { container } = render(<DataTable etiket="Bağlantılar" sutunlar={SUTUNLAR} satirlar={satirlar} onSatir={onSatir} onBak={onBak} metin={METIN_DT} />)
    const dugme = screen.getByRole('button', { name: 'TK-1' })
    expect(dugme.closest('button')?.querySelector('button')).toBeNull()
    expect(dugme.getAttribute('title')).toBe('Ürünü aç')
    fireEvent.click(dugme)
    fireEvent.doubleClick(dugme)
    vi.advanceTimersByTime(400)
    expect(ac).toHaveBeenCalledTimes(1)
    expect(onSatir).not.toHaveBeenCalled()
    expect(onBak).not.toHaveBeenCalled()
    vi.useRealTimers()
    expect((await axe(container)).violations).toEqual([])
  })

  it('bağlantı hücresi (TSR-304): görünür ölçü satırı şişirmez (min-height yok), basma alanı dolgu ve eşit eksi kenar boşluğuyla tamamlanır; alt satırlı hücrede de', () => {
    const satirlar: DataTableSatir[] = [{ id: 'a', hucreler: { no: { baglanti: { ad: 'TK-1', alt: 'AB12 · Firma', onClick: () => {} } }, durum: 'Açık', tutar: '₺1' } }]
    render(<DataTable etiket="Bağlantılar" sutunlar={SUTUNLAR} satirlar={satirlar} metin={METIN_DT} />)
    const dugme = screen.getByRole('button', { name: 'TK-1' })
    expect(dugme.style.minHeight).toBe('')
    const stil = dugme.getAttribute('style') ?? ''
    const dolgu = /padding-block:\s*([^;]+);/.exec(stil)?.[1]
    const kenar = /margin-block:\s*([^;]+);/.exec(stil)?.[1]
    expect(dolgu).toContain('--hedef-min')
    expect(kenar).toContain('--hedef-min')
    expect(kenar?.startsWith('calc(-1 *')).toBe(true)
    expect(dugme.style.minWidth).toBe('var(--hedef-min)')
    expect(screen.getByText('AB12 · Firma').getAttribute('data-dt-baglanti-alt')).not.toBeNull()
  })

  it('satır yokken boş durum yazısı ve düğmesi; hata yolu: hücre değeri boşsa kutu çizilmez', () => {
    const onClick = vi.fn()
    render(<DataTable etiket="Teklifler" sutunlar={SUTUNLAR} satirlar={[]} bos="Kayıt yok" bosEylem={{ ad: 'Yeni teklif', onClick }} />)
    expect(screen.getByText('Kayıt yok')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Yeni teklif' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('satıra tıklayınca onBak, "⋯" ile eylem menüsü açılır; axe 0', async () => {
    const { container } = render(
      <DataTable etiket="Teklifler" sutunlar={SUTUNLAR} satirlar={SATIRLAR_DT} metin={METIN_DT} eylemler={() => [{ ad: 'Aç', onClick: () => {} }]} />,
    )
    fireEvent.click(screen.getAllByRole('button', { name: 'Eylemler' })[0]!)
    expect(screen.getByRole('menu')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })

  it('mobilde satırlar kart listesi, kart kipi ve pano kipi hatasız çizilir', () => {
    const { container, rerender } = render(<DataTable etiket="Teklifler" mobil sutunlar={SUTUNLAR} satirlar={SATIRLAR_DT} metin={METIN_DT} />)
    expect(container.querySelector('[data-dt-kartlar]')).toBeTruthy()
    rerender(<DataTable etiket="Teklifler" kip="kart" sutunlar={SUTUNLAR} satirlar={SATIRLAR_DT} metin={METIN_DT} />)
    expect(container.querySelector('[data-dt-kartlar]')).toBeTruthy()
    rerender(
      <DataTable etiket="Pano" kip="pano" sutunlar={SUTUNLAR} satirlar={SATIRLAR_DT} metin={METIN_DT} pano={{ sutunlar: [{ id: 'taslak', ad: 'Taslak' }, { id: 'kabul', ad: 'Kabul' }] }} />,
    )
    expect(container.querySelector('[data-dt-pano]')).toBeTruthy()
  })

  it('kartGizle: işaretli sütun kartta (mobil ve kart kipi) yazılmaz, tabloda çizilir; işaret yoksa davranış aynı', () => {
    const sut = [
      { id: 'no', ad: 'No' },
      { id: 'a', ad: 'Alan A', hiza: 'sag' as const },
      { id: 'b', ad: 'Alan B', hiza: 'sag' as const, kartGizle: true },
    ]
    const sat = [{ id: 'r1', hucreler: { no: 'X-1', a: 'AAA', b: 'BBB' } }]
    const { container, rerender } = render(<DataTable etiket="T" mobil sutunlar={sut} satirlar={sat} metin={METIN_DT} />)
    expect(container.textContent).toContain('AAA')
    expect(container.textContent).not.toContain('BBB')
    rerender(<DataTable etiket="T" kip="kart" sutunlar={sut} satirlar={sat} metin={METIN_DT} />)
    expect(container.textContent).not.toContain('BBB')
    rerender(<DataTable etiket="T" sutunlar={sut} satirlar={sat} metin={METIN_DT} />)
    expect(within(screen.getByRole('table')).getByText('BBB')).toBeTruthy()
    rerender(<DataTable etiket="T" mobil sutunlar={sut.map((s) => ({ ...s, kartGizle: undefined }))} satirlar={sat} metin={METIN_DT} />)
    expect(container.textContent).toContain('BBB')
  })

  it('gorselKutu: adres yokken boş görsel kutusu çizilir; gorselKutu yoksa kutu çizilmez (varsayılan değişmez)', () => {
    const sut = [{ id: 'ad', ad: 'Model' }]
    const { container, rerender } = render(<DataTable etiket="T" sutunlar={sut} satirlar={[{ id: 'r', hucreler: { ad: { ana: 'Fan', alt: 'K1', gorselKutu: true } } }]} metin={METIN_DT} />)
    expect(container.querySelector('[data-dt-gorsel-kutu]')).toBeTruthy()
    expect(screen.getByText('Fan')).toBeTruthy()
    rerender(<DataTable etiket="T" sutunlar={sut} satirlar={[{ id: 'r', hucreler: { ad: { ana: 'Fan', alt: 'K1' } } }]} metin={METIN_DT} />)
    expect(container.querySelector('[data-dt-gorsel-kutu]')).toBeNull()
  })

  it('toplam satırı yalnız satır varken çizilir; sütun yoksa gizlenen yazısı çıkmaz', () => {
    const { container, rerender } = render(<DataTable etiket="Teklifler" sutunlar={SUTUNLAR} satirlar={SATIRLAR_DT} toplam={{ tutar: '₺350,00' }} />)
    expect(container.querySelector('[data-dt-toplam]')).toBeTruthy()
    rerender(<DataTable etiket="Teklifler" sutunlar={SUTUNLAR} satirlar={[]} toplam={{ tutar: '₺350,00' }} />)
    expect(container.querySelector('[data-dt-toplam]')).toBeNull()
  })
})

describe('PanoKart ve PanoGorunum', () => {
  const rozet = ({ rozetler }: { rozetler: Array<{ ad: string }> }) => <span>{rozetler.map((r) => r.ad).join(', ')}</span>
  const sagTik = () => undefined

  it('PanoKart: numara, müşteri ve tutar; basınca satırı açar; axe 0', async () => {
    const onSatir = vi.fn()
    const { container } = render(<ul><PanoKart r={SATIRLAR_DT[0]!} onSatir={onSatir} sagTik={sagTik} rozet={rozet} /></ul>)
    expect(screen.getByText('Acme')).toBeTruthy()
    fireEvent.click(screen.getByRole('listitem'))
    expect(onSatir).toHaveBeenCalledWith('a')
    expect((await axe(container)).violations).toEqual([])
  })

  it('PanoKart telefon kalıbı ve kart kipi aynı veriyi çizer', () => {
    const { rerender } = render(<ul><PanoKart r={SATIRLAR_DT[1]!} telKip sagTik={sagTik} rozet={rozet} /></ul>)
    expect(screen.getByText('Beta')).toBeTruthy()
    rerender(<ul><PanoKart r={SATIRLAR_DT[1]!} kartKip sagTik={sagTik} rozet={rozet} /></ul>)
    expect(screen.getByText('Beta')).toBeTruthy()
  })

  it('PanoGorunum: sütun başına bölge, kart sütununda; axe 0', async () => {
    const { container } = render(
      <PanoGorunum
        kokRef={() => {}}
        pano={{ sutunlar: [{ id: 'taslak', ad: 'Taslak' }, { id: 'kabul', ad: 'Kabul' }] }}
        satirlar={SATIRLAR_DT}
        etiket="Teklif panosu"
        sagTik={sagTik}
        eskiKart={() => null}
        rozet={rozet}
        M={(k) => k}
      />,
    )
    expect(screen.getByRole('region', { name: 'Teklif panosu' })).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Taslak' })).toBeTruthy()
    expect(screen.getByText('Beta')).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('VariantPicker', () => {
  const EKSENLER = [
    { id: 'cap', ad: 'Çap (mm)', secenekler: [{ deger: '100', ad: '100' }, { deger: '125', ad: 'Ø125' }] },
    { id: 'motor', ad: 'Motor', secenekler: [{ deger: 'AC', ad: 'AC' }, { deger: 'EC', ad: 'EC' }] },
  ]

  it('eksen başına çip satırı; seçim bildirilir; axe 0', async () => {
    const onSecim = vi.fn()
    const { container } = render(<VariantPicker eksenler={EKSENLER} onSecim={onSecim} />)
    expect(screen.getAllByRole('radiogroup')).toHaveLength(2)
    fireEvent.click(screen.getByRole('radio', { name: /Ø125/ }))
    expect(onSecim).toHaveBeenCalledWith({ cap: '125', motor: 'AC' }, 'cap')
    expect((await axe(container)).violations).toEqual([])
  })

  it('ikiden az seçenekli eksen çizilmez; hiç çizilecek eksen yoksa hiçbir şey çıkmaz', () => {
    const { container } = render(<VariantPicker eksenler={[{ id: 'cap', ad: 'Çap', secenekler: [{ deger: '100', ad: '100' }] }]} />)
    expect(container.firstChild).toBeNull()
  })

  it('tek değerli motor ekseni hiçbir yerleşimde çizilmez (prototip bundle: en az iki seçenek); satır etiketi "Çap · Motor" yine yazılır', () => {
    const tek = [EKSENLER[0]!, { id: 'motor', ad: 'Motor', secenekler: [{ deger: 'AC', ad: 'AC' }] }]
    const { unmount } = render(<VariantPicker eksenler={tek} yerlesim="satir" etiket="Çap · Motor" secim={{ cap: '100', motor: 'AC' }} />)
    expect(screen.getByText('Çap · Motor')).toBeTruthy()
    expect(screen.queryByRole('radio', { name: 'AC' })).toBeNull()
    unmount()
    render(<VariantPicker eksenler={tek} />)
    expect(screen.queryByRole('radio', { name: 'AC' })).toBeNull()
  })

  it('satır yerleşimi: ilk eksen açılır liste, ikinci eksen anahtar; axe 0', async () => {
    const { container } = render(<VariantPicker eksenler={EKSENLER} yerlesim="satir" etiket="Çap · Motor" />)
    fireEvent.click(screen.getByRole('button', { name: 'Çap (mm)' }))
    expect(screen.getByRole('listbox', { name: 'Çap (mm)' })).toBeTruthy()
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('FiyatNot', () => {
  it('onClick varsa bağlantı düğmesi, yoksa düz satır; metin yoksa çizmez', () => {
    const onClick = vi.fn()
    const { container, rerender } = render(<FiyatNot not={{ metin: 'Bayi misiniz? Giriş yapın', onClick }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Bayi misiniz? Giriş yapın' }))
    expect(onClick).toHaveBeenCalledTimes(1)
    rerender(<FiyatNot not={{ metin: 'Bayi fiyatınız ₺100' }} />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Bayi fiyatınız ₺100')).toBeTruthy()
    rerender(<FiyatNot not={{ metin: '' }} />)
    expect(container.firstChild).toBeNull()
    rerender(<FiyatNot />)
    expect(container.firstChild).toBeNull()
  })
})

describe('DataTable · toplu çubuk G2 (OPS-1002, 375)', () => {
  const kur = (genislik: number) => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: genislik })
    document.documentElement.dataset.gorsel = '2'
    const toplu = [{ ad: 'Dışa aktar', onClick: () => {} }, { ad: 'Sil', onClick: () => {}, tehlike: true }]
    const secili = SATIRLAR_DT.map((s) => s.id)
    return render(<DataTable etiket="T" sutunlar={SUTUNLAR} satirlar={SATIRLAR_DT} secili={secili} onSecili={() => {}} toplu={toplu} tumunuSec={{ n: 1306, onClick: () => {} }} metin={{ ...METIN_DT, 'dt.tumunu-sec': 'Süzgece uyan {n} satırın hepsini seç' }} />)
  }
  afterEach(() => {
    delete document.documentElement.dataset.gorsel
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
    cleanup()
  })

  it('telefonda dört öğe (sayaç, hepsini seç, ilk iş, İşlemler) satıra kırılır, tabloyu iter; hiçbir düğme küçülmez ve yazısı tek satır kalır', () => {
    const { container } = kur(375)
    const bar = container.querySelector('[data-dt-toplu2]') as HTMLElement
    expect(bar.style.position).toBe('static')
    expect(bar.style.flexWrap).toBe('wrap')
    expect(bar.style.overflowX).toBe('')
    const dugmeler = [...bar.querySelectorAll('button')].filter((b) => b.getAttribute('aria-label') !== 'Seçimi kaldır')
    expect(dugmeler.map((b) => b.textContent)).toEqual(['Süzgece uyan 1.306 satırın hepsini seç', 'Dışa aktar', 'İşlemler ▾'])
    for (const b of dugmeler) {
      expect(b.style.flex).toMatch(/^(0 0 auto|none)$/)
      expect(b.style.whiteSpace).toBe('nowrap')
    }
  })

  it('masaüstünde (1366) çubuk eskisi gibi: başlığın üstüne biner, yatay kayar, düğmeler küçülmez', () => {
    const { container } = kur(1366)
    const bar = container.querySelector('[data-dt-toplu2]') as HTMLElement
    expect(bar.style.position).toBe('absolute')
    expect(bar.style.flexWrap).toBe('')
    expect(bar.style.overflowX).toBe('auto')
  })
})
