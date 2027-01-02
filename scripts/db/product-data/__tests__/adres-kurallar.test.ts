/**
 * adres-kurallar.mjs — KTL-209 model adres düzeltmesi: manifest denetimi, üç adımlı karar, çakışma, geri alma yedeği.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ONAYLI_KIRACI, adimKarari, adimSatiri, baslangicKarari, cakismalar, manifestIhlalleri, yayinOnKosulIhlalleri, yedekIhlalleri } from '../adres-kurallar.mjs'

const r = (sku = 'VRT-1', o: Record<string, unknown> = {}) => ({ sku, durum: 'yayinda', slug_tr: { eski: 'a-147mm', yeni: 'a-150mm' }, slug_en: { eski: 'b-147mm', yeni: 'b-150mm' }, ...o })
const man = (modeller = [r()]) => ({ kiraci: ONAYLI_KIRACI, modeller })

describe('adres manifesti', () => {
  it('depodaki manifest ihlalsiz, 9 model 18 adres', () => {
    const j = JSON.parse(readFileSync(join(__dirname, '..', 'adres-manifest.json'), 'utf8'))
    expect(manifestIhlalleri(j)).toEqual([])
    expect(j.modeller).toHaveLength(9)
  })
  it('kiracı, aynı adres, geçersiz biçim, yinelenen sku/adres yakalanır', () => {
    expect(manifestIhlalleri({ ...man(), kiraci: 'x' })[0]).toMatch(/kiracı/)
    expect(manifestIhlalleri(man([r('A', { slug_tr: { eski: 'x', yeni: 'x' } })])).join()).toMatch(/aynı/)
    expect(manifestIhlalleri(man([r('A', { slug_tr: { eski: 'x', yeni: 'Büyük Harf' } })])).join()).toMatch(/biçimi/)
    expect(manifestIhlalleri(man([r('A'), r('A')])).join()).toMatch(/iki kez/)
    expect(manifestIhlalleri(man([r('A'), r('B')])).join()).toMatch(/ile aynı/)
    expect(manifestIhlalleri(man([r('A', { durum: 'taslak' })])).join()).toMatch(/yayındaki/)
  })
})

describe('üç adımlı karar', () => {
  const m = r()
  const c = (durum: string, tr = 'a-147mm', en = 'b-147mm') => ({ sku: 'VRT-1', durum, slug_tr: tr, slug_en: en })
  it('yayında+eski → taslağa çek; taslak+eski → adres yaz; taslak+yeni → yayınla; yayında+yeni → bitti', () => {
    expect(adimKarari(c('yayinda'), m).adim).toBe('taslaga-cek')
    expect(adimKarari(c('taslak'), m).adim).toBe('adres-yaz')
    expect(adimKarari(c('taslak', 'a-150mm', 'b-150mm'), m).adim).toBe('yayinla')
    expect(adimKarari(c('yayinda', 'a-150mm', 'b-150mm'), m).adim).toBe('bitti')
  })
  it('beklenmedik adres, durum ya da eksik model kilitler', () => {
    expect(adimKarari(c('yayinda', 'baska', 'b-147mm'), m).adim).toBe('kilit')
    expect(adimKarari(c('arsiv'), m).adim).toBe('kilit')
    expect(adimKarari(undefined, m).adim).toBe('kilit')
  })
  it('adım satırları kısmi güncelleme', () => {
    expect(adimSatiri('taslaga-cek', m)).toEqual({ sku: 'VRT-1', durum: 'taslak' })
    expect(adimSatiri('adres-yaz', m)).toEqual({ sku: 'VRT-1', slug_tr: 'a-150mm', slug_en: 'b-150mm' })
    expect(adimSatiri('yayinla', m)).toEqual({ sku: 'VRT-1', durum: 'yayinda' })
    expect(adimSatiri('bitti', m)).toBeNull()
  })
})

describe('çakışma ve yedek', () => {
  it('yeni adres başka modelde varsa yakalanır; kendi modelinde sayılmaz', () => {
    expect(cakismalar(man(), [{ sku: 'VRT-2', slug_tr: 'a-150mm', slug_en: 'z' }]).join()).toMatch(/VRT-2/)
    expect(cakismalar(man(), [{ sku: 'VRT-1', slug_tr: 'a-150mm', slug_en: 'z' }])).toEqual([])
  })
  it('yedek manifestle bağlı: bilinmeyen/yinelenen sku, başka eski adres, yayında olmayan önceki durum', () => {
    const y = (o: Record<string, unknown> = {}) => ({ modeller: [{ sku: 'VRT-1', durum: 'yayinda', slug_tr: 'a-147mm', slug_en: 'b-147mm', ...o }] })
    expect(yedekIhlalleri(y(), man())).toEqual([])
    expect(yedekIhlalleri(y({ sku: 'X' }), man()).join()).toMatch(/manifestte yok/)
    expect(yedekIhlalleri({ modeller: [...y().modeller, ...y().modeller] }, man()).join()).toMatch(/iki kez/)
    expect(yedekIhlalleri(y({ slug_tr: 'sızdı' }), man()).join()).toMatch(/eski adresleri/)
    expect(yedekIhlalleri(y({ durum: 'taslak' }), man()).join()).toMatch(/yayında değil/)
  })
})

describe('taze yazım başlangıcı ve yayına dönüş ön koşulu', () => {
  const m = r()
  const c = (durum: string, tr = 'a-147mm', en = 'b-147mm') => ({ sku: 'VRT-1', durum, slug_tr: tr, slug_en: en })
  it('canlıda zaten taslakta olan model kilitlenir (kasıtlı taslak yayına çıkmaz)', () => {
    expect(baslangicKarari(c('taslak'), m).adim).toBe('kilit')
    expect(baslangicKarari(c('taslak', 'a-150mm', 'b-150mm'), m).adim).toBe('kilit')
    expect(baslangicKarari(c('yayinda'), m).adim).toBe('taslaga-cek')
    expect(baslangicKarari(c('yayinda', 'a-150mm', 'b-150mm'), m).adim).toBe('bitti')
  })
  const fiyat = (o: Record<string, unknown> = {}) => ({ liste_id: 'L1', net: 10, durum: 'yayinda', gecerli_bas: '2020-01-01T00:00:00Z', gecerli_bit: null, ...o })
  const model = (teklif: boolean | null) => ({ sku: 'VRT-1', id: 'i', teklif_modu: teklif })
  it('görsel yoksa, satıştaki modelde geçerli standart fiyat yoksa yakalanır', () => {
    const std = new Set(['L1'])
    expect(yayinOnKosulIhlalleri(model(true), 1, [], std)).toEqual([])
    expect(yayinOnKosulIhlalleri(model(true), 0, [], std).join()).toMatch(/görseli yok/)
    expect(yayinOnKosulIhlalleri(model(false), 1, [fiyat()], std)).toEqual([])
    expect(yayinOnKosulIhlalleri(model(false), 1, [], std).join()).toMatch(/standart fiyatı yok/)
    expect(yayinOnKosulIhlalleri(model(false), 1, [fiyat({ gecerli_bit: '2021-01-01T00:00:00Z' })], std).join()).toMatch(/standart fiyatı yok/)
    expect(yayinOnKosulIhlalleri(model(false), 1, [fiyat({ liste_id: 'X' })], std).join()).toMatch(/standart fiyatı yok/)
    expect(yayinOnKosulIhlalleri(model(false), 1, [fiyat({ net: 0 })], std).join()).toMatch(/standart fiyatı yok/)
  })
})
