// KTL-277 / onay 892: kalan eğri paketi kuralları ve manifest tutarlılığı (ağ yok).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl277-egri-yaz.mjs'
import { manifestIhlalleri, modelHukmu, satirlariKur } from '../ktl277-egri-kurallar.mjs'

const egri = (qn: number, p0: number) => Array.from({ length: 9 }, (_, i) => [Math.round((qn * (i + 1)) / 9), Math.round(p0 * (1 - i / 9))])
const e = (pq: number[][], tr = 'tam devir', en = 'full speed') => ({ tr, en, pq })

describe('ktl277 hüküm kuralları', () => {
  it('uyuşan model yazılır, çelişen model çelişki bilgisiyle ayrılır', () => {
    expect(modelHukmu([e(egri(1000, 200))], { max_delivery_m3h: 1020, max_static_pressure_pa: 195 }, null).karar).toBe('yaz')
    const h = modelHukmu([e(egri(1000, 200))], { max_delivery_m3h: 1800, max_static_pressure_pa: 200 }, null)
    expect(h.karar).not.toBe('yaz')
  })
  it('etiketsiz eğri yazılmaz', () => {
    expect(modelHukmu([e(egri(1000, 200), '', '')], { max_delivery_m3h: 1000 }, null).karar).not.toBe('yaz')
  })
})

describe('ktl277 manifest', () => {
  const manifest = JSON.parse(readFileSync(join(__dirname, '..', 'ktl277-egri-manifest.json'), 'utf8'))
  it('manifest ihlalsiz, kaynak dosyalı ve beklenen satır sayısı dolu', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(manifest.beklenen_satir).toBeGreaterThan(0)
    expect(manifest.kaynak_dosyalar.length).toBeGreaterThan(0)
  })
  it('başlıktaki onay özeti diskteki manifestle aynı', () => {
    const baslik = readFileSync(join(__dirname, '..', 'ktl277-egri-yaz.mjs'), 'utf8')
    expect(/OPS-ONAY-MANIFEST-SHA256:\s*([0-9a-f]{64})/.exec(baslik)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:\s*892\b/.test(baslik)).toBe(true)
    expect(baslik).toMatch(/kaynakDosyaKapisi\(manifest\)/)
  })
  it('satır kurma: var olan kademe çelişki sayılır', () => {
    const sku = Object.keys(manifest.modeller)[0]
    const mod = manifest.modeller[sku]
    const m = { id: 'm1', sku, durum: 'yayinda', teknik: mod.tablo }
    const tek = { ...manifest, modeller: { [sku]: mod } }
    expect(satirlariKur(tek, [m], []).celiski).toEqual([])
    expect(satirlariKur(tek, [m], [{ model_id: 'm1', kademe_no: 1, egri_pq: [[1, 2]] }]).celiski.join()).toMatch(/eğrisi var/)
  })
})

describe('ktl277 yazım kapısı', () => {
  it('kuru koşu onay istemez; yazım ve geri alma özetsiz reddedilir', () => {
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x']), {} as NodeJS.ProcessEnv)).not.toThrow()
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--apply']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => yazimOnayi(argumanlar(['--cikti', 'x', '--rollback', '--beklenen-ozet', 'yanlis']), {} as NodeJS.ProcessEnv)).toThrow(/YAZIM ONAYI YOK/)
    expect(() => argumanlar(['--apply', '--rollback'])).toThrow()
  })
})
