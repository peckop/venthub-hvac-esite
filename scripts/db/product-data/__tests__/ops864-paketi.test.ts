/**
 * OPS-864 paketi: Quadro Evo kalan 10 tek hızlı modelde 3 m ses alanı boşaltma + H AD 1500 T (65158) ağırlık düzeltmesi.
 * Kurallar ve motor KTL-247 ile ortak; burada manifest sayımı, özet, eski değer kilidi ve çakışmasızlık ölçülür.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canliUygula, hedefKarari, manifestIhlalleri } from '../ktl247-kurallar.mjs'
import { BAG } from '../ops864-yaz.mjs'
import { manifestOzeti } from '../ktl247-motor.mjs'

const manifest = JSON.parse(readFileSync(BAG.manifestYolu, 'utf8'))
const ktl247 = JSON.parse(readFileSync(BAG.manifestYolu.replace('ops864', 'ktl247'), 'utf8'))
type S = { hedef: string; sku: string; alan: string; eski: number; yeni: number | null }
const satirlar: S[] = manifest.satirlar
const kopya = () => JSON.parse(JSON.stringify(manifest))

describe('OPS-864 paketi', () => {
  it('manifest temiz; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest, BAG.kural)).toEqual([])
    const b = readFileSync(BAG.betik, 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 864\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(BAG.manifestYolu))
  })

  it('10 Quadro Evo tek hızlı model boşaltılır, 1 ağırlık düzeltmesi; KTL-247 modelleriyle kesişmez', () => {
    const ses = satirlar.filter((s) => s.alan === 'noise_lpa_3m_db')
    expect(ses).toHaveLength(10)
    expect(ses.every((s) => s.yeni === null && [25.2, 30.5].includes(s.eski))).toBe(true)
    const onceki = new Set(ktl247.satirlar.map((s: S) => s.sku))
    expect(ses.some((s) => onceki.has(s.sku))).toBe(false)
    const a = satirlar.filter((s) => s.alan === 'weight_kg')
    expect(a).toEqual([expect.objectContaining({ sku: 'VRT-65158', eski: 18.5, yeni: 18 })])
  })

  it('ihlaller yakalanır; eski değer kilidi ağırlıkta da çalışır', () => {
    const a = kopya()
    a.satirlar[0].alan = 'noise_level_db_a'
    expect(manifestIhlalleri(a, BAG.kural).join()).toMatch(/alan bu pakette/)
    const b = kopya()
    b.satirlar.pop()
    expect(manifestIhlalleri(b, BAG.kural).join()).toMatch(/beklenen/)
    const s = { eski: 18.5, yeni: 18 }
    expect(hedefKarari(18.5, s).durum).toBe('yazilacak')
    expect(hedefKarari(18, s).durum).toBe('zaten-yeni')
    expect(hedefKarari(19, s).durum).toBe('beklenmeyen')
    expect(canliUygula({ weight_kg: 18.5, ip_rating: 'IP44' }, { alan: 'weight_kg', yeni: 18 })).toEqual({ weight_kg: 18, ip_rating: 'IP44' })
  })
})
