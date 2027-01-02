import { describe, expect, it } from 'vitest'
import { IMHA_ESIGI_MS, imhaUyarisi } from './imha-uyarisi'
import type { GunlukOkuma } from './tipler'

const SIMDI = new Date('2026-12-22T12:00:00.000Z')
const SAAT = 3_600_000
const gun = (oncekiMs: number): GunlukOkuma => ({
  durum: 'tamam',
  satirlar: [{ kosum_id: 'k', kosum_zamani: new Date(SIMDI.getTime() - oncekiMs).toISOString(), silinen: 0, kalan: 0, parti_sayisi: 0, tenant_id: 't' }],
})

describe('imhaUyarisi', () => {
  it('eşik 36 saattir', () => expect(IMHA_ESIGI_MS).toBe(36 * SAAT))
  it('35 saat 59 dk: tamam', () => expect(imhaUyarisi(gun(36 * SAAT - 60_000), SIMDI)).toBe('tamam'))
  it('tam 36 saat: gecikti', () => expect(imhaUyarisi(gun(36 * SAAT), SIMDI)).toBe('gecikti'))
  it('36 saat 1 dk: gecikti', () => expect(imhaUyarisi(gun(36 * SAAT + 60_000), SIMDI)).toBe('gecikti'))
  it('hiç kayıt: hic-kosmadi', () => expect(imhaUyarisi({ durum: 'tamam', satirlar: [] }, SIMDI)).toBe('hic-kosmadi'))
  it('okuma hatası: olculemedi (yeşil değil)', () => {
    const s = imhaUyarisi({ durum: 'olculemedi' }, SIMDI)
    expect(s).toBe('olculemedi')
    expect(s).not.toBe('tamam')
  })
  it('bozuk zaman damgası: olculemedi', () => {
    const o = gun(0)
    if (o.durum === 'tamam') o.satirlar = [{ ...o.satirlar[0]!, kosum_zamani: 'bozuk' }]
    expect(imhaUyarisi(o, SIMDI)).toBe('olculemedi')
  })
  it('gelecekteki koşum (saat kayması): olculemedi', () => expect(imhaUyarisi(gun(-SAAT), SIMDI)).toBe('olculemedi'))
  it('birden çok satırda en yeni sayılır', () => {
    const o = gun(40 * SAAT)
    const yeni = gun(SAAT)
    if (o.durum === 'tamam' && yeni.durum === 'tamam') expect(imhaUyarisi({ durum: 'tamam', satirlar: [...o.satirlar, ...yeni.satirlar] }, SIMDI)).toBe('tamam')
  })
  it('saf: now enjekte, aynı girdi aynı sonuç', () => {
    expect(imhaUyarisi(gun(SAAT), SIMDI)).toBe(imhaUyarisi(gun(SAAT), SIMDI))
  })
})

describe('imhaUyarisi: kalan ve yetki', () => {
  const kalanli = (kalan: number, oncekiMs = SAAT): GunlukOkuma => ({
    durum: 'tamam',
    satirlar: [{ kosum_id: 'k', kosum_zamani: new Date(SIMDI.getTime() - oncekiMs).toISOString(), silinen: 3, kalan, parti_sayisi: 1, tenant_id: 't' }],
  })
  it('kalan 0: tamam; kalan 1: eksik', () => {
    expect(imhaUyarisi(kalanli(0), SIMDI)).toBe('tamam')
    expect(imhaUyarisi(kalanli(1), SIMDI)).toBe('eksik')
  })
  it('gecikti, eksik\'ten önce gelir (36 saat dolmuşsa kalan ne olursa olsun)', () => {
    expect(imhaUyarisi(kalanli(9, 36 * SAAT), SIMDI)).toBe('gecikti')
    expect(imhaUyarisi(kalanli(9, 36 * SAAT - 60_000), SIMDI)).toBe('eksik')
  })
  it('kalan yalnız EN YENİ koşumdan okunur', () => {
    const eski = kalanli(5, 20 * SAAT)
    const yeni = kalanli(0, SAAT)
    if (eski.durum === 'tamam' && yeni.durum === 'tamam') expect(imhaUyarisi({ durum: 'tamam', satirlar: [...eski.satirlar, ...yeni.satirlar] }, SIMDI)).toBe('tamam')
  })
  it('yetki yok: yetkisiz (hiç kayıt DEĞİL, yeşil DEĞİL)', () => {
    const s = imhaUyarisi({ durum: 'yetkisiz' }, SIMDI)
    expect(s).toBe('yetkisiz')
    expect(s).not.toBe('hic-kosmadi')
    expect(s).not.toBe('tamam')
  })
})
