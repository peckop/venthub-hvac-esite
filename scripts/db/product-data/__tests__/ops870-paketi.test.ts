/**
 * OPS-870 paketi (sıcaklık alanları, yalnız canlı): manifest sayımı, özet, yalnız boş alana yazım, eksi değerler, baskı adı eşlemesi (E ATEX), kapsam dışı hücreler, geri alma kararı.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canliUygula, geriAlKarari, hedefKarari, manifestIhlalleri } from '../ops870-kurallar.mjs'
import { BAG } from '../ops870-yaz.mjs'
import { argumanlar, main, manifestOzeti, yedekDenetle } from '../ops870-motor.mjs'

const manifest = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
type S = { hedef: string; sku: string; alan: string; eski: null; yeni: number; kaynak: string; alinti: string; dizin: string; kapsam: string }
const satirlar: S[] = manifest.satirlar
const kopya = () => JSON.parse(JSON.stringify(manifest))
const alan = (a: string) => satirlar.filter((s) => s.alan === a)

describe('OPS-870 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 870\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('86 hücre, 73 model, yalnız canlı ve boş alana (eski null); alan sayımı 30 / 13 / 43; hepsi birebir', () => {
    expect(satirlar).toHaveLength(86)
    expect(new Set(satirlar.map((s) => s.sku)).size).toBe(73)
    expect(new Set(satirlar.map((s) => `${s.sku}/${s.alan}`)).size).toBe(86)
    expect(alan('max_ambient_temp_c')).toHaveLength(30)
    expect(alan('min_operating_temperature_c')).toHaveLength(13)
    expect(alan('max_operating_temperature_c')).toHaveLength(43)
    for (const s of satirlar) { expect(s.hedef).toBe('canli'); expect(s.eski).toBeNull(); expect(s.dizin).toBe('birebir'); expect(s.kaynak).toMatch(/dizin: .+ s\.\d+/); expect(s.alinti.length).toBeGreaterThan(20) }
  })

  it('değerler: Nimus/Nimax ortam 60; Slimroof -25/60; Enkelfan -20/60; Kentalfan 60; E ATEX 40; Vort HR 40; ortam alanına yalnız Nimus/Nimax yazılır', () => {
    const deger = (re: RegExp, a: string) => new Set(satirlar.filter((s) => s.alan === a && re.test(s.alinti)).map((s) => s.yeni))
    expect(alan('max_ambient_temp_c').every((s) => s.yeni === 60 && /NIMUS & NIMAX/.test(s.alinti))).toBe(true)
    expect(satirlar.filter((s) => /^VRT-1527[1-9]$/.test(s.sku)).map((s) => `${s.alan}=${s.yeni}`).sort()).toEqual([...Array(9)].flatMap(() => ['max_operating_temperature_c=60', 'min_operating_temperature_c=-25']).sort())
    expect([...deger(/ENKELFAN/, 'min_operating_temperature_c')]).toEqual([-20])
    expect([...deger(/ENKELFAN/, 'max_operating_temperature_c')]).toEqual([60])
    expect([...deger(/KENTALFAN/, 'max_operating_temperature_c')]).toEqual([60])
    expect(satirlar.filter((s) => /^VRT-(12106|10911)$/.test(s.sku)).map((s) => s.yeni)).toEqual([40, 40])
    expect(satirlar.some((s) => s.sku === 'VRT-12101')).toBe(false)
    expect(satirlar.some((s) => /^VRT-15[2-3]\d\d$/.test(s.sku) && s.alan === 'max_ambient_temp_c')).toBe(false)
  })

  it('E ATEX: 14 satırın her birinde baskıdaki ad ile bizim ad yan yana; min sıcaklık (baskıda yok) pakette değil, yalniz_prototipte listesinde', () => {
    const ea = satirlar.filter((s) => /^VRT-403(2\d|3[0-3])$/.test(s.sku))
    expect(ea).toHaveLength(14)
    for (const s of ea) {
      expect(s.alan).toBe('max_operating_temperature_c')
      expect(s.alinti).toMatch(/baskı adı: "E \d{3} [MT] ATEX" \(baskı kodu \d{5}\) ↔ bizim ad: "Vortice E \d{3} [MT] ATEX" \(VRT-\d+\)/)
    }
    const yp: { sku: string; alan: string }[] = manifest.yalniz_prototipte
    expect(yp).toHaveLength(15)
    expect(yp.filter((x) => x.alan === 'min_operating_temperature_c')).toHaveLength(14)
    expect(yp.some((x) => x.sku === 'VRT-12101')).toBe(true)
    for (const x of yp) expect(satirlar.some((s) => s.sku === x.sku && s.alan === x.alan)).toBe(false)
  })

  it('Enkelfan: yalnız 155–310 boyları (baskı aralığı), eksi değer yazılabilir', () => {
    for (const s of satirlar.filter((x) => x.sku.startsWith('AVE-ENKEC'))) expect(s.alinti).toMatch(/boy (155|190|250|310)\)/)
    expect(alan('min_operating_temperature_c').some((s) => s.yeni === -25)).toBe(true)
  })

  it('manifest ihlalleri: dolu eski, kesir, makul dışı sıcaklık, dizin yok, sayım, yanlış kiracı', () => {
    const m = kopya(); m.satirlar[0].eski = 5; expect(manifestIhlalleri(m, BAG.kural).join()).toMatch(/eski null/)
    const k = kopya(); k.satirlar[0].yeni = 60.5; expect(manifestIhlalleri(k, BAG.kural).join()).toMatch(/tam sayı/)
    const a = kopya(); a.satirlar.find((s: S) => s.alan === 'min_operating_temperature_c').yeni = 25; expect(manifestIhlalleri(a, BAG.kural).join()).toMatch(/makul aralıkta değil/)
    const d = kopya(); d.satirlar[0].dizin = 'yok'; expect(manifestIhlalleri(d, BAG.kural).join()).toMatch(/dizin sınıfı/)
    const n = kopya(); n.satirlar.pop(); expect(manifestIhlalleri(n, BAG.kural).join()).toMatch(/beklenen/)
    const c = kopya(); c.kiraci = 'x'; expect(manifestIhlalleri(c, BAG.kural).join()).toMatch(/kiracı/)
  })

  it('hedef kararı: boş → yazılacak; aynı → zaten-yeni; başka dolu değer → beklenmeyen; eksi değer', () => {
    const s = { eski: null, yeni: -25 }
    expect(hedefKarari(undefined, s).durum).toBe('yazilacak')
    expect(hedefKarari(-25, s).durum).toBe('zaten-yeni')
    expect(hedefKarari(-20, s).durum).toBe('beklenmeyen')
    expect(canliUygula({ a: 1 }, { alan: 'min_operating_temperature_c', yeni: -25 })).toEqual({ a: 1, min_operating_temperature_c: -25 })
  })

  it('geri alma kararı (ortak kural): onaylı değer → geri; boş → iş yok; başka değer → dur', () => {
    const s = { yeni: 60 }
    expect(geriAlKarari(60, s).eylem).toBe('geri')
    expect(geriAlKarari(undefined, s).eylem).toBe('zaten-eski')
    expect(geriAlKarari(70, s).eylem).toBe('dur')
  })

  it('yedek denetimi: özetsiz, başka paketin özetli ve dolu eski değerli yedek reddedilir; doğru yedek geçer', () => {
    const ozet = manifestOzeti(BAG.manifestYolu)
    const y = { is: 'ops870', kiraci: manifest.kiraci, ozet, satirlar: [{ sku: satirlar[0]!.sku, alan: satirlar[0]!.alan, onceki: null }] }
    expect(() => yedekDenetle(y, { 'beklenen-ozet': ozet }, BAG, manifest)).not.toThrow()
    expect(() => yedekDenetle(y, {}, BAG, manifest)).toThrow(/YEDEK REDDEDİLDİ/)
    expect(() => yedekDenetle({ ...y, ozet: 'a'.repeat(64) }, { 'beklenen-ozet': ozet }, BAG, manifest)).toThrow(/yedekteki paket özeti/)
    expect(() => yedekDenetle({ ...y, satirlar: [{ ...y.satirlar[0]!, onceki: 33 }] }, { 'beklenen-ozet': ozet }, BAG, manifest)).toThrow(/eski değer boş değil/)
    expect(() => yedekDenetle({ ...y, satirlar: [{ sku: 'ZZZ-1', alan: 'max_ambient_temp_c', onceki: null }] }, { 'beklenen-ozet': ozet }, BAG, manifest)).toThrow(/onaylı pakette yok/)
  })

  it('yazım bayrağı onay ve özet olmadan reddedilir; kuru koşu kapıya takılmaz', async () => {
    expect(argumanlar(['--hedef', 'canli', '--cikti', 'x']).apply).toBe(false)
    expect(() => argumanlar(['--yaz'])).toThrow(/bilinmeyen/)
    await expect(main(['--hedef', 'canli', '--cikti', 'C:/tmp/ktl250/ops870/test-cikti', '--apply'], BAG)).rejects.toThrow(/YAZIM ONAYI YOK/)
    await expect(main(['--hedef', 'canli'], BAG)).rejects.toThrow(/Kullanım/)
  })
})
