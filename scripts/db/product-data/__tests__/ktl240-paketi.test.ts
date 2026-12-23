import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canliUygula, geriAlKarari, hedefKarari, manifestIhlalleri, unopimUygula } from '../ktl240-kurallar.mjs'
import { BAG as BAG851 } from '../ktl240-yaz.mjs'
import { BAG as BAG852 } from '../ktl242-yaz.mjs'
import { manifestOzeti } from '../ktl240-motor.mjs'

const oku = (yol: string) => JSON.parse(readFileSync(yol, 'utf8'))
const m851 = oku(BAG851.manifestYolu)
const m852 = oku(BAG852.manifestYolu)
const baslik = (yol: string) => readFileSync(yol, 'utf8')
const olcu = (amount: string) => ({ unit: 'KILOGRAM', amount, family: 'Weight', base_data: amount, base_unit: 'KILOGRAM', symbol: 'kg' })

describe('KTL-240 (OPS-851 ağırlık) ve KTL-242 (OPS-852 boşaltma) paketi', () => {
  it('iki manifest temiz ve başlıktaki özetle eşleşir', () => {
    expect(manifestIhlalleri(m851, BAG851.kural)).toEqual([])
    expect(manifestIhlalleri(m852, BAG852.kural)).toEqual([])
    for (const [bag, no] of [[BAG851, '851'], [BAG852, '852']] as const) {
      const b = baslik(bag.betik)
      expect(b).toMatch(new RegExp(`OPS-ONAY-NO: ${no}\\b`))
      expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(bag.manifestYolu))
    }
  })

  it('851: yalnız üç modelin ağırlığı, iki hedefte; ağırlıklar kilitli ve ters çevrilmiş', () => {
    const canli = m851.satirlar.filter((s: { hedef: string }) => s.hedef === 'canli')
    expect(canli.map((s: { sku: string; eski: number; yeni: number }) => [s.sku, s.eski, s.yeni])).toEqual([
      ['SEA-51302000', 37.8, 21.2],
      ['SEA-51350000', 21.2, 37.8],
      ['SEA-51302003', 45.1, 20.7],
    ])
    expect(m851.satirlar).toHaveLength(6)
    expect(m851.satirlar.map((s: { sku: string }) => s.sku)).not.toContain('SEA-51351003') // doğru değer, dokunulmaz
    expect(m851.satirlar.every((s: { alan: string }) => s.alan === 'weight_kg')).toBe(true)
  })

  it('852: 50 serisi üç model 24 hücre + 51302000 akım, 25 satır, hepsi boşaltılır, değerler gürültü noktası', () => {
    expect(m852.satirlar).toHaveLength(25)
    expect(new Set(m852.satirlar.map((s: { sku: string }) => s.sku))).toEqual(new Set(['SEA-51501000', 'SEA-51502000', 'SEA-51502003', 'SEA-51302000']))
    expect(m852.satirlar.every((s: { yeni: unknown }) => s.yeni === null)).toBe(true)
    const t = m852.satirlar.filter((s: { hedef: string; sku: string }) => s.hedef === 'canli' && s.sku === 'SEA-51502000')
    expect(Object.fromEntries(t.map((s: { alan: string; eski: number }) => [s.alan, s.eski]))).toEqual({ max_delivery_m3h: 7950, min_delivery_m3h: 4935, max_static_pressure_pa: 1757, min_static_pressure_pa: 1300 })
    expect(m852.satirlar.filter((s: { sku: string }) => s.sku !== 'SEA-51302000').every((s: { alinti: string }) => /s\.20 NOISE LEVELS/.test(s.alinti))).toBe(true)
    const akim = m852.satirlar.filter((s: { sku: string }) => s.sku === 'SEA-51302000')
    expect(akim).toHaveLength(1)
    expect([akim[0].hedef, akim[0].alan, akim[0].eski, akim[0].yeni]).toEqual(['canli', 'absorbed_current_a', 1.57, null])
  })

  it('eski değer kilitli: farklı değer varsa yazılmaz, yeniyse atlanır', () => {
    const s = { eski: 37.8, yeni: 21.2 }
    expect(hedefKarari(37.8, s).durum).toBe('yazilacak')
    expect(hedefKarari(olcu('37.8000'), s).durum).toBe('yazilacak') // UnoPIM ölçü nesnesi
    expect(hedefKarari(21.2, s).durum).toBe('zaten-yeni')
    expect(hedefKarari(40, s).durum).toBe('beklenmeyen')
    expect(hedefKarari(undefined, s).durum).toBe('beklenmeyen') // boş alana yazılmaz: bu paket yalnız dolu alanı düzeltir
    const b = { eski: 1757, yeni: null }
    expect(hedefKarari(1757, b).durum).toBe('yazilacak')
    expect(hedefKarari(undefined, b).durum).toBe('zaten-yeni')
    expect(hedefKarari(1700, b).durum).toBe('beklenmeyen')
  })

  it('uygulama ve geri alma: canlıda sayı, UnoPIM\'de ölçü nesnesi; boşaltmada anahtar çıkar', () => {
    expect(canliUygula({ weight_kg: 37.8, ip: 'IP55' }, { alan: 'weight_kg', yeni: 21.2 })).toEqual({ weight_kg: 21.2, ip: 'IP55' })
    expect(canliUygula({ max_static_pressure_pa: 1757, a: 1 }, { alan: 'max_static_pressure_pa', yeni: null })).toEqual({ a: 1 })
    const u = unopimUygula({ weight_kg: olcu('37.8000') }, { alan: 'weight_kg', yeni: 21.2 })
    expect(u.weight_kg.amount).toBe('21.2000')
    expect(unopimUygula({ max_total_pressure_pa: olcu('1757.0000'), x: 1 }, { alan: 'max_total_pressure_pa', yeni: null })).toEqual({ x: 1 })
    expect(geriAlKarari(21.2, { yeni: 21.2 }).eylem).toBe('geri')
    expect(geriAlKarari(30, { yeni: 21.2 }).eylem).toBe('atla') // sonradan değişene dokunulmaz
    expect(geriAlKarari(undefined, { yeni: null }).eylem).toBe('geri')
    expect(geriAlKarari(1700, { yeni: null }).eylem).toBe('atla')
  })

  it('manifest ihlali yakalanır: yeni=eski, eski kilit eksik, yasak alan, yanlış kiracı', () => {
    const k = BAG851.kural
    const bozuk = JSON.parse(JSON.stringify(m851))
    bozuk.satirlar[0].yeni = bozuk.satirlar[0].eski
    bozuk.satirlar[1].eski = null
    bozuk.satirlar[2].alan = 'noise_level_db_a'
    bozuk.kiraci = '00000000-0000-0000-0000-000000000000'
    const h = manifestIhlalleri(bozuk, k).join(' | ')
    expect(h).toMatch(/aynı/)
    expect(h).toMatch(/eski değer/)
    expect(h).toMatch(/yazılamaz/)
    expect(h).toMatch(/onaylı kiracı/)
  })

  it('betik yolu: yazım bayrağı onaysız reddedilir (ortam anahtarı yok)', async () => {
    const { yazimOnayi } = await import('../ktl240-motor.mjs')
    expect(() => yazimOnayi({ apply: true }, BAG851, {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: true, 'beklenen-ozet': 'x' }, BAG851, {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: false }, BAG851, {} as NodeJS.ProcessEnv)).not.toThrow() // kuru koşu onay istemez
  })
})
