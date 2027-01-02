/**
 * onaysiz-paket-kurallar.mjs — ONAY DIŞI paketin saf kuralları (Lineo güç 11 + Lineo büyük model ses 3 + Torrette min debi 24). Ağa çıkmaz.
 * Kilitlenenler: manifest 11+3+24, OPS-803 alanları ve eski ses alanı bu pakette yasak, 10 küçük Lineo modelin sesi pakette yok,
 * boş alana yaz (dolu alan ezilmez), UnoPIM ölçü nesnelerinin üç yeni alanı.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { canliHedef, manifestIhlalleri, unopimOlcu } from '../onaysiz-paket-kurallar.mjs'

type Satir = { sku: string; alan: string; deger: number; grup: string; kaynak: string }
const manifest: { satirlar: Satir[] } = JSON.parse(readFileSync(join(__dirname, '..', 'onaysiz-paket-manifest.json'), 'utf8'))
const klon = (): { satirlar: Satir[] } => JSON.parse(JSON.stringify(manifest))
const KUCUK_LINEO_SES = ['VRT-17147', 'VRT-17148', 'VRT-17149', 'VRT-17184', 'VRT-17185', 'VRT-17186', 'VRT-17187', 'VRT-17188', 'VRT-17189', 'VRT-17197']

describe('manifest', () => {
  it('depodaki manifest temiz: 11 güç + 3 ses + 24 min debi', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(manifest.satirlar).toHaveLength(38)
  })
  it('10 küçük Lineo modelin sesi pakette yok', () => {
    const ses = manifest.satirlar.filter((s) => s.alan === 'noise_lpa_3m_db').map((s) => s.sku).sort()
    expect(ses).toEqual(['VRT-17177', 'VRT-17180', 'VRT-17181'])
    for (const k of KUCUK_LINEO_SES) expect(ses).not.toContain(k)
  })
  it('değerler sayfayla birebir: güç 11 satır, ses 55,4 / 55,4 / 58,0, min debi her TR-ED ve TR-ED-V çiftinde aynı', () => {
    const guc = Object.fromEntries(manifest.satirlar.filter((s) => s.alan === 'max_absorbed_power_w').map((s) => [s.sku, s.deger]))
    expect(guc).toEqual({ 'VRT-17147': 58, 'VRT-17148': 75, 'VRT-17149': 110, 'VRT-17177': 110, 'VRT-17184': 15, 'VRT-17185': 23, 'VRT-17186': 33, 'VRT-17187': 58, 'VRT-17188': 58, 'VRT-17189': 75, 'VRT-17197': 110 })
    const ses = Object.fromEntries(manifest.satirlar.filter((s) => s.alan === 'noise_lpa_3m_db').map((s) => [s.sku, s.deger]))
    expect(ses).toEqual({ 'VRT-17177': 55.4, 'VRT-17180': 55.4, 'VRT-17181': 58 })
    const min = Object.fromEntries(manifest.satirlar.filter((s) => s.alan === 'min_delivery_m3h').map((s) => [s.sku, s.deger]))
    const cift: Array<[string, string]> = [['15040', '15161'], ['15042', '15163'], ['15045', '15165'], ['15047', '15167'], ['15049', '15169'], ['15081', '15171'], ['15082', '15172'], ['15083', '15173'], ['15084', '15174'], ['15085', '15175'], ['15086', '15176'], ['15087', '15177']]
    for (const [ed, edv] of cift) expect(min[`VRT-${ed}`]).toBe(min[`VRT-${edv}`])
    expect(Object.keys(min)).toHaveLength(24)
  })
  it('OPS-803 alanları ve eski ses alanı bu pakette yasak (aynı alana iki paket yazmasın)', () => {
    for (const alan of ['max_delivery_m3h', 'max_pressure_pa', 'voltage_v', 'noise_level_db_a']) {
      const m = klon()
      m.satirlar.push({ sku: 'VRT-15161', alan, deger: 1, grup: 'x', kaynak: 'industrial_Ventilation.pdf s.148' })
      expect(manifestIhlalleri(m).some((x: string) => x.includes('paket dışı'))).toBe(true)
    }
  })
  it('sayım bozulursa ve tekrar olursa kırmızı', () => {
    const m = klon()
    m.satirlar.pop()
    expect(manifestIhlalleri(m).some((x: string) => x.includes('beklenen'))).toBe(true)
    const t = klon()
    t.satirlar.push({ ...t.satirlar[0] })
    expect(manifestIhlalleri(t).join('|')).toContain('tekrar')
  })
})

describe('boş alana yaz ve ölçü nesneleri', () => {
  it('dolu alan ezilmez (aynı ve farklı)', () => {
    const satir = { sku: 'VRT-17180', alan: 'max_absorbed_power_w', deger: 110 }
    expect(canliHedef({ max_absorbed_power_w: 110 }, satir).durum).toBe('dolu-ayni')
    expect(canliHedef({ max_absorbed_power_w: 100 }, satir).durum).toBe('dolu-farkli')
    expect(canliHedef({}, satir)).toMatchObject({ durum: 'yazilacak', yeniTeknik: { max_absorbed_power_w: 110 } })
  })
  it('UnoPIM ölçü nesnesi: güç watt, ses desibel, min debi m³/h', () => {
    expect(unopimOlcu('max_absorbed_power_w', 58)).toEqual({ unit: 'WATT', amount: '58.0000', family: 'Power', base_data: '58.000000', base_unit: 'WATT', symbol: 'W' })
    expect(unopimOlcu('noise_lpa_3m_db', 55.4)).toEqual({ unit: 'DECIBEL', amount: '55.4000', family: 'Decibel', base_data: '55.400000', base_unit: 'DECIBEL', symbol: 'dB' })
    expect(unopimOlcu('min_delivery_m3h', 1800)).toMatchObject({ unit: 'CUBIC_METER_PER_HOUR', amount: '1800.0000', base_data: '0.500000', base_unit: 'CUBIC_METER_PER_SECOND' })
  })
})
