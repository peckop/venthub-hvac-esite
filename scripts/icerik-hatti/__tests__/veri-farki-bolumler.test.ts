/** KTL-321 · ktl280'den taşınan eğri bölümü ve jsonb bağlantısı (saf hesap + prototip düzeni; ağ yok). */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { egriFarki, haricListeleri, protoEgriSku } from '../veri-farki-bolumler.mjs'

describe('egriFarki', () => {
  const modeller = [
    { id: 'm1', sku: 'A-1', durum: 'yayinda' },
    { id: 'm2', sku: 'A-2', durum: 'yayinda' },
    { id: 'm3', sku: 'A-3', durum: 'taslak' },
    { id: 'm4', sku: 'A-4', durum: 'yayinda' },
  ]
  it('yalnız yayındaki, prototipte eğrisi olan modeli sayar; canlıda kademe eğrisi olmayanı eksik listeler', () => {
    const r = egriFarki({ protoEgri: new Set(['A-1', 'A-2', 'A-3']), modeller, kademeliModelId: new Set(['m1']) })
    expect(r).toEqual({ protoda_var: 2, canlida_var: 1, eksik: ['A-2'] })
  })
  it('prototipte eğrisi olmayan model (A-4) eksik sayılmaz', () => {
    expect(egriFarki({ protoEgri: new Set(), modeller, kademeliModelId: new Set() }).eksik).toEqual([])
  })
})

describe('protoEgriSku', () => {
  it('_dizin.json + seri dosyasındaki egri[anahtar] doluysa sku kümesine girer; boş eğri girmez; katalog-2026-10-04.json okunmaz', () => {
    const d = mkdtempSync(join(tmpdir(), 'ktl321-egri-'))
    mkdirSync(join(d, 'veri', 'icerik'), { recursive: true })
    writeFileSync(join(d, 'veri', 'icerik', '_dizin.json'), JSON.stringify({ sku: { 'X-1': ['seri-a', '1'], 'X-2': ['seri-a', '2'], 'X-3': ['seri-a', '3'] } }))
    writeFileSync(join(d, 'veri', 'icerik', 'seri-a.json'), JSON.stringify({ egri: { 1: [[0, 100], [50, 80]], 2: [], 3: { k1: [[0, 1]] } } }))
    expect([...protoEgriSku(d)].sort()).toEqual(['X-1', 'X-3'])
  })
})

describe('hariç listeleri', () => {
  it('depodaki üç hariç dosyası okunur ve beklenen biçimdedir', () => {
    const h = haricListeleri()
    expect(typeof h.haricUst).toBe('object')
    expect(typeof h.haricSeri).toBe('object')
    expect(typeof h.haricGiris).toBe('object')
  })
})
