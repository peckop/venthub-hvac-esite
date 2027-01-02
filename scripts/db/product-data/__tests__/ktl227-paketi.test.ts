/**
 * ktl227 — ilk dilim 28 modelin kademe satırları: manifest tutarlılığı, satır kurulumu (eğri satırına dokunulmaz, boş hücreler), yazım onayı kapısı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CAV0, MODELLER, MONO, QUADRO, geriAlmaSatirlari, manifestIhlalleri, satirlariKur } from '../ktl227-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi, yedekIhlalleri } from '../ktl227-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl227-manifest.json'), 'utf8'))
const kimlik = Object.fromEntries(MODELLER.map((s, i) => [s, `id-${i}`]))
const egri = { egri_pq: [[0, 1]], egri_pw: null, basinc_turu: 'statik', kalite: 'iyi', kaynak: { ref: 'eski' } }
const mevcut = MODELLER.map((s) => ({ model_id: kimlik[s], kademe_no: 1, ...egri }))
const hizSatiri = (Object.values(manifest.modeller) as { kademe: unknown[] }[]).reduce((t, m) => t + m.kademe.length, 0)

describe('manifest', () => {
  it('temiz: 28 model (CA V0 10, Mono 5, Quadro 13)', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(Object.keys(manifest.modeller)).toHaveLength(28)
    expect(CAV0).toHaveLength(10)
    expect(MONO).toHaveLength(5)
    expect(QUADRO).toHaveLength(13)
    expect(hizSatiri).toBe(66)
  })
  it('kaynakta çelişen ya da tek değerli modeller pakette yoktur', () => {
    for (const sku of ['VRT-12431', 'VRT-12432', 'VRT-12437', 'VRT-16064', 'VRT-16090', 'VRT-11521', 'VRT-11522', 'VRT-11526']) expect(manifest.modeller[sku], sku).toBeUndefined()
  })
  it('izinli kümenin dışına çıkan model, yanlış kaynak ya da bozuk sıra ihlaldir', () => {
    const k = JSON.parse(JSON.stringify(manifest))
    k.modeller['VRT-99999'] = k.modeller['VRT-16008']
    expect(manifestIhlalleri(k).join()).toMatch(/izinli 28 model/)
    const k2 = JSON.parse(JSON.stringify(manifest))
    k2.modeller['VRT-16008'].kaynak = 'quadro'
    expect(manifestIhlalleri(k2).join()).toMatch(/bu modelin kaynağı değil/)
    const k3 = JSON.parse(JSON.stringify(manifest))
    k3.modeller['VRT-16008'].kademe[1].debi_m3h = 10
    expect(manifestIhlalleri(k3).join()).toMatch(/debi hız arttıkça/)
    const k4 = JSON.parse(JSON.stringify(manifest))
    k4.modeller['VRT-16008'].egri = 'tasi'
    expect(manifestIhlalleri(k4).join()).toMatch(/dokunma/)
  })
  it('kaynak sayıları: CA V0 16041 akım sırası basılı gibi, Quadro 100/60/35 üç kademe, Mono yalnız Maks satırında güç ve akım', () => {
    const m = manifest.modeller
    expect(m['VRT-16041'].kademe.map((k: { akim_a: number }) => k.akim_a)).toEqual([0.48, 0.57, 0.54])
    expect(m['VRT-11525'].kademe.map((k: { debi_m3h: number }) => k.debi_m3h)).toEqual([35, 60, 100])
    expect(m['VRT-11525'].kademe.map((k: { ses_lp_dba: number }) => k.ses_lp_dba)).toEqual([22.2, 32.2, 39])
    expect(m['VRT-12434'].kademe[0].guc_w).toBeUndefined()
    expect(m['VRT-12434'].kademe[1]).toMatchObject({ guc_w: 4, akim_a: 0.04, debi_m3h: 38, basinc_pa: 130, ses_lp_dba: 49.2 })
    expect(m['VRT-16034'].kademe.map((k: { etiket_tr: string }) => k.etiket_tr)).toEqual(['Min', 'Maks'])
  })
})

describe('satır kurulumu', () => {
  const satirlar = satirlariKur(manifest, kimlik, mevcut)
  it('66 hız satırı + 28 eğri etiketi; kademe_no 1 eğri satırına dokunulmaz, hızlar 2den başlar', () => {
    expect(satirlar).toHaveLength(66 + 28)
    const id = kimlik['VRT-16008']
    const s = satirlar.filter((x: { model_id: string }) => x.model_id === id)
    expect(s.map((x: { kademe_no: number }) => x.kademe_no)).toEqual([1, 2, 3, 4])
    expect(Object.keys(s[0]).sort()).toEqual(['etiket_en', 'etiket_tr', 'kademe_no', 'model_id'])
    expect(s[0].etiket_tr).toBe('Fan eğrisi')
    expect(s[0].etiket_en).toBe('Fan curve')
    expect(s.slice(1).every((x: Record<string, unknown>) => !('egri_pq' in x) && !('basinc_turu' in x))).toBe(true)
    expect(s[3]).toMatchObject({ etiket_tr: 'Maks', guc_w: 50, devir_dk: 2400, debi_m3h: 251, basinc_pa: 366, ses_lp_dba: 56 })
  })
  it('ses ölçüm mesafesi: CA V0 ve Mono 3 m, Quadro 2 m; yalnız ses değeri olan hız satırına yazılır', () => {
    const mesafe = (sku: string) => satirlar.filter((x: { model_id: string }) => x.model_id === kimlik[sku]).map((x: Record<string, unknown>) => [x.ses_lp_dba ?? null, x.ses_lp_mesafe_m ?? null])
    expect(mesafe('VRT-16008')).toEqual([[null, null], [51, 3], [null, null], [56, 3]])
    expect(mesafe('VRT-12434')).toEqual([[null, null], [19.1, 3], [49.2, 3]])
    expect(mesafe('VRT-11525')).toEqual([[null, null], [22.2, 2], [32.2, 2], [39, 2]])
    expect(satirlar.every((x: Record<string, unknown>) => (x.ses_lp_dba === undefined) === (x.ses_lp_mesafe_m === undefined))).toBe(true)
  })
  it('kaynakta ses_mesafe_m yoksa manifest ihlaldir', () => {
    const k = JSON.parse(JSON.stringify(manifest))
    delete k.kaynaklar.quadro.ses_mesafe_m
    expect(manifestIhlalleri(k).join()).toMatch(/ses_mesafe_m/)
  })
  it('geri alma: eğri satırının etiketi boşalır, yeni açılan hız satırları arşive gider', () => {
    const id = kimlik['VRT-12434']
    const geri = geriAlmaSatirlari(satirlar, mevcut.map((s: Record<string, unknown>) => ({ ...s, etiket_tr: null, etiket_en: null })))
    const g = geri.filter((x: { model_id: string }) => x.model_id === id)
    expect(g.map((x: { kademe_no: number }) => x.kademe_no)).toEqual([1, 2, 3])
    expect(g[0].etiket_tr).toBeNull()
    expect(g[0].egri_pq).toEqual([[0, 1]])
    expect(g.slice(1).every((x: { durum: string }) => x.durum === 'arsiv')).toBe(true)
  })
  it('canlıda olmayan model fırlatır', () => {
    expect(() => satirlariKur(manifest, { 'VRT-16008': 'x' }, [])).toThrow(/canlıda olmayan/)
  })
})

describe('onay başlığı', () => {
  it('betik başlığındaki OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özetiyle aynı; onay numarası sayı', () => {
    const kaynak = readFileSync(join(dizin, 'ktl227-yaz.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toMatch(/^\d+$/)
  })
})

describe('geri alma yedeği', () => {
  const ids = new Set(MODELLER.map((s) => kimlik[s]))
  const yedek = { manifestSha256: 'x'.repeat(64), satirlar: mevcut.map((s) => ({ model_id: s.model_id, kademe_no: 1 })) }
  it('geçerli yedek temiz; başka manifest, yabancı model, tekrar ve eksik kademe 1 reddedilir', () => {
    expect(yedekIhlalleri(yedek, 'x'.repeat(64), ids)).toEqual([])
    expect(yedekIhlalleri(yedek, 'y'.repeat(64), ids).join()).toMatch(/manifestSha256/)
    expect(yedekIhlalleri({ ...yedek, satirlar: [...yedek.satirlar, { model_id: 'yabanci', kademe_no: 1 }] }, 'x'.repeat(64), ids).join()).toMatch(/pakete ait olmayan/)
    expect(yedekIhlalleri({ ...yedek, satirlar: [...yedek.satirlar, yedek.satirlar[0]] }, 'x'.repeat(64), ids).join()).toMatch(/tekrarlı/)
    expect(yedekIhlalleri({ ...yedek, satirlar: yedek.satirlar.slice(1) }, 'x'.repeat(64), ids).join()).toMatch(/kademe 1 satırı olmalı/)
  })
})

describe('yazım onayı kapısı', () => {
  it('kuru koşuda onay istemez; yazımda özetsiz ya da yanlış özetle durur', () => {
    expect(() => yazimOnayi({ apply: false, rollback: false })).not.toThrow()
    expect(() => yazimOnayi({ apply: true, rollback: false })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: true, rollback: false, 'beklenen-ozet': 'a'.repeat(64) })).toThrow(/eşleşmiyor/)
  })
  it('doğru özetle bile OPS onayı yoksa durur; argümanlar doğrulanır', () => {
    expect(() => yazimOnayi({ apply: true, rollback: false, 'beklenen-ozet': manifestOzeti() }, {})).toThrow(/YAZIM ONAYI YOK/)
    expect(() => argumanlar(['--rollback'])).toThrow(/--yedek/)
    expect(() => argumanlar(['--apply', '--rollback', '--yedek', 'x'])).toThrow(/birlikte/)
  })
})
