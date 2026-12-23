/**
 * OPS-867 paketi (teknik alanlar): (1) In-Line Fans 191875'te basılı çalışma sıcaklığı ve motor ömrü boş hücreleri; (2) SEAT ailesi (broşür Kasım 2024) boş/yanlış güç, akım, ağırlık.
 * İki hedef (canlı, UnoPIM). Burada manifest sayımı, özet, seri kuralları (CA ES 40.000 saat, sıcaklık yalnız sayısı basılı üç seri), akım için 400 V kuralı, STORM/JET'te
 * yalnız boş hücre, canlı/UnoPIM satır kümesi eşitliği, eski değer kilidi ve UnoPIM ölçü şekli (negatif sıcaklık dahil) ölçülür.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canliUygula, hedefKarari, manifestIhlalleri, unopimOlcu, unopimUygula } from '../ops867-kurallar.mjs'
import { BAG } from '../ops867-yaz.mjs'
import { manifestOzeti } from '../ops867-motor.mjs'

const manifest = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
type S = { hedef: string; sku: string; alan: string; eski: number | null; yeni: number; kaynak: string; alinti: string }
const satirlar: S[] = manifest.satirlar
const kopya = () => JSON.parse(JSON.stringify(manifest))
const canli = satirlar.filter((s) => s.hedef === 'canli')
const uno = satirlar.filter((s) => s.hedef === 'unopim')

describe('OPS-867 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 867\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('her satırda kaynak ve sayfa alıntısı var; sku biçimi VRT-nnnnn ya da SEA-nnnnnnnn', () => {
    for (const s of satirlar) {
      expect(s.kaynak.length).toBeGreaterThan(20)
      expect(s.alinti).toMatch(/^s\.\d+:/)
      expect(s.sku).toMatch(/^(VRT-\d{5}|SEA-\d{8})$/)
    }
  })

  it('sıcaklık: 27 model, −25/+50 °C, iki hedefte; motor ömrü: 59 model yalnız canlıda (UnoPIM yedeğinde alan yok)', () => {
    for (const hedef of ['canli', 'unopim']) {
      const mx = satirlar.filter((s) => s.hedef === hedef && s.alan === 'max_operating_temperature_c')
      const mn = satirlar.filter((s) => s.hedef === hedef && s.alan === 'min_operating_temperature_c')
      expect(mx).toHaveLength(27)
      expect(mn).toHaveLength(27)
      for (const s of mx) expect(s).toMatchObject({ eski: null, yeni: 50 })
      for (const s of mn) expect(s).toMatchObject({ eski: null, yeni: -25 })
    }
    expect(canli.filter((s) => s.alan === 'motor_life_h')).toHaveLength(59)
    expect(uno.filter((s) => s.alan === 'motor_life_h')).toHaveLength(0)
  })

  it('motor ömrü "en az" saat: CA ES (s.50) 40.000, diğer seriler 30.000; alıntı değeri doğrular', () => {
    for (const s of canli.filter((q) => q.alan === 'motor_life_h')) {
      expect(s.eski).toBeNull()
      const es = /^s\.50:/.test(s.alinti)
      expect(s.yeni).toBe(es ? 40000 : 30000)
      expect(s.alinti).toMatch(es ? /at least 40,000 h/ : /at least 30[.,]000 h/)
    }
    expect(canli.filter((s) => s.alan === 'motor_life_h' && /^s\.50:/.test(s.alinti))).toHaveLength(8)
  })

  it('sıcaklığın sayısı basılı olmayan seriler (CA MD E W/RF, CA-IL) pakette sıcaklık satırı taşımaz', () => {
    for (const s of satirlar.filter((q) => /temperature/.test(q.alan))) expect(s.kaynak).toMatch(/CA (V0|MD|ES) serisi/)
  })

  it('SEAT akımı 400 V değeridir (230/400 satırında ikinci, 400/690 satırında birinci sayı)', () => {
    const akim = satirlar.filter((s) => s.alan === 'absorbed_current_a')
    expect(akim.length).toBeGreaterThan(0)
    for (const s of akim) {
      // 51302000 satırında baskı "130/400" yazıyor (230/400 baskı hatası gibi görünür); 400 V değeri ikinci sayı olduğundan kural aynı kalır
      const m = /\| ([12]30\/400|400\/690|230|360\/460|220\/277) \| ([\d,./]+) \|/.exec(s.alinti)
      expect(m, s.sku).not.toBeNull()
      const sayilar = m![2].split('/').map((x) => Number(x.replace(',', '.')))
      const beklenen = sayilar.length === 1 ? sayilar[0] : m![1] === '400/690' ? sayilar[0] : sayilar[1]
      expect(s.yeni, s.sku).toBe(beklenen)
    }
  })

  it('STORM ve JET\'te yalnız boş hücre (eski null); dolu hücreyi değiştirme yalnız SEAT genel (51/52) modellerinde', () => {
    for (const s of satirlar.filter((q) => q.sku.startsWith('SEA-') && q.eski !== null)) expect(s.sku).toMatch(/^SEA-5[12]/)
    for (const s of satirlar.filter((q) => /^SEA-[67]/.test(q.sku))) expect(s.eski).toBeNull()
    expect(satirlar.filter((s) => s.eski !== null && s.alan === 'max_absorbed_power_w')).toHaveLength(0)
  })

  it('Vorticel MP: 8 modelin boş size_a/b/c_mm hücreleri (24 hücre), iki hedefte; değerler s.26 tablosu ve canlı çizimle aynı', () => {
    for (const hedef of ['canli', 'unopim']) {
      const m = satirlar.filter((s) => s.hedef === hedef && /^size_[abc]_mm$/.test(s.alan))
      expect(m).toHaveLength(24)
      for (const s of m) expect(s.eski).toBeNull()
    }
    const a = satirlar.find((s) => s.hedef === 'canli' && s.sku === 'VRT-42364' && s.alan === 'size_a_mm')!
    expect(a.yeni).toBe(760)
    expect(a.alinti).toBe('s.26: MP 606 | A 760 | B 630 | C 430 (mm)')
    expect(unopimOlcu('size_a_mm', 380)).toEqual({ unit: 'MILLIMETER', amount: '380.0000', family: 'Length', base_data: '0.380000', base_unit: 'METER', symbol: 'mm' })
  })

  it('canlı ve UnoPIM satır kümeleri sıcaklık ve SEAT alanlarında aynı model/alan kümesi', () => {
    const anahtar = (k: S[]) => k.filter((s) => s.alan !== 'motor_life_h').map((s) => `${s.sku}/${s.alan}/${s.yeni}`).sort()
    expect(anahtar(uno)).toEqual(anahtar(canli))
  })

  it('ihlaller yakalanır: başka alan, eksik satır, eski ile aynı yeni değer, sıfır değer, boş doldurmada yeni sayı değil', () => {
    const a = kopya()
    a.satirlar[0].alan = 'noise_level_db_a'
    expect(manifestIhlalleri(a, BAG.kural).join()).toMatch(/alan bu pakette/)
    const b = kopya()
    b.satirlar.pop()
    expect(manifestIhlalleri(b, BAG.kural).join()).toMatch(/beklenen/)
    const c = kopya()
    const i = c.satirlar.findIndex((s: S) => s.eski !== null)
    c.satirlar[i].yeni = c.satirlar[i].eski
    expect(manifestIhlalleri(c, BAG.kural).join()).toMatch(/eskiyle aynı/)
    const d = kopya()
    d.satirlar[0].yeni = 0
    expect(manifestIhlalleri(d, BAG.kural).join()).toMatch(/sıfırdan farklı/)
    const e = kopya()
    e.satirlar[0].yeni = null
    expect(manifestIhlalleri(e, BAG.kural).join()).toMatch(/boş alan doldurmada yeni değer sayı olmalı/)
  })

  it('eski değer kilidi, boş alan doldurma ve negatif sıcaklık; UnoPIM ölçü şekli', () => {
    const mn = satirlar.find((q) => q.hedef === 'canli' && q.alan === 'min_operating_temperature_c')!
    expect(hedefKarari(undefined, mn).durum).toBe('yazilacak')
    expect(hedefKarari(-25, mn).durum).toBe('zaten-yeni')
    expect(hedefKarari(5, mn).durum).toBe('beklenmeyen')
    expect(canliUygula({ ip_rating: 'IP44' }, mn)).toEqual({ ip_rating: 'IP44', min_operating_temperature_c: -25 })
    expect(unopimUygula({}, mn).min_operating_temperature_c).toEqual({ unit: 'CELSIUS', amount: '-25.0000', family: 'Temperature', base_data: '248.150000', base_unit: 'KELVIN', symbol: '°C' })
    expect(unopimOlcu('max_operating_temperature_c', 50)).toMatchObject({ amount: '50.0000', base_data: '323.150000' })
    expect(unopimOlcu('max_absorbed_power_w', 1100)).toEqual({ unit: 'WATT', amount: '1100.0000', family: 'Power', base_data: '1100.000000', base_unit: 'WATT', symbol: 'W' })
    expect(unopimOlcu('absorbed_current_a', 4.35)).toMatchObject({ unit: 'AMPERE', family: 'Intensity', amount: '4.3500' })
    expect(() => unopimOlcu('motor_life_h', 30000)).toThrow(/bilinmeyen alan/)
    const yanlisAkim = satirlar.find((q) => q.hedef === 'canli' && q.sku === 'SEA-51253000' && q.alan === 'absorbed_current_a')!
    expect(yanlisAkim).toMatchObject({ eski: 0.7, yeni: 4.35 })
    expect(hedefKarari(0.7, yanlisAkim).durum).toBe('yazilacak')
    expect(hedefKarari(4.35, yanlisAkim).durum).toBe('zaten-yeni')
    expect(hedefKarari(0.8, yanlisAkim).durum).toBe('beklenmeyen')
  })
})
