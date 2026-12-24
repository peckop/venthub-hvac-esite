/**
 * OPS-873 paketi (teknik alan aktarımı, yalnız canlı): manifest sayımı, özet, yalnız boş alana yazım kuralı, kaynak ve dizin sınıfı, çevrim tutarlılığı, geri alma kararı.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canliUygula, geriAlKarari, hedefKarari, manifestIhlalleri } from '../ops873-kurallar.mjs'
import { BAG } from '../ops873-yaz.mjs'
import { argumanlar, main, manifestOzeti } from '../ops873-motor.mjs'

const manifest = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
type S = { hedef: string; sku: string; alan: string; eski: null; yeni: number | string; kaynak: string; alinti: string; dizin: string }
const satirlar: S[] = manifest.satirlar
const kopya = () => JSON.parse(JSON.stringify(manifest))
const bul = (sku: string, alan: string) => satirlar.find((s) => s.sku === sku && s.alan === alan)

describe('OPS-873 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 873\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('59 hücre, yalnız canlı, hepsi boş alana yazım (eski null), sku başına tek alan', () => {
    expect(satirlar).toHaveLength(59)
    expect(new Set(satirlar.map((s) => s.sku)).size).toBe(27)
    expect(new Set(satirlar.map((s) => `${s.sku}/${s.alan}`)).size).toBe(59)
    for (const s of satirlar) {
      expect(s.hedef).toBe('canli')
      expect(s.eski).toBeNull()
      expect(s.yeni).not.toBeNull()
    }
  })

  it('her satırda kaynak, alıntı ve dizin sınıfı var; sınıf sayımı 50 birebir, 9 çevrim; dizinde olmayan 3 hücre yalnız prototipte listesinde', () => {
    const say: Record<string, number> = {}
    for (const s of satirlar) {
      expect(s.kaynak).toMatch(/katalog-2026-10-04\.json/)
      expect(s.alinti.length).toBeGreaterThan(10)
      say[s.dizin] = (say[s.dizin] ?? 0) + 1
    }
    expect(say).toEqual({ birebir: 50, cevrim: 9 })
    expect(manifest.dizin_sayimi).toEqual(say)
    expect(manifest.yalniz_prototipte.map((x: { sku: string; alan: string }) => x.sku + '.' + x.alan).sort()).toEqual(['AVE-11569.motor_type', 'VRT-25095.motor_type', 'VRT-25096.motor_type'])
    for (const s of satirlar.filter((x) => x.dizin === 'birebir')) expect(s.kaynak).toMatch(/dizin: .+ s\.\d+/)
  })

  it('max_delivery_ls hücreleri max_delivery_m3h bölü 3,6 çevrimi (2 hane); motor_efficiency_class pakette yok', () => {
    const ls = satirlar.filter((s) => s.alan === 'max_delivery_ls')
    expect(ls).toHaveLength(7)
    for (const s of ls) {
      expect(s.dizin).toBe('cevrim')
      const m3 = Number(/max_delivery_m3h ([\d.]+) m3\/h/.exec(s.alinti)?.[1])
      expect(Math.abs(Math.round((m3 / 3.6) * 100) / 100 - (s.yeni as number))).toBeLessThan(0.006)
    }
    expect(satirlar.some((s) => s.alan === 'motor_efficiency_class')).toBe(false)
  })

  it('örnek hücreler: SEAT 20 ATEX 9,7 kg; JET 15,2 kg; VORTICENT atex_zone metin; HRI FLAT 100 l/s', () => {
    expect(bul('SEA-51201003', 'weight_kg')?.yeni).toBe(9.7)
    expect(bul('SEA-51201003', 'rated_power_w')).toMatchObject({ yeni: 180, dizin: 'cevrim' })
    expect(bul('SEA-72252010', 'weight_kg')?.yeni).toBe(15.2)
    expect(bul('VRT-253100106XN', 'atex_zone')?.yeni).toBe('Zone 2')
    expect(bul('VRT-253100106XN', 'weight_kg')).toMatchObject({ yeni: 7, dizin: 'birebir' })
    expect(bul('VRT-253100106XN', 'rated_power_w')).toMatchObject({ yeni: 250, dizin: 'cevrim' })
    expect(satirlar.some((s) => s.alan === 'motor_type')).toBe(false)
    expect(bul('VRT-10920', 'max_delivery_ls')).toMatchObject({ yeni: 100, dizin: 'cevrim' })
  })

  it('kural: dolu değerde yazım reddedilir, aynı değer zaten-yeni, boş alan yazılacak', () => {
    const s = bul('SEA-72252010', 'weight_kg') as S
    expect(hedefKarari(undefined, s).durum).toBe('yazilacak')
    expect(hedefKarari(null, s).durum).toBe('yazilacak')
    expect(hedefKarari(15.2, s).durum).toBe('zaten-yeni')
    expect(hedefKarari(20, s).durum).toBe('beklenmeyen')
    const z = bul('VRT-253100106XN', 'atex_zone') as S
    expect(hedefKarari('Zone 2', z).durum).toBe('zaten-yeni')
    expect(hedefKarari('Zone 1', z).durum).toBe('beklenmeyen')
  })

  it('canliUygula yalnız ilgili anahtarı ekler; geri alma yazılan hâl yerindeyse geri, değişmişse atla', () => {
    const s = bul('SEA-72252010', 'weight_kg') as S
    expect(canliUygula({ rpm_max: 1720 }, s)).toEqual({ rpm_max: 1720, weight_kg: 15.2 })
    expect(geriAlKarari(15.2, s)).toEqual({ eylem: 'geri' })
    expect(geriAlKarari(16, s).eylem).toBe('atla')
  })

  it('manifest ihlalleri: dolu eski, yanlış kiracı, kaynaksız, sınıfsız, bilinmeyen alan, iki kez, sayım uyuşmazlığı', () => {
    const dolu = kopya(); dolu.satirlar[0].eski = 5
    expect(manifestIhlalleri(dolu, BAG.kural).join('|')).toMatch(/yalnız boş alana yazılır/)
    const kir = kopya(); kir.kiraci = 'x'
    expect(manifestIhlalleri(kir, BAG.kural).join('|')).toMatch(/onaylı kiracı değil/)
    const kay = kopya(); kay.satirlar[1].kaynak = 'kısa'
    expect(manifestIhlalleri(kay, BAG.kural).join('|')).toMatch(/kaynak/)
    const snf = kopya(); snf.satirlar[2].dizin = 'belki'
    expect(manifestIhlalleri(snf, BAG.kural).join('|')).toMatch(/dizin sınıfı/)
    const alan = kopya(); alan.satirlar[3].alan = 'min_delivery_m3h'
    expect(manifestIhlalleri(alan, BAG.kural).join('|')).toMatch(/yazılamaz/)
    const iki = kopya(); iki.satirlar.push({ ...iki.satirlar[0] })
    expect(manifestIhlalleri(iki, BAG.kural).join('|')).toMatch(/iki kez/)
    const sayim = kopya(); sayim.satirlar.pop()
    expect(manifestIhlalleri(sayim, BAG.kural).join('|')).toMatch(/satır, beklenen/)
  })

  it('motor girişi: yalnız --hedef canli kabul edilir (unopim, eksik ya da bilinmeyen hedef kod 2 ile reddedilir), --sadece artık yok', async () => {
    for (const argv of [['--hedef', 'unopim', '--cikti', 'x'], ['--cikti', 'x'], ['--hedef', 'baska', '--cikti', 'x'], ['--hedef', 'canli']]) {
      await expect(main(argv, BAG)).rejects.toMatchObject({ kod: 2 })
    }
    expect(() => argumanlar(['--hedef', 'canli', '--sadece', 'VRT-1'])).toThrow(/bilinmeyen argüman/)
    expect(argumanlar(['--hedef', 'canli', '--cikti', 'x'])).toMatchObject({ hedef: 'canli', cikti: 'x', apply: false })
  })
})
