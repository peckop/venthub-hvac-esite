/**
 * OPS-866 paketi: Lineo Quiet (7) ve Quiet ES (7) modelde noise_level_db_a = en yüksek hız gövde (BREAKOUT) Lp (193047 baskısı); iki hedef (canlı, UnoPIM).
 * Burada manifest sayımı, özet, kademe verisiyle tutarlılık (yeni değer kademe tablosunun gövde sütunu), eski değer kilidi ve UnoPIM ölçü şekli ölçülür.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { canliUygula, hedefKarari, manifestIhlalleri, unopimOlcu, unopimUygula } from '../ops866-kurallar.mjs'
import { BAG } from '../ops866-yaz.mjs'
import { manifestOzeti } from '../ops866-motor.mjs'

const manifest = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
const kademeVeri = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'icerik-hatti', 'lineo-quiet-kademe-veri.json'), 'utf8'))
type S = { hedef: string; sku: string; alan: string; eski: number; yeni: number | null }
type Kademe = { kademe_no: number; lp: Record<string, number>; lw: Record<string, number> }
const satirlar: S[] = manifest.satirlar
const kopya = () => JSON.parse(JSON.stringify(manifest))
const skular = [...new Set(satirlar.map((s) => s.sku))].sort()

describe('OPS-866 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 866\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('14 model iki hedefte; yeni değer = baskının en yüksek hız gövde Lp değeri (emişe eşit değil); iki hedefte aynı eski/yeni', () => {
    expect(skular).toHaveLength(14)
    for (const hedef of ['canli', 'unopim']) expect(satirlar.filter((s) => s.hedef === hedef && s.alan === 'noise_level_db_a')).toHaveLength(14)
    for (const s of satirlar) {
      const k: Kademe[] = manifest.kademe.modeller[s.sku]
      expect(s.yeni).toBe(k[k.length - 1].lp.govde)
      expect(s.yeni).not.toBe(k[k.length - 1].lp.emis)
      const es = satirlar.find((q) => q.sku === s.sku && q.hedef !== s.hedef)
      expect([es?.eski, es?.yeni]).toEqual([s.eski, s.yeni])
    }
  })

  it('kademe bölümü kademe paketinin verisiyle birebir; ses_lp_dba kuralı üç Lp sütununun en büyüğü ve emiş en yüksek hızda artan', () => {
    for (const sku of skular) {
      const beklenen = kademeVeri.modeller[sku].kademe.map((k: { kademe_no: number; ses_lp: Record<string, number>; ses_lw: Record<string, number> }) => ({ n: k.kademe_no, lp: k.ses_lp, lw: k.ses_lw }))
      const var_ = (manifest.kademe.modeller[sku] as Kademe[]).map((k) => ({ n: k.kademe_no, lp: k.lp, lw: k.lw }))
      expect(var_).toEqual(beklenen)
      const emis = (manifest.kademe.modeller[sku] as Kademe[]).map((k) => k.lp.emis)
      expect(emis).toEqual([...emis].sort((a, b) => a - b))
    }
  })

  it('ihlaller yakalanır: başka alan, eksik satır, eski ile aynı yeni değer', () => {
    const a = kopya()
    a.satirlar[0].alan = 'noise_lpa_3m_db'
    expect(manifestIhlalleri(a, BAG.kural).join()).toMatch(/alan bu pakette/)
    const b = kopya()
    b.satirlar.pop()
    expect(manifestIhlalleri(b, BAG.kural).join()).toMatch(/beklenen/)
    const c = kopya()
    c.satirlar[0].yeni = c.satirlar[0].eski
    expect(manifestIhlalleri(c, BAG.kural).join()).toMatch(/eskiyle aynı/)
  })

  it('eski değer kilidi: yalnız eski değerdeyse yazılır, hedefteyse atlanır, başka değerde durur; canlı ve UnoPIM şekli', () => {
    const s = satirlar.find((q) => q.hedef === 'canli' && q.sku === 'VRT-17160')!
    expect(s).toMatchObject({ eski: 26.1, yeni: 28.4 })
    expect(hedefKarari(26.1, s).durum).toBe('yazilacak')
    expect(hedefKarari(28.4, s).durum).toBe('zaten-yeni')
    expect(hedefKarari(35.3, s).durum).toBe('beklenmeyen')
    expect(canliUygula({ noise_level_db_a: 26.1, noise_lpa_3m_db: 35.3, ip_rating: 'IP44' }, s)).toEqual({ noise_level_db_a: 28.4, noise_lpa_3m_db: 35.3, ip_rating: 'IP44' })
    const u = unopimUygula({ noise_level_db_a: { unit: 'DECIBEL', amount: '26.1000', family: 'Decibel', base_data: '26.100000', base_unit: 'DECIBEL', symbol: 'dB' } }, s)
    expect(u.noise_level_db_a).toEqual({ unit: 'DECIBEL', amount: '28.4000', family: 'Decibel', base_data: '28.400000', base_unit: 'DECIBEL', symbol: 'dB' })
    expect(() => unopimOlcu('weight_kg', 1)).toThrow(/bilinmeyen alan/)
  })
})
