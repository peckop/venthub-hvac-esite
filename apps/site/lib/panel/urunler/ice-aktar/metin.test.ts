// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { metinFonksiyonu, TUM_ANAHTARLAR } from './metin'

describe('metin anahtarları (kural 7: görünen metin sözlükten gelir)', () => {
  it('anahtar tablosundaki HER anahtar gerçek sözlükte iki dilde dolu (üretilmiş + site-ek)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const s: Readonly<Record<string, string>> = sozluk(dil)
      const eksik = TUM_ANAHTARLAR.filter((a) => (s[a] ?? '').trim() === '')
      expect(eksik, `${dil} sözlükte eksik`).toEqual([])
    }
  })

  it('yer tutucu kümesi iki dilde aynıdır', () => {
    const tr: Readonly<Record<string, string>> = sozluk('tr')
    const en: Readonly<Record<string, string>> = sozluk('en')
    const yer = (s: string | undefined) => [...(s ?? '').matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    for (const a of TUM_ANAHTARLAR) expect(yer(en[a]), a).toEqual(yer(tr[a]))
  })

  it('metinFonksiyonu yer tutucuyu doldurur, eksik değişkeni olduğu gibi bırakır, bilinmeyen anahtarı ham döndürür', () => {
    const m = metinFonksiyonu({ a: '{s}. satır ({k})', b: 'x {n}' })
    expect(m('a', { s: 5, k: 'A' })).toBe('5. satır (A)')
    expect(m('b')).toBe('x {n}')
    expect(m('yok.anahtar')).toBe('yok.anahtar')
  })
})
