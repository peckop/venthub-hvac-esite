/**
 * ktl217 — 14 modelin kademe satırları: manifest tutarlılığı, satır kurulumu (eğri taşıması, boş hücreler), yazım onayı kapısı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MODELLER, geriAlmaSatirlari, manifestIhlalleri, satirlariKur } from '../ktl217-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi, yedekIhlalleri } from '../ktl217-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl217-manifest.json'), 'utf8'))
const kimlik = Object.fromEntries(MODELLER.map((s, i) => [s, `id-${i}`]))
const egri = { egri_pq: [[0, 1]], egri_pw: null, basinc_turu: 'statik', kalite: 'iyi', kaynak: { ref: 'eski' } }
const mevcut = MODELLER.map((s) => ({ model_id: kimlik[s], kademe_no: 1, ...egri }))

describe('manifest', () => {
  it('temiz: 14 model, 31 satır', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(Object.keys(manifest.modeller)).toHaveLength(14)
    expect(Object.values(manifest.modeller).reduce((t: number, m: any) => t + m.kademe.length, 0)).toBe(31)
  })
  it('izinli kümenin dışına çıkan model ya da bozuk devir sırası ihlaldir', () => {
    const kopya = JSON.parse(JSON.stringify(manifest))
    kopya.modeller['VRT-99999'] = kopya.modeller['VRT-17143']
    expect(manifestIhlalleri(kopya).join()).toMatch(/izinli 14 model/)
    const kopya2 = JSON.parse(JSON.stringify(manifest))
    kopya2.modeller['VRT-17143'].kademe[1].devir_dk = 1000
    expect(manifestIhlalleri(kopya2).join()).toMatch(/devir hız arttıkça/)
  })
  it('kaynağı hatalı dört hücre pakette yoktur', () => {
    const m = manifest.modeller
    expect(m['VRT-17180'].kademe[0].ses_lw.ufleme).toBeUndefined()
    expect(m['VRT-17181'].kademe[1].ses_lp.govde).toBeUndefined()
    expect(m['VRT-17181'].kademe[2].ses_lp.govde).toBeUndefined()
    expect(m['VRT-16155'].kademe[1].akim_a).toBeUndefined()
    expect(manifest.bos_birakilan).toHaveLength(4)
  })
})

describe('satır kurulumu', () => {
  const satirlar = satirlariKur(manifest, kimlik, mevcut)
  it('31 satır; eğri 1. satırdan son kademe satırına taşınır', () => {
    expect(satirlar).toHaveLength(33) // 31 hız satırı + 2 eğri satırı etiketi (VRT-16153, VRT-16155)
    const s1 = satirlar.find((s: any) => s.model_id === 'id-0' && s.kademe_no === 1)
    const s2 = satirlar.find((s: any) => s.model_id === 'id-0' && s.kademe_no === 2)
    expect(s1.egri_pq).toBeNull()
    expect(s2.egri_pq).toEqual([[0, 1]])
    expect(s2.kaynak.egri_kaynak).toEqual({ ref: 'eski' })
    const uc = satirlar.find((s: any) => s.model_id === 'id-4' && s.kademe_no === 3)
    expect(uc.egri_pq).toEqual([[0, 1]])
  })
  it('eğrisi kanıtsız model (VRT-16153, VRT-16155): kademe_no 1 eğri satırına dokunulmaz, hızlar 2 ve 3 olarak eklenir', () => {
    expect(manifest.modeller['VRT-16153'].egri).toBe('dokunma')
    expect(manifest.modeller['VRT-16155'].egri).toBe('dokunma')
    expect(Object.values(manifest.modeller).filter((m: any) => m.egri === 'tasi')).toHaveLength(12)
    const id = kimlik['VRT-16153']
    const s = satirlar.filter((x: any) => x.model_id === id)
    expect(s.map((x: any) => x.kademe_no)).toEqual([1, 2, 3])
    expect(s.every((x: any) => !('egri_pq' in x) && !('basinc_turu' in x))).toBe(true)
    // kademe_no 1 eğri satırı YALNIZ etiket alır (OPS-819): "Fan eğrisi" / "Fan curve"; başka alanına dokunulmaz.
    expect(Object.keys(s[0]).sort()).toEqual(['etiket_en', 'etiket_tr', 'kademe_no', 'model_id'])
    expect(s[0].etiket_tr).toBe('Fan eğrisi')
    expect(s[0].etiket_en).toBe('Fan curve')
    expect(s[1].etiket_tr).toBe('en düşük hız')
    expect(s[2].debi_m3h).toBe(770)
  })
  it('geri alma: eğri satırının etiketi boşalır, yeni açılan hız satırları arşive gider', () => {
    const id = kimlik['VRT-16153']
    const geri = geriAlmaSatirlari(satirlar, mevcut.map((s: any) => ({ ...s, etiket_tr: null, etiket_en: null })))
    const g = geri.filter((x: any) => x.model_id === id)
    expect(g.map((x: any) => x.kademe_no)).toEqual([1, 2, 3])
    expect(g[0].etiket_tr).toBeNull()
    expect(g[0].etiket_en).toBeNull()
    expect(g[0].egri_pq).toEqual([[0, 1]])
    expect(g.slice(1).every((x: any) => x.durum === 'arsiv')).toBe(true)
  })
  it('yeniden koşuda eğri son satırdaysa yerinde kalır (idempotent)', () => {
    const sonra = satirlar.map((s: any) => ({ ...s }))
    const tekrar = satirlariKur(manifest, kimlik, sonra)
    const son = tekrar.find((s: any) => s.model_id === 'id-0' && s.kademe_no === 2)
    expect(son.egri_pq).toBeUndefined()
    expect(son.kaynak).toEqual(sonra.find((s: any) => s.model_id === 'id-0' && s.kademe_no === 2).kaynak)
    expect(tekrar.find((s: any) => s.model_id === 'id-0' && s.kademe_no === 1).egri_pq).toBeUndefined()
  })
  it('tek Lp olan modelde Lw ve ses_lp yok, ses_lp_dba dolu; canlıda olmayan model fırlatır', () => {
    const s = satirlar.find((x: any) => x.model_id === 'id-0' && x.kademe_no === 1)
    expect(s.ses_lw).toBeUndefined()
    expect(s.ses_lp).toBeUndefined()
    expect(s.ses_lp_dba).toBe(29.4)
    expect(() => satirlariKur(manifest, { 'VRT-17143': 'x' }, [])).toThrow(/canlıda olmayan/)
  })
})

describe('onay başlığı', () => {
  it('betik başlığındaki OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özetiyle aynı, onay numarası 819', () => {
    const kaynak = readFileSync(join(dizin, 'ktl217-yaz.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('819')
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
    expect(manifestOzeti()).toMatch(/^[0-9a-f]{64}$/)
  })
  it('doğru özetle bile OPS onayı yoksa durur; argümanlar doğrulanır', () => {
    expect(() => yazimOnayi({ apply: true, rollback: false, 'beklenen-ozet': manifestOzeti() }, {})).toThrow(/YAZIM ONAYI YOK/)
    expect(() => argumanlar(['--rollback'])).toThrow(/--yedek/)
    expect(() => argumanlar(['--apply', '--rollback', '--yedek', 'x'])).toThrow(/birlikte/)
  })
})
