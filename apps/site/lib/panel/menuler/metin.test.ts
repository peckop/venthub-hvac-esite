import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { EKSIK_ANAHTARLAR, MENU_ANAHTARLARI } from './metin'
import { MENU_SINIRI, menuAdAnahtarlari, menuYeriOku } from './okuma'

/**
 * Ekranın istediği HER anahtar (ekran metni ve menü öğesi adları) gerçek TR ve EN sözlükte bulunmalı ve dolu olmalı. Sayfa testi metni sunucuda
 * sözlükten okur ama eksik anahtarı yedek metne düşürebilir; bu test üretilmiş sözlüğe doğrudan bakar. İstisna `EKSIK_ANAHTARLAR`: sözlüğe girerse test kırmızı olur.
 */
describe('Menüler: istenen her anahtar gerçek sözlükte dolu', () => {
  const istenen = [...MENU_ANAHTARLARI, ...menuAdAnahtarlari()].filter((k) => !EKSIK_ANAHTARLAR.includes(k))
  for (const dil of ['tr', 'en'] as const) {
    it(`${dil.toUpperCase()}: ${istenen.length} anahtarın hepsi var ve boş değil`, () => {
      const s: Readonly<Record<string, string | undefined>> = sozluk(dil)
      expect(istenen.filter((k) => (s[k] ?? '').trim() === '')).toEqual([])
    })

    it(`${dil.toUpperCase()}: eksik anahtar listesi (${EKSIK_ANAHTARLAR.length} satır) gerçekten eksik; sözlüğe girdiyse listeden silinmeli`, () => {
      const s: Readonly<Record<string, string | undefined>> = sozluk(dil)
      expect(EKSIK_ANAHTARLAR.filter((k) => (s[k] ?? '').trim() !== '')).toEqual([])
    })
  }
})

describe('Menüler: yer ve sınır', () => {
  it('yer: yalnız "alt" altbilgidir; yok, boş, geçersiz ve büyük harf üst menüye düşer', () => {
    expect(menuYeriOku('alt')).toBe('alt')
    expect(menuYeriOku(['alt', 'ust'])).toBe('alt')
    for (const ham of [undefined, '', 'ust', 'ALT', 'sağ', []] as const) expect(menuYeriOku(ham)).toBe('ust')
  })

  it('şartname sınırları (MM-2): üst menü 8, altbilgi 6, alt öğe 10', () => {
    expect(MENU_SINIRI).toEqual({ ust: 8, alt: 6, altOge: 10 })
  })
})
