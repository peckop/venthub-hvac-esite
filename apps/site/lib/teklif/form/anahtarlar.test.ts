import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { TEKLIF_FORMU_ANAHTARLARI } from './anahtarlar'
import { KANAL_ANAHTARLARI, ROL_ANAHTARLARI, SEKTORLER } from './veri'
import { EKSIK_ALAN_ANAHTARLARI } from './form-durumu'

const sozlukler = { tr: sozluk('tr'), en: sozluk('en') } as const

describe('teklif formu sözlük anahtarları', () => {
  it('anahtar listesi tekrarsızdır', () => {
    expect(new Set(TEKLIF_FORMU_ANAHTARLARI).size).toBe(TEKLIF_FORMU_ANAHTARLARI.length)
  })
  it.each(['tr', 'en'] as const)('%s sözlüğünde her anahtar var ve boş değil', (dil) => {
    const eksik = TEKLIF_FORMU_ANAHTARLARI.filter((k) => !Object.prototype.hasOwnProperty.call(sozlukler[dil], k) || sozlukler[dil][k as keyof (typeof sozlukler)[typeof dil]] === '')
    expect(eksik).toEqual([])
  })
  it('veri modülündeki ve eksik alan listesindeki her anahtar listeye dahildir', () => {
    const liste: readonly string[] = TEKLIF_FORMU_ANAHTARLARI
    const kullanilan = [
      ...SEKTORLER.map((s) => s.sozlukAnahtari),
      ...Object.values(ROL_ANAHTARLARI),
      ...Object.values(KANAL_ANAHTARLARI),
      ...Object.values(EKSIK_ALAN_ANAHTARLARI),
    ]
    expect(kullanilan.filter((k) => !liste.includes(k))).toEqual([])
  })
})
