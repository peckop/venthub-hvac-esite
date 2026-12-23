/**
 * OPS-865: Lineo üç ailede olcu_cizimi'ne A harfi: manifest, eski değer kilidi, hedef üretimi, geri alma, yazım onayı.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { geriHedefi, manifestIhlalleri, olcuCizimiUret, parmakIzi, satirlariKur, sonDenetim } from '../ops865-kurallar.mjs'
import { manifestOzeti, yazimOnayi } from '../ops865-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ops865-manifest.json'), 'utf8'))
const kopya = () => JSON.parse(JSON.stringify(manifest))
type Aile = { olcu: Record<string, { A: number }>; konum_A: number[]; harf_eski: string[] }
const aileler = manifest.aileler as Record<string, Aile>

/** Manifestin ÖNCESİ gibi davranan canlı aile satırı; eski_sha256 gerçek içerikle uyuşsun diye manifest kopyasında güncellenir. */
function canli(kod: string) {
  const a = aileler[kod]
  const olcu: Record<string, Record<string, number>> = {}
  for (const sku of Object.keys(a.olcu)) olcu[sku] = { B: 100, C: 200, ØD: 96 }
  if (olcu['VRT-17189']) olcu['VRT-17189'].N = 174.5 // 250 Q T satırından karışan hücre
  return { kod, olcu_cizimi: { birim: 'mm', harf: a.harf_eski, cizim: [{ gorsel: 'x.png', kaynakSayfa: 1, modeller: [], konum: { B: [0.1, 0.2] } }], olcu, kaynak: { belge: 'x', sayfa: '1' } } }
}
const hazir = () => {
  const m = kopya()
  const mevcut = Object.keys(m.aileler).map((k) => canli(k))
  for (const x of mevcut) m.aileler[x.kod].eski_sha256 = parmakIzi(x.olcu_cizimi)
  return { m, mevcut }
}

describe('manifest', () => {
  it('temiz; 3 aile, 33 model, A hepsi teknik size_a_mm ile uyumlu; kaynak 193047', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(Object.keys(aileler).sort()).toEqual(['vortice-lineo', 'vortice-lineo-es', 'vortice-lineo-quiet-es'])
    expect(manifest.beklenen_model_satiri).toBe(33)
    expect(manifest.kaynak.belge).toMatch(/193047/)
    for (const a of Object.values(manifest.aileler) as { olcu: Record<string, { A: number; teknik_size_a_mm: number | null }> }[]) for (const o of Object.values(a.olcu)) expect(o.teknik_size_a_mm === null || o.teknik_size_a_mm === o.A).toBe(true)
  })
  it('teknik ile uyuşmayan A pakete girmez; konum aralık dışıysa reddedilir', () => {
    const a = kopya()
    const ilk = Object.values(a.aileler)[0] as { olcu: Record<string, { A: number }>; konum_A: number[] }
    Object.values(ilk.olcu)[0].A += 1
    expect(manifestIhlalleri(a).join()).toMatch(/uyuşmuyor, pakete girmez/)
    const b = kopya()
    ;(Object.values(b.aileler)[0] as { konum_A: number[] }).konum_A = [1.4, 0.2]
    expect(manifestIhlalleri(b).join()).toMatch(/konum_A/)
  })
})

describe('hedef üretimi ve kilit', () => {
  it('yalnız A eklenir: harf başa, olcu satırına A, konuma A; B/C/ØD ve görsel aynen', () => {
    const { m, mevcut } = hazir()
    const { satirlar, celiski } = satirlariKur(m, mevcut)
    expect(celiski).toEqual([])
    expect(satirlar).toHaveLength(3)
    const s = satirlar.find((x: { kod: string }) => x.kod === 'vortice-lineo')!.olcu_cizimi
    expect(s.harf[0]).toBe('A')
    expect(s.cizim[0].konum.A).toEqual(m.aileler['vortice-lineo'].konum_A)
    expect(s.cizim[0].konum.B).toEqual([0.1, 0.2])
    const sku = Object.keys(m.aileler['vortice-lineo'].olcu)[0]
    expect(s.olcu[sku]).toEqual({ A: m.aileler['vortice-lineo'].olcu[sku].A, B: 100, C: 200, ØD: 96 })
    expect(s.cizim[0].gorsel).toBe('x.png')
  })
  it('VRT-17189 N hücresi boşaltılır (eski değer kilitli); başka değerdeyse ve manifest sayımı tutmuyorsa durur', () => {
    const { m, mevcut } = hazir()
    expect(m.beklenen_bosaltma_hucre).toBe(1)
    expect(m.aileler['vortice-lineo'].bosaltma['VRT-17189'].N.eski).toBe(174.5)
    const { satirlar, celiski } = satirlariKur(m, mevcut)
    expect(celiski).toEqual([])
    const s = satirlar.find((x: { kod: string }) => x.kod === 'vortice-lineo')!.olcu_cizimi
    expect(s.olcu['VRT-17189']).toEqual({ A: m.aileler['vortice-lineo'].olcu['VRT-17189'].A, B: 100, C: 200, ØD: 96 })
    expect(s.harf).toContain('N')
    const baska = hazir()
    baska.mevcut.find((x) => x.kod === 'vortice-lineo')!.olcu_cizimi.olcu['VRT-17189'].N = 200
    const uretilen = olcuCizimiUret(baska.mevcut.find((x) => x.kod === 'vortice-lineo')!.olcu_cizimi, baska.m.aileler['vortice-lineo'])
    expect(uretilen.olcu['VRT-17189'].N).toBe(200)
    const eksik = kopya()
    eksik.beklenen_bosaltma_hucre = 0
    expect(manifestIhlalleri(eksik).join()).toMatch(/beklenen_bosaltma_hucre/)
  })
  it('canlı manifest alındığından beri değişmişse durur; zaten hedefteyse listeye girmez', () => {
    const { m, mevcut } = hazir()
    mevcut[0].olcu_cizimi.olcu[Object.keys(mevcut[0].olcu_cizimi.olcu)[0]].B = 999
    expect(satirlariKur(m, mevcut).celiski.join()).toMatch(/kilit tutmadı/)
    const h = hazir()
    const sonra = h.mevcut.map((x) => ({ kod: x.kod, olcu_cizimi: olcuCizimiUret(x.olcu_cizimi, h.m.aileler[x.kod]) }))
    const r = satirlariKur(h.m, sonra)
    expect(r.celiski).toEqual([])
    expect(r.satirlar).toHaveLength(0)
  })
  it('geri alma yedekteki değere döner; son denetim hedef dışı değişikliği yakalar', () => {
    const { m, mevcut } = hazir()
    const g = geriHedefi(m, mevcut)
    expect(g.eksik).toEqual([])
    expect(g.satirlar[0].olcu_cizimi).toEqual(mevcut.find((x) => x.kod === g.satirlar[0].kod)!.olcu_cizimi)
    const { satirlar } = satirlariKur(m, mevcut)
    const sonra = mevcut.map((x) => ({ kod: x.kod, olcu_cizimi: JSON.parse(JSON.stringify(satirlar.find((t: { kod: string }) => t.kod === x.kod)!.olcu_cizimi)) }))
    expect(sonDenetim(mevcut, sonra, satirlar)).toEqual([])
    sonra[0].olcu_cizimi.birim = 'cm'
    expect(sonDenetim(mevcut, sonra, satirlar).join()).toMatch(/istenen değerde değil/)
  })
})

describe('yazım onayı kapısı', () => {
  it('onaysız yazım reddedilir; özet yanlışsa reddedilir; kuru koşu onay istemez', () => {
    expect(() => yazimOnayi({ apply: true, rollback: false })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: true, rollback: false, 'beklenen-ozet': 'x' })).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi({ apply: false, rollback: false })).not.toThrow()
  })
  it('başlıktaki onay özeti ve numarası manifestle eşit', () => {
    const baslik = readFileSync(join(dizin, 'ops865-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-NO: 865\b/.test(baslik)).toBe(true)
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
  })
})
