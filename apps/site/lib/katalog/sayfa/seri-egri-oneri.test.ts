// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { seriBuyuguBul, type SeriEgriAdayi } from './seri-egri-oneri'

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
