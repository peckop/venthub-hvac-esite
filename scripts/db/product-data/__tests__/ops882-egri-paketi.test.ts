// KTL-264 / onay 882: eğri paketi kuralları ve manifest tutarlılığı (ağ yok).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ops882-egri-yaz.mjs'
import { arayaDeger, egriBicimiHatalari, manifestIhlalleri, modelHukmu, satirlariKur, turetilmisMi } from '../ops882-egri-kurallar.mjs'

const egri = (qn: number, p0: number) => Array.from({ length: 9 }, (_, i) => [Math.round((qn * (i + 1)) / 9), Math.round(p0 * (1 - i / 9))])
const e = (pq: number[][], tr = 'tam devir', en = 'full speed') => ({ tr, en, pq })

describe('ops882 hüküm kuralları', () => {
  it('max debi ve basınç ≤%5 ise yazılır', () => {
    const h = modelHukmu([e(egri(1000, 200))], { max_delivery_m3h: 1020, max_static_pressure_pa: 195 }, null)
    expect(h.karar).toBe('yaz')
  })
  it('debi %5 dışındaysa yazılmaz', () => {
    expect(modelHukmu([e(egri(1000, 200))], { max_delivery_m3h: 1200, max_static_pressure_pa: 200 }, null).karar).toBe('yazma')
  })
  it('yalnız max debi varsa yazılır, basınç kıyaslanamadı notu düşer', () => {
    const h = modelHukmu([e(egri(1000, 200))], { max_delivery_m3h: 1000 }, null)
    expect(h.karar).toBe('yaz')
    expect(h.notlar.join()).toMatch(/basınç kıyaslanamadı/)
  })
  it('nominal nokta eğri üzerinde değilse yazılmaz; aralık dışıysa da', () => {
    const pq = egri(1000, 200)
    const p = arayaDeger(pq, 500)
    expect(modelHukmu([e(pq)], { nominal_delivery_m3h: 500, nominal_static_pressure_pa: Math.round(p) }, null).karar).toBe('yaz')
    expect(modelHukmu([e(pq)], { nominal_delivery_m3h: 500, nominal_static_pressure_pa: Math.round(p * 1.2) }, null).karar).toBe('yazma')
    expect(modelHukmu([e(pq)], { nominal_delivery_m3h: 5000, nominal_static_pressure_pa: 50 }, null).karar).toBe('yazma')
  })
  it('fan yasasıyla türetilmiş, etiketsiz ve tablosuz eğri yazılmaz', () => {
    expect(turetilmisMi({ tr: 'en yüksek izinli devir 1200 d/dk (katalogdaki eğriden fan yasasıyla)', en: '' })).toBe(true)
    const t = { max_delivery_m3h: 1000 }
    expect(modelHukmu([e(egri(1000, 200), 'en yüksek izinli devir (fan yasasıyla)', 'x')], t, null).karar).toBe('yazma')
    expect(modelHukmu([e(egri(1000, 200), '', '')], t, null).karar).toBe('yazma')
    expect(modelHukmu([e(egri(1000, 200))], {}, null).karar).toBe('yazma')
  })
  it('UnoPIM eğrisiyle çelişen yazılmaz; uyuşan ve tablosuz model yazılır', () => {
    const pq = egri(1000, 200)
    expect(modelHukmu([e(pq)], { max_delivery_m3h: 1000 }, JSON.stringify(egri(1500, 200))).karar).toBe('yazma')
    expect(modelHukmu([e(pq)], {}, JSON.stringify(pq)).karar).toBe('yaz')
  })
  it('kesik uç istisnası: devir aynı ve nominalde ≤%2 ise debi farkı affedilir; diğer şartlarda genel %5 aynen kalır', () => {
    const pq = egri(1070, 200)
    const etiket = (d: number) => e(pq, `${d} d/dk (AS 50 Hz)`, `${d} rpm (AS 50 Hz)`)
    const nom = Math.round(arayaDeger(pq, 500))
    const t = { max_delivery_m3h: 1000, max_static_pressure_pa: 200, nominal_delivery_m3h: 500, nominal_static_pressure_pa: nom, rpm_max: 2870 }
    const h = modelHukmu([etiket(2870)], t, null)
    expect(h.karar).toBe('yaz')
    expect(h.notlar.join()).toMatch(/kesik uç istisnası/)
    expect(modelHukmu([etiket(1450)], t, null).karar).toBe('yazma') // devir tablodakiyle aynı değil
    expect(modelHukmu([etiket(2870)], { ...t, nominal_static_pressure_pa: Math.round(nom * 1.03) }, null).karar).toBe('yazma') // nominalde %3
    expect(modelHukmu([etiket(2870)], { ...t, max_static_pressure_pa: 300 }, null).karar).toBe('yazma') // en yüksek basınç denetimi sürer
    expect(modelHukmu([etiket(2870)], { ...t, max_delivery_m3h: 1000, rpm_max: undefined }, null).karar).toBe('yazma')
    expect(modelHukmu([e(egri(1070, 200))], { max_delivery_m3h: 1000, max_static_pressure_pa: 200 }, null).karar).toBe('yazma') // istisna olmadan %7
  })
  it('eğri biçimi: kısa ve azalmayan q reddedilir', () => {
    expect(egriBicimiHatalari([[1, 1]]).length).toBe(1)
    expect(egriBicimiHatalari([[1, 5], [1, 4], [2, 3], [3, 2], [4, 2], [5, 1], [6, 1], [7, 0]]).join()).toMatch(/q artmıyor/)
  })
})

describe('ops882 manifest', () => {
  const manifest = JSON.parse(readFileSync(join(__dirname, '..', 'ops882-egri-manifest.json'), 'utf8'))
  it('manifest ihlalsiz ve beklenen satır sayısı kademe toplamına eşit', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(manifest.beklenen_satir).toBeGreaterThan(0)
  })
  it('başlıktaki onay özeti diskteki manifestle aynı', () => {
    const baslik = readFileSync(join(__dirname, '..', 'ops882-egri-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:\s*882\b/.test(baslik)).toBe(true)
  })
  it('satır kurma: eğrili model, var olan kademe ve bayat tablo değeri çelişki sayılır', () => {
    const sku = Object.keys(manifest.modeller)[0]
    const mod = manifest.modeller[sku]
    const m = { id: 'm1', sku, durum: 'yayinda', teknik: mod.tablo }
    const ok = satirlariKur(manifest, [m], [])
    expect(ok.celiski.length).toBeGreaterThan(0) // diğer modeller canlıda yok
    const tek = { ...manifest, modeller: { [sku]: mod } }
    const temiz = satirlariKur(tek, [m], [])
    expect(temiz.celiski).toEqual([])
    expect(temiz.satirlar.every((s: { durum: string }) => s.durum === 'yayinda')).toBe(true)
    expect(satirlariKur(tek, [m], [{ model_id: 'm1', kademe_no: 1, egri_pq: [[1, 2]] }]).celiski.join()).toMatch(/eğrisi var/)
    expect(satirlariKur(tek, [m], [{ model_id: 'm1', kademe_no: 1, egri_pq: null }]).celiski.join()).toMatch(/zaten var/)
    const bayat = { ...m, teknik: { ...mod.tablo, max_delivery_m3h: 99999, nominal_delivery_m3h: 99999 } }
    expect(satirlariKur(tek, [bayat], []).celiski.join()).toMatch(/bayat hüküm|canlı tablo değeri/)
  })
})

describe('ops882 yazım kapısı', () => {
  it('kuru koşu onay istemez; yazım ve geri alma özetsiz reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']), {} as NodeJS.ProcessEnv)).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--rollback', '--beklenen-ozet', 'yanlis']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => argumanlar(['--apply', '--rollback'])).toThrow()
  })
})
