import { describe, expect, it } from 'vitest'

import { TESLIM_GUN_EN_AZ, TESLIM_GUN_EN_COK, teslimGunuMu, teslimMetniniOku } from './teslim-gun'

/**
 * URN-409: teslim günü (katalog_model.teslim_gun, tam sayı, 0-365; NULL = belirtilmemiş, 0 = stoktan hemen). Form ve içe aktarma AYNI okuyucuyu kullanır.
 * Aralık dışı ya da okunamayan değer sessizce boş sayılmaz: `hata` döner (çağıran alan hatası ya da satır uyarısı yazar).
 */
describe('teslimGunuMu: veritabanı kısıtıyla aynı sınır', () => {
  it('sınırlar 0 ve 365; 0 ve 365 geçerli, -1 ve 366 geçersiz', () => {
    expect([TESLIM_GUN_EN_AZ, TESLIM_GUN_EN_COK]).toEqual([0, 365])
    expect(teslimGunuMu(0)).toBe(true)
    expect(teslimGunuMu(365)).toBe(true)
    expect(teslimGunuMu(-1)).toBe(false)
    expect(teslimGunuMu(366)).toBe(false)
  })

  it('ondalık, NaN, sonsuz, metin ve null geçersiz', () => {
    for (const x of [2.5, Number.NaN, Number.POSITIVE_INFINITY, '7', null, undefined, {}, true]) expect(teslimGunuMu(x), String(x)).toBe(false)
  })
})

describe('teslimMetniniOku: form ve CSV hücresi', () => {
  it('boş ya da yalnız boşluk: bos (NULL yazılır, hata değil)', () => {
    expect(teslimMetniniOku('')).toEqual({ tur: 'bos' })
    expect(teslimMetniniOku('   ')).toEqual({ tur: 'bos' })
    expect(teslimMetniniOku('\u00a0')).toEqual({ tur: 'bos' })
  })

  it('0 ve 365 sınırında değer; öndeki sıfır ve çevre boşluk kabul', () => {
    expect(teslimMetniniOku('0')).toEqual({ tur: 'deger', gun: 0 })
    expect(teslimMetniniOku('365')).toEqual({ tur: 'deger', gun: 365 })
    expect(teslimMetniniOku(' 14 ')).toEqual({ tur: 'deger', gun: 14 })
    expect(teslimMetniniOku('007')).toEqual({ tur: 'deger', gun: 7 })
  })

  it('366, eksi, ondalık (nokta ya da virgül), harf, birim, binlik ve bilimsel yazım hata: sessizce boş sayılmaz', () => {
    for (const ham of ['366', '-1', '-0', '2,5', '2.5', '12.0', 'abc', '14 gün', '1e2', '+5', '1.000', '٣', '３']) expect(teslimMetniniOku(ham), ham).toEqual({ tur: 'hata' })
  })
})
