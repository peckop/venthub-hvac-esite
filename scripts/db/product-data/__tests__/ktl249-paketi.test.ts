/**
 * OPS-862 (KTL-249): 13 Quadro Evo modelin boş ses gücü (ses_lw) paketi: manifest, yalnız-boş-alana-yaz, çelişki, geri alma, yazım onayı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { geriHedefi, manifestIhlalleri, satirlariKur } from '../ktl249-kurallar.mjs'
import { manifestOzeti, yazimOnayi } from '../ktl249-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl249-manifest.json'), 'utf8'))
type Row = Record<string, unknown> & { model_id: string; kademe_no: number }
type Kad = { debi_m3h: number; ses_lw_oda: number }
const kopya = () => JSON.parse(JSON.stringify(manifest))
const kimlik = Object.fromEntries(Object.keys(manifest.modeller).map((s, i) => [s, `id-${i}`]))
/** Yazım öncesi canlı: ses_lw boş, ses_lp_dba duvar değeri, kademe 1 boş satır. */
const canli = () => {
  const s: Record<string, unknown>[] = []
  for (const [sku, m] of Object.entries(manifest.modeller) as [string, { kademeler: Record<string, Kad> }][]) {
    s.push({ model_id: kimlik[sku], kademe_no: 1, etiket_tr: 'Fan eğrisi', debi_m3h: null, ses_lw: null, ses_lp: null })
    for (const [no, k] of Object.entries(m.kademeler)) s.push({ model_id: kimlik[sku], kademe_no: Number(no), etiket_tr: `k${no}`, debi_m3h: k.debi_m3h, ses_lp_dba: 30, ses_lp_mesafe_m: 2, ses_lw: null, ses_lp: null })
  }
  return s
}

describe('manifest', () => {
  it('temiz; 13 model, 29 satır; kaynak 186926 s.97 duvar Lw 33,7 / 43,7 / 50,5', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(Object.keys(manifest.modeller)).toHaveLength(13)
    expect(manifest.beklenen_satir).toBe(29)
    expect(manifest.onay_karti).toBe('OPS-862')
    expect(manifest.kaynak.sayfa).toBe(97)
    expect(manifest.debi_lw).toEqual({ 35: 33.7, 60: 43.7, 100: 50.5 })
  })
  it('kademe 1 ve yanlış Lw değeri reddedilir', () => {
    const m = kopya()
    m.modeller['VRT-11523'].kademeler['1'] = { debi_m3h: 35, ses_lw_oda: 33.7 }
    m.beklenen_satir = 30
    expect(manifestIhlalleri(m).join()).toMatch(/kademe 1/)
    const n = kopya()
    n.modeller['VRT-11523'].kademeler['2'].ses_lw_oda = 35
    expect(manifestIhlalleri(n).join()).toMatch(/uyuşmuyor/)
  })
  it('beklenen_satir uyuşmazsa reddedilir', () => {
    const m = kopya()
    m.beklenen_satir = 28
    expect(manifestIhlalleri(m).join()).toMatch(/beklenen_satir/)
  })
})

describe('satır kurulumu: yalnız boş alana yazar', () => {
  it('29 satır; yalnız ses_lw {oda} değişir, ses_lp ve diğer kolonlar aynen', () => {
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, canli())
    expect(celiski).toEqual([])
    expect(satirlar).toHaveLength(29)
    const s = satirlar.find((x: Row) => x.model_id === kimlik['VRT-11525'] && x.kademe_no === 4)! as Row
    expect(s.ses_lw).toEqual({ oda: 50.5 })
    expect(s.ses_lp).toBeNull()
    expect(s.ses_lp_dba).toBe(30)
    expect(satirlar.some((x: Row) => x.kademe_no === 1)).toBe(false)
  })
  it('canlıda dolu ve farklı ses_lw varsa çelişki (hiç yazılmaz); dolu ve aynıysa atlanır', () => {
    const c = canli()
    c.find((x) => x.model_id === kimlik['VRT-11523'] && x.kademe_no === 2)!.ses_lw = { emis: 40 }
    expect(satirlariKur(manifest, kimlik, c).celiski.join()).toMatch(/dolu ve farklı/)
    const d = canli()
    d.find((x) => x.model_id === kimlik['VRT-11523'] && x.kademe_no === 2)!.ses_lw = { oda: 33.7 }
    const r = satirlariKur(manifest, kimlik, d)
    expect(r.celiski).toEqual([])
    expect(r.satirlar).toHaveLength(28)
  })
  it('canlı debi manifestle uyuşmuyorsa durur', () => {
    const c = canli()
    c.find((x) => x.model_id === kimlik['VRT-11523'] && x.kademe_no === 2)!.debi_m3h = 36
    expect(satirlariKur(manifest, kimlik, c).celiski.join()).toMatch(/canlı debi/)
  })
  it('yeniden koşum değişmez; geri alma yazım öncesi (ses_lw boş) değere döner', () => {
    const ilk = satirlariKur(manifest, kimlik, canli()).satirlar
    const sonra = canli().map((x) => ilk.find((y: Row) => y.model_id === x.model_id && y.kademe_no === x.kademe_no) ?? x)
    expect(satirlariKur(manifest, kimlik, sonra).satirlar).toHaveLength(0)
    const g = geriHedefi(manifest, kimlik, canli())
    expect(g.eksik).toEqual([])
    expect(g.satirlar).toHaveLength(29)
    expect(g.satirlar.every((x: Row) => x.ses_lw === null)).toBe(true)
  })
})

describe('yazım onayı kapısı', () => {
  it('onaysız yazım reddedilir; özet yanlışsa reddedilir; kuru koşu onay istemez', () => {
    expect(() => yazimOnayi({ apply: true, rollback: false })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: true, rollback: false, 'beklenen-ozet': 'x' })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: false, rollback: false })).not.toThrow()
  })
  it('başlıktaki onay özeti ve numarası manifestle eşit', () => {
    const baslik = readFileSync(join(dizin, 'ktl249-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-NO: 862\b/.test(baslik)).toBe(true)
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
  })
})
