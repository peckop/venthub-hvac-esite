import { describe, expect, it } from 'vitest'
import { argumanlar, canliTeknik, degisenAnahtarlar, mmOku, modelKarari, unopimDeger, veriIhlalleri } from '../olcu-duzelt-kurallar.mjs'
import { veriOku } from '../olcu-duzelt.mjs'

describe('OPS-797 ölçü düzeltme (kurallar)', () => {
  it('veri dosyası: 33 model, 39 alan, yalnız size_a/b/c_mm, her satırda kaynak, ihlal yok', () => {
    const v = veriOku()
    const alanlar = Object.values(v.modeller as Record<string, Record<string, unknown>>).flatMap((a) => Object.keys(a))
    expect(Object.keys(v.modeller)).toHaveLength(33)
    expect(alanlar).toHaveLength(39)
    expect(veriIhlalleri(v)).toEqual([])
  })

  it('veri ihlalleri: yabancı alan, eşit değer, kaynaksız satır', () => {
    const kotu = { modeller: { 'VRT-1': { size_x_mm: { simdi: 1, yeni: 2, kaynak: 'k' }, size_a_mm: { simdi: 5, yeni: 5, kaynak: 'k' }, size_b_mm: { simdi: 1, yeni: 2 } } } }
    const h = veriIhlalleri(kotu).join('|')
    expect(h).toMatch(/izinli alan değil/)
    expect(h).toMatch(/simdi = yeni/)
    expect(h).toMatch(/kaynak yok/)
  })

  it('UnoPIM değeri yedekteki biçimde; mm okuma nesne, metin ve sayıyı tanır', () => {
    expect(unopimDeger(550)).toEqual({ unit: 'MILLIMETER', amount: '550.0000', family: 'Length', base_data: '0.550000', base_unit: 'METER', symbol: 'mm' })
    expect(unopimDeger(234.5).base_data).toBe('0.234500')
    expect(mmOku({ amount: '575.0000' })).toBe(575)
    expect(mmOku('310')).toBe(310)
    expect(mmOku(262)).toBe(262)
    expect(mmOku(null)).toBeNull()
    expect(mmOku('x')).toBeNull()
  })

  it('karar: şimdiki → yazılacak, yeni → zaten yeni, başka değer → bayat (yazılmaz)', () => {
    const al = { size_c_mm: { simdi: 575, yeni: 550, kaynak: 'k' }, size_b_mm: { simdi: 317, yeni: 378, kaynak: 'k' } }
    expect(modelKarari(al, { size_c_mm: 575, size_b_mm: 378 }).map((k: { durum: string }) => k.durum)).toEqual(['yazilacak', 'zaten-yeni'])
    expect(modelKarari(al, { size_c_mm: 600, size_b_mm: null }).map((k: { durum: string }) => k.durum)).toEqual(['bayat', 'bayat'])
  })

  it('canlı teknik: yalnız yazılacak alan değişir, öteki anahtarlar ve değerler korunur', () => {
    const teknik = { size_a_mm: 755, size_c_mm: 575, debi_m3h: 1200, ad: 'x' }
    const kararlar = [{ alan: 'size_c_mm', durum: 'yazilacak', okunan: 575, simdi: 575, yeni: 550 }, { alan: 'size_a_mm', durum: 'zaten-yeni', okunan: 755, simdi: 700, yeni: 755 }]
    const yeni = canliTeknik(teknik, kararlar)
    expect(yeni).toEqual({ size_a_mm: 755, size_c_mm: 550, debi_m3h: 1200, ad: 'x' })
    expect(teknik.size_c_mm).toBe(575)
    expect(degisenAnahtarlar(teknik, yeni)).toEqual(['size_c_mm'])
  })

  it('argümanlar: hedef ve yedek zorunlu, canlıda kiracı zorunlu, bilinmeyeni reddeder', () => {
    expect(argumanlar(['--hedef', 'unopim', '--yedek', 'y.json'])).toEqual({ uygula: false, hedef: 'unopim', yedek: 'y.json' })
    expect(() => argumanlar(['--hedef', 'canli', '--yedek', 'y.json'])).toThrow(/kiraci/)
    expect(() => argumanlar(['--yedek', 'y.json'])).toThrow(/hedef/)
    expect(() => argumanlar(['--hedef', 'unopim', '--yedek', 'y.json', '--yaz'])).toThrow(/bilinmeyen/)
  })
})
