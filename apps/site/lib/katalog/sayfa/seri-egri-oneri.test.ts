// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { egriModeliSec, enBuyukEgrili, seriBuyuguBul, type SeriEgriAdayi } from './seri-egri-oneri'

/** Basınç debiyle doğrusal düşer: azami debi `q`, kapalı basınç `p`. */
const egri = (ad: string, q: number, p: number) => ({ ad, pq: [[0, p], [q / 2, p * 0.7], [q, 0]] as Array<[number, number]> })
const kucuk: SeriEgriAdayi = { sku: 'K', ad: 'Küçük', href: '/tr/urunler/k', kademeler: [egri('1. hız', 200, 80)] }
const orta: SeriEgriAdayi = { sku: 'O', ad: 'Orta', href: '/tr/urunler/o', kademeler: [egri('1. hız', 500, 120), egri('2. hız', 900, 250)] }
const buyuk: SeriEgriAdayi = { sku: 'B', ad: 'Büyük', kademeler: [egri('1. hız', 1500, 300)] }

describe('seriBuyuguBul (URN-287)', () => {
  it('görünen model yetmiyorsa serideki yeten EN KÜÇÜK modeli ve yeten ilk kademeyi önerir', () => {
    const o = seriBuyuguBul([kucuk, buyuk, orta], 'K', 600, 100)
    expect(o).toEqual({ sku: 'O', ad: 'Orta', kademe: '2. hız', href: '/tr/urunler/o' })
  })

  it('görünen modelin kendisi aday olmaz', () => {
    expect(seriBuyuguBul([kucuk], 'K', 100, 10)).toBeNull()
  })

  it('seride yeten yoksa null: "seride model yok" hükmü doğrudur (SR-70)', () => {
    expect(seriBuyuguBul([kucuk, orta, buyuk], 'K', 3000, 600)).toBeNull()
  })

  it('adresi olmayan modelde href alanı yazılmaz', () => {
    const o = seriBuyuguBul([kucuk, buyuk], 'K', 1000, 100)
    expect(o).toEqual({ sku: 'B', ad: 'Büyük', kademe: '1. hız' })
    expect(o).not.toHaveProperty('href')
  })

  it('geçersiz giriş (debi sıfır, negatif basınç, sayı değil) ve eğrisiz aday önerisiz kalır', () => {
    expect(seriBuyuguBul([orta], 'K', 0, 10)).toBeNull()
    expect(seriBuyuguBul([orta], 'K', 100, -1)).toBeNull()
    expect(seriBuyuguBul([orta], 'K', Number.NaN, 10)).toBeNull()
    expect(seriBuyuguBul([{ sku: 'X', ad: 'X', kademeler: [] }, { sku: 'Y', ad: 'Y', kademeler: [{ ad: 't', pq: [[10, 5]] }] }], 'K', 5, 1)).toBeNull()
  })
})

describe('egriModeliSec (URN-286, prototip Aile.dc.html:124)', () => {
  it('yetenlerin en küçüğü; sıra girdi sırasına bağlı değil', () => {
    expect(egriModeliSec([buyuk, orta, kucuk], 300, 100)?.sku).toBe('O')
    expect(egriModeliSec([buyuk, kucuk, orta], 100, 30)?.sku).toBe('K')
  })
  it('hiçbiri yetmiyorsa en büyük model', () => {
    expect(egriModeliSec([kucuk, buyuk, orta], 3000, 600)?.sku).toBe('B')
  })
  it('girdi eksik ya da geçersizse ya da aday yoksa null (varsayılan modelde kalınır)', () => {
    expect(egriModeliSec([kucuk, orta], null, 100)).toBeNull()
    expect(egriModeliSec([kucuk, orta], 100, null)).toBeNull()
    expect(egriModeliSec([kucuk, orta], 0, 10)).toBeNull()
    expect(egriModeliSec([], 100, 10)).toBeNull()
    expect(egriModeliSec([{ sku: 'X', ad: 'X', kademeler: [] }], 100, 10)).toBeNull()
  })
})

describe('enBuyukEgrili (SR-65, girdi yokken varsayılan)', () => {
  const satir = (sku: string, q: number | null) => ({ sku, egri: q === null ? [] : [egri('1. hız', q, 100)] })
  it('eğrisi olan modellerin azami debisi en yüksek olanı; eğrisizler atlanır; eşitlikte listede ilk', () => {
    expect(enBuyukEgrili([satir('A', 200), satir('B', null), satir('C', 900), satir('D', 900), satir('E', 500)])?.sku).toBe('C')
  })
  it('hiçbir modelde eğri yoksa ya da liste boşsa undefined', () => {
    expect(enBuyukEgrili([satir('A', null)])).toBeUndefined()
    expect(enBuyukEgrili([])).toBeUndefined()
  })
})
