import { describe, expect, it } from 'vitest'

import { teslimYaz, yeniAlanVarMi } from './hucre'
import { ekAlanlariCoz } from './okuma'
import type { UrunSatiri } from './tipler'

/** URN-409: Ürünler listesi "Teslim günü" sütunu (`lc.teslim-gun`, id 'teslim'). Liste RPC satırı `teslim_gun` taşır. */
const satir = (ek: Partial<UrunSatiri> = {}): UrunSatiri => ({ id: 'a', sku: 'S-1', adTr: 'Ad', durum: 'taslak', teklifModu: false, gorselSayisi: 0, ...ek }) as UrunSatiri

describe('ekAlanlariCoz: teslim_gun', () => {
  it('anahtar yoksa alan yoktur (RPC eski: "Henüz açık değil"); varsa sayı ya da null', () => {
    expect('teslimGun' in ekAlanlariCoz({})).toBe(false)
    expect(ekAlanlariCoz({ teslim_gun: 14 }).teslimGun).toBe(14)
    expect(ekAlanlariCoz({ teslim_gun: 0 }).teslimGun).toBe(0)
    expect(ekAlanlariCoz({ teslim_gun: 365 }).teslimGun).toBe(365)
    expect(ekAlanlariCoz({ teslim_gun: null }).teslimGun).toBeNull()
  })

  it('aralık dışı, ondalık ve sayı olmayan değer satırı düşürmez: boş (null) sayılır', () => {
    for (const kotu of [-1, 366, 2.5, '7', 'x', {}, true]) expect(ekAlanlariCoz({ teslim_gun: kotu }).teslimGun, String(kotu)).toBeNull()
  })
})

describe('teslimYaz', () => {
  it('okunmamış (undefined) = verisiz; boş = null; sayı = sayı metni (0 da değerdir)', () => {
    expect(teslimYaz(satir())).toBeUndefined()
    expect(teslimYaz(satir({ teslimGun: null }))).toBeNull()
    expect(teslimYaz(satir({ teslimGun: 14 }))).toBe('14')
    expect(teslimYaz(satir({ teslimGun: 0 }))).toBe('0')
  })

  it('teslim_gun taşıyan satır yeni RPC sayılır', () => {
    expect(yeniAlanVarMi([satir()])).toBe(false)
    expect(yeniAlanVarMi([satir({ teslimGun: null })])).toBe(true)
  })
})
