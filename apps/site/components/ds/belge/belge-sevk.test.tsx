import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { SevkIrsaliyesi, type SevkIrsaliyesiVeri } from './SevkIrsaliyesi'
import { ServisIsEmri, type ServisIsEmriVeri } from './ServisIsEmri'
import { UygunsuzlukRaporu, type UygunsuzlukVeri } from './UygunsuzlukRaporu'
import { METIN, SATICI } from './ornek.fikstur'

afterEach(cleanup)

const metinsiz = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ')
const hucreler = (el: Element) => [...el.querySelectorAll('.vh-bc-kalemler tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent))
const ALICI = { unvan: 'Örnek Alıcı Ltd. Şti.', vergiDairesi: 'Örnek', vkn: '0000000000', adres: 'Örnek adres', yetkili: 'Deneme Yetkili', tel: '+90 000 000 00 00' }

const SERVIS: ServisIsEmriVeri = {
  no: 'SV1', tarih: '2026-11-12', durum: 'planlandi', satici: SATICI, alici: ALICI,
  servis: { cihaz: 'Cihaz', model: 'M1', seriNo: 'S-1', kurulum: '2025-09-20', garantiBitis: '2027-09-20', garantide: true, ariza: 'Debi düşük', planTarihi: '2026-11-14', teknisyen: 'Deneme Teknisyen' },
  kalemler: [
    { kod: 'P1', ad: 'Filtre', miktar: 1, birim: 'takım', fiyat: 1450, kdv: 20, bedel: 'bedelsiz' },
    { kod: 'S1', ad: 'Yol', miktar: 1, birim: 'sefer', fiyat: 650, kdv: 20 },
  ],
}

describe('servis iş emri', () => {
  it('garanti satırı "Garanti", toplama yalnız ücretli kalem girer; yapılan boşsa kutu', () => {
    const { container } = render(<ServisIsEmri veri={SERVIS} metin={METIN} />)
    expect(hucreler(container).map((h) => h.slice(3))).toEqual([['1 takım', '–', '–', 'Garanti'], ['1 sefer', '650,00', '%20', '650,00']])
    const s = metinsiz(container)
    expect(s).toContain('Ara toplam650,00')
    expect(s).toContain('Toplam780,00')
    expect(s).toContain('Garanti kapsamında · bitiş 20 Eylül 2027')
    expect(container.querySelector('.vh-bc-bos-kutu')).not.toBeNull()
  })

  it('garanti bitişi açılıştan önceyse bayrak ne derse desin garanti dışıdır; iptal durumu basılır', () => {
    const { container } = render(<ServisIsEmri veri={{ ...SERVIS, durum: 'iptal', servis: { ...SERVIS.servis, garantiBitis: '2025-06-10', yapilan: 'Değişti' } }} metin={METIN} />)
    const s = metinsiz(container)
    expect(s).toContain('Garanti dışı · 10 Haziran 2025 tarihinde bitti')
    expect(s).toContain('İptal edildi · ücretli servis')
    expect(s).toContain('Bedelsiz')
    expect(container.querySelector('.vh-bc-bos-kutu')).toBeNull()
  })

  it('geçersiz fiyat tire; erişilebilir', async () => {
    const { container } = render(<ServisIsEmri veri={{ ...SERVIS, kalemler: [{ ad: 'x', miktar: 1, fiyat: NaN, kdv: 20 }] }} metin={METIN} />)
    expect(metinsiz(container)).toContain('Toplam—')
    expect((await axe(container)).violations).toEqual([])
  })
})

const IRSALIYE: SevkIrsaliyesiVeri = {
  no: 'IRS1', tarih: '2026-09-13', durum: 'kesildi', satici: SATICI, alici: ALICI,
  eBelge: { tip: 'kagit' }, sevk: { tarih: '2026-09-14', saat: '14:30', plaka: '00 AAA 000', sofor: 'Deneme', koli: '3', tasimaTipi: 'kara' },
  bagliBelgeler: [{ tur: 'siparis', no: 'SP1' }],
  kalemler: [
    { kod: 'A', ad: 'Ürün A', miktar: 12 },
    { kod: 'B', ad: 'Ürün B', miktar: 2.5, birim: 'm', gtip: '0000.00', mensei: 'TR' },
  ],
}

describe('sevk irsaliyesi', () => {
  it('fiyatsız; birim başına toplam, kâğıtta plaka ve dayanak, kare kod yok', () => {
    const { container } = render(<SevkIrsaliyesi veri={IRSALIYE} metin={METIN} />)
    const s = metinsiz(container)
    expect(container.querySelector('h1')?.textContent).toBe('Sevk İrsaliyesi')
    expect(s).toContain('2 kalem · 12 adet · 2,5 m')
    expect(s).toContain('GTİP 0000.00 · Menşei TR')
    expect(s).toContain('Sipariş SP1')
    expect(s).toContain('00 AAA 000')
    expect(s).not.toContain('ETTN')
    expect(container.querySelector('.vh-bc-kare')).toBeNull()
  })

  it('e-İrsaliye: ETTN yoksa entegratör notu, kare kod kutusu; metin verilince gerçek kare kod', () => {
    const e = { ...IRSALIYE, eBelge: { tip: 'eirsaliye' as const }, durum: 'reddedildi' as const, sevk: { tasiyici: 'Örnek Taşıyıcı' } }
    const { container, rerender } = render(<SevkIrsaliyesi veri={e} metin={METIN} />)
    expect(container.querySelector('h1')?.textContent).toBe('e‑İrsaliye')
    expect(metinsiz(container)).toContain('[entegratör üretir]')
    expect(metinsiz(container)).toContain('Alıcı tarafından reddedildi')
    expect(metinsiz(container)).toContain('GİB kare kod')
    rerender(<SevkIrsaliyesi veri={{ ...e, eBelge: { tip: 'eirsaliye', kareKodMetni: 'ornek-veri' } }} metin={METIN} />)
    expect(container.querySelector('.vh-bc-kare svg, .vh-bc-kare img')).not.toBeNull()
  })

  it('erişilebilir', async () => {
    const { container } = render(<SevkIrsaliyesi veri={IRSALIYE} metin={METIN} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

const UYGUNSUZLUK: UygunsuzlukVeri = {
  no: 'UR1', tarih: '2026-10-09', cevapTarihi: '2026-10-16', satici: SATICI, duzenleyen: { ad: 'Deneme Kişi', unvan: 'Satınalma' },
  tedarikci: { unvan: 'Örnek Tedarikçi' }, siparisNo: 'SA1', malKabul: { no: 'MK1', irsaliyeNo: 'IRS-1', tarih: '2026-10-09T07:24:00Z' },
  satirlar: [{ kod: 'K', ad: 'Ürün', siparis: 16, gelen: 16, kabul: 14, red: 2, neden: 'Kırık' }],
  bulgu: ['hasar', 'Serbest bulgu'], eylem: ['degistir', 'Serbest eylem'],
}

describe('uygunsuzluk raporu', () => {
  it('seçili kutular işaretli, serbest metin ayrı yazılır', () => {
    const { container } = render(<UygunsuzlukRaporu veri={UYGUNSUZLUK} metin={METIN} dil="tr" />)
    expect(hucreler(container)).toEqual([['1', 'K', 'Ürün', '16', '16', '14', '2', 'Kırık']])
    const isaretli = [...container.querySelectorAll('.vh-bc-secenek')].filter((k) => k.textContent?.startsWith('✓')).map((k) => k.textContent)
    expect(isaretli).toEqual(['✓Taşıma ya da elleçleme hasarı', '✓Etkilenen miktarın değiştirilmesi'])
    expect(metinsiz(container)).toContain('Serbest bulgu')
    expect(metinsiz(container)).toContain('Serbest eylem')
    expect(metinsiz(container)).toContain('9 Ekim 2026, 10:24')
  })

  it('erişilebilir', async () => {
    const { container } = render(<UygunsuzlukRaporu veri={{ ...UYGUNSUZLUK, bulgu: 'eksik', eylem: undefined }} metin={METIN} />)
    expect((await axe(container)).violations).toEqual([])
  })
})
