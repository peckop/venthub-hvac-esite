import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { EKSIK_ANAHTARLAR, URUN_TUM_ANAHTARLAR } from './metin'

/**
 * Ekranın istediği HER anahtar gerçek TR ve EN sözlükte bulunmalı ve dolu olmalı (OPS TSR-259 maddesi B).
 * Sayfa testleri metni elle verdiği için eksik anahtarı görmez; bu test üretilmiş sözlüğe doğrudan bakar.
 * İstisna: `EKSIK_ANAHTARLAR` (URN-380) bugün sözlükte YOKTUR ve yedek metne düşer; sözlüğe girerse bu test kırmızı olur ve satır silinir.
 */
describe('Ürünler listesi: istenen her anahtar gerçek sözlükte dolu', () => {
  const istenen = URUN_TUM_ANAHTARLAR.filter((k) => !EKSIK_ANAHTARLAR.includes(k))
  for (const dil of ['tr', 'en'] as const) {
    it(`${dil.toUpperCase()}: ${istenen.length} anahtarın hepsi var ve boş değil`, () => {
      const s = sozluk(dil) as Record<string, string | undefined>
      const eksik = istenen.filter((k) => typeof s[k] !== 'string' || (s[k] as string).trim() === '')
      expect(eksik).toEqual([])
    })

    it(`${dil.toUpperCase()}: eksik anahtar listesi (${EKSIK_ANAHTARLAR.join(', ')}) gerçekten eksik; sözlüğe girdiyse listeden silinmeli`, () => {
      const s = sozluk(dil) as Record<string, string | undefined>
      expect(EKSIK_ANAHTARLAR.filter((k) => typeof s[k] === 'string' && (s[k] as string).trim() !== '')).toEqual([])
    })
  }
})
