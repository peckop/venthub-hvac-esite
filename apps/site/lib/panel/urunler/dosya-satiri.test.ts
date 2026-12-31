// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { dosyaSatiri } from './dosya-satiri'
import type { UrunSatiri } from './tipler'

/** URN-435: seçili dışa aktarma satırının Model/Tür değerleri ekrandaki (urunler-liste) kuralla aynıdır; çift marka ön eki yoktur. */

const taban: UrunSatiri = {
  id: 'm1', sku: 'S1', modelKodu: null, adTr: 'Fan 100', adEn: 'Fan 100 EN', aileId: 'a1', aileAdTr: 'Seri', markaAd: 'Vortice', durum: 'yayinda', teklifModu: true,
  kdvOrani: null, gorselSayisi: 0, stokAdedi: null, fiyat: null,
}

describe('dosyaSatiri', () => {
  it('aileId her zaman boşalır (sütun satırı ikinci kez çevirmez); kod yoksa ad ham kalır', () => {
    const s = dosyaSatiri(taban, 'tr', undefined, undefined)
    expect(s.aileId).toBeNull()
    expect(s.adTr).toBe('Fan 100')
    expect(s.adEn).toBe('Fan 100')
  })

  it('aile kodu varsa marka ön eki sunucuda uygulanır ve tek kez yazılır (ön eki olan ad ikinci kez öneklenmez)', () => {
    const s = dosyaSatiri(taban, 'tr', undefined, { a1: 'vortice-genel' })
    expect(s.adTr).toBe('Vortice Fan 100')
    const iki = dosyaSatiri({ ...taban, adTr: 'Vortice Fan 100' }, 'tr', undefined, { a1: 'vortice-genel' })
    expect(iki.adTr).toBe('Vortice Fan 100')
  })

  it('EN: ad_en yoksa TR ada düşer', () => {
    expect(dosyaSatiri({ ...taban, adEn: null }, 'en', undefined, undefined).adTr).toBe('Fan 100')
    expect(dosyaSatiri(taban, 'en', undefined, undefined).adTr).toBe('Fan 100 EN')
  })

  it('Tür: RPC alanı varsa o, yoksa seri sözlüğü; sözlükte olmayan seri null; sözlük hiç yoksa alan hiç yazılmaz', () => {
    expect(dosyaSatiri({ ...taban, turAdTr: 'RPC türü' }, 'tr', { a1: { tr: 'Sözlük', en: null } }, undefined).turAdTr).toBe('RPC türü')
    expect(dosyaSatiri(taban, 'tr', { a1: { tr: 'Sözlük', en: 'Dict' } }, undefined).turAdTr).toBe('Sözlük')
    expect(dosyaSatiri(taban, 'en', { a1: { tr: 'Sözlük', en: 'Dict' } }, undefined).turAdTr).toBe('Dict')
    expect(dosyaSatiri(taban, 'tr', { baska: { tr: 'X', en: null } }, undefined).turAdTr).toBeNull()
    expect(dosyaSatiri(taban, 'tr', undefined, undefined).turAdTr).toBeUndefined()
  })
})
