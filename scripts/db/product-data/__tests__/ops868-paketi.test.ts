/**
 * OPS-868 paketi: CA-IL ve CA-IL Quiet 14 modelin boş kademe ses_lw ({govde}, Breakout LwA; 191875 s.94 ve s.100). Burada manifest tutarlılığı, başlık özeti,
 * eşleme kilidi (canlı ses_lp_dba = baskı Lp3m), yalnız boş alana yazım, dolu/farklı çelişkisi ve geri alma hedefi ölçülür.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { geriHedefi, manifestIhlalleri, satirlariKur } from '../ops868-kurallar.mjs'
import { manifestOzeti } from '../ops868-yaz.mjs'

const yol = join(__dirname, '..', 'ops868-manifest.json')
const manifest = JSON.parse(readFileSync(yol, 'utf8'))
type K = { hiz: string; lp3m: number; ses_lw_govde: number; alinti: string }
const kopya = () => JSON.parse(JSON.stringify(manifest))
const skular = Object.keys(manifest.modeller).sort()
const kimlik = Object.fromEntries(skular.map((s, i) => [s, `id-${i}`]))
const mevcutKur = (degis?: (s: Record<string, unknown>, sku: string, no: number) => void) =>
  skular.flatMap((sku) =>
    [1, 2, 3, 4].map((no) => {
      const c = manifest.modeller[sku].kademeler[String(no)] as K | undefined
      const s: Record<string, unknown> = { model_id: kimlik[sku], kademe_no: no, etiket_tr: no === 1 ? 'Fan eğrisi' : c?.hiz, ses_lp_dba: c ? c.lp3m : null, ses_lw: null, ses_lp: null }
      degis?.(s, sku, no)
      return s
    }),
  )

describe('OPS-868 paketi', () => {
  it('manifest temiz; 14 model, 42 kademe; başlıktaki özet ve onay numarası eşit', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(skular).toHaveLength(14)
    expect(manifest.beklenen_satir).toBe(42)
    const b = readFileSync(join(__dirname, '..', 'ops868-yaz.mjs'), 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 868\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).toBe(manifestOzeti(yol))
  })

  it('her modelde yalnız kademe 2, 3, 4; hız arttıkça gövde Lw ve Lp3m azalmaz; alıntıda değerler yazılı', () => {
    for (const sku of skular) {
      expect(Object.keys(manifest.modeller[sku].kademeler)).toEqual(['2', '3', '4'])
      const [a, b, c] = ['2', '3', '4'].map((n) => manifest.modeller[sku].kademeler[n] as K)
      expect([a.hiz, b.hiz, c.hiz]).toEqual(['Min', 'Orta', 'Maks'])
      expect(a.ses_lw_govde).toBeLessThanOrEqual(b.ses_lw_govde)
      expect(b.ses_lw_govde).toBeLessThanOrEqual(c.ses_lw_govde)
      for (const k of [a, b, c]) expect(k.alinti).toContain(String(k.ses_lw_govde).replace('.', ','))
    }
  })

  it('örnek: VRT-16250 (CA-IL 100) Maks hız gövde 51, Lp3m 30,5; VRT-16266 (Quiet 200) Maks 59 / 38,5', () => {
    expect(manifest.modeller['VRT-16250'].kademeler['4']).toMatchObject({ lp3m: 30.5, ses_lw_govde: 51 })
    expect(manifest.modeller['VRT-16250'].kademeler['2']).toMatchObject({ lp3m: 13.5, ses_lw_govde: 34 })
    expect(manifest.modeller['VRT-16266'].kademeler['4']).toMatchObject({ lp3m: 38.5, ses_lw_govde: 59 })
  })

  it('boş ses_lw → 42 satır, yalnız ses_lw = {govde} değişir; emiş/üfleme anahtarı yazılmaz', () => {
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, mevcutKur())
    expect(celiski).toEqual([])
    expect(satirlar).toHaveLength(42)
    for (const s of satirlar as unknown as { ses_lw: Record<string, number>; ses_lp: unknown }[]) {
      expect(Object.keys(s.ses_lw)).toEqual(['govde'])
      expect(s.ses_lp).toBeNull()
    }
  })

  it('eşleme kilidi: canlı ses_lp_dba baskı Lp3m ile aynı değilse çelişki, hiç satır üretmeden raporlar', () => {
    const { celiski } = satirlariKur(manifest, kimlik, mevcutKur((s, sku, no) => { if (sku === 'VRT-16250' && no === 3) s.ses_lp_dba = 99 }))
    expect(celiski.join()).toMatch(/VRT-16250#3: canlı ses_lp_dba 99/)
  })

  it('dolu ve aynı ses_lw atlanır; dolu ve farklı çelişkidir; kademe satırı yoksa çelişki', () => {
    const aynisi = satirlariKur(manifest, kimlik, mevcutKur((s, sku, no) => { if (sku === 'VRT-16250' && no === 4) s.ses_lw = { govde: 51 } }))
    expect(aynisi.celiski).toEqual([])
    expect(aynisi.satirlar).toHaveLength(41)
    const farkli = satirlariKur(manifest, kimlik, mevcutKur((s, sku, no) => { if (sku === 'VRT-16250' && no === 4) s.ses_lw = { govde: 50 } }))
    expect(farkli.celiski.join()).toMatch(/VRT-16250#4: ses_lw canlıda dolu ve farklı/)
    const eksik = satirlariKur(manifest, kimlik, mevcutKur().filter((s) => !(s.model_id === kimlik['VRT-16250'] && s.kademe_no === 2)))
    expect(eksik.celiski.join()).toMatch(/VRT-16250#2: kademe satırı canlıda yok/)
  })

  it('ihlaller yakalanır: başka kademe, azalan ses, alıntısız satır, yanlış sayım', () => {
    const a = kopya()
    a.modeller['VRT-16250'].kademeler['1'] = { hiz: 'Min', lp3m: 1, ses_lw_govde: 1, alinti: 'x' }
    expect(manifestIhlalleri(a).join()).toMatch(/yalnız kademe 2/)
    const b = kopya()
    b.modeller['VRT-16250'].kademeler['4'].ses_lw_govde = 10
    expect(manifestIhlalleri(b).join()).toMatch(/hız arttıkça ses azalıyor/)
    const c = kopya()
    c.modeller['VRT-16250'].kademeler['3'].alinti = ''
    expect(manifestIhlalleri(c).join()).toMatch(/sayfa alıntısı yok/)
    const d = kopya()
    d.beklenen_satir = 41
    expect(manifestIhlalleri(d).join()).toMatch(/beklenen_satir 41/)
  })

  it('geri alma hedefi yedekteki satırlara döner; yedekte eksik satır bildirilir', () => {
    const yedek = mevcutKur()
    const g = geriHedefi(manifest, kimlik, yedek)
    expect(g.eksik).toEqual([])
    expect(g.satirlar).toHaveLength(42)
    for (const s of g.satirlar as unknown as { ses_lw: unknown }[]) expect(s.ses_lw).toBeNull()
    const eksik = geriHedefi(manifest, kimlik, yedek.filter((s) => s.kademe_no !== 4))
    expect(eksik.eksik).toHaveLength(14)
  })
})
