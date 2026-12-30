// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { sabitSayfalar } from './okuma'

/** TSR-331, HS3-28: Panel › Sayfalar listesi Hesapla girişini ve açık üç aracı taşır; kapalı otopark yok. */
describe('sabitSayfalar (panel listesi)', () => {
  it('giriş + açık araçlar, adresler rota tablosundan, adları sözlükten', () => {
    const s = sozluk('tr') as Readonly<Record<string, string>>
    const satirlar = sabitSayfalar('tr', s)
    const hesapla = satirlar.filter((x) => x.kod.startsWith('hesapla'))
    expect(hesapla.map((x) => [x.kod, x.adres]).sort()).toEqual([
      ['hesapla', '/tr/hesapla'],
      ['hesapla-fan', '/tr/hesapla/oda-icin-fan'],
      ['hesapla-jet', '/tr/hesapla/jet-fan'],
      ['hesapla-perde', '/tr/hesapla/hava-perdesi'],
    ])
    expect(hesapla.find((x) => x.kod === 'hesapla-fan')?.ad).toBe('Oda için fan')
    expect(satirlar.some((x) => x.kod.includes('otopark'))).toBe(false)
    expect(sabitSayfalar('en', sozluk('en') as Readonly<Record<string, string>>).find((x) => x.kod === 'hesapla-perde')?.adres).toBe('/en/calculate/air-curtain')
  })
})
