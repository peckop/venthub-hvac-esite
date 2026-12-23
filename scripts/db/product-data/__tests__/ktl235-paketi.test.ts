/**
 * ktl235 — ses ölçüm mesafesi (ses_lp_mesafe_m) paketi: manifest tutarlılığı, satır kurulumu (yalnız mesafe değişir), çelişki, yazım onayı kapısı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { KOLONLAR, geriAlmaSatirlari, manifestIhlalleri, satirlariKur } from '../ktl235-kurallar.mjs'
import { argumanlar, manifestOzeti, yazimOnayi } from '../ktl235-yaz.mjs'

const dizin = join(__dirname, '..')
const manifest = JSON.parse(readFileSync(join(dizin, 'ktl235-manifest.json'), 'utf8'))
const kimlik = Object.fromEntries(Object.keys(manifest.modeller).map((s, i) => [s, `id-${i}`]))

describe('manifest', () => {
  it('temiz: 41 model, 127 satır, beş kaynak; her kaynakta sayfa, alıntı ve 3 m', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(Object.keys(manifest.modeller)).toHaveLength(41)
    expect(manifest.beklenen_satir).toBe(127)
    expect(Object.keys(manifest.kaynaklar).sort()).toEqual(['in-line-circular', 'lineo', 'lineo-es', 'lineo-quiet', 'lineo-quiet-es'])
    for (const k of Object.values(manifest.kaynaklar) as { ses_mesafe_m: number; alinti: string }[]) {
      expect(k.ses_mesafe_m).toBe(3)
      expect(k.alinti.length).toBeGreaterThan(5)
    }
  })
  it('kaynak sayfaları: Lineo Quiet ES s.12, Quiet s.18, Lineo s.28, Lineo ES s.34, In-Line s.43', () => {
    const s = Object.fromEntries(Object.entries(manifest.kaynaklar).map(([a, k]) => [a, (k as { sayfa: number }).sayfa]))
    expect(s).toEqual({ 'lineo-quiet-es': 12, 'lineo-quiet': 18, lineo: 28, 'lineo-es': 34, 'in-line-circular': 43 })
  })
  it('mesafesiz kaynak, alıntısız kaynak, tanımsız kaynaklı model ihlaldir', () => {
    const a = JSON.parse(JSON.stringify(manifest))
    delete a.kaynaklar.lineo.ses_mesafe_m
    expect(manifestIhlalleri(a).join()).toMatch(/ses_mesafe_m/)
    const b = JSON.parse(JSON.stringify(manifest))
    delete b.kaynaklar.lineo.alinti
    expect(manifestIhlalleri(b).join()).toMatch(/alıntı/)
    const c = JSON.parse(JSON.stringify(manifest))
    c.modeller['VRT-17143'] = 'yok'
    expect(manifestIhlalleri(c).join()).toMatch(/tanımsız/)
  })
})

describe('satır kurulumu', () => {
  const dolu = (sku: string, no: number, dba: number | null, mesafe: number | null) => ({
    model_id: kimlik[sku], kademe_no: no, ses_lp_dba: dba, ses_lp_mesafe_m: mesafe, guc_w: 10, devir_dk: 900, etiket_tr: 'x', etiket_en: 'y', kaynak: { s: 1 }, durum: 'yayinda',
  })
  it('yalnız ses dolu ve mesafe boş satır girer; diğer kolonlar aynen taşınır, mesafe 3', () => {
    const mevcut = [dolu('VRT-17143', 1, 29.4, null), dolu('VRT-17143', 2, 37.9, null), dolu('VRT-17144', 1, null, null), dolu('VRT-17145', 1, 30.1, 3)]
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, mevcut)
    expect(celiski).toEqual([])
    expect(satirlar).toHaveLength(2)
    expect(satirlar[0]).toMatchObject({ model_id: kimlik['VRT-17143'], kademe_no: 1, ses_lp_dba: 29.4, ses_lp_mesafe_m: 3, guc_w: 10, devir_dk: 900, etiket_tr: 'x' })
    for (const k of KOLONLAR) expect(k in satirlar[0]).toBe(true)
  })
  it('zaten dolu ama farklı mesafe çelişkidir (yazılmaz, rapor edilir)', () => {
    const { satirlar, celiski } = satirlariKur(manifest, kimlik, [dolu('VRT-17143', 1, 29.4, 2)])
    expect(satirlar).toHaveLength(0)
    expect(celiski.join()).toMatch(/canlıda 2 m, kaynakta 3 m/)
  })
  it('geri alma: mesafe yazım öncesi değere (boş) döner', () => {
    const once = [dolu('VRT-17143', 1, 29.4, null)]
    const { satirlar } = satirlariKur(manifest, kimlik, once)
    const geri = geriAlmaSatirlari(satirlar, once)
    expect(geri[0].ses_lp_mesafe_m).toBeNull()
    expect(geri[0].ses_lp_dba).toBe(29.4)
  })
})

describe('yazım onayı kapısı', () => {
  it('betik başlığındaki OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özetiyle aynı; onay numarası 843', () => {
    const kaynak = readFileSync(join(dizin, 'ktl235-yaz.mjs'), 'utf8')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(manifestOzeti())
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('843')
  })
  it('--apply özetsiz durur; argümanlar doğrulanır', () => {
    expect(() => (yazimOnayi as (...a: unknown[]) => void)({ apply: true, rollback: false }, manifestOzeti(), 'x')).toThrow()
    expect(() => argumanlar(['--rollback'])).toThrow(/--yedek/)
  })
})
