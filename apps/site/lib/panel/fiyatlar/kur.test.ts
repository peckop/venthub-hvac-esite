import { describe, expect, it } from 'vitest'
import { gunFarki, gunYaz, istanbulGunu, KUR_BAYAT_GUN, kurlariCoz, kurYaz, spreadYaz } from './kur'
import { kurSatiri } from './test-destek'

describe('gunFarki / istanbulGunu', () => {
  it('tam gün farkı; ay sonu ve artık yıl doğru; bozuk biçim null', () => {
    expect(gunFarki('2026-12-24', '2026-12-25')).toBe(1)
    expect(gunFarki('2026-12-21', '2026-12-25')).toBe(4)
    expect(gunFarki('2024-02-28', '2024-03-01')).toBe(2)
    expect(gunFarki('2026-12-24', '2026-12-24')).toBe(0)
    expect(gunFarki('24.12.2026', '2026-12-25')).toBeNull()
    expect(gunFarki('2026-13-40', '2026-12-25')).toBeNull()
    expect(gunFarki('2026-02-30', '2026-12-25')).toBeNull()
  })

  it('İstanbul günü UTC gece yarısından sonraki saatte ertesi güne geçer', () => {
    expect(istanbulGunu(new Date('2026-12-24T21:30:00Z'))).toBe('2026-12-25')
    expect(istanbulGunu(new Date('2026-12-24T20:30:00Z'))).toBe('2026-12-24')
  })
})

describe('kurlariCoz', () => {
  const BUGUN = '2026-12-25'

  it('her para için en yeni gün seçilir; sıra USD, EUR; kur olduğu gibi (çevrim yok)', () => {
    const k = kurlariCoz([kurSatiri('EUR', 56.1, '2026-12-23'), kurSatiri('USD', 48.1, '2026-12-23'), kurSatiri('USD', 48.2, '2026-12-24'), kurSatiri('EUR', 56.2, '2026-12-24')], BUGUN)
    expect(k?.map((x) => [x.para, x.kur, x.gun, x.taban])).toEqual([['USD', 48.2, '2026-12-24', 'TRY'], ['EUR', 56.2, '2026-12-24', 'TRY']])
  })

  it('bayatlık eşiği: eşikte taze, eşiği aşınca bayat', () => {
    const taze = kurlariCoz([kurSatiri('USD', 48, '2026-12-22')], BUGUN) // 3 gün
    const bayat = kurlariCoz([kurSatiri('USD', 48, '2026-12-21')], BUGUN) // 4 gün
    expect(KUR_BAYAT_GUN).toBe(3)
    expect(taze?.[0]).toMatchObject({ gunFarki: 3, bayat: false })
    expect(bayat?.[0]).toMatchObject({ gunFarki: 4, bayat: true })
  })

  it('gelecek tarihli kayıt 0 gün sayılır, bayat olmaz', () => {
    expect(kurlariCoz([kurSatiri('USD', 48, '2026-12-30')], BUGUN)?.[0]).toMatchObject({ gunFarki: 0, bayat: false })
  })

  it('aynı gün elle (manual) kayıt tcmb kaydını ezer', () => {
    const k = kurlariCoz([kurSatiri('USD', 48, '2026-12-24'), kurSatiri('USD', 49.5, '2026-12-24', { source: 'manual', fetched_at: '2026-12-24T08:00:00Z' })], BUGUN)
    expect(k?.[0]).toMatchObject({ kur: 49.5, kaynak: 'elle' })
  })

  it('kayıt yok: boş dizi (null değil); numeric metin gelirse sayıya çevrilir; kur farkı payı taşınır', () => {
    expect(kurlariCoz([], BUGUN)).toEqual([])
    expect(kurlariCoz([kurSatiri('EUR', '55.5000', '2026-12-24', { spread_pct: '1.5' })], BUGUN)?.[0]).toMatchObject({ para: 'EUR', kur: 55.5, spreadYuzde: 1.5 })
  })

  it('bozuk satır bütün sonucu null yapar (yarım kur yok)', () => {
    expect(kurlariCoz([kurSatiri('USD', 48, '2026-12-24'), kurSatiri('EUR', 0, '2026-12-24')], BUGUN)).toBeNull()
    expect(kurlariCoz([kurSatiri('USD', 48, '24.12.2026')], BUGUN)).toBeNull()
    expect(kurlariCoz([{ base_ccy: 'TRY' }], BUGUN)).toBeNull()
    expect(kurlariCoz(null, BUGUN)).toBeNull()
  })
})

describe('biçimler', () => {
  it('kurYaz: 2-4 ondalık, simge taban kodundan (TR/EN ayraç)', () => {
    expect(kurYaz(48.1234, 'TRY', 'tr')).toBe('48,1234 ₺')
    expect(kurYaz(48, 'TRY', 'en')).toBe('48.00 ₺')
    expect(kurYaz(2.5, 'XYZ', 'tr')).toBe('2,50 XYZ')
  })

  it('spreadYaz: pay yoksa null', () => {
    expect(spreadYaz(0, 'tr')).toBeNull()
    expect(spreadYaz(1.5, 'tr')).toBe('+%1,5')
    expect(spreadYaz(1.5, 'en')).toBe('+%1.5')
  })

  it('gunYaz: gün kaymaz; bozuk biçim olduğu gibi', () => {
    expect(gunYaz('2026-12-24', 'en')).toContain('24')
    expect(gunYaz('2026-12-24', 'tr')).toContain('24')
    expect(gunYaz('bozuk', 'tr')).toBe('bozuk')
  })
})
