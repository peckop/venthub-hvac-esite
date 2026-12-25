import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { ILISKI_ANAHTARLARI, TUR_AD_ANAHTARI, TUR_ETKI_ANAHTARI } from './metin'
import { ILISKI_TURLERI } from './tipler'

/**
 * Ekranın istediği HER sözlük anahtarı gerçek TR ve EN sözlükte bulunmalı ve dolu olmalı. Sayfa testleri metni elle verebildiği için eksik anahtarı görmez;
 * bu test üretilmiş sözlüğe doğrudan bakar (yedek metin yoktur: anahtar adları sözlükle birebir).
 */
describe('Ürün ilişkileri metni', () => {
  for (const dil of ['tr', 'en'] as const) {
    const s = sozluk(dil) as Record<string, string | undefined>

    it(`${dil.toUpperCase()}: ${ILISKI_ANAHTARLARI.length} sözlük anahtarının hepsi var ve boş değil`, () => {
      expect(ILISKI_ANAHTARLARI.filter((k) => typeof s[k] !== 'string' || (s[k] as string).trim() === '')).toEqual([])
    })
  }

  it('yer tutucular iki dilde aynı: {n} {u}', () => {
    const tr = sozluk('tr') as Record<string, string>
    const en = sozluk('en') as Record<string, string>
    const yer = (m: string | undefined): string[] => [...(m ?? '').matchAll(/\{[a-z]+\}/g)].map((x) => x[0]).sort()
    for (const k of ILISKI_ANAHTARLARI) expect(yer(en[k]), k).toEqual(yer(tr[k]))
  })

  it('UI-6: beş tür etkisi şartnamedeki metinle aynen (TR)', () => {
    const tr = sozluk('tr') as Record<string, string>
    expect(tr['pi.e-aksesuar']).toBe('Ürün kartında birlikte kullanılan ürünler arasında stok ve fiyatıyla görünür.')
    expect(tr['pi.e-zorunlu']).toBe('Teklifte bu ürün varken aksesuar yoksa uyarı çıkar; uyarıdan tek tıkla eklenir.')
    expect(tr['pi.e-alternatif']).toBe('Ürün kartında yerine önerilebilecek ürün olarak görünür.')
    expect(tr['pi.e-yedek']).toBe('Ürün kartında yedek parça olarak stok ve fiyatıyla görünür.')
    expect(tr['pi.e-uyumsuz']).toBe('Teklifte iki ürün birlikte varsa "birlikte kullanılamaz" uyarısı çıkar.')
  })

  it('her türün ad ve etki anahtarı ekranın anahtar listesinde', () => {
    for (const tur of ILISKI_TURLERI) {
      expect(ILISKI_ANAHTARLARI as readonly string[]).toContain(TUR_AD_ANAHTARI[tur])
      expect(ILISKI_ANAHTARLARI as readonly string[]).toContain(TUR_ETKI_ANAHTARI[tur])
    }
  })

  it('boş hâl ve sonuç yok metinleri şartnamedeki gibi (UI-4)', () => {
    const tr = sozluk('tr') as Record<string, string>
    expect(tr['pi.bos']).toBe('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')
    expect(tr['pi.bos-ara']).toBe('Bu arama ya da süzgeçle ilişki bulunamadı.')
  })
})
