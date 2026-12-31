import { describe, expect, it } from 'vitest'
import { perde, perdeOner } from './hesap'
import { SINIR_ALT, ondalikHane, sinirAltinda } from './hesapla-sinir'
import { enKucukGovde, PERDE_GOVDE_M } from './perde-govde'
import { HESAP_VERISI } from './veri'

/**
 * TSR-334: perde kapı eninin alt sınırı üründen türer. Beklenen boylar Vortice AIR DOOR RANGE s.7 ölçü tablosunun A sütunudur (mm),
 * ürün kaydındaki `size_a_mm` ile aynıdır; en kısa cihaz AIR DOOR AD 900 = 900 mm.
 */
const P = { boy: '2.5', ic: '20', dis: '0', cephe: 'kismen', ruzgar: '5' }

describe('perde gövde boyu (TSR-334)', () => {
  it('sekiz modelin hepsinde gövde boyu var ve üretici tablosuyla aynı', () => {
    const boylar = Object.fromEntries((HESAP_VERISI.perde?.model ?? []).map((m) => [m.sku, m.govdeM]))
    expect(boylar).toEqual({
      'VRT-65195': 0.9, 'VRT-65196': 1.2, 'VRT-65197': 1.5, 'VRT-65198': 2,
      'VRT-65155': 0.95, 'VRT-65156': 0.95, 'VRT-65157': 1.23, 'VRT-65158': 1.51,
    })
    expect(Object.keys(PERDE_GOVDE_M)).toHaveLength(8)
  })

  it('sekiz modelin hepsinde motor gücü var ve üretici tablosuyla aynı (TSR-338; AIR DOOR RANGE 2025 s.6, 2015 s.7, en yüksek hız)', () => {
    expect(Object.fromEntries((HESAP_VERISI.perde?.model ?? []).map((m) => [m.sku, m.motorW]))).toEqual({
      'VRT-65195': 160, 'VRT-65196': 200, 'VRT-65197': 230, 'VRT-65198': 350,
      'VRT-65155': 160, 'VRT-65156': 160, 'VRT-65157': 200, 'VRT-65158': 230,
    })
  })

  it('sınır tablodan türer: en kısa cihaz değişince sınır değişir', () => {
    expect(SINIR_ALT.hpEn).toBe(0.9)
    expect(enKucukGovde({ a: 1.2, b: 0.75, c: 2 })).toBe(0.75)
  })
})

describe('kapı eni alt sınırı (TSR-334)', () => {
  it('sınırın kendisi geçerli, altı sınır dışı; virgül ve nokta aynı; boş ve harf aşım değildir', () => {
    expect(sinirAltinda('hpEn', '0,9')).toBe(false)
    expect(sinirAltinda('hpEn', '0.9')).toBe(false)
    expect(sinirAltinda('hpEn', '0,89')).toBe(true)
    expect(sinirAltinda('hpEn', '0.5')).toBe(true)
    expect(sinirAltinda('hpEn', '0')).toBe(true)
    expect(sinirAltinda('hpEn', '')).toBe(false)
    expect(sinirAltinda('hpEn', 'abc')).toBe(false)
  })

  it('perde(): 0,5 ve 0,89 m hesaplanmaz ve model önerilmez; 0,9 · 1,0 · 2,2 m hesaplanır, değer kırpılmaz', () => {
    for (const en of ['0,5', '0,89']) {
      const s = perde({ ...P, en })
      expect(s).toEqual({ hata: 'hp.hata-olcu' })
      expect(perdeOner(s, HESAP_VERISI).liste).toEqual([])
    }
    for (const [en, W] of [['0,9', 0.9], ['1,0', 1], ['2,2', 2.2]] as const) {
      const s = perde({ ...P, en })
      expect(s.hata === undefined && s.girdi.W).toBe(W)
      expect(perdeOner(s, HESAP_VERISI).liste.length).toBeGreaterThan(0)
    }
  })

  it('kapı yüksekliği alt sınırı 1,5 m (değişmedi)', () => {
    expect(perde({ ...P, en: '1', boy: '1,5' }).hata).toBeUndefined()
    expect(perde({ ...P, en: '1', boy: '1,4' }).hata).toBe('hp.hata-olcu')
  })

  it('ondalikHane: sınır yuvarlanmadan yazılır', () => {
    expect([ondalikHane(0.9), ondalikHane(0.95), ondalikHane(10)]).toEqual([1, 2, 0])
  })
})
