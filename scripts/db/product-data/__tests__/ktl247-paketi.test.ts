/**
 * KTL-247 (OPS-861) Vort Quadro Evo 3 m ses alanı boşaltma paketi: manifest sayımı ve özeti, eski değer kilidi, boşaltma kararı, geri alma.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canliUygula, geriAlKarari, hedefKarari, manifestIhlalleri } from '../ktl247-kurallar.mjs'
import { BAG } from '../ktl247-yaz.mjs'
import { manifestOzeti } from '../ktl247-motor.mjs'

const manifest = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
type S = { hedef: string; sku: string; alan: string; eski: number; yeni: number | null }
const satirlar: S[] = manifest.satirlar
const kopya = () => JSON.parse(JSON.stringify(manifest))

describe('OPS-861 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 861\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('13 model, yalnız canlı noise_lpa_3m_db; 60/35 modelleri 25,2, diğerleri 30,5; hepsi boşaltılır', () => {
    expect(satirlar).toHaveLength(13)
    expect(satirlar.every((s) => s.hedef === 'canli' && s.alan === 'noise_lpa_3m_db' && s.yeni === null)).toBe(true)
    const d = Object.fromEntries(satirlar.map((s) => [s.sku, s.eski]))
    for (const k of ['VRT-11523', 'VRT-11528', 'VRT-11534', 'VRT-11541', 'VRT-11546']) expect(d[k]).toBe(25.2)
    for (const k of ['VRT-11524', 'VRT-11525', 'VRT-11531', 'VRT-11535', 'VRT-11536', 'VRT-11542', 'VRT-11543', 'VRT-11547']) expect(d[k]).toBe(30.5)
  })

  it('noise_level_db_a (2 m) ve kademe satırları pakette yok; ihlaller yakalanır', () => {
    expect(satirlar.some((s) => s.alan === 'noise_level_db_a')).toBe(false)
    const a = kopya()
    a.satirlar[0].alan = 'noise_level_db_a'
    expect(manifestIhlalleri(a, BAG.kural).join()).toMatch(/alan bu pakette canli için yazılamaz/)
    const b = kopya()
    b.satirlar.pop()
    expect(manifestIhlalleri(b, BAG.kural).join()).toMatch(/beklenen/)
    const c = kopya()
    c.satirlar[0].kaynak = ''
    expect(manifestIhlalleri(c, BAG.kural).join()).toMatch(/kaynak/)
  })

  it('eski değer kilitli boşaltma: eskideyse yazılır, boşsa zaten-yeni, başka değerdeyse DURUR; alan çıkarılır, kardeşi kalır', () => {
    const s = { eski: 25.2, yeni: null }
    expect(hedefKarari(25.2, s).durum).toBe('yazilacak')
    expect(hedefKarari(undefined, s).durum).toBe('zaten-yeni')
    expect(hedefKarari(28.7, s).durum).toBe('beklenmeyen')
    expect(canliUygula({ noise_lpa_3m_db: 25.2, noise_level_db_a: 32.2 }, { alan: 'noise_lpa_3m_db', yeni: null })).toEqual({ noise_level_db_a: 32.2 })
    expect(geriAlKarari(undefined, { alan: 'noise_lpa_3m_db', eski: 25.2, yeni: null }).eylem).toBe('geri')
    expect(geriAlKarari(25.2, { alan: 'noise_lpa_3m_db', eski: 25.2, yeni: null }).eylem).toBe('atla')
  })
})
