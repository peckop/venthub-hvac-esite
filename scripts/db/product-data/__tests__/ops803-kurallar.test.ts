/**
 * ops803-kurallar.mjs — saf kurallar (KTL-191 / OPS-803). Ağa çıkmaz.
 * Kilitlenenler: manifest 24+35+6 ve paket dışı alan yasağı, YALNIZ BOŞ alana yazım (dolu-ayni / dolu-farkli yazılmaz),
 * UnoPIM ölçü nesnesi (donor şekli + hesaplanan amount/base_data), geri alma yalnız hâlâ yerindeki değeri çevirir.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bosMu, canliHedef, geriAlKarari, manifestIhlalleri, rpcDenetle, sayiOku, unopimHedef, unopimOlcu } from '../ops803-kurallar.mjs'

type Satir = { sku: string; alan: string; deger: number | string; grup: string; kaynak: string }
const manifest: { satirlar: Satir[] } = JSON.parse(readFileSync(join(__dirname, '..', 'ops803-manifest.json'), 'utf8'))
const klon = (): { satirlar: Satir[] } => JSON.parse(JSON.stringify(manifest))

describe('manifest', () => {
  it('depodaki manifest temiz: 24 debi + 35 basınç + 6 gerilim, her satırda kaynak', () => {
    expect(manifestIhlalleri(manifest)).toEqual([])
    expect(manifest.satirlar).toHaveLength(65)
  })
  it('paket dışı alan (min_delivery_m3h, ses) reddedilir', () => {
    const m = klon()
    m.satirlar.push({ sku: 'VRT-15165', alan: 'min_delivery_m3h', deger: 1500, grup: 'x', kaynak: 'industrial_Ventilation.pdf s.148' })
    expect(manifestIhlalleri(m).some((x: string) => x.includes('paket dışı'))).toBe(true)
    const s = klon()
    s.satirlar.push({ sku: 'VRT-15165', alan: 'noise_level_db_a', deger: 68, grup: 'x', kaynak: 'industrial_Ventilation.pdf s.148' })
    expect(manifestIhlalleri(s).some((x: string) => x.includes('paket dışı'))).toBe(true)
  })
  it('tekrar, sayı olmayan değer ve kaynaksız satır yakalanır', () => {
    const m = klon()
    m.satirlar.push({ ...m.satirlar[0] })
    m.satirlar[1] = { ...m.satirlar[1], deger: '1400' }
    m.satirlar[2] = { ...m.satirlar[2], kaynak: '' }
    const h = manifestIhlalleri(m).join('|')
    expect(h).toContain('tekrar')
    expect(h).toContain('sonlu pozitif sayı değil')
    expect(h).toContain('kaynak')
  })
  it('sayım bozulursa (bir satır eksik) kırmızı', () => {
    const m = klon()
    m.satirlar.pop()
    expect(manifestIhlalleri(m).some((x: string) => x.includes('beklenen'))).toBe(true)
  })
})

describe('yalnız boş alana yaz (canlı)', () => {
  const satir = { sku: 'VRT-15161', alan: 'max_delivery_m3h', deger: 1100 }
  it('alan yoksa yazılır, öteki anahtarlar aynen kalır', () => {
    const t = { rpm_max: 1400, weight_kg: 33 }
    const h = canliHedef(t, satir)
    expect(h.durum).toBe('yazilacak')
    expect(h.yeniTeknik).toEqual({ rpm_max: 1400, weight_kg: 33, max_delivery_m3h: 1100 })
    expect(t).toEqual({ rpm_max: 1400, weight_kg: 33 })
  })
  it('null, boş metin ve teknik yok: yazılır', () => {
    expect(canliHedef({ max_delivery_m3h: null }, satir).durum).toBe('yazilacak')
    expect(canliHedef({ max_delivery_m3h: '' }, satir).durum).toBe('yazilacak')
    expect(canliHedef(null, satir).durum).toBe('yazilacak')
  })
  it('dolu ve aynı: yazılmaz; dolu ve farklı: yazılmaz ve farklı diye işaretlenir', () => {
    expect(canliHedef({ max_delivery_m3h: 1100 }, satir)).toMatchObject({ durum: 'dolu-ayni', yeniTeknik: null })
    expect(canliHedef({ max_delivery_m3h: '1100.0' }, satir).durum).toBe('dolu-ayni')
    expect(canliHedef({ max_delivery_m3h: 999 }, satir)).toMatchObject({ durum: 'dolu-farkli', onceki: 999, yeniTeknik: null })
  })
  it('sıfır DOLU sayılır (ezilmez)', () => {
    expect(canliHedef({ max_delivery_m3h: 0 }, satir).durum).toBe('dolu-farkli')
  })
  it('ARC-432: çözümlenemeyen ama DOLU değerler ezilmez ("abc", "230/400", true, [], nesne); apply ile onay kapısı aynı yüklemi kullanır', () => {
    for (const dolu of ['abc', '230/400', '5mm', true, false, [], [5], { foo: 'bar' }, { amount: 'abc' }, { amount: null, extra: 1 }]) {
      expect(canliHedef({ max_delivery_m3h: dolu }, satir), JSON.stringify(dolu)).toMatchObject({ durum: 'dolu-farkli', yeniTeknik: null })
      expect(bosMu(dolu), JSON.stringify(dolu)).toBe(false)
    }
    for (const bos of [undefined, null, '', '  ', {}, { amount: null }, { amount: '' }, { amount: null, unit: 'mm' }]) {
      expect(bosMu(bos), JSON.stringify(bos)).toBe(true)
    }
    // UnoPIM tarafı da aynı yüklem
    expect(unopimHedef({ max_delivery_m3h: 'abc' }, satir).durum).toBe('dolu-farkli')
    expect(unopimHedef({ max_delivery_m3h: true }, satir).durum).toBe('dolu-farkli')
  })
})

describe('UnoPIM ölçü nesnesi', () => {
  const donor = { unit: 'CUBIC_METER_PER_HOUR', amount: '260.0000', family: 'VolumeFlow', base_data: '0.072222', base_unit: 'CUBIC_METER_PER_SECOND', symbol: 'm³/h' }
  it('debi: donor şekli kopyalanır, amount ve base_data hesaplanır', () => {
    expect(unopimOlcu('max_delivery_m3h', 12800, donor)).toEqual({ unit: 'CUBIC_METER_PER_HOUR', amount: '12800.0000', family: 'VolumeFlow', base_data: '3.555556', base_unit: 'CUBIC_METER_PER_SECOND', symbol: 'm³/h' })
  })
  it('basınç: Pa → bar taban değeri (UnoPIM yazımıyla aynı: 147,1 Pa = 0.001471)', () => {
    expect(unopimOlcu('max_pressure_pa', 147.1)).toMatchObject({ unit: 'PASCAL', amount: '147.1000', family: 'Pressure', base_data: '0.001471', base_unit: 'BAR', symbol: 'Pa' })
  })
  it('gerilim: 400 V', () => {
    expect(unopimOlcu('voltage_v', 400)).toMatchObject({ unit: 'VOLT', amount: '400.0000', base_data: '400.000000', base_unit: 'VOLT', symbol: 'V' })
  })
  it('bilinmeyen alan fırlatır', () => {
    expect(() => unopimOlcu('min_delivery_m3h', 5)).toThrow()
  })
  it('UnoPIM dolu alan yazılmaz (ölçü nesnesi miktarı karşılaştırılır)', () => {
    const satir = { sku: 'VRT-15161', alan: 'max_delivery_m3h', deger: 1100 }
    expect(unopimHedef({ max_delivery_m3h: donor }, satir).durum).toBe('dolu-farkli')
    expect(unopimHedef({ max_delivery_m3h: { ...donor, amount: '1100.0000' } }, satir).durum).toBe('dolu-ayni')
    expect(unopimHedef({}, satir, donor)).toMatchObject({ durum: 'yazilacak', yeni: { amount: '1100.0000', base_data: '0.305556' } })
    expect(unopimHedef({ max_delivery_m3h: { unit: 'CUBIC_METER_PER_HOUR', amount: '' } }, satir).durum).toBe('yazilacak')
  })
})

describe('geri alma ve RPC denetimi', () => {
  it('değer yerindeyse eski hâline (yoksa silinir), sonradan değişmişse dokunulmaz', () => {
    expect(geriAlKarari(1100, 1100, null)).toEqual({ eylem: 'sil' })
    expect(geriAlKarari('1100.0000', 1100, undefined)).toEqual({ eylem: 'sil' })
    expect(geriAlKarari(1200, 1100, null)).toMatchObject({ eylem: 'atla' })
    expect(geriAlKarari(1100, 1100, 900)).toEqual({ eylem: 'eski', deger: 900 })
  })
  it('RPC: yalnız teknik değişirse temiz; başka kolon, ekleme, hata kırmızı', () => {
    const temiz = { ok: true, ozet: { toplam: 1, guncelle: 1 }, satirlar: [{ sira: 1, fark: { teknik: { eski: {}, yeni: {} } } }] }
    expect(rpcDenetle(temiz, 1)).toEqual([])
    expect(rpcDenetle({ ...temiz, satirlar: [{ sira: 1, fark: { teknik: {}, durum: {} } }] }, 1).join('')).toContain('hedef dışı kolon')
    expect(rpcDenetle({ ...temiz, ozet: { toplam: 1, ekle: 1 } }, 1).join('')).toContain('ekleniyor')
    expect(rpcDenetle({ ok: false, ozet: { hata: 1 }, satirlar: [{ sira: 1, hatalar: ['x'] }] }, 1).join('')).toContain('x')
    expect(rpcDenetle(temiz, 2).join('')).toContain('beklenen 2')
  })
  it('sayiOku: metin, ölçü nesnesi ve boşlar', () => {
    expect(sayiOku('1100.0000')).toBe(1100)
    expect(sayiOku({ amount: '73.6000' })).toBe(73.6)
    expect(sayiOku('')).toBeNull()
    expect(sayiOku(undefined)).toBeNull()
  })
})
