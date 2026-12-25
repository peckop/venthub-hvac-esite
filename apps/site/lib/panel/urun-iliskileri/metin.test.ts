import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { EKSIK_ANAHTARLAR, ILISKI_ANAHTARLARI, TUR_AD_ANAHTARI, TUR_ETKI_ANAHTARI, YEDEK_METIN } from './metin'
import { ILISKI_TURLERI } from './tipler'

/**
 * Ekranın istediği HER sözlük anahtarı gerçek TR ve EN sözlükte bulunmalı ve dolu olmalı. Sayfa testleri metni elle verebildiği için eksik anahtarı görmez;
 * bu test üretilmiş sözlüğe doğrudan bakar. İstisna: `EKSIK_ANAHTARLAR` bugün sözlükte YOKTUR (`pi.*`) ve yedek metne düşer; sözlüğe girerse test kırmızı olur ve satır silinir.
 */
describe('Ürün ilişkileri metni', () => {
  for (const dil of ['tr', 'en'] as const) {
    const s = sozluk(dil) as Record<string, string | undefined>

    it(`${dil.toUpperCase()}: ${ILISKI_ANAHTARLARI.length} sözlük anahtarının hepsi var ve boş değil`, () => {
      expect(ILISKI_ANAHTARLARI.filter((k) => typeof s[k] !== 'string' || (s[k] as string).trim() === '')).toEqual([])
    })

    it(`${dil.toUpperCase()}: eksik anahtar listesi gerçekten eksik; sözlüğe girdiyse listeden ve yedekten silinmeli`, () => {
      expect(EKSIK_ANAHTARLAR.filter((k) => typeof s[k] === 'string' && (s[k] as string).trim() !== '')).toEqual([])
    })

    it(`${dil.toUpperCase()}: her eksik anahtarın dolu yedeği var; yedek anahtar kümesi eksik listesiyle birebir`, () => {
      const yedek = YEDEK_METIN[dil]
      expect(Object.keys(yedek).sort()).toEqual([...EKSIK_ANAHTARLAR].sort())
      expect(EKSIK_ANAHTARLAR.filter((k) => yedek[k].trim() === '')).toEqual([])
    })
  }

  it('yer tutucular iki dilde aynı: {n} {u}', () => {
    for (const k of EKSIK_ANAHTARLAR) {
      const yer = (m: string): string[] => [...m.matchAll(/\{[a-z]+\}/g)].map((x) => x[0]).sort()
      expect(yer(YEDEK_METIN.en[k]), k).toEqual(yer(YEDEK_METIN.tr[k]))
    }
  })

  it('UI-6: beş tür etkisi şartnamedeki metinle aynen (TR)', () => {
    expect(YEDEK_METIN.tr['pi.e-aksesuar']).toBe('Ürün kartında birlikte kullanılan ürünler arasında stok ve fiyatıyla görünür.')
    expect(YEDEK_METIN.tr['pi.e-zorunlu']).toBe('Teklifte bu ürün varken aksesuar yoksa uyarı çıkar; uyarıdan tek tıkla eklenir.')
    expect(YEDEK_METIN.tr['pi.e-alternatif']).toBe('Ürün kartında yerine önerilebilecek ürün olarak görünür.')
    expect(YEDEK_METIN.tr['pi.e-yedek']).toBe('Ürün kartında yedek parça olarak stok ve fiyatıyla görünür.')
    expect(YEDEK_METIN.tr['pi.e-uyumsuz']).toBe('Teklifte iki ürün birlikte varsa "birlikte kullanılamaz" uyarısı çıkar.')
  })

  it('her türün ad anahtarı sözlük listesinde, etki anahtarı eksik (yedek) listesinde', () => {
    for (const tur of ILISKI_TURLERI) {
      expect(ILISKI_ANAHTARLARI as readonly string[]).toContain(TUR_AD_ANAHTARI[tur])
      expect(EKSIK_ANAHTARLAR as readonly string[]).toContain(TUR_ETKI_ANAHTARI[tur])
    }
  })

  it('boş hâl ve sonuç yok metinleri şartnamedeki gibi (UI-4)', () => {
    expect(YEDEK_METIN.tr['pi.bos']).toBe('Henüz ürün ilişkisi yok. Ürün kartı › İlişkiler sekmesinden eklenir.')
    expect(YEDEK_METIN.tr['pi.sonuc-yok']).toBe('Bu arama ya da süzgeçle ilişki bulunamadı.')
  })
})
