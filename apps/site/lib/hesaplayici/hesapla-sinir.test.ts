import { describe, expect, it } from 'vitest'
import { ihtiyac } from './fan-secim'
import { jet, perde } from './hesap'
import { SINIR, sinirAsti, type SinirAlani } from './hesapla-sinir'

/**
 * TSR-330: Hesapla girdi üst sınırları. Sınırın kendisi geçerli, bir sonraki değer hata; aşan değer kırpılmaz, hesaba girmez.
 * Beklenen sayılar OPS kararından (alan 100.000 m², yükseklik 100 m, değişim 1.000) ve elle hesaptan gelir: 20 m² × 2,7 m × 6 = 324 → 325 m³/h.
 */
describe('sinirAsti (TSR-330)', () => {
  const OPS: ReadonlyArray<readonly [SinirAlani, number]> = [['alan', 100000], ['yuk', 100], ['deg', 1000]]

  it.each(OPS)('%s: %d geçerli, hemen üstü sınır aşımı', (k, sinir) => {
    expect(SINIR[k]).toBe(sinir)
    expect(sinirAsti(k, String(sinir))).toBe(false)
    expect(sinirAsti(k, String(sinir - 1))).toBe(false)
    expect(sinirAsti(k, String(sinir + 1))).toBe(true)
  })

  it('ondalık: 100.000 m² geçerli, 100000,5 hata; virgül ve nokta aynı sayıdır', () => {
    expect(sinirAsti('alan', '100000.0')).toBe(false)
    expect(sinirAsti('alan', '100000,5')).toBe(true)
    expect(sinirAsti('alan', '100000.5')).toBe(true)
    expect(sinirAsti('yuk', '2,7')).toBe(false)
    expect(sinirAsti('yuk', '2.7')).toBe(false)
    expect(sinirAsti('yuk', '100,01')).toBe(true)
  })

  it('1e9 ve 1e999 (sonsuz) sınırı aşar; boş, harf ve negatif aşım sayılmaz', () => {
    expect(sinirAsti('alan', '1e9')).toBe(true)
    expect(sinirAsti('alan', '1e999')).toBe(true)
    expect(sinirAsti('alan', '')).toBe(false)
    expect(sinirAsti('alan', undefined)).toBe(false)
    expect(sinirAsti('alan', 'abc')).toBe(false)
    expect(sinirAsti('alan', '-5')).toBe(false)
  })
})

describe('ihtiyac: sınırı aşan girdi hesaba girmez, kırpılmaz (TSR-330)', () => {
  it('varsayılan oda: 325 m³/h', () => {
    const I = ihtiyac({ alan: '20', yuk: '2.7', deg: '6' })
    expect(I.Qo).toBe(325)
    expect(I.HQ).toBe(325)
  })

  it('"2.7" ve "2,7" ikisi de geçerli ve aynı sonuç', () => {
    expect(ihtiyac({ alan: '20', yuk: '2,7', deg: '6' }).HQ).toBe(325)
    expect(ihtiyac({ alan: '20', yuk: '2.7', deg: '6' }).HQ).toBe(325)
  })

  it('alan tam sınırda (100.000 m²) hesaplanır: 100000 × 2,7 × 6 = 1.620.000 m³/h', () => {
    const I = ihtiyac({ alan: '100000', yuk: '2.7', deg: '6' })
    expect(I.a).toBe(100000)
    expect(I.Qo).toBe(1620000)
  })

  it('alan 100.001: hesap yok (a, V, Qo, HQ null); taban değere düşmez', () => {
    const I = ihtiyac({ alan: '100001', yuk: '2.7', deg: '6' })
    expect(I.a).toBeNull()
    expect(I.V).toBeNull()
    expect(I.Qo).toBeNull()
    expect(I.HQ).toBeNull()
  })

  it('yükseklik 100 geçerli, 100,01 hata; değişim 1.000 geçerli, 1.001 hata', () => {
    expect(ihtiyac({ alan: '20', yuk: '100', deg: '6' }).HQ).toBe(12000)
    expect(ihtiyac({ alan: '20', yuk: '100,01', deg: '6' }).HQ).toBeNull()
    expect(ihtiyac({ alan: '20', yuk: '2.7', deg: '1000' }).HQ).toBe(54000)
    expect(ihtiyac({ alan: '20', yuk: '2.7', deg: '1001' }).HQ).toBeNull()
  })

  it('alan 1e9: sonuç yok (önceki ölçümde 114 katrilyon basıyordu)', () => {
    const I = ihtiyac({ alan: '1e9', yuk: '2.7', deg: '6' })
    expect(I.Qo).toBeNull()
    expect(I.HQ).toBeNull()
  })

  it('kaynaklı debili mekânda (banyo) aşan alan yöntemi etkilemez; hat debisi yine açıkça girilebilir', () => {
    expect(ihtiyac({ mekan: 'banyo', yontem: 'kaynak', alan: '1e9', yuk: '2.7', deg: '6' }).HQ).toBe(85)
  })
})

describe('perde ve jet: sınır (TSR-330)', () => {
  const P = { ic: '20', dis: '0', cephe: 'kismen', ruzgar: '5' }
  it('perde: en 10 ve boy 6 geçerli; 10,01 ve 6,01 hata (eski canlı sınır korunur)', () => {
    expect(perde({ ...P, en: '10', boy: '6' }).hata).toBeUndefined()
    expect(perde({ ...P, en: '10,01', boy: '6' }).hata).toBe('hp.hata-olcu')
    expect(perde({ ...P, en: '10', boy: '6,01' }).hata).toBe('hp.hata-olcu')
  })

  const J0 = { tip: 'otopark', mod: 'normal', boy: '50', en: '20', yukseklik: '3', kapasite: '40', trafik: '100', pay: '20', mevsim: 'yaz', guc: '30', karsi: '0' }
  it('jet: varsayılan girdi hesaplanır', () => {
    expect(jet(J0).hata).toBeUndefined()
  })

  it.each([
    ['boy', 15000], ['en', 200], ['yukseklik', 100], ['kapasite', 100000], ['trafik', 6000], ['pay', 100], ['karsi', 1000],
  ] as const)('jet %s: %d geçerli, hemen üstü "ha.hata-sinir" (hesap yok)', (alan, sinir) => {
    const J = { ...J0, tip: alan === 'trafik' || alan === 'karsi' ? 'tunel' : 'otopark' } /* kutu yalnız kendi uygulamasında okunur */
    expect(jet({ ...J, [alan]: String(sinir) }).hata).toBeUndefined()
    expect(jet({ ...J, [alan]: String(sinir + 1) }).hata).toBe('ha.hata-sinir')
    expect(jet({ ...J, [alan]: String(sinir) + ',5' }).hata).toBe('ha.hata-sinir')
  })

  it('jet: 1e9 yükseklik hesaba girmez', () => {
    expect(jet({ ...J0, yukseklik: '1e9' }).hata).toBe('ha.hata-sinir')
  })
})
