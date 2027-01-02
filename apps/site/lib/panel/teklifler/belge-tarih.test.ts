import { describe, expect, it } from 'vitest'

import { gunEkle, gunFarki, tarihCoz, tarihGoster } from './belge-tarih'

describe('tarihCoz / tarihGoster', () => {
  it('GG.AA.YYYY ve GG/AA/YYYY ISO olur; tek haneli gün-ay kabul edilir', () => {
    expect(tarihCoz('31.12.2026')).toBe('2026-12-31')
    expect(tarihCoz(' 1/2/2027 ')).toBe('2027-02-01')
    expect(tarihGoster('2026-12-31')).toBe('31.12.2026')
  })
  it('olmayan gün, ay, yıl biçimi ve boş yazı reddedilir', () => {
    for (const kotu of ['', '31.02.2026', '00.01.2026', '32.01.2026', '15.13.2026', '1.1.26', '2026-12-31', 'abc', '31.12']) expect(tarihCoz(kotu), kotu).toBeNull()
    expect(tarihGoster('x')).toBe('')
    expect(tarihGoster('2026-02-30')).toBe('')
  })
  it('artık yıl: 29.02.2028 geçerli, 29.02.2027 değil', () => {
    expect(tarihCoz('29.02.2028')).toBe('2028-02-29')
    expect(tarihCoz('29.02.2027')).toBeNull()
  })
})

describe('gunFarki / gunEkle', () => {
  it('takvim günü farkı (ay ve yıl geçişi, artık yıl)', () => {
    expect(gunFarki('2026-12-31', '2027-01-30')).toBe(30)
    expect(gunFarki('2028-02-28', '2028-03-01')).toBe(2)
    expect(gunFarki('2026-12-31', '2026-12-31')).toBe(0)
    expect(gunFarki('2026-12-31', '2026-12-30')).toBe(-1)
    expect(gunFarki('x', '2026-12-31')).toBeNull()
  })
  it('gunEkle yıl sonunu geçer ve gunFarki ile tutarlıdır', () => {
    expect(gunEkle('2026-12-31', 30)).toBe('2027-01-30')
    expect(gunEkle('2026-12-31', 7)).toBe('2027-01-07')
    expect(gunEkle('2026-12-31', 0)).toBe('2026-12-31')
    expect(gunEkle('bozuk', 1)).toBeNull()
    expect(gunEkle('2026-12-31', 1.5)).toBeNull()
    for (const n of [1, 7, 15, 30, 365]) expect(gunFarki('2026-12-31', gunEkle('2026-12-31', n) ?? '')).toBe(n)
  })
})
