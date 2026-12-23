/**
 * OPS-876 paketi (max_delivery_ls, yalnız canlı): manifest sayımı, özet, yalnız boş alana, çevrim doğruluğu (m3/h ÷ 3,6, ±0,01), geri alma kararı.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canliUygula, geriAlKarari, hedefKarari, manifestIhlalleri } from '../ops876-kurallar.mjs'
import { BAG } from '../ops876-yaz.mjs'
import { argumanlar, manifestOzeti } from '../ops876-motor.mjs'

type S = { hedef: string; sku: string; alan: string; eski: unknown; yeni: number; kaynak: string; alinti: string; dizin: string }
type M = { kiraci: string; satirlar: S[] }
const manifest: M = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
const satirlar = manifest.satirlar
const kopya = (): M => JSON.parse(JSON.stringify(manifest))

describe('OPS-876 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 876\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('229 hücre, tek alan, canlı, boş alana, hepsi çevrim', () => {
    expect(satirlar).toHaveLength(229)
    expect(new Set(satirlar.map((s) => s.sku)).size).toBe(229)
    for (const s of satirlar) { expect(s.hedef).toBe('canli'); expect(s.alan).toBe('max_delivery_ls'); expect(s.eski).toBeNull(); expect(s.dizin).toBe('cevrim') }
  })

  it('her satırda l/s değeri, alıntıdaki m3/h ÷ 3,6 (2 haneye yuvarlı) ile ±0,01 içinde tutar', () => {
    for (const s of satirlar) {
      const m = /max_delivery_m3h ([\d.]+) ÷ 3,6/.exec(s.alinti)
      expect(m, s.sku).not.toBeNull()
      expect(Math.abs(Math.round((Number(m?.[1]) / 3.6) * 100) / 100 - s.yeni), s.sku).toBeLessThanOrEqual(0.0100001)
    }
  })

  it('ihlaller: dolu eski, aralık dışı, 3 ondalık, yanlış dizin, bilinmeyen alan, çift satır, kiracı', () => {
    const dene = (f: (m: M) => void) => { const m = kopya(); f(m); return manifestIhlalleri(m, BAG.kural).join() }
    expect(dene((m) => { m.satirlar[0].eski = 5 })).toMatch(/boş alana/)
    expect(dene((m) => { m.satirlar[0].yeni = 0 })).toMatch(/makul/)
    expect(dene((m) => { m.satirlar[0].yeni = 1.234 })).toMatch(/ondalık/)
    expect(dene((m) => { m.satirlar[0].dizin = 'birebir' })).toMatch(/cevrim/)
    expect(dene((m) => { m.satirlar[0].alan = 'weight_kg' })).toMatch(/yazılamaz/)
    expect(dene((m) => { m.satirlar.push(m.satirlar[0]) })).toMatch(/iki kez/)
    expect(dene((m) => { m.kiraci = 'x' })).toMatch(/onaylı kiracı/)
  })

  it('hedef kararı ve uygulama: yalnız boşa yazar, dolu farklı değer durdurur', () => {
    const s = satirlar[0]
    expect(hedefKarari(undefined, s).durum).toBe('yazilacak')
    expect(hedefKarari(s.yeni, s).durum).toBe('zaten-yeni')
    expect(hedefKarari(s.yeni + 1, s).durum).toBe('beklenmeyen')
    expect(canliUygula({ a: 1 }, s)).toEqual({ a: 1, max_delivery_ls: s.yeni })
  })

  it('geri alma: yazılan yerindeyse geri, boşsa zaten eski, üçüncü değerse dur', () => {
    const s = satirlar[0]
    expect(geriAlKarari(s.yeni, s).eylem).toBe('geri')
    expect(geriAlKarari(undefined, s).eylem).toBe('zaten-eski')
    expect(geriAlKarari(s.yeni + 1, s).eylem).toBe('dur')
  })

  it('bayraksız argümanlar kuru koşudur', () => {
    expect(argumanlar(['--hedef', 'canli', '--cikti', 'x']).apply).toBe(false)
  })
})
