import { describe, expect, it } from 'vitest'

import { ozetDegerleri } from './kart-ozet'
import type { TeknikSatiri } from './kart-tipleri'

const sayi = (anahtar: string, n: number, birim: string | null = null): TeknikSatiri => ({ anahtar, deger: { tur: 'sayi', sayi: n, birim }, ham: n })
const metin = (anahtar: string, m: string): TeknikSatiri => ({ anahtar, deger: { tur: 'metin', metin: m }, ham: m })
const etiket = (a: string): string => ({ 'kol.debi': 'Debi', 'kol.isitma': 'Isıtma gücü', 'kol.uyumlu': 'Uyumlu model', 'kol.guc': 'Güç' })[a] ?? a
const isitma = (s: TeknikSatiri): string => (s.deger.tur === 'sayi' ? `${s.deger.sayi / 1000} kW` : '')

describe('ozetDegerleri (URN-423, şablon ozetSatir; vitrin kartının sütun seçimi)', () => {
  const teknik = [sayi('voltage_v', 380), sayi('nominal_delivery_m3h', 4000), sayi('heating_power_w', 12000), metin('compatible_model', 'AVenS 4000')]

  it('electric-duct-heaters: debi, isitma, uyumlu; adı teknik-alanlar.json alanlar[kod] adı (prototip kolA), yoksa kol.<kod>; binlik ayraç; heating_capacity_kw yoksa heating_power_w kW olarak', () => {
    expect(ozetDegerleri(teknik, 'electric-duct-heaters', 'tr', etiket, isitma)).toEqual([
      { kod: 'debi', ad: 'Debi', deger: '4.000 m³/h' },
      { kod: 'isitma', ad: 'Isıtma gücü', deger: '12 kW' },
      { kod: 'uyumlu', ad: 'Uyumlu seriler', deger: 'AVenS 4000' },
    ])
  })

  it('vitrin anahtarı (heating_capacity_kw) varsa o yazılır, yedek anahtara bakılmaz', () => {
    const t = [...teknik, sayi('heating_capacity_kw', 9)]
    expect(ozetDegerleri(t, 'electric-duct-heaters', 'tr', etiket, isitma).find((o) => o.kod === 'isitma')?.deger).toBe('9 kW')
  })

  it('değeri olmayan sütunun satırı yok; tür çözülemediyse ya da teknik boşsa hiç satır yok', () => {
    expect(ozetDegerleri([sayi('nominal_delivery_m3h', 4000)], 'electric-duct-heaters', 'tr', etiket, isitma).map((o) => o.kod)).toEqual(['debi'])
    expect(ozetDegerleri(teknik, null, 'tr', etiket, isitma)).toEqual([])
    expect(ozetDegerleri([], 'electric-duct-heaters', 'tr', etiket, isitma)).toEqual([])
  })

  it('değerin kendi birimi vitrin biriminden önce gelir', () => {
    expect(ozetDegerleri([sayi('nominal_delivery_m3h', 500, 'l/s')], 'electric-duct-heaters', 'tr', etiket, isitma)[0]?.deger).toBe('500 l/s')
  })

  it('satır adı İngilizcede alanlar[kod].en (prototip kolA, urun-mantik.js:28)', () => {
    expect(ozetDegerleri([metin('compatible_model', 'AVenS 4000')], 'electric-duct-heaters', 'en', etiket, isitma).find((o) => o.kod === 'uyumlu')?.ad).toBe('Compatible series')
  })
})
