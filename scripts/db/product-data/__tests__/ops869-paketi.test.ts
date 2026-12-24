/**
 * OPS-869 paketi (SEAT ailesi, broşür Kasım 2024): boş/yanlış güç, akım, ağırlık; canlıda boş voltage_v ve voltage_alt_v aynı baskı satırından; SEA-51253300 akımı boşaltma.
 * Burada manifest sayımı, özet, gerilim/akım kuralı (akım yazılan gerilimin değeri; aralık gerilimlerde ikisi de yok), eski değer kilidi, boşaltma, canlı/UnoPIM kümesi ve UnoPIM şekli ölçülür.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canliUygula, hedefKarari, manifestIhlalleri, unopimOlcu, unopimUygula } from '../ops869-kurallar.mjs'
import { BAG } from '../ops869-yaz.mjs'
import { manifestOzeti } from '../ops869-motor.mjs'

const manifest = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
type S = { hedef: string; sku: string; alan: string; eski: number | null; yeni: number | null; kaynak: string; alinti: string }
const satirlar: S[] = manifest.satirlar
const kopya = () => JSON.parse(JSON.stringify(manifest))
const canli = satirlar.filter((s) => s.hedef === 'canli')
const uno = satirlar.filter((s) => s.hedef === 'unopim')
const bul = (h: string, sku: string, alan: string) => satirlar.find((s) => s.hedef === h && s.sku === sku && s.alan === alan)

describe('OPS-869 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 869\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('her satırda kaynak ve sayfa alıntısı var; yalnız SEA sku; alanlar yalnız güç, akım, ağırlık, gerilim', () => {
    const izinli = ['max_absorbed_power_w', 'absorbed_current_a', 'weight_kg', 'voltage_v', 'voltage_alt_v']
    for (const s of satirlar) {
      expect(s.kaynak.length).toBeGreaterThan(20)
      expect(s.alinti.length).toBeGreaterThan(5)
      expect(s.sku).toMatch(/^SEA-\d{8}$/)
      expect(izinli).toContain(s.alan)
    }
  })

  it('akım yalnız voltage_v ile aynı gerilimin değeri: 230/400 satırında ikinci sayı; 400 V; 51501000 5,5 → 9,5', () => {
    expect(bul('canli', 'SEA-51203006', 'voltage_v')).toMatchObject({ eski: null, yeni: 400 })
    expect(bul('canli', 'SEA-51203006', 'voltage_alt_v')).toMatchObject({ eski: null, yeni: 230 })
    expect(bul('canli', 'SEA-51203006', 'absorbed_current_a')).toMatchObject({ eski: null, yeni: 2.5 })
    expect(bul('canli', 'SEA-71253300', 'absorbed_current_a')).toMatchObject({ eski: null, yeni: 5.71 })
    expect(bul('canli', 'SEA-51501000', 'absorbed_current_a')).toMatchObject({ eski: 5.5, yeni: 9.5 })
    // tek 230 V: gerilim 230, akım 6,65, ikinci gerilim yok
    expect(bul('canli', 'SEA-71203011', 'voltage_v')).toMatchObject({ yeni: 230 })
    expect(bul('canli', 'SEA-71203011', 'voltage_alt_v')).toBeUndefined()
    expect(bul('canli', 'SEA-71203011', 'absorbed_current_a')).toMatchObject({ yeni: 6.65 })
  })

  it('baskıda aralık olan gerilim (360/460, 220/277): gerilim ve akım pakette yok', () => {
    for (const sku of ['SEA-52152000', 'SEA-52202000', 'SEA-52252000', 'SEA-52253000', 'SEA-52302000', 'SEA-52302010', 'SEA-52352000', 'SEA-72202010', 'SEA-72203010', 'SEA-72252010', 'SEA-72302010'])
      expect(satirlar.some((s) => s.sku === sku && (s.alan === 'voltage_v' || s.alan === 'voltage_alt_v' || s.alan === 'absorbed_current_a'))).toBe(false)
  })

  it('SEA-51253300: canlıdaki 0,7 A boşaltılır (yeni null, eski 0,7) canlı hedefte; çelişen satırlar başka hücreyi yazdırmaz', () => {
    expect(bul('canli', 'SEA-51253300', 'absorbed_current_a')).toMatchObject({ eski: 0.7, yeni: null })
    // UnoPIM'de bu hücre zaten boş: UnoPIM satırı yok
    expect(bul('unopim', 'SEA-51253300', 'absorbed_current_a')).toBeUndefined()
    // 51203011 ağırlık (11 / 8,3) ve 51301003 ağırlık+akım (iki sayfa çelişir) yazılmaz
    expect(bul('canli', 'SEA-51203011', 'weight_kg')).toBeUndefined()
    expect(bul('canli', 'SEA-51301003', 'weight_kg')).toBeUndefined()
    expect(bul('canli', 'SEA-51301003', 'absorbed_current_a')).toBeUndefined()
  })

  it('STORM ve JET: dolu hücre değiştiren satır yok (tanım kanıtı yok); JET boş ağırlık yok', () => {
    for (const s of satirlar.filter((q) => /^SEA-[67]/.test(q.sku))) {
      if (s.alan === 'voltage_v' || s.alan === 'voltage_alt_v') continue
      expect(s.eski).toBeNull()
      expect(s.alan === 'weight_kg' && /^SEA-7/.test(s.sku)).toBe(false)
    }
  })

  it('canlı ve UnoPIM satır kümeleri aynı model/alan/değer kümesi (UnoPIM yedeğinde ürün yoksa eksik olabilir)', () => {
    const anahtar = (k: S[]) => k.map((s) => `${s.sku}/${s.alan}/${s.yeni}`)
    const canliAnahtar = new Set(anahtar(canli))
    for (const a of anahtar(uno)) expect(canliAnahtar.has(a)).toBe(true)
    expect(uno.length).toBeGreaterThan(canli.length - 15)
  })

  it('ihlaller yakalanır: başka alan, eksik satır, eski ile aynı yeni değer, sıfır değer', () => {
    const a = kopya()
    a.satirlar[0].alan = 'noise_level_db_a'
    expect(manifestIhlalleri(a, BAG.kural).join()).toMatch(/alan bu pakette/)
    const b = kopya()
    b.satirlar.pop()
    expect(manifestIhlalleri(b, BAG.kural).join()).toMatch(/beklenen/)
    const c = kopya()
    const i = c.satirlar.findIndex((s: S) => s.eski !== null && s.yeni !== null)
    c.satirlar[i].yeni = c.satirlar[i].eski
    expect(manifestIhlalleri(c, BAG.kural).join()).toMatch(/eskiyle aynı/)
    const d = kopya()
    d.satirlar[0].yeni = 0
    expect(manifestIhlalleri(d, BAG.kural).join()).toMatch(/pozitif sayı/)
  })

  it('eski değer kilidi, boş doldurma, boşaltma ve UnoPIM şekli (VOLT)', () => {
    const g = bul('canli', 'SEA-51203006', 'voltage_v')!
    expect(hedefKarari(undefined, g).durum).toBe('yazilacak')
    expect(hedefKarari(400, g).durum).toBe('zaten-yeni')
    expect(hedefKarari(230, g).durum).toBe('beklenmeyen')
    expect(canliUygula({ ip_rating: 'IP44' }, g)).toEqual({ ip_rating: 'IP44', voltage_v: 400 })
    expect(unopimUygula({}, g).voltage_v).toEqual({ unit: 'VOLT', amount: '400.0000', family: 'Voltage', base_data: '400.000000', base_unit: 'VOLT', symbol: 'V' })
    expect(unopimOlcu('absorbed_current_a', 9.5)).toMatchObject({ unit: 'AMPERE', amount: '9.5000', family: 'Intensity' })
    expect(() => unopimOlcu('motor_life_h', 30000)).toThrow(/bilinmeyen alan/)
    const b = bul('canli', 'SEA-51253300', 'absorbed_current_a')!
    expect(hedefKarari(0.7, b).durum).toBe('yazilacak')
    expect(hedefKarari(undefined, b).durum).not.toBe('yazilacak')
    expect(canliUygula({ absorbed_current_a: 0.7, weight_kg: 27.7 }, b)).toEqual({ weight_kg: 27.7 })
  })
})
