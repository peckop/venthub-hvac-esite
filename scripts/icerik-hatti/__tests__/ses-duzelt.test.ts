import { describe, expect, it } from 'vitest'
import { argumanlar, canliTeknik, degisenAnahtarlar, dbOku, modelKarari, unopimDeger, veriIhlalleri } from '../ses-duzelt-kurallar.mjs'
import { veriOku } from '../ses-duzelt.mjs'

describe('OPS-796 ses düzeltme (kurallar)', () => {
  it('veri dosyası: 19 model, yalnız noise_level_db_a, her satırda kaynak, ihlal yok', () => {
    const v = veriOku()
    const alanlar = Object.values(v.modeller as Record<string, Record<string, unknown>>).flatMap((a) => Object.keys(a))
    expect(Object.keys(v.modeller)).toHaveLength(19)
    expect(alanlar).toHaveLength(19)
    expect(veriIhlalleri(v)).toEqual([])
  })

  it('veri ihlalleri: yabancı alan, eşit değer, kaynaksız satır', () => {
    const kotu = { modeller: { 'VRT-1': { noise_x: { simdi: 1, yeni: 2, kaynak: 'k' }, noise_level_db_a: { simdi: 5, yeni: 5, kaynak: 'k' }, noise_level_db_b: { simdi: 1, yeni: 2 } } } }
    const h = veriIhlalleri(kotu).join('|')
    expect(h).toMatch(/izinli alan değil/)
    expect(h).toMatch(/simdi = yeni/)
    expect(h).toMatch(/kaynak yok/)
  })

  it('UnoPIM değeri yedekteki biçimde; dB okuma nesne, metin ve sayıyı tanır', () => {
    expect(unopimDeger(28.4)).toEqual({ unit: 'DECIBEL', amount: '28.4000', family: 'Decibel', base_data: '28.400000', base_unit: 'DECIBEL', symbol: 'dB' })
    expect(dbOku({ amount: '26.1000' })).toBe(26.1)
    expect(dbOku('30.2')).toBe(30.2)
    expect(dbOku(35.5)).toBe(35.5)
    expect(dbOku(null)).toBeNull()
    expect(dbOku('x')).toBeNull()
  })

  it('karar: şimdiki → yazılacak, yeni → zaten yeni, başka değer → bayat (yazılmaz)', () => {
    const al = { noise_level_db_a: { simdi: 26.1, yeni: 28.4, kaynak: 'k' } }
    expect(modelKarari(al, { noise_level_db_a: 26.1 }).map((k: { durum: string }) => k.durum)).toEqual(['yazilacak'])
    expect(modelKarari(al, { noise_level_db_a: 42.9 }).map((k: { durum: string }) => k.durum)).toEqual(['bayat'])
    expect(modelKarari(al, { noise_level_db_a: 28.4 })[0].durum).toBe('zaten-yeni')
  })

  it('canlı teknik: yalnız yazılacak alan değişir, öteki anahtarlar ve değerler korunur', () => {
    const teknik = { noise_level_db_a: 26.1, debi_m3h: 1200, ad: 'x' }
    const kararlar = [{ alan: 'noise_level_db_a', durum: 'yazilacak', okunan: 26.1, simdi: 26.1, yeni: 28.4 }]
    const yeni = canliTeknik(teknik, kararlar)
    expect(yeni).toEqual({ noise_level_db_a: 28.4, debi_m3h: 1200, ad: 'x' })
    expect(teknik.noise_level_db_a).toBe(26.1)
    expect(degisenAnahtarlar(teknik, yeni)).toEqual(['noise_level_db_a'])
    expect(canliTeknik(teknik, [{ ...kararlar[0], durum: 'bayat' }])).toEqual(teknik)
  })

  it('argümanlar: hedef ve yedek zorunlu, canlıda kiracı zorunlu, bilinmeyeni reddeder', () => {
    expect(argumanlar(['--hedef', 'unopim', '--yedek', 'y.json'])).toEqual({ uygula: false, hedef: 'unopim', yedek: 'y.json' })
    expect(() => argumanlar(['--hedef', 'canli', '--yedek', 'y.json'])).toThrow(/kiraci/)
    expect(() => argumanlar(['--yedek', 'y.json'])).toThrow(/hedef/)
    expect(() => argumanlar(['--hedef', 'unopim', '--yedek', 'y.json', '--yaz'])).toThrow(/bilinmeyen/)
  })
})
