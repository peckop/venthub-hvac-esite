/**
 * ktl236 — Nimus/Nimax boş hücre paketi (ağırlık, debi, akım): manifest tutarlılığı, yalnız boş alana yazım kararı, onay başlığı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { BEKLENEN_SAYIM, canliHedef, manifestIhlalleri, unopimHedef } from '../ktl236-kurallar.mjs'

const dizin = join(__dirname, '..')
const ham = readFileSync(join(dizin, 'ktl236-manifest.json'), 'utf8')
const manifest = JSON.parse(ham)

describe('manifest', () => {
  it('temiz: 44 satır (ağırlık 22, debi 18, akım 4), her satırda kaynak ve iki baskı aynı değer', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(manifest.satirlar).toHaveLength(44)
    expect(BEKLENEN_SAYIM).toEqual({ weight_kg: 22, max_delivery_m3h: 18, absorbed_current_a: 4 })
    for (const s of manifest.satirlar) expect(s.kaynak).toMatch(/CV092024.*CV032025/)
  })
  it('iki baskının ayrıştığı hücreler pakette yok (NX504680 akım/debi, NX10046200 debi vb.)', () => {
    const anahtar = new Set(manifest.satirlar.map((s: { sku: string; alan: string }) => `${s.sku}/${s.alan}`))
    for (const k of ['AVE-NX504680/absorbed_current_a', 'AVE-NX504680/max_delivery_m3h', 'AVE-NX10046200/max_delivery_m3h', 'AVE-NX564690/max_delivery_m3h', 'AVE-NX6346112/max_delivery_m3h', 'AVE-NX9046160/max_delivery_m3h']) expect(anahtar.has(k)).toBe(false)
  })
  it('değer ihlalleri yakalanır: pakette olmayan alan, sıfır değer, kaynaksız satır', () => {
    const m = JSON.parse(ham)
    m.satirlar[0].alan = 'max_pressure_pa'
    expect(manifestIhlalleri(m).join()).toMatch(/alan pakette yok/)
    const m2 = JSON.parse(ham)
    m2.satirlar[1].deger = 0
    expect(manifestIhlalleri(m2).join()).toMatch(/pozitif/)
    const m3 = JSON.parse(ham)
    m3.satirlar[2].kaynak = ''
    expect(manifestIhlalleri(m3).join()).toMatch(/kaynak/)
  })
})

describe('yalnız boş alana yazım', () => {
  const satir = { alan: 'weight_kg', deger: 34.5 }
  it('boş alan yazılır, dolu aynı ya da farklı alan yazılmaz', () => {
    expect(canliHedef({}, satir).durum).toBe('yazilacak')
    expect(canliHedef({ weight_kg: 34.5 }, satir).durum).toBe('dolu-ayni')
    expect(canliHedef({ weight_kg: 40 }, satir).durum).toBe('dolu-farkli')
    expect(unopimHedef({ weight_kg: { amount: '', unit: 'KILOGRAM' } }, satir).durum).toBe('yazilacak')
  })
  it('UnoPIM ölçü nesnesi kilogram ve amper biçiminde kurulur', () => {
    const k = unopimHedef({}, satir)
    expect(k.yeni).toMatchObject({ unit: 'KILOGRAM', amount: '34.5000', family: 'Weight', symbol: 'kg' })
    const a = unopimHedef({}, { alan: 'absorbed_current_a', deger: 4.05 })
    expect(a.yeni).toMatchObject({ unit: 'AMPERE', family: 'Intensity', symbol: 'A' })
  })
})

describe('yazım onayı başlığı', () => {
  it('OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özeti, onay numarası 845', () => {
    const kaynak = readFileSync(join(dizin, 'ktl236-yaz.mjs'), 'utf8')
    const ozet = createHash('sha256').update(ham.replace(/\r\n/g, '\n')).digest('hex')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(ozet)
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('845')
  })
})
