import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BelgeOnizle } from './BelgeOnizle'
import { EFatura, type EFaturaVeri } from './EFatura'
import { MalKabulFisi, type MalKabulVeri } from './MalKabulFisi'
import { SevkIrsaliyesi, type SevkIrsaliyesiVeri } from './SevkIrsaliyesi'
import { METIN, SATICI } from './ornek.fikstur'
import { ISARET_LACIVERT, ISARET_TAMRENK } from './varlik/isaret'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const metinsiz = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ')
const hucreler = (el: Element) => [...el.querySelectorAll('.vh-bc-kalemler tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent))
const ALICI = { unvan: 'Örnek Alıcı', vergiDairesi: 'Örnek', vkn: '0000000000', adres: 'Örnek adres' }

const fatura = (ek: Record<string, unknown>): EFaturaVeri => ({
  no: 'FTR1', tarih: '2026-09-14', para: 'TRY', satici: SATICI, alici: ALICI,
  kalemler: [{ ad: 'Hizmet', miktar: 1, fiyat: 1000, kdv: 20, tevkifatKod: '603', ...ek }],
})

describe('e-fatura tevkifat oranı', () => {
  it.each(['%70', '7/O', '70', 70, '7/0', '-0,5', '/10', '7/10/2', 1.5])('okunamayan ya da 0..1 dışı %s: toplamlar tire', (oran) => {
    const { container } = render(<EFatura veri={fatura({ tevkifatOran: oran })} metin={METIN} />)
    const s = metinsiz(container)
    expect(s).toContain('Ödenecek tutar—')
    expect(s).toContain('Tevkif edilen KDV− —')
    expect(s).toContain('Vergiler dahil toplam—')
  })

  it.each(['7/10', ' 7 / 10 ', 0.7, '0.7', '0,7'])('%s yüzde yetmiş tevkifat', (oran) => {
    const { container } = render(<EFatura veri={fatura({ tevkifatOran: oran })} metin={METIN} />)
    expect(metinsiz(container)).toContain('Ödenecek tutar1.060,00')
  })

  it.each([undefined, '', '  '])('oran boşken (%j) satırın kendi tevkifat alanı korunur', (oran) => {
    const { container } = render(<EFatura veri={fatura({ tevkifatOran: oran, tevkifat: 0.5 })} metin={METIN} />)
    expect(metinsiz(container)).toContain('Ödenecek tutar1.100,00')
  })

  it('entegratör toplamında kdv dökümü yoksa çökmez', () => {
    const veri = { ...fatura({}), toplam: { ara: 100, genel: 120 } } as unknown as EFaturaVeri
    const { container } = render(<EFatura veri={veri} metin={METIN} />)
    expect(metinsiz(container)).toContain('Ödenecek tutar120,00')
  })
})

const kabulVeri = (siparis: number, oncekiKabul: number, bu: number): MalKabulVeri => ({
  irsaliyeNo: 'IRS-1', kabulZamani: '2026-10-09T07:24:00Z', satici: SATICI, tedarikci: { unvan: 'Örnek Tedarikçi' },
  kalemler: [{ ad: 'Kablo', miktar: siparis, siparis, oncekiKabul, bu }],
}) as unknown as MalKabulVeri

describe('mal kabul kayan nokta', () => {
  it.each([
    [1, 0.9, 0.1],
    [0.8, 0.7, 0.1],
  ])('%s - %s - %s kalan sıfırdır: teslim alındı', (s, o, b) => {
    const { container } = render(<MalKabulFisi veri={kabulVeri(s, o, b)} metin={METIN} dil="tr" />)
    expect(hucreler(container)[0]!.at(-1)).toBe('0')
    expect(metinsiz(container)).toContain('Teslim alındı')
  })
})

describe('sevk irsaliyesi birim adı', () => {
  it('boş birim ile adet tek toplamda birleşir ve satırda aynı ad basılır', () => {
    const veri: SevkIrsaliyesiVeri = {
      no: 'IRS1', tarih: '2026-09-13', durum: 'kesildi', satici: SATICI, alici: ALICI, sevk: {},
      kalemler: [{ ad: 'A', miktar: 12 }, { ad: 'B', miktar: 3, birim: 'adet' }],
    }
    const { container } = render(<SevkIrsaliyesi veri={veri} metin={METIN} dil="en" />)
    expect(metinsiz(container)).toContain('15 ' + METIN['bg.br-adet'])
    expect(hucreler(container).map((h) => h.at(-1))).toEqual([METIN['bg.br-adet'], METIN['bg.br-adet']])
  })
})

describe('önizleme yazdırma', () => {
  it('belge hata sınırına düşerse yazdırılmaz', () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const bas = vi.spyOn(window, 'print').mockImplementation(() => {})
    const { rerender } = render(<BelgeOnizle metin={METIN} tur="fatura" veri={{}} yazdir />)
    act(() => void vi.advanceTimersByTime(5000))
    expect(bas).not.toHaveBeenCalled()
    rerender(<BelgeOnizle metin={METIN} tur="fatura" veri={fatura({})} yazdir />)
    act(() => void vi.advanceTimersByTime(5000))
    expect(bas).toHaveBeenCalledTimes(1)
  })
})

describe('varsayılan marka işareti', () => {
  it.each([
    ['venthub-isaret-tamrenk.svg', ISARET_TAMRENK],
    ['venthub-isaret-lacivert.svg', ISARET_LACIVERT],
  ])('%s dosyasıyla aynıdır (üst veri hariç)', (ad, adres) => {
    /* TSR-126: Windows'ta core.autocrlf=true kopyada dosya CRLF gelir; depodaki (LF) içerik karşılaştırılır */
    const dosya = readFileSync(path.join(process.cwd(), 'components/ds/belge/varlik', ad), 'utf8').replace(/\r\n/g, '\n')
    expect(adres.startsWith('data:image/svg+xml,')).toBe(true)
    expect(decodeURIComponent(adres.slice('data:image/svg+xml,'.length))).toBe(dosya.replace(/<metadata>[\s\S]*?<\/metadata>/, '').trim())
  })
})
