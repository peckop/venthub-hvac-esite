/**
 * ktl229 — CA In-Line (7), QUIET (7) ve QUIET ES (5) kademe satırları: manifest tutarlılığı, satır kurulumu, ses mesafesi, yazım onayı kapısı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CA, ES, MODELLER, QUIET, geriAlmaSatirlari, manifestIhlalleri, satirlariKur } from '../ktl229-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl229-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl229-manifest.json'), 'utf8'))
const kimlik = Object.fromEntries(MODELLER.map((s, i) => [s, `id-${i}`]))
const egri = { egri_pq: [[0, 1]], egri_pw: null, basinc_turu: 'statik', kalite: 'iyi', kaynak: { ref: 'eski' } }
const mevcut = MODELLER.map((s) => ({ model_id: kimlik[s], kademe_no: 1, ...egri }))

describe('manifest', () => {
  it('temiz: 19 model (CA 7, QUIET 7, QUIET ES 5); standart ve QUIET 3 hız, ES 3 satır (yalnız Maks tam)', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(Object.keys(manifest.modeller)).toHaveLength(19)
    expect(CA).toHaveLength(7)
    expect(QUIET).toHaveLength(7)
    expect(ES).toHaveLength(5)
    for (const m of Object.values(manifest.modeller) as { kademe: unknown[] }[]) expect(m.kademe).toHaveLength(3)
  })
  it('kaynak (191875 s.92, s.98, s.104, ses s.94/100/105): iki bağımsız okuyucu aynı hücreleri verdi', () => {
    const m = manifest.modeller
    expect(m['VRT-16250'].kademe.map((k: { debi_m3h: number }) => k.debi_m3h)).toEqual([120, 200, 250])
    expect(m['VRT-16250'].kademe.map((k: { basinc_pa: number }) => k.basinc_pa)).toEqual([170, 315, 350])
    expect(m['VRT-16254'].kademe.map((k: { guc_w: number }) => k.guc_w)).toEqual([49, 65, 100])
    expect(m['VRT-16256'].kademe[2]).toMatchObject({ guc_w: 140, akim_a: 0.61, debi_m3h: 830, basinc_pa: 550, ses_lp_dba: 41.5 })
    expect(m['VRT-16263'].kademe.map((k: { ses_lp_dba: number }) => k.ses_lp_dba)).toEqual([12.5, 23.5, 28.5])
    expect(m['VRT-16276'].kademe[2]).toMatchObject({ guc_w: 110, akim_a: 0.91, debi_m3h: 850, basinc_pa: 550, ses_lp_dba: 37.5 })
  })
  it('QUIET ES Min ve Orta satırı yalnız ses taşır (kaynak yalnız Maks için güç, akım, debi, basınç verir)', () => {
    for (const s of ES) {
      const [a, b] = manifest.modeller[s].kademe
      expect(Object.keys(a).sort()).toEqual(['etiket_en', 'etiket_tr', 'kademe_no', 'ses_lp_dba'])
      expect(Object.keys(b).sort()).toEqual(['etiket_en', 'etiket_tr', 'kademe_no', 'ses_lp_dba'])
    }
  })
  it('RECT dikdörtgen modeller ve kaynak içi tutarsız hücreler (l/s, mmH2O) pakette yok', () => {
    expect(Object.keys(manifest.modeller).some((s) => /RECT/.test(s))).toBe(false)
    expect(JSON.stringify(manifest.modeller)).not.toMatch(/l_s|mmh2o/i)
  })
  it('izinli kümenin dışına çıkan model, yanlış kaynak ya da bozuk sıra ihlaldir', () => {
    const k = JSON.parse(JSON.stringify(manifest))
    k.modeller['VRT-99999'] = k.modeller['VRT-16250']
    expect(manifestIhlalleri(k).join()).toMatch(/izinli 19 model/)
    const k2 = JSON.parse(JSON.stringify(manifest))
    k2.modeller['VRT-16250'].kaynak = 'es'
    expect(manifestIhlalleri(k2).join()).toMatch(/bu modelin kaynağı değil/)
    const k3 = JSON.parse(JSON.stringify(manifest))
    k3.modeller['VRT-16250'].kademe[2].debi_m3h = 10
    expect(manifestIhlalleri(k3).join()).toMatch(/debi hız arttıkça/)
    const k4 = JSON.parse(JSON.stringify(manifest))
    delete k4.kaynaklar.es.ses_mesafe_m
    expect(manifestIhlalleri(k4).join()).toMatch(/ses_mesafe_m/)
  })
})

describe('satır kurulumu', () => {
  const satirlar = satirlariKur(manifest, kimlik, mevcut)
  it('57 hız satırı + 19 eğri etiketi; kademe_no 1 eğri satırına dokunulmaz; ses mesafesi 3 m yalnız ses satırında', () => {
    expect(satirlar).toHaveLength(57 + 19)
    const s = satirlar.filter((x: { model_id: string }) => x.model_id === kimlik['VRT-16270'])
    expect(s.map((x: { kademe_no: number }) => x.kademe_no)).toEqual([1, 2, 3, 4])
    expect(Object.keys(s[0]).sort()).toEqual(['etiket_en', 'etiket_tr', 'kademe_no', 'model_id'])
    expect(s.slice(1).map((x: Record<string, unknown>) => [x.ses_lp_dba, x.ses_lp_mesafe_m])).toEqual([[15.5, 3], [26.5, 3], [39.5, 3]])
    expect(satirlar.every((x: Record<string, unknown>) => (x.ses_lp_dba === undefined) === (x.ses_lp_mesafe_m === undefined))).toBe(true)
  })
  it('geri alma: eğri satırının etiketi boşalır, yeni açılan hız satırları arşive gider', () => {
    const geri = geriAlmaSatirlari(satirlar, mevcut.map((s: Record<string, unknown>) => ({ ...s, etiket_tr: null, etiket_en: null })))
    const g = geri.filter((x: { model_id: string }) => x.model_id === kimlik['VRT-16250'])
    expect(g.map((x: { kademe_no: number }) => x.kademe_no)).toEqual([1, 2, 3, 4])
    expect(g[0].etiket_tr).toBeNull()
    expect(g.slice(1).every((x: { durum: string }) => x.durum === 'arsiv')).toBe(true)
  })
  it('canlıda olmayan model hata verir', () => {
    expect(() => satirlariKur(manifest, { 'VRT-16250': 'x' }, [])).toThrow(/canlıda olmayan/)
  })
})

describe('yazım onayı kapısı', () => {
  it('betik başlığındaki OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özetiyle aynı; onay numarası sayı', () => {
    const kaynak = readFileSync(join(dizin, 'ktl229-yaz.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toMatch(/^\d+$/)
  })
  it('--apply özetsiz ya da yanlış özetle durur; argümanlar doğrulanır', () => {
    expect(() => (yazimOnayi as (...a: unknown[]) => void)({ apply: true, rollback: false }, manifestOzeti(), 'x')).toThrow()
    expect(() => argumanlar(['--rollback'])).toThrow(/--yedek/)
  })
})
