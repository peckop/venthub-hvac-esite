import { describe, expect, it } from 'vitest'

import { ozetDegerleri } from './kart-ozet'
import type { KartSozlugu } from './kart-sozluk'
import type { TeknikSatiri } from './kart-tipleri'

const alan = (anahtar: string, etiketTr: string, birim: string | null) => ({ anahtar, etiketTr, etiketEn: null, birim, grup: 'g', sira: 1 })
const sozluk: KartSozlugu = {
  gruplar: [],
  alanlar: [alan('nominal_delivery_m3h', 'Nominal debi', 'm³/h'), alan('heating_power_w', 'Isıtma gücü', null), alan('compatible_model', 'Uyumlu model', null), alan('voltage_v', 'Besleme gerilimi', 'V')],
}
const sayi = (anahtar: string, n: number, birim: string | null = null): TeknikSatiri => ({ anahtar, deger: { tur: 'sayi', sayi: n, birim }, ham: n })
const metin = (anahtar: string, m: string): TeknikSatiri => ({ anahtar, deger: { tur: 'metin', metin: m }, ham: m })
const yedek = (s: TeknikSatiri, birim: string | null): string => (s.deger.tur === 'sayi' && s.deger.sayi >= 1000 ? `${s.deger.sayi / 1000} kW` : `${s.deger.tur === 'sayi' ? s.deger.sayi : ''} ${birim ?? ''}`.trim())

describe('ozetDegerleri (URN-423, şablon ozetSatir)', () => {
  const teknik = [sayi('voltage_v', 380), sayi('nominal_delivery_m3h', 4000), sayi('heating_power_w', 12000), metin('compatible_model', 'AVenS 4000')]
  const kolonlar = ['nominal_delivery_m3h', 'heating_power_w', 'compatible_model']

  it('türün liste sütunlarının dolu ilk üçü, sütun sırasıyla: çıplak sayıya sözlük birimi, vitrin biçimiyle binlik ayraç; vitrin sütunu olmayan anahtar yedek biçimle', () => {
    expect(ozetDegerleri(teknik, kolonlar, sozluk, 'tr', yedek)).toEqual([
      { anahtar: 'nominal_delivery_m3h', ad: 'Nominal debi', deger: '4.000 m³/h' },
      { anahtar: 'heating_power_w', ad: 'Isıtma gücü', deger: '12 kW' },
      { anahtar: 'compatible_model', ad: 'Uyumlu model', deger: 'AVenS 4000' },
    ])
  })

  it('değeri olmayan sütun ve adı sözlükte olmayan anahtar çizilmez; en çok üç satır', () => {
    expect(ozetDegerleri(teknik, ['yok_anahtar', 'nominal_delivery_m3h', 'bos_deger'], sozluk, 'tr', yedek).map((o) => o.anahtar)).toEqual(['nominal_delivery_m3h'])
    expect(ozetDegerleri(teknik, ['voltage_v', 'nominal_delivery_m3h', 'heating_power_w', 'compatible_model'], sozluk, 'tr', yedek)).toHaveLength(3)
  })

  it('değerin kendi birimi sözlük birimine üstündür; sütun listesi ya da sözlük yoksa satır yok', () => {
    expect(ozetDegerleri([sayi('nominal_delivery_m3h', 500, 'l/s')], ['nominal_delivery_m3h'], sozluk, 'tr', yedek)[0]?.deger).toBe('500 l/s')
    expect(ozetDegerleri(teknik, null, sozluk, 'tr', yedek)).toEqual([])
    expect(ozetDegerleri(teknik, kolonlar, null, 'tr', yedek)).toEqual([])
  })
})
