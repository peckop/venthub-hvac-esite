import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { MalKabulFisi, type MalKabulVeri } from './MalKabulFisi'
import { SatinalmaSiparisi, type SatinalmaSiparisiVeri } from './SatinalmaSiparisi'
import { FiyatTeklifiIstegi, type TeklifIstekVeri } from './FiyatTeklifiIstegi'
import { METIN, SATICI } from './ornek.fikstur'

afterEach(cleanup)

const metinsiz = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ')
const hucreler = (el: Element) => [...el.querySelectorAll('.vh-bc-kalemler tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent))
const TEDARIKCI = { unvan: 'Örnek Tedarikçi Ltd. Şti.', vergiDairesi: 'Örnek', vkn: '0000000000', adres: 'Örnek adres', yetkili: 'Deneme Yetkili', eposta: 'tedarik@example.com', tel: '+90 000 000 00 00' }

const MAL_KABUL: MalKabulVeri = {
  irsaliyeNo: 'IRS-1', fisNo: 'MK1', depo: 'Örnek depo', kabulZamani: '2026-10-09T07:24:00Z', kabulEden: 'Deneme Kişi', siparisNo: 'SA1', siparisTarihi: '2026-09-06',
  satici: SATICI, tedarikci: TEDARIKCI,
  kalemler: [
    { kod: 'A', ad: 'Ürün A', birim: 'adet', siparis: 40, oncekiKabul: 0, bu: 24, red: 3 },
    { kod: 'B', ad: 'Ürün B', birim: 'm', siparis: 10, oncekiKabul: 4, bu: 6 },
  ],
}

describe('mal kabul fişi', () => {
  it('kalan red ile türer, sayaçlar ve sipariş durumu satırlardan gelir', () => {
    const { container } = render(<MalKabulFisi veri={MAL_KABUL} metin={METIN} dil="tr" />)
    expect(hucreler(container).map((h) => h.slice(4))).toEqual([['40', '0', '24', '3', '19'], ['10', '4', '6', '–', '0']])
    const s = metinsiz(container)
    expect(s).toContain('Alınan kalem 2')
    expect(s).toContain('Alınan miktar 30')
    expect(s).toContain('Kabul edilen 27')
    expect(s).toContain('Kısmen teslim alındı')
    expect(s).toContain('9 Ekim 2026, 10:24')
    expect(s).not.toContain('ETTN')
  })

  it('tamamı gelince "teslim alındı"; geçersiz miktar tire, sayaç tire', () => {
    const tam = { ...MAL_KABUL, kalemler: [MAL_KABUL.kalemler[1]!] }
    const { container, rerender } = render(<MalKabulFisi veri={tam} metin={METIN} dil="tr" />)
    expect(metinsiz(container)).toContain('Teslim alındı')
    rerender(<MalKabulFisi veri={{ ...tam, kalemler: [{ ...tam.kalemler[0]!, bu: NaN }] }} metin={METIN} dil="tr" />)
    expect(hucreler(container)[0]!.slice(6)).toEqual(['—', '–', '—'])
    expect(metinsiz(container)).toContain('Alınan miktar —')
    expect(metinsiz(container)).not.toContain('Teslim alındı')
  })

  it('erişilebilir; İngilizce tarih', async () => {
    const { container } = render(<MalKabulFisi veri={MAL_KABUL} metin={METIN} />)
    expect(metinsiz(container)).toContain('9 October 2026, 10:24')
    expect((await axe(container)).violations).toEqual([])
  })
})

const SIPARIS: SatinalmaSiparisiVeri = {
  no: 'SA1', tarih: '2026-09-06', termin: '2026-10-09', para: 'TRY', durum: 'ordered', satici: SATICI, tedarikci: TEDARIKCI, yetkili: 'Deneme Kişi', teslimYeri: 'Örnek depo',
  kalemler: [
    { kod: 'K1', ad: 'Ürün 1', miktar: 200, birim: 'm', fiyat: 92, kdv: 20 },
    { kod: 'K2', ad: 'Ürün 2', miktar: 1, fiyat: 10, kdv: 0 },
    { kod: 'K3', ad: 'Ürün 3', miktar: 1, fiyat: 999, kdv: 20, alternatif: true },
  ],
  odeme: 'Havale',
}

describe('satınalma siparişi', () => {
  it('satır ve toplam tutarlı; alternatif toplama girmez ve işaretlenir', () => {
    const { container } = render(<SatinalmaSiparisi veri={SIPARIS} metin={METIN} dil="tr" />)
    const s = metinsiz(container)
    expect(hucreler(container)[0]!.slice(5)).toEqual(['92,00', '%20', '18.400,00'])
    expect(s).toContain('Alternatif')
    expect(s).toContain('KDV %00,00')
    expect(s).toContain('KDV %203.680,00')
    expect(s).toContain('Sipariş toplamı22.090,00')
    expect(s).toContain('Tedarikçiye verildi.')
    expect(s).not.toContain('Incoterms')
  })

  it('geçersiz fiyat tire olur; taslak durumu basılır', () => {
    const { container } = render(<SatinalmaSiparisi veri={{ ...SIPARIS, durum: 'draft', incoterms: 'FCA', kalemler: [{ ad: 'x', miktar: 1, fiyat: NaN, kdv: 20 }] }} metin={METIN} dil="tr" />)
    const s = metinsiz(container)
    expect(s).toContain('Sipariş toplamı—')
    expect(s).toContain('Taslak — tedarikçiye gönderilmedi.')
    expect(s).toContain('Incoterms')
    expect(s).not.toContain('NaN')
  })

  it('erişilebilir; İngilizce sayı yereli', async () => {
    const { container } = render(<SatinalmaSiparisi veri={SIPARIS} metin={METIN} />)
    expect(hucreler(container)[0]![7]).toBe('18,400.00')
    expect((await axe(container)).violations).toEqual([])
  })
})

const ISTEK: TeklifIstekVeri = {
  no: 'SR1', tarih: '2026-09-06', sonCevap: '2026-09-13', para: 'EUR', satici: SATICI, tedarikci: TEDARIKCI, isteyen: { ad: 'Deneme Kişi', unvan: 'Satınalma' },
  satirlar: [{ kod: 'K1', ad: 'Ürün', miktar: 1234.5, birim: 'adet' }, { ad: '', miktar: NaN }],
}

describe('fiyat teklifi isteği', () => {
  it('fiyat, termin ve asgari sütunları boş; geçersiz miktar tire; not yalnız doluysa', () => {
    const { container, rerender } = render(<FiyatTeklifiIstegi veri={ISTEK} metin={METIN} dil="tr" />)
    expect(hucreler(container)).toEqual([['1', 'K1', 'Ürün', '1.234,5', 'adet', '', '', ''], ['2', '', '—', '—', 'adet', '', '', '']])
    expect(metinsiz(container)).not.toContain('Not')
    rerender(<FiyatTeklifiIstegi veri={{ ...ISTEK, not: 'Acil' }} metin={METIN} dil="tr" />)
    expect(metinsiz(container)).toContain('NotAcil')
  })

  it('erişilebilir', async () => {
    const { container } = render(<FiyatTeklifiIstegi veri={ISTEK} metin={METIN} />)
    expect(metinsiz(container)).toContain('13 September 2026')
    expect((await axe(container)).violations).toEqual([])
  })
})
