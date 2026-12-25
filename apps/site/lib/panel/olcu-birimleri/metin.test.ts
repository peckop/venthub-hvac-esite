import { describe, expect, it } from 'vitest'

import { sozluk } from '@/i18n'

import { BIRIM_ANAHTARLARI } from './metin'

/**
 * Ekranın istediği HER sözlük anahtarı gerçek TR ve EN sözlükte bulunmalı ve dolu olmalı. Sayfa testleri metni elle verebildiği için eksik anahtarı görmez;
 * bu test üretilmiş sözlüğe doğrudan bakar (yedek metin yoktur: anahtar adları sözlükle birebir).
 */
describe('Ölçü birimleri metni', () => {
  for (const dil of ['tr', 'en'] as const) {
    const s = sozluk(dil) as Record<string, string | undefined>

    it(`${dil.toUpperCase()}: ${BIRIM_ANAHTARLARI.length} sözlük anahtarının hepsi var ve boş değil`, () => {
      expect(BIRIM_ANAHTARLARI.filter((k) => typeof s[k] !== 'string' || (s[k] as string).trim() === '')).toEqual([])
    })
  }

  it('yer tutucular iki dilde aynı: {n}', () => {
    const tr = sozluk('tr') as Record<string, string>
    const en = sozluk('en') as Record<string, string>
    const yer = (m: string | undefined): string[] => [...(m ?? '').matchAll(/\{[a-z]+\}/g)].map((x) => x[0]).sort()
    for (const k of BIRIM_ANAHTARLARI) expect(yer(en[k]), k).toEqual(yer(tr[k]))
    expect(tr['ol.kullanimda-n']).toContain('{n}')
  })

  it('prototipteki boş durum ve kullanım metinleri aynen', () => {
    const tr = sozluk('tr') as Record<string, string>
    const en = sozluk('en') as Record<string, string>
    expect(tr['ol.bos']).toBe('Liste boş.')
    expect(tr['ol.kullanimda-n']).toBe('{n} kayıtta kullanılıyor')
    expect(tr['ol.kullanilmiyor']).toBe('Kullanılmıyor')
    expect(en['ol.bos']).toBe('The list is empty.')
  })
})
