/**
 * Onay 874: seri metni kuralları — başlıksız paragraf → ozetMetin, h3 başlıklı → hangisi, sayfa atıfı ayıklama ((s.N), (p.N), (k.N)),
 * ortak grup + istisna, pakete girmeyen seri, dolu kayda dokunmama, paket özeti KTL-251 ile aynı biçim.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { paketOzeti as ilkPaketOzeti } from '../katalog-seri-kaydi-unopim-kurallar.mjs'
import { atifAyikla, govdeAyir, HARIC_874, paketOzeti, SERILER_874, seriMetniKur as seriMetniKurHam, seriMetniPlani } from '../katalog-seri-metni-unopim-kurallar.mjs'

type Cift = { tr: string; en: string }
type Kur = { hata?: string; tur: string; kayit: { ozetMetin?: { metin: Cift }; ozet: { b: Cift; d: Cift }[]; kaynak: Cift; hangisi?: { ad: Cift; ne: Cift }[]; kisaAd?: Cift } }
const seriMetniKur = (tr: { short: string; desc: string }, en: { short: string; desc: string }, kisaAd: { tr?: string | null; en?: string | null }) => seriMetniKurHam(tr, en, kisaAd) as unknown as Kur

const KISA_TR = '<ul><li>Güç: 1,5 – 90 kW</li><li>Kasa: H1 – H8 · IP20</li></ul>'
const KISA_EN = '<ul><li>Power: 1.5 – 90 kW</li><li>Enclosure: H1 – H8 · IP20</li></ul>'
const DESC_TR = '<p>HVAC için frekans konvertörü; devri ayarlar (s.28–29).</p><p><em>Kaynak: Danfoss Tasarım Kılavuzu</em></p>'
const DESC_EN = '<p>Frequency converter for HVAC; adjusts speed (p.28–29).</p><p><em>Source: Danfoss Design Guide</em></p>'
const HANGISI_TR = '<h3>EC</h3><p>Senkron motor (s.9).</p><h3>AC</h3><p>Asenkron motor (s.8).</p><p><em>Kaynak: SEAT broşürü</em></p>'
const HANGISI_EN = '<h3>EC</h3><p>Synchronous motor (p.9).</p><h3>AC</h3><p>Asynchronous motor (p.8).</p><p><em>Source: SEAT brochure</em></p>'

describe('sayfa atfı ve gövde', () => {
  it('(s.N), (p.N), (k.N) ve aralık/virgüllü atıflar ayıklanır, noktalama yapışık kalır', () => {
    expect(atifAyikla('Fan (k.34).')).toBe('Fan.')
    expect(atifAyikla('Fan (s.28–29), motor (p.10).')).toBe('Fan, motor.')
    expect(atifAyikla('Fan (s.28, 37).')).toBe('Fan.')
    expect(atifAyikla('Ø100 mm fan')).toBe('Ø100 mm fan')
  })
  it('başlıksız tek paragraf + Kaynak satırı; h3, ikinci paragraf, kaynaksız ve boş HATA', () => {
    expect(govdeAyir(DESC_TR)).toEqual({ govde: 'HVAC için frekans konvertörü; devri ayarlar.', kaynak: 'Kaynak: Danfoss Tasarım Kılavuzu' })
    expect(govdeAyir(HANGISI_TR).hata).toBe('h3 var')
    expect(govdeAyir('<p>a</p><p>b</p><p><em>Kaynak: x</em></p>').hata).toMatch(/paragraf sayisi 2/)
    expect(govdeAyir('<p>a</p>').hata).toBe('kaynak satiri yok')
    expect(govdeAyir('').hata).toBe('bos')
  })
})

describe('seriMetniKur', () => {
  it('başlıksız → ozetMetin (+ ozet[] + kaynak), hangisi YOK', () => {
    const s = seriMetniKur({ short: KISA_TR, desc: DESC_TR }, { short: KISA_EN, desc: DESC_EN }, { tr: 'FC 101', en: 'FC 101' })
    expect(s.tur).toBe('ozetMetin')
    expect(s.kayit.ozetMetin).toEqual({ metin: { tr: 'HVAC için frekans konvertörü; devri ayarlar.', en: 'Frequency converter for HVAC; adjusts speed.' } })
    expect(s.kayit.ozet).toHaveLength(2)
    expect(s.kayit.ozet[0]).toEqual({ b: { tr: 'Güç', en: 'Power' }, d: { tr: '1,5 – 90 kW', en: '1.5 – 90 kW' } })
    expect(s.kayit.kaynak).toEqual({ tr: 'Kaynak: Danfoss Tasarım Kılavuzu', en: 'Source: Danfoss Design Guide' })
    expect(s.kayit.hangisi).toBeUndefined()
    expect(s.kayit.kisaAd).toEqual({ tr: 'FC 101', en: 'FC 101' })
  })
  it('h3 başlıklı → hangisi (KTL-251 kuralı); kısa ad yoksa anahtar konmaz', () => {
    const s = seriMetniKur({ short: KISA_TR, desc: HANGISI_TR }, { short: KISA_EN, desc: HANGISI_EN }, { tr: null, en: null })
    expect(s.tur).toBe('hangisi')
    expect(s.kayit.hangisi).toEqual([{ ad: { tr: 'EC', en: 'EC' }, ne: { tr: 'Senkron motor.', en: 'Synchronous motor.' } }, { ad: { tr: 'AC', en: 'AC' }, ne: { tr: 'Asenkron motor.', en: 'Asynchronous motor.' } }])
    expect(s.kayit.ozetMetin).toBeUndefined()
    expect(s.kayit.kisaAd).toBeUndefined()
  })
  it('TR ve EN madde sayısı farklıysa ve kısa açıklama <ul> değilse HATA', () => {
    expect(seriMetniKur({ short: KISA_TR, desc: DESC_TR }, { short: '<ul><li>Power: 1</li></ul>', desc: DESC_EN }, {}).hata).toMatch(/ozet sayisi/)
    expect(seriMetniKur({ short: '<p>x</p>', desc: DESC_TR }, { short: KISA_EN, desc: DESC_EN }, {}).hata).toMatch(/ozet tr/)
  })
})

const unop = (kisaTr: string, descTr: string, kisaEn: string, descEn: string) => ({ channel_locale_specific: { default: { tr_TR: { short_description: kisaTr, description: descTr }, en_US: { short_description: kisaEn, description: descEn } } } })

describe('seriMetniPlani', () => {
  const aile = (kod: string, extra: Record<string, unknown> = {}) => ({ kod, id: kod, seri_kaydi: null, kisa_ad_tr: kod, kisa_ad_en: kod, durum: 'yayinda', ...extra })
  const ortak = unop(KISA_TR, DESC_TR, KISA_EN, DESC_EN)
  it('ortak grup metni: aynı metinli modeller grup, farklı dolu metin istisna olarak listelenir; dolu seri_kaydi\'ya dokunulmaz; HARIC seri pakete girmez', () => {
    const aileler = [aile('danfoss-fc101'), aile('danfoss-fc102', { seri_kaydi: { kaynak: { tr: 'x', en: 'x' } } }), aile('vortice-vorticent-cms-atex')]
    const uyeler = new Map([['danfoss-fc101', ['A', 'B', 'C']], ['danfoss-fc102', ['D']], ['vortice-vorticent-cms-atex', ['E']]])
    const un = new Map<string, unknown>([['A', ortak], ['B', ortak], ['C', unop('<ul><li>Güç: 2 kW</li><li>Kasa: X</li></ul>', '<p>Başka (s.1).</p><p><em>Kaynak: y</em></p>', KISA_EN, '<p>Other (p.1).</p><p><em>Source: y</em></p>')], ['D', ortak], ['E', ortak]])
    const p = seriMetniPlani(aileler, uyeler, un)
    expect(p.hedef.map((h: { kod: string }) => h.kod)).toEqual(['danfoss-fc101'])
    const h = p.hedef[0] as { ortakModel: number; istisna: string[]; seri_kaydi: { ozetMetin: { metin: { tr: string } } } }
    expect(h.ortakModel).toBe(2)
    expect(h.istisna).toEqual(['C'])
    expect(h.seri_kaydi.ozetMetin.metin.tr).toBe('HVAC için frekans konvertörü; devri ayarlar.')
    expect(p.dolu).toEqual(['danfoss-fc102'])
    expect(p.haric.map((x: { kod: string }) => x.kod)).toEqual(['vortice-vorticent-cms-atex'])
    expect(HARIC_874['vortice-vorticent-cms-atex']).toMatch(/VRT-253100106XN/)
  })
  it('canlıda olmayan ya da UnoPIM metni olmayan seri belirsiz/yok sayılır, yazılmaz', () => {
    const p = seriMetniPlani([aile('danfoss-fc51')], new Map([['danfoss-fc51', ['Z']]]), new Map())
    expect(p.hedef).toEqual([])
    expect(p.yok.map((x: { kod: string }) => x.kod)).toEqual(['danfoss-fc51'])
    expect(p.belirsiz.map((x: { kod: string }) => x.kod)).toContain('avens-nimax')
  })
  it('seri listesi: 12 seri, 875 paketinin serileriyle çakışmaz (ayrık)', () => {
    expect(SERILER_874).toHaveLength(12)
    const m = JSON.parse(readFileSync(join(__dirname, '..', '..', 'db', 'product-data', 'ops875-manifest.json'), 'utf8'))
    const s875 = new Set(m.satirlar.map((x: { seri: string }) => x.seri))
    expect(SERILER_874.filter((k) => s875.has(k))).toEqual([])
  })
})

describe('paket özeti ve betik başlığı', () => {
  it('özet KTL-251 ile aynı biçim (aynı girdide aynı sha256); betik başlığı onay no 874 ve geçerli sha256 taşır', () => {
    const hedef = [{ kod: 'b', seri_kaydi: { z: 1, a: 2 } }, { kod: 'a', seri_kaydi: { x: 1 } }]
    expect(paketOzeti(hedef, 'd')).toBe(ilkPaketOzeti(hedef, 'd'))
    const b = readFileSync(join(__dirname, '..', 'katalog-seri-metni-unopim.mjs'), 'utf8')
    expect(b).toMatch(/OPS-ONAY-NO: 874\b/)
    expect(/OPS-ONAY-MANIFEST-SHA256: ([0-9a-f]{64})/.exec(b)?.[1]).not.toMatch(/^0+$/)
    expect(b).toMatch(/UNOPIM-DOKUM-SHA256: 5dec90c72abcd5ca37f01f8e9171bc2a8b6cc1ea2b878eb77f7bd67c28e1fcb5/)
  })
})
