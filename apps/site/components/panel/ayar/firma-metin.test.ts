import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { FIRMA_ANAHTARLARI, FIRMA_YENI_ANAHTARLAR, FIRMA_YENI_METIN } from './firma-metin'

type Harita = Record<string, string | undefined>

describe('Firma bilgileri: istenen her anahtar iki dilde dolu', () => {
  for (const dil of ['tr', 'en'] as const) {
    it(`${dil.toUpperCase()}: sözlükte bulunması gereken ${FIRMA_ANAHTARLARI.length} anahtarın hepsi var ve boş değil`, () => {
      const s = sozluk(dil) as Harita
      const eksik = FIRMA_ANAHTARLARI.filter((k) => typeof s[k] !== 'string' || (s[k] as string).trim() === '')
      expect(eksik).toEqual([])
    })

    it(`${dil.toUpperCase()}: yeni anahtarlar sözlükte HENÜZ yok (girince buradan silinir) ve değerleri dolu, sözlükteki başka bir değerin yinelemesi değil`, () => {
      const s = sozluk(dil) as Harita
      const varOlan = FIRMA_YENI_ANAHTARLAR.filter((k) => s[k] !== undefined)
      expect(varOlan, 'sözlüğe girmiş anahtar firma-metin.ts tablosundan silinmeli').toEqual([])
      const degerler = new Set(Object.values(s).map((v) => (v ?? '').trim().toLocaleLowerCase(dil)))
      for (const k of FIRMA_YENI_ANAHTARLAR) {
        const d = FIRMA_YENI_METIN[dil][k] ?? ''
        expect(d.trim(), k).not.toBe('')
        expect(degerler.has(d.trim().toLocaleLowerCase(dil)), `${k} sözlükteki bir değerin yinelemesi`).toBe(false)
      }
    })
  }

  it('TR ve EN yeni anahtar kümeleri eşit', () => {
    expect(Object.keys(FIRMA_YENI_METIN.en).sort()).toEqual(Object.keys(FIRMA_YENI_METIN.tr).sort())
  })

  it('yeni anahtarlar fb. önekli ve kümeler çakışmaz', () => {
    for (const k of FIRMA_YENI_ANAHTARLAR) expect(k.startsWith('fb.'), k).toBe(true)
    expect(FIRMA_ANAHTARLARI.filter((k) => FIRMA_YENI_ANAHTARLAR.includes(k))).toEqual([])
  })

  it('künye eksik uyarısı {a} yer tutucusunu iki dilde taşır', () => {
    for (const dil of ['tr', 'en'] as const) expect((sozluk(dil) as Harita)['ma.fy-kunye-eksik']).toContain('{a}')
  })
})
