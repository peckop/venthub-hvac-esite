/**
 * duzeltme4-kurallar.mjs — DOLU alanı değiştiren paketin saf kuralları: eski değer kilidi (beklenen), manifest denetimi, geri alma.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BEKLENEN_SAYIM, canliHedef, geriAlKarari, manifestIhlalleri, unopimHedef } from '../duzeltme4-kurallar.mjs'

const MANIFEST = JSON.parse(readFileSync(join(__dirname, '..', 'duzeltme4-manifest.json'), 'utf8')) as { satirlar: Array<{ sku: string; alan: string; deger: number; beklenen: number; kaynak: string }> }
const sat = { sku: 'VRT-11177', alan: 'max_pressure_pa', deger: 86.3, beklenen: 76, kaynak: 'Vortice MEV 188510 s.4 ve s.6' }

describe('gerçek manifest', () => {
  it('temiz: 1 debi + 3 basınç + 8 kanal çapı, her satırda kaynak ve kilitli eski değer', () => {
    expect(manifestIhlalleri(MANIFEST)).toEqual([])
    expect(BEKLENEN_SAYIM).toEqual({ max_delivery_m3h: 1, max_pressure_pa: 3, diameter_mm: 8 })
    expect(MANIFEST.satirlar.map((s) => [s.sku, s.beklenen, s.deger])).toEqual([
      ['AVE-248636106', 14280, 14820],
      ['VRT-11177', 76, 86.3],
      ['VRT-11903', 76, 86.3],
      ['VRT-16257', 225, 922],
      ['VRT-16257', 147, 150],
      ['VRT-16258', 157, 160],
      ['VRT-16259', 197, 200],
      ['VRT-16277', 97, 100],
      ['VRT-16278', 122, 125],
      ['VRT-16279', 147, 150],
      ['VRT-16280', 157, 160],
      ['VRT-16281', 197, 200],
    ])
  })
})

describe('manifest denetimi', () => {
  const m = (satirlar: object[]) => ({ satirlar })
  it('beklenen yok, yeni değerle aynı ya da yasak alan: ihlal', () => {
    expect(manifestIhlalleri(m([{ ...sat, beklenen: undefined }])).join(' ')).toMatch(/beklenen/)
    expect(manifestIhlalleri(m([{ ...sat, beklenen: 86.3 }])).join(' ')).toMatch(/aynı/)
    expect(manifestIhlalleri(m([{ ...sat, alan: 'voltage_v' }])).join(' ')).toMatch(/paket dışı/)
    expect(manifestIhlalleri(m([{ ...sat, kaynak: 'x' }])).join(' ')).toMatch(/kaynak/)
  })
  it('tekrar ve yanlış sayım yakalanır', () => {
    const h = manifestIhlalleri(m([sat, sat])).join(' ')
    expect(h).toMatch(/tekrar/)
    expect(h).toMatch(/max_pressure_pa: 2 satır, beklenen 3/)
  })
})

describe('eski değer kilidi', () => {
  it('canlı: yalnız beklenen değerde değişir; yeni değer zaten yerindeyse dokunmaz; boş ve başka değerde DURDURUR', () => {
    expect(canliHedef({ max_pressure_pa: 76, rpm: 1 }, sat)).toMatchObject({ durum: 'degisecek', onceki: 76, yeniTeknik: { max_pressure_pa: 86.3, rpm: 1 } })
    expect(canliHedef({ max_pressure_pa: '76.0' }, sat).durum).toBe('degisecek')
    expect(canliHedef({ max_pressure_pa: 86.3 }, sat)).toMatchObject({ durum: 'zaten-yeni', yeniTeknik: null })
    expect(canliHedef({ max_pressure_pa: 80 }, sat).durum).toBe('beklenen-degil')
    expect(canliHedef({}, sat).durum).toBe('beklenen-degil')
    expect(canliHedef(null, sat).durum).toBe('beklenen-degil')
  })
  it('UnoPIM: ölçü nesnesi okunur, yeni nesne donor şekliyle üretilir, eski nesne olduğu gibi saklanır', () => {
    const eski = { unit: 'PASCAL', amount: '76.0000', family: 'Pressure', base_data: '0.000760', base_unit: 'BAR', symbol: 'Pa' }
    const h = unopimHedef({ max_pressure_pa: eski }, sat, eski)
    expect(h.durum).toBe('degisecek')
    expect(h.onceki).toBe(eski)
    expect(h.yeni).toMatchObject({ amount: '86.3000', base_data: '0.000863', unit: 'PASCAL', symbol: 'Pa' })
    expect(unopimHedef({ max_pressure_pa: { ...eski, amount: '77.0000' } }, sat).durum).toBe('beklenen-degil')
    expect(unopimHedef({}, sat).durum).toBe('beklenen-degil')
    expect(unopimHedef({ max_pressure_pa: { ...eski, amount: '86.3000' } }, sat).durum).toBe('zaten-yeni')
  })
})

describe('geri alma', () => {
  it('yazılan değer yerindeyse eski değere döner, değişmişse atlar', () => {
    expect(geriAlKarari(86.3, 86.3, 76)).toEqual({ eylem: 'eski', deger: 76 })
    expect(geriAlKarari(90, 86.3, 76).eylem).toBe('atla')
  })
})
