import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { axe } from 'vitest-axe'
import { CariMutabakat, type CariMutabakatVeri } from './CariMutabakat'
import { FiyatListesi, type FiyatListesiVeri } from './FiyatListesi'
import { TahsilatMakbuzu, type TahsilatVeri } from './TahsilatMakbuzu'
import { METIN, SATICI } from './ornek.fikstur'

afterEach(cleanup)

const metinsiz = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ')
const ALICI = { unvan: 'Örnek Alıcı Ltd. Şti.', vergiDairesi: 'Örnek', vkn: '0000000000', adres: 'Örnek adres' }
const hucreler = (el: Element) => [...el.querySelectorAll('.vh-bc-kalemler tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent))

const TAHSILAT: TahsilatVeri = {
  no: 'TH1', tarih: '2026-11-15', para: 'TRY', tutar: 125000, sekil: 'havale', hesap: 'Örnek hesap',
  satici: SATICI, alici: ALICI, kapama: [{ tur: 'fatura', no: 'FTR1', tarih: '2026-10-02', tutar: 84000 }], imza: { ad: 'Deneme Kişi', unvan: 'Muhasebe' },
}

describe('tahsilat makbuzu', () => {
  it('tutar, yazıyla tutar (küçük harf, baş harf büyük, sıfır kuruş) ve kapatılan belgeler', () => {
    const { container } = render(<TahsilatMakbuzu veri={TAHSILAT} metin={METIN} />)
    const s = metinsiz(container)
    expect(container.querySelector('h1')?.textContent).toBe('Tahsilat Makbuzu')
    expect(s).toContain('125.000,00 TRY')
    expect(s).toContain('Yüzyirmibeşbin Türk lirası, sıfır kuruş.')
    expect(hucreler(container)).toEqual([['Fatura FTR1', '02.10.2026', '84.000,00']])
    expect(s).toContain('Tahsil eden')
  })

  it('ödeme yönü dekont olur; kuruşlu tutar; çek alanları yalnız çekte', () => {
    const { container } = render(<TahsilatMakbuzu veri={{ ...TAHSILAT, yon: 'odeme', tutar: '1.5', para: 'EUR', kur: 40, sekil: 'cek', cek: { no: '1', vade: '2026-12-31' }, kapama: [] }} metin={METIN} />)
    const s = metinsiz(container)
    expect(container.querySelector('h1')?.textContent).toBe('Ödeme Dekontu')
    expect(s).toContain('Bir avro, elli sent.')
    expect(s).toContain('60,00 TRY')
    expect(s).toContain('Portföy')
    expect(s).toContain('31 Aralık 2026')
    expect(container.querySelector('.vh-bc-kalemler')).toBeNull()
  })

  it('geçersiz tutar tire basar, yazıyla tutar da tire; İngilizcede Türkçe yazı yok', () => {
    const { container, rerender } = render(<TahsilatMakbuzu veri={{ ...TAHSILAT, tutar: 'x', kapama: [] }} metin={METIN} />)
    expect(metinsiz(container)).toContain('— TRY')
    expect(metinsiz(container)).not.toContain('Türk lirası')
    rerender(<TahsilatMakbuzu veri={TAHSILAT} metin={METIN} dil="en" />)
    expect(metinsiz(container)).toContain('125,000.00 TRY')
    expect(metinsiz(container)).toContain('November 15, 2026')
    expect(metinsiz(container)).not.toContain('Yüzyirmi')
  })

  it('erişilebilirlik ihlali yok', async () => {
    const { container } = render(<TahsilatMakbuzu veri={TAHSILAT} metin={METIN} />)
    expect((await axe(container)).violations).toEqual([])
  })
})

const CARI: CariMutabakatVeri = {
  no: 'MT1', tarih: '2026-11-05', para: 'TRY', donem: { bas: '2026-01-01', bit: '2026-10-31' }, devir: 100, cevapSuresi: 15,
  satici: SATICI, alici: ALICI,
  ekstre: [
    { tarih: '2026-09-14', belge: 'Fatura F1', vade: '2026-10-14', borc: 500 },
    { tarih: '2026-10-02', belge: 'Tahsilat T1', alacak: 700 },
  ],
}

describe('cari mutabakat', () => {
  it('devir satırı, yürüyen bakiye B/A ve sonuç bakiyesi', () => {
    const { container } = render(<CariMutabakat veri={CARI} metin={METIN} />)
    expect(hucreler(container).map((h) => h.slice(3))).toEqual([['', '', '100,00'], ['500,00', '', '600,00 B'], ['', '700,00', '100,00 A']])
    const s = metinsiz(container)
    expect(s).toContain('Alacak bakiyesi (lehinize)')
    expect(s).toContain('100,00 TRY')
    expect(s).toContain('15 gün içinde')
    expect(s).toContain('2 hareket · B borç · A alacak')
  })

  it('geçersiz hareket tutarı sonrasında bakiye tire olur', () => {
    const { container } = render(<CariMutabakat veri={{ ...CARI, devir: 0, ekstre: [{ borc: 'abc' }, { borc: 5 }] }} metin={METIN} />)
    expect(hucreler(container).map((h) => h.slice(3))).toEqual([['—', '', '—'], ['5,00', '', '—']])
    expect(metinsiz(container)).not.toContain('Bakiye yok')
  })

  it('gerçek sıfır bakiye "0,00"; erişilebilir', async () => {
    const { container } = render(<CariMutabakat veri={{ ...CARI, devir: 0, ekstre: [], cevapSuresi: undefined }} metin={METIN} />)
    expect(metinsiz(container)).toContain('Bakiye yok')
    expect(metinsiz(container)).toContain('0,00 TRY')
    expect(metinsiz(container)).toContain('en kısa sürede')
    expect((await axe(container)).violations).toEqual([])
  })
})

const LISTE: FiyatListesiVeri = {
  no: 'FL1', tarih: '2026-11-20', para: 'TRY', kdv: 'haric', fiyatGrubu: 'Bayi A', satici: SATICI, alici: { unvan: 'Örnek Alıcı', vkn: '00000000000', kod: 'C-1' },
  kur: { USD: 34.25, kaynak: 'Örnek kaynak', tarih: '2026-11-20' },
  satirlar: [
    { grup: 'G', tur: 'T', seri: 'S1', kod: 'K1', ad: 'Ürün 1', listeFiyati: 100, iskontoOrani: 32.5, bayiFiyati: 67.5 },
    { grup: 'G', tur: 'T', seri: 'S2', kod: 'K2', ad: 'Ürün 2', listeFiyati: 0, bayiFiyati: null },
    { grup: 'G', tur: 'T', seri: 'S1', kod: 'K3', ad: 'Ürün 3', listeFiyati: 'x', bayiFiyati: 5, para: 'EUR' },
  ],
}

describe('fiyat listesi', () => {
  it('yol aynıysa tek tablo, grup başlığı thead içinde', () => {
    const { container } = render(<FiyatListesi veri={LISTE} metin={METIN} />)
    const tablolar = container.querySelectorAll('.vh-bc-kalemler')
    expect(tablolar).toHaveLength(2)
    expect(tablolar[0]!.querySelector('thead')?.textContent).toContain('G › T › S1')
    expect(metinsiz(container)).toContain('3 ürün · 2 seri')
    expect(metinsiz(container)).toContain('TCKN 00000000000')
    expect(metinsiz(container)).toContain('USD 34,25 (Örnek kaynak · 20 Kasım 2026)')
  })

  it('sıfır "0,00", boş ve geçersiz fiyat tire, farklı para sonekli', () => {
    const { container } = render(<FiyatListesi veri={LISTE} metin={METIN} />)
    expect(hucreler(container).map((h) => h.slice(3))).toEqual([['100,00', '%32,5', '67,50'], ['—', '—', '5,00 EUR'], ['0,00', '—', '—']])
  })

  it('erişilebilir', async () => {
    const { container } = render(<FiyatListesi veri={{ ...LISTE, kosullar: [{ ad: 'Vade', metin: '30 gün' }] }} metin={METIN} />)
    expect((await axe(container)).violations).toEqual([])
  })
})
