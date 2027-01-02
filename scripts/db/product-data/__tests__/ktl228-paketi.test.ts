/**
 * ktl228 — Punto Evo (10 model) ve Punto Evo ES (2 model) kademe satırları: manifest tutarlılığı, satır kurulumu, ses mesafesi, yazım onayı kapısı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ES, EVO, MODELLER, geriAlmaSatirlari, manifestIhlalleri, satirlariKur } from '../ktl228-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl228-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl228-manifest.json'), 'utf8'))
const kimlik = Object.fromEntries(MODELLER.map((s, i) => [s, `id-${i}`]))
const egri = { egri_pq: [[0, 1]], egri_pw: null, basinc_turu: 'statik', kalite: 'iyi', kaynak: { ref: 'eski' } }
const mevcut = MODELLER.map((s) => ({ model_id: kimlik[s], kademe_no: 1, ...egri }))

describe('manifest', () => {
  it('temiz: 12 model (Punto Evo 10, Evo ES 2), her biri 2 hız satırı', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(Object.keys(manifest.modeller)).toHaveLength(12)
    expect(EVO).toHaveLength(10)
    expect(ES).toHaveLength(2)
    for (const m of Object.values(manifest.modeller) as { kademe: unknown[] }[]) expect(m.kademe).toHaveLength(2)
  })
  it('kaynak: s.28 kod listesi eşlemesi (ME 100 LL: 11260-11264, ME 120 LL: 11270-11274), ES s.34 (11268, 11269)', () => {
    const m = manifest.modeller
    for (const s of ['VRT-11260', 'VRT-11261', 'VRT-11262', 'VRT-11263', 'VRT-11264']) expect(m[s].kademe[1]).toMatchObject({ devir_dk: 2240, debi_m3h: 95, basinc_pa: 46.09, ses_lp_dba: 26.9 })
    for (const s of ['VRT-11270', 'VRT-11271', 'VRT-11272', 'VRT-11273', 'VRT-11274']) expect(m[s].kademe[1]).toMatchObject({ devir_dk: 2070, debi_m3h: 175, basinc_pa: 49.04, ses_lp_dba: 32.3 })
    expect(m['VRT-11268'].kademe[0]).toMatchObject({ guc_w: 2.1, akim_a: 0.03, devir_dk: 1680, debi_m3h: 65, basinc_pa: 26.5, ses_lp_dba: 21 })
    expect(m['VRT-11269'].kademe[1]).toMatchObject({ guc_w: 7, akim_a: 0.068, devir_dk: 2150, debi_m3h: 180, basinc_pa: 56.9, ses_lp_dba: 33.3 })
  })
  it('kaynakta tek nokta olan ya da kaynağı olmayan modeller pakette yoktur', () => {
    for (const sku of ['VRT-11306', 'VRT-11313', 'VRT-11314', 'VRT-11333', 'VRT-10941', 'VRT-10961']) expect(manifest.modeller[sku], sku).toBeUndefined()
  })
  it('izinli kümenin dışına çıkan model, yanlış kaynak ya da bozuk sıra ihlaldir', () => {
    const k = JSON.parse(JSON.stringify(manifest))
    k.modeller['VRT-99999'] = k.modeller['VRT-11260']
    expect(manifestIhlalleri(k).join()).toMatch(/izinli 12 model/)
    const k2 = JSON.parse(JSON.stringify(manifest))
    k2.modeller['VRT-11260'].kaynak = 'es'
    expect(manifestIhlalleri(k2).join()).toMatch(/bu modelin kaynağı değil/)
    const k3 = JSON.parse(JSON.stringify(manifest))
    k3.modeller['VRT-11260'].kademe[1].debi_m3h = 10
    expect(manifestIhlalleri(k3).join()).toMatch(/debi hız arttıkça/)
    const k4 = JSON.parse(JSON.stringify(manifest))
    delete k4.kaynaklar.es.ses_mesafe_m
    expect(manifestIhlalleri(k4).join()).toMatch(/ses_mesafe_m/)
  })
})

describe('satır kurulumu', () => {
  const satirlar = satirlariKur(manifest, kimlik, mevcut)
  it('24 hız satırı + 12 eğri etiketi; kademe_no 1 eğri satırına dokunulmaz, hızlar 2den başlar; ses mesafesi 3 m', () => {
    expect(satirlar).toHaveLength(24 + 12)
    const s = satirlar.filter((x: { model_id: string }) => x.model_id === kimlik['VRT-11268'])
    expect(s.map((x: { kademe_no: number }) => x.kademe_no)).toEqual([1, 2, 3])
    expect(Object.keys(s[0]).sort()).toEqual(['etiket_en', 'etiket_tr', 'kademe_no', 'model_id'])
    expect(s[0].etiket_tr).toBe('Fan eğrisi')
    expect(s.slice(1).map((x: Record<string, unknown>) => [x.ses_lp_dba, x.ses_lp_mesafe_m])).toEqual([[21, 3], [27.8, 3]])
    expect(satirlar.every((x: Record<string, unknown>) => (x.ses_lp_dba === undefined) === (x.ses_lp_mesafe_m === undefined))).toBe(true)
  })
  it('geri alma: eğri satırının etiketi boşalır, yeni açılan hız satırları arşive gider', () => {
    const geri = geriAlmaSatirlari(satirlar, mevcut.map((s: Record<string, unknown>) => ({ ...s, etiket_tr: null, etiket_en: null })))
    const g = geri.filter((x: { model_id: string }) => x.model_id === kimlik['VRT-11260'])
    expect(g.map((x: { kademe_no: number }) => x.kademe_no)).toEqual([1, 2, 3])
    expect(g[0].etiket_tr).toBeNull()
    expect(g.slice(1).every((x: { durum: string }) => x.durum === 'arsiv')).toBe(true)
  })
  it('canlıda olmayan model hata verir', () => {
    expect(() => satirlariKur(manifest, { 'VRT-11260': 'x' }, [])).toThrow(/canlıda olmayan/)
  })
})

describe('yazım onayı kapısı', () => {
  it('betik başlığındaki OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özetiyle aynı; onay numarası 838', () => {
    const kaynak = readFileSync(join(dizin, 'ktl228-yaz.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('838')
  })
  it('--apply özetsiz ya da yanlış özetle durur; argümanlar doğrulanır', () => {
    expect(() => (yazimOnayi as (...a: unknown[]) => void)({ apply: true, rollback: false }, manifestOzeti(), 'x')).toThrow()
    expect(() => argumanlar(['--rollback'])).toThrow(/--yedek/)
  })
})
