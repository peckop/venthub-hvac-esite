import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { KART_ANAHTARLARI, KART_YENI_ANAHTARLAR, KART_YENI_METIN } from './kart-metin'

type Harita = Record<string, string | undefined>

describe('Ürün kartı: istenen her anahtar iki dilde dolu', () => {
  for (const dil of ['tr', 'en'] as const) {
    it(`${dil.toUpperCase()}: sözlükte bulunması gereken ${KART_ANAHTARLARI.length} anahtarın hepsi var ve boş değil`, () => {
      const s = sozluk(dil) as Harita
      const eksik = KART_ANAHTARLARI.filter((k) => typeof s[k] !== 'string' || (s[k] as string).trim() === '')
      expect(eksik).toEqual([])
    })

    it(`${dil.toUpperCase()}: yeni anahtarlar sözlükte HENÜZ yok (girince buradan silinir) ve değerleri dolu, sözlükteki başka bir değerin yinelemesi değil`, () => {
      const s = sozluk(dil) as Harita
      const var_ = KART_YENI_ANAHTARLAR.filter((k) => s[k] !== undefined)
      expect(var_, 'sözlüğe girmiş anahtar kart-metin.ts tablosundan silinmeli').toEqual([])
      const degerler = new Set(Object.values(s).map((v) => (v ?? '').trim().toLocaleLowerCase(dil)))
      for (const k of KART_YENI_ANAHTARLAR) {
        const d = KART_YENI_METIN[dil][k] ?? ''
        expect(d.trim(), k).not.toBe('')
        expect(degerler.has(d.trim().toLocaleLowerCase(dil)), `${k} sözlükteki bir değerin yinelemesi`).toBe(false)
      }
    })
  }

  it('TR ve EN yeni anahtar kümeleri eşit', () => {
    expect(Object.keys(KART_YENI_METIN.en).sort()).toEqual(Object.keys(KART_YENI_METIN.tr).sort())
  })

  it('yeni anahtarlar pk. önekli ve kümeler çakışmaz', () => {
    for (const k of KART_YENI_ANAHTARLAR) expect(k.startsWith('pk.'), k).toBe(true)
    expect(KART_ANAHTARLARI.filter((k) => (KART_YENI_ANAHTARLAR as readonly string[]).includes(k))).toEqual([])
  })
})
