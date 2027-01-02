/**
 * OPS-866 paketi: Lineo Quiet / Quiet T / Quiet ES 19 modelde noise_level_db_a = en yüksek hız gövde (BREAKOUT) Lp (193047 baskısı) ve boş noise_lpa_3m_db / casing hücrelerinin doldurulması;
 * iki hedef (canlı, UnoPIM). Burada manifest sayımı, özet, kademe verisiyle tutarlılık, "sayfada görünen ses değişmez" kuralı, eski değer kilidi ve UnoPIM ölçü şekli ölçülür.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { canliUygula, hedefKarari, manifestIhlalleri, unopimOlcu, unopimUygula } from '../ops866-kurallar.mjs'
import { BAG } from '../ops866-yaz.mjs'
import { manifestOzeti } from '../ops866-motor.mjs'

const manifest = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
const kademeVeri = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'icerik-hatti', 'lineo-quiet-kademe-veri.json'), 'utf8'))
type S = { hedef: string; sku: string; alan: string; eski: number | null; yeni: number | null }
type Kademe = { kademe_no: number; lp: Record<string, number>; lw: Record<string, number> }
const satirlar: S[] = manifest.satirlar
const kopya = () => JSON.parse(JSON.stringify(manifest))
const skular = [...new Set(satirlar.map((s) => s.sku))].sort()
const son = (sku: string) => (manifest.kademe.modeller[sku] as Kademe[]).at(-1)!
const veridenKademe = (sku: string) => kademeVeri.modeller[sku].kademe.map((k: { kademe_no: number; ses_lp: Record<string, number>; ses_lw: Record<string, number> }) => ({ n: k.kademe_no, lp: k.ses_lp, lw: k.ses_lw }))

describe('OPS-866 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 866\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('19 model iki hedefte; noise_level_db_a yeni değeri = baskının en yüksek hız gövde Lp değeri (emişe eşit değil)', () => {
    expect(skular).toHaveLength(19)
    for (const hedef of ['canli', 'unopim']) expect(satirlar.filter((s) => s.hedef === hedef && s.alan === 'noise_level_db_a')).toHaveLength(19)
    for (const s of satirlar.filter((q) => q.alan === 'noise_level_db_a')) {
      expect(s.yeni).toBe(son(s.sku).lp.govde)
      expect(s.yeni).not.toBe(son(s.sku).lp.emis)
    }
  })

  it('boş hücre doldurma yalnız eski null satırlarıdır; değer baskının emiş (3m) ve gövde (casing) Lp değeridir; canlıda yalnız VRT-17173', () => {
    const dolgu = satirlar.filter((s) => s.eski === null)
    expect(dolgu.length).toBeGreaterThan(0)
    for (const s of dolgu) {
      expect(['noise_lpa_3m_db', 'noise_lpa_3m_casing_db']).toContain(s.alan)
      expect(s.yeni).toBe(s.alan === 'noise_lpa_3m_db' ? son(s.sku).lp.emis : son(s.sku).lp.govde)
    }
    expect(satirlar.filter((s) => s.hedef === 'canli' && s.eski === null).map((s) => `${s.sku}/${s.alan}`).sort()).toEqual(['VRT-17173/noise_lpa_3m_casing_db', 'VRT-17173/noise_lpa_3m_db'])
  })

  it('KURAL: sayfada görünen ses hiçbir modelde değişmez; noise_level_db_a değişen her modelde noise_lpa_3m_db dolu olur (19 model)', () => {
    const g = manifest.gorunen_ses.modeller as Record<string, { once_3m: number | null; once_nla: number; sonra_3m: number; sonra_nla: number; gorunen_once: number; gorunen_sonra: number }>
    expect(Object.keys(g).sort()).toEqual(skular)
    for (const sku of skular) {
      const x = g[sku]
      expect(x.gorunen_sonra).toBe(x.gorunen_once)
      expect(typeof x.sonra_3m).toBe('number')
      const dolgu = satirlar.find((s) => s.hedef === 'canli' && s.sku === sku && s.alan === 'noise_lpa_3m_db')
      expect(x.sonra_3m).toBe(dolgu ? dolgu.yeni : x.once_3m)
      expect(x.sonra_3m).toBe(son(sku).lp.emis)
      expect(x.sonra_nla).toBe(son(sku).lp.govde)
    }
  })

  it('kademe bölümü kademe paketinin verisiyle birebir; emiş Lp en yüksek hızda artan', () => {
    for (const sku of skular) {
      const var_ = (manifest.kademe.modeller[sku] as Kademe[]).map((k) => ({ n: k.kademe_no, lp: k.lp, lw: k.lw }))
      expect(var_).toEqual(veridenKademe(sku))
      const emis = (manifest.kademe.modeller[sku] as Kademe[]).map((k) => k.lp.emis)
      expect(emis).toEqual([...emis].sort((a, b) => a - b))
    }
  })

  it('ihlaller yakalanır: başka alan, eksik satır, eski ile aynı yeni değer, boş doldurmada yeni sayı değil', () => {
    const a = kopya()
    a.satirlar[0].alan = 'weight_kg'
    expect(manifestIhlalleri(a, BAG.kural).join()).toMatch(/alan bu pakette/)
    const b = kopya()
    b.satirlar.pop()
    expect(manifestIhlalleri(b, BAG.kural).join()).toMatch(/beklenen/)
    const c = kopya()
    c.satirlar[0].yeni = c.satirlar[0].eski
    expect(manifestIhlalleri(c, BAG.kural).join()).toMatch(/eskiyle aynı/)
    const d = kopya()
    const i = d.satirlar.findIndex((s: S) => s.eski === null)
    d.satirlar[i].yeni = null
    expect(manifestIhlalleri(d, BAG.kural).join()).toMatch(/boş alan doldurmada yeni değer sayı olmalı/)
  })

  it('eski değer kilidi ve boş alan doldurma: yalnız beklenen durumda yazılır; canlı ve UnoPIM şekli', () => {
    const s = satirlar.find((q) => q.hedef === 'canli' && q.sku === 'VRT-17160' && q.alan === 'noise_level_db_a')!
    expect(s).toMatchObject({ eski: 26.1, yeni: 28.4 })
    expect(hedefKarari(26.1, s).durum).toBe('yazilacak')
    expect(hedefKarari(28.4, s).durum).toBe('zaten-yeni')
    expect(hedefKarari(35.3, s).durum).toBe('beklenmeyen')
    expect(canliUygula({ noise_level_db_a: 26.1, noise_lpa_3m_db: 35.3, ip_rating: 'IP44' }, s)).toEqual({ noise_level_db_a: 28.4, noise_lpa_3m_db: 35.3, ip_rating: 'IP44' })
    const dolgu = satirlar.find((q) => q.hedef === 'canli' && q.sku === 'VRT-17173' && q.alan === 'noise_lpa_3m_db')!
    expect(dolgu).toMatchObject({ eski: null, yeni: 42 })
    expect(hedefKarari(undefined, dolgu).durum).toBe('yazilacak')
    expect(hedefKarari(42, dolgu).durum).toBe('zaten-yeni')
    expect(hedefKarari(41, dolgu).durum).toBe('beklenmeyen')
    expect(canliUygula({ noise_level_db_a: 42 }, dolgu)).toEqual({ noise_level_db_a: 42, noise_lpa_3m_db: 42 })
    const u = unopimUygula({ noise_level_db_a: { unit: 'DECIBEL', amount: '26.1000', family: 'Decibel', base_data: '26.100000', base_unit: 'DECIBEL', symbol: 'dB' } }, s)
    expect(u.noise_level_db_a).toEqual({ unit: 'DECIBEL', amount: '28.4000', family: 'Decibel', base_data: '28.400000', base_unit: 'DECIBEL', symbol: 'dB' })
    expect(unopimUygula({}, dolgu).noise_lpa_3m_db).toEqual({ unit: 'DECIBEL', amount: '42.0000', family: 'Decibel', base_data: '42.000000', base_unit: 'DECIBEL', symbol: 'dB' })
    expect(() => unopimOlcu('weight_kg', 1)).toThrow(/bilinmeyen alan/)
  })
})
