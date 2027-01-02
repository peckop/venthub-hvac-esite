/**
 * ktl248 (OPS-860) — Lineo ES 9 modelin boş ölçü A, B, C hücreleri: manifest tutarlılığı, yalnız boş alana yazım kararı, UnoPIM ölçü biçimi, onay başlığı.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { BEKLENEN_SAYIM, canliHedef, manifestIhlalleri, unopimHedef } from '../ktl248-kurallar.mjs'

const dizin = join(__dirname, '..')
const ham = readFileSync(join(dizin, 'ktl248-manifest.json'), 'utf8')
const manifest = JSON.parse(ham)
type S = { sku: string; alan: string; deger: number; kaynak: string }
const satirlar: S[] = manifest.satirlar

describe('manifest', () => {
  it('temiz: 27 satır (A, B, C × 9 model); her satırda iki baskı ve satır alıntısı', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(satirlar).toHaveLength(27)
    expect(BEKLENEN_SAYIM).toEqual({ size_a_mm: 9, size_b_mm: 9, size_c_mm: 9 })
    for (const s of satirlar) expect(s.kaynak).toMatch(/193047.*191875/)
  })
  it('dokuz model, değerler güncel baskıdan (örnekler)', () => {
    expect(new Set(satirlar.map((s) => s.sku)).size).toBe(9)
    const v = (sku: string) => ['size_a_mm', 'size_b_mm', 'size_c_mm'].map((a) => satirlar.find((s) => s.sku === sku && s.alan === a)?.deger)
    expect(v('VRT-17158')).toEqual([156, 205, 231])
    expect(v('VRT-17169')).toEqual([373, 506, 420])
    expect(v('VRT-17173')).toEqual([232, 320.6, 570])
    expect(satirlar.some((s) => ['VRT-17180', 'VRT-17181', 'VRT-17182'].includes(s.sku))).toBe(false) // 857 paketinde
  })
  it('ihlaller yakalanır: pakette olmayan alan, sıfır değer, kaynaksız satır', () => {
    const m = JSON.parse(ham)
    m.satirlar[0].alan = 'weight_kg'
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
  const satir = { alan: 'size_b_mm', deger: 373 }
  it('boş alan yazılır, dolu aynı ya da farklı alan yazılmaz', () => {
    expect(canliHedef({}, satir).durum).toBe('yazilacak')
    expect(canliHedef({ size_b_mm: 373 }, satir).durum).toBe('dolu-ayni')
    expect(canliHedef({ size_b_mm: 300 }, satir).durum).toBe('dolu-farkli')
    expect(unopimHedef({ size_b_mm: { amount: '', unit: 'MILLIMETER' } }, satir).durum).toBe('yazilacak')
    expect(unopimHedef({ size_b_mm: { unit: 'MILLIMETER', amount: '300.0000' } }, satir).durum).toBe('dolu-farkli')
  })
  it('UnoPIM ölçü nesnesi milimetre ve uzunluk biçiminde kurulur (taban birim metre)', () => {
    const k = unopimHedef({}, { alan: 'size_a_mm', deger: 188.5 })
    expect(k.yeni).toMatchObject({ unit: 'MILLIMETER', amount: '188.5000', family: 'Length', base_data: '0.188500', base_unit: 'METER', symbol: 'mm' })
  })
})

describe('yazım onayı başlığı', () => {
  it('OPS-ONAY-MANIFEST-SHA256 diskteki manifestin özeti, onay numarası 860', () => {
    const kaynak = readFileSync(join(dizin, 'ktl248-yaz.mjs'), 'utf8')
    const ozet = createHash('sha256').update(ham.replace(/\r\n/g, '\n')).digest('hex')
    expect(/^[ \t]*\*[ \t]*OPS-ONAY-MANIFEST-SHA256:[ \t]*([0-9a-f]{64})[ \t]*$/m.exec(kaynak)?.[1]).toBe(ozet)
    expect(/OPS-ONAY-NO:[ \t]*(\d+)/.exec(kaynak)?.[1]).toBe('860')
  })
})
