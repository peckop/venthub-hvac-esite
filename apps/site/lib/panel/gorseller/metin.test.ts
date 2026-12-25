import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { EKSIK_ANAHTARLAR, GORSEL_ANAHTARLARI, metinDoldur, YEDEK_METIN } from './metin'

/**
 * Ekranın istediği HER sözlük anahtarı gerçek TR ve EN sözlükte bulunmalı ve dolu olmalı. Sayfa testleri metni elle verebildiği için eksik anahtarı görmez;
 * bu test üretilmiş sözlüğe doğrudan bakar. İstisna: `EKSIK_ANAHTARLAR` bugün sözlükte YOKTUR ve yedek metne düşer; sözlüğe girerse test kırmızı olur ve satır silinir.
 */
describe('Görseller metni', () => {
  for (const dil of ['tr', 'en'] as const) {
    const s = sozluk(dil) as Record<string, string | undefined>

    it(`${dil.toUpperCase()}: ${GORSEL_ANAHTARLARI.length} sözlük anahtarının hepsi var ve boş değil`, () => {
      expect(GORSEL_ANAHTARLARI.filter((k) => typeof s[k] !== 'string' || (s[k] as string).trim() === '')).toEqual([])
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

  it('yer tutucular iki dilde aynı: {n} {m} {ad}', () => {
    for (const k of ['gr.ozet', 'gr.kullanim-model'] as const) {
      const yer = (m: string): string[] => [...m.matchAll(/\{[a-z]+\}/g)].map((x) => x[0]).sort()
      expect(yer(YEDEK_METIN.en[k]), k).toEqual(yer(YEDEK_METIN.tr[k]))
    }
  })

  it('metinDoldur yer tutucuları doldurur', () => {
    expect(metinDoldur(YEDEK_METIN.tr['gr.ozet'], { n: 2103, m: 12 })).toBe('2103 görsel · alt metni eksik: 12')
    expect(metinDoldur(YEDEK_METIN.tr['gr.kullanim-model'], { ad: 'Fan 1' })).toBe('model: Fan 1')
  })
})
