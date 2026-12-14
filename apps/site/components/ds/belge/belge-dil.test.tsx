import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { enBelge } from '@/i18n/sozluk/belge'
import { EFatura } from './EFatura'
import { FiyatListesi } from './FiyatListesi'
import { iskontoYaz, yuzdeYaz } from './hesap'
import { belgeM, belgeMetni } from './metin'
import { Proforma } from './Proforma'
import { SatinalmaSiparisi } from './SatinalmaSiparisi'
import { ServisIsEmri } from './ServisIsEmri'
import { SiparisOnayi } from './SiparisOnayi'
import { TeklifV3 } from './TeklifV3'
import { TahsilatMakbuzu } from './TahsilatMakbuzu'
import { TeklifV4 } from './TeklifV4'
import { yaziCumlesi } from './yazi'
import { SATICI } from './ornek.fikstur'

/** TSR-113: İngilizce belgede yüzde "20%", tarih ve sayı İngilizce; Türkçe yazıyla tutar basılmaz. */
afterEach(cleanup)

const EN = belgeMetni(sozluk('en'), enBelge)
const ALICI = { unvan: 'Sample Buyer Ltd.', adres: 'Sample address', vkn: '0000000000' }
const KALEM = { kod: 'A', ad: 'Fan', miktar: 1, fiyat: 1234.5, isk: [10], kdv: 20 }
const ortak = { tarih: '2026-09-12', para: 'TRY', satici: SATICI, alici: ALICI, kalemler: [KALEM] }
const teklif = { ...ortak, no: 'Q1', durum: 'gonderildi' as const, gecerlilik: '2026-09-20' }

describe('yüzde yazımı', () => {
  it('TR "%20", EN "20%"', () => {
    expect(yuzdeYaz(20)).toBe('%20')
    expect(yuzdeYaz(20, 'en-GB')).toBe('20%')
    expect(iskontoYaz([5, 10], 'en-GB')).toBe('5% + 10%')
    expect(iskontoYaz([5, 10])).toBe('%5 + %10')
  })

  it('ondalık oran TR\'de virgüllü, EN\'de noktalı', () => {
    expect(yuzdeYaz(12.5)).toBe('%12,5')
    expect(yuzdeYaz('12.5', 'en-GB')).toBe('12.5%')
    expect(iskontoYaz([12.5, 7.5])).toBe('%12,5 + %7,5')
    expect(iskontoYaz(['12.5'], 'en-GB')).toBe('12.5%')
  })
})

describe('İngilizce belge', () => {
  it.each([
    ['e-fatura', <EFatura key="f" veri={{ ...ortak, no: 'F1', eBelge: { tip: 'earsiv' } }} metin={EN} dil="en" />],
    ['proforma', <Proforma key="p" veri={{ ...ortak, no: 'P1', siparisNo: 'S1' }} metin={EN} dil="en" />],
    ['sipariş onayı', <SiparisOnayi key="s" veri={{ ...ortak, no: 'S1', durum: 'acik' }} metin={EN} dil="en" />],
    ['teklif v3', <TeklifV3 key="3" veri={teklif} metin={EN} dil="en" />],
    ['teklif v4', <TeklifV4 key="4" veri={teklif} metin={EN} dil="en" />],
    ['satınalma siparişi', <SatinalmaSiparisi key="a" veri={{ no: 'PO1', tarih: '2026-09-12', para: 'TRY', satici: SATICI, durum: 'ordered', tedarikci: ALICI, kalemler: [KALEM] }} metin={EN} dil="en" />],
    ['servis iş emri', <ServisIsEmri key="i" veri={{ ...ortak, no: 'W1', durum: 'tamamlandi', servis: {} }} metin={EN} dil="en" />],
  ])('%s: yüzde sonda, tutar ve tarih İngilizce, ⟦ yok', (_ad, belge) => {
    const t = render(belge).container.textContent ?? ''
    expect(t).toContain('20%')
    expect(t).not.toMatch(/(?<![\d.,])%\d/)
    expect(t).toContain('1,234.50')
    expect(t).toContain('12 September 2026')
    expect(t).not.toContain('⟦')
  })

  it.each([
    ['e-fatura', <EFatura key="f" veri={{ ...ortak, no: 'F1', eBelge: { tip: 'earsiv' } }} metin={EN} dil="en" />, 133326],
    ['tahsilat', <TahsilatMakbuzu key="t" veri={{ no: 'C1', tarih: '2026-09-12', para: 'TRY', tutar: 1333.26, satici: SATICI, alici: ALICI }} metin={EN} dil="en" />, 133326],
  ])('%s: İngilizcede Türkçe yazıyla tutar basılmaz', (_ad, belge, kurus) => {
    const t = render(belge).container.textContent ?? ''
    expect(t).not.toContain(yaziCumlesi(kurus, 'TRY', belgeM(EN)))
  })

  it('fiyat listesi iskontosu "7.5%"', () => {
    const t = render(<FiyatListesi veri={{ satici: SATICI, tarih: '2026-09-12', para: 'TRY', alici: ALICI, satirlar: [{ kod: 'A', ad: 'Fan', listeFiyati: 100, iskontoOrani: 7.5, bayiFiyati: 92.5 }] }} metin={EN} dil="en" />).container.textContent ?? ''
    expect(t).toContain('7.5%')
    expect(t).not.toMatch(/(?<![\d.,])%\d/)
  })

  it('teklif v4: İngilizcede Türkçe yazıyla toplam kutusu çizilmez', () => {
    const { container } = render(<TeklifV4 veri={teklif} metin={EN} dil="en" />)
    expect(container.querySelector('.pt-yazi-tutar-kutu')).toBeNull()
  })
})
