import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { URUN_TUM_ANAHTARLAR } from './metin'

/**
 * Ekranın istediği HER anahtar gerçek TR ve EN sözlükte bulunmalı ve dolu olmalı (OPS TSR-259 maddesi B).
 * Sayfa testleri metni elle verdiği için eksik anahtarı görmez; bu test üretilmiş sözlüğe doğrudan bakar.
 */
describe('Ürünler listesi: istenen her anahtar gerçek sözlükte dolu', () => {
  for (const dil of ['tr', 'en'] as const) {
    it(`${dil.toUpperCase()}: ${URUN_TUM_ANAHTARLAR.length} anahtarın hepsi var ve boş değil`, () => {
      const s = sozluk(dil) as Record<string, string | undefined>
      const eksik = URUN_TUM_ANAHTARLAR.filter((k) => typeof s[k] !== 'string' || (s[k] as string).trim() === '')
      expect(eksik).toEqual([])
    })
  }
})
