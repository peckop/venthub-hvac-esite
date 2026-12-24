// KTL-282 dersi: onaylı düzeltmeyle yazılmış canlı değeri geri çeviren hedef engellenir. Sabotaj testi: KTL-282'nin eski 16 hücresi (hepsi bilerek yazılmıştı).
import { describe, expect, it } from 'vitest'
import { EK_KAYITLAR, hedefEngeli, klasordenOku, onayliDuzeltmeIhlalleri, onayliKayitlar } from '../onayli-duzeltme-kapisi.mjs'

type Hedef = { sku: string; alan: string; eski: string | number; deger: string | number }
const ip = (skular: string[], eski: string): Hedef[] => skular.map((sku) => ({ sku, alan: 'ip_rating', eski, deger: 'IP44' }))
// KTL-282'nin 24 Aralık 2026'da önerdiği 16 hücre: KTL-230/OPS-827 (12 ip_rating), KTL-71 ve KTL-259/878 (3 voltage_v), OPS-864 (weight_kg)
const SABOTAJ: Hedef[] = [
  ...ip(['VRT-17160', 'VRT-17161', 'VRT-17162', 'VRT-17170', 'VRT-17171', 'VRT-17172', 'VRT-17174', 'VRT-17175', 'VRT-17176'], 'IP45'),
  ...ip(['VRT-17164', 'VRT-17165', 'VRT-17166'], 'IPX5'),
  ...['VRT-65156', 'VRT-65157', 'VRT-65158'].map((sku) => ({ sku, alan: 'voltage_v', eski: 380, deger: 400 })),
  { sku: 'VRT-65158', alan: 'weight_kg', eski: 18, deger: 18.5 },
]

describe('onaylı düzeltme kapısı', () => {
  const gercek = klasordenOku()
  it('önceki düzeltme kaynakları okunuyor (manifestler, ip dosyası, KTL-71)', () => {
    expect(gercek.length).toBeGreaterThan(1000)
    for (const e of EK_KAYITLAR) expect(gercek).toContainEqual(e)
    expect(gercek.some((k: { kaynak: string }) => k.kaynak.startsWith('ops864-manifest'))).toBe(true)
    expect(gercek.some((k: { kaynak: string }) => k.kaynak.includes('katalog-model-ip-lineo'))).toBe(true)
  })
  it('SABOTAJ: KTL-282 eski 16 hücresi gerçek kayıtlarla 16/16 engellenir', () => {
    expect(onayliDuzeltmeIhlalleri(gercek, SABOTAJ)).toHaveLength(16)
  })
  it('hedef, önceki düzeltmenin yazdığı değerse engel yok (zaten doğru yönde)', () => {
    const k = onayliKayitlar([], { IP45: ['VRT-17160'] })
    expect(hedefEngeli(k, { sku: 'VRT-17160', alan: 'ip_rating', eski: 'IP44', deger: 'IP45' }).engelli).toBe(false)
  })
  it('canlı değer önceki düzeltmenin değeri değilse (sonradan değişmiş) engel yok', () => {
    const k = onayliKayitlar([], { IP45: ['VRT-17160'] })
    expect(hedefEngeli(k, { sku: 'VRT-17160', alan: 'ip_rating', eski: 'IP44', deger: 'IP20' }).engelli).toBe(false)
  })
  it('sayı değerde biçim farkı engeli kaçırmaz (380 ↔ "380.0000")', () => {
    expect(hedefEngeli(EK_KAYITLAR, { sku: 'VRT-65156', alan: 'voltage_v', eski: '380.0000', deger: 400 }).engelli).toBe(true)
  })
  it('manifest satırı yeni değeri kaydeder (yeni null ise kayıt yok: boşaltma düzeltmesi hedef sayılmaz)', () => {
    const k = onayliKayitlar([{ ad: 'x-manifest.json', json: { satirlar: [{ sku: 'VRT-1', alan: 'a', eski: 1, yeni: 2 }, { sku: 'VRT-2', alan: 'a', eski: 1, yeni: null }] } }])
    expect(k.filter((x: { sku: string }) => x.sku.startsWith('VRT-1') || x.sku === 'VRT-2')).toEqual([{ sku: 'VRT-1', alan: 'a', deger: 2, kaynak: 'x-manifest.json' }])
  })
})
