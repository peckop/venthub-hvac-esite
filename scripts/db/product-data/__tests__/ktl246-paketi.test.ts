/**
 * KTL-246 (OPS-857) Lineo 200/250/315 ölçü, ağırlık ve IP paketi: manifest sayımı ve özeti, eski değer kilidi, UnoPIM ölçü biçimi, metin alanı (IP), geri alma kararı.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canliUygula, geriAlKarari, hedefKarari, manifestIhlalleri, unopimUygula } from '../ktl246-kurallar.mjs'
import { BAG } from '../ktl246-yaz.mjs'
import { manifestOzeti } from '../ktl246-motor.mjs'

const manifest = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
type S = { hedef: string; sku: string; alan: string; eski: number | string; yeni: number | string }
const satirlar: S[] = manifest.satirlar
const kopya = () => JSON.parse(JSON.stringify(manifest))

describe('OPS-857 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 857\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
    expect(manifest.onay_karti).toBe('OPS-857')
  })

  it('on hücre iki hedefte (20 satır) + üç UnoPIM IP satırı = 23; değerler güncel baskıdan', () => {
    expect(satirlar).toHaveLength(23)
    const canli = satirlar.filter((s) => s.hedef === 'canli')
    expect(canli).toHaveLength(10)
    const harita = Object.fromEntries(canli.map((s) => [`${s.sku}/${s.alan}`, [s.eski, s.yeni]]))
    expect(harita).toEqual({
      'VRT-17180/size_a_mm': [234.5, 270], 'VRT-17180/size_b_mm': [260.5, 373], 'VRT-17180/size_c_mm': [300, 396], 'VRT-17180/weight_kg': [4.3, 4.9],
      'VRT-17181/size_b_mm': [317, 378], 'VRT-17181/size_c_mm': [385, 322], 'VRT-17181/weight_kg': [5.8, 5.3],
      'VRT-17182/size_a_mm': [361.5, 373], 'VRT-17182/size_b_mm': [392.5, 446], 'VRT-17182/size_c_mm': [448, 420],
    })
    const unopim = satirlar.filter((s) => s.hedef === 'unopim' && s.alan !== 'ip_rating')
    expect(unopim.map((s) => `${s.sku}/${s.alan}/${s.eski}/${s.yeni}`).sort()).toEqual(canli.map((s) => `${s.sku}/${s.alan}/${s.eski}/${s.yeni}`).sort())
  })

  it('IP yalnız UnoPIM ve IP44 → IPX5; canlıya IP satırı girmez; dokunulmayan hücre yok (17181 A, 17182 kg)', () => {
    const ip = satirlar.filter((s) => s.alan === 'ip_rating')
    expect(ip).toHaveLength(3)
    expect(ip.every((s) => s.hedef === 'unopim' && s.eski === 'IP44' && s.yeni === 'IPX5')).toBe(true)
    expect(satirlar.some((s) => s.sku === 'VRT-17181' && s.alan === 'size_a_mm')).toBe(false)
    expect(satirlar.some((s) => s.sku === 'VRT-17182' && s.alan === 'weight_kg')).toBe(false)
  })

  it('ihlaller: canlıda IP, bilinmeyen alan, sayı yerine metin, sayım sapması, kaynaksız satır', () => {
    const a = kopya()
    a.satirlar.push({ hedef: 'canli', sku: 'VRT-17180', alan: 'ip_rating', eski: 'IP44', yeni: 'IPX5', kaynak: 'belge s.28 satır', alinti: 'x' })
    expect(manifestIhlalleri(a, BAG.kural).join()).toMatch(/alan bu pakette canli için yazılamaz/)
    const b = kopya()
    b.satirlar[0].yeni = '270'
    expect(manifestIhlalleri(b, BAG.kural).join()).toMatch(/yeni değer pozitif sayı/)
    const c = kopya()
    c.satirlar.pop()
    expect(manifestIhlalleri(c, BAG.kural).join()).toMatch(/beklenen/)
    const d = kopya()
    d.satirlar[0].kaynak = ''
    expect(manifestIhlalleri(d, BAG.kural).join()).toMatch(/kaynak/)
  })

  it('eski değer kilitli: eskideyse yazılır, yeniyse atlanır, başka değerdeyse ve boşsa DURUR', () => {
    const s = { alan: 'size_a_mm', eski: 234.5, yeni: 270 }
    expect(hedefKarari(234.5, s).durum).toBe('yazilacak')
    expect(hedefKarari({ unit: 'MILLIMETER', amount: '234.5000' }, s).durum).toBe('yazilacak')
    expect(hedefKarari(270, s).durum).toBe('zaten-yeni')
    expect(hedefKarari(250, s).durum).toBe('beklenmeyen')
    expect(hedefKarari(undefined, s).durum).toBe('beklenmeyen')
    const ip = { alan: 'ip_rating', eski: 'IP44', yeni: 'IPX5' }
    expect(hedefKarari('IP44', ip).durum).toBe('yazilacak')
    expect(hedefKarari('IPX5', ip).durum).toBe('zaten-yeni')
    expect(hedefKarari('IP55', ip).durum).toBe('beklenmeyen')
  })

  it('UnoPIM yazımı: ölçü nesnesi mm/Length (base_data metre), ağırlık kg, IP düz metin; diğer alanlara dokunmaz', () => {
    const c = { ip_rating: 'IP44', rpm_max: '2710' }
    const a = unopimUygula(c, { alan: 'size_a_mm', yeni: 270 })
    expect(a.size_a_mm).toEqual({ unit: 'MILLIMETER', amount: '270.0000', family: 'Length', base_data: '0.270000', base_unit: 'METER', symbol: 'mm' })
    expect(a.rpm_max).toBe('2710')
    const k = unopimUygula({}, { alan: 'weight_kg', yeni: 4.9 })
    expect(k.weight_kg).toMatchObject({ unit: 'KILOGRAM', amount: '4.9000', family: 'Weight', symbol: 'kg' })
    expect(unopimUygula(c, { alan: 'ip_rating', yeni: 'IPX5' }).ip_rating).toBe('IPX5')
  })

  it('canlı yazım yalnız alanı değiştirir; geri alma yalnız yazılan değer yerindeyse', () => {
    expect(canliUygula({ weight_kg: 4.3, ip_rating: 'IPX5' }, { alan: 'weight_kg', yeni: 4.9 })).toEqual({ weight_kg: 4.9, ip_rating: 'IPX5' })
    const s = { alan: 'weight_kg', eski: 4.3, yeni: 4.9 }
    expect(geriAlKarari(4.9, s).eylem).toBe('geri')
    expect(geriAlKarari(5.1, s).eylem).toBe('atla')
    expect(geriAlKarari('IPX5', { alan: 'ip_rating', eski: 'IP44', yeni: 'IPX5' }).eylem).toBe('geri')
  })
})
