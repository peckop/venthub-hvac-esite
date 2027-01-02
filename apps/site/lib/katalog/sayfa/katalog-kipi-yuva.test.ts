import { describe, expect, it } from 'vitest'
import { katalogSeriHavuzu } from '@/app/[lang]/(vitrin)/[bolum]/_bilesen/katalog-kipi-yuva'
import type { SeriModeli } from './seri-sayfasi'

/** Üst ailesi olmayan tek seride katalog modu havuzu serinin kendi modelleridir (24 Aralık: `seri_kaydi.katalogModu`); eskiden `undefined` dönüp düğmeyi gizliyordu. */
const MODEL: SeriModeli = {
  sku: 'VRT-1',
  ad: 'Vorticent CMS 100',
  kod: 'CMS 100',
  degerler: [{ v: '1200', birim: 'm³/h' }],
  suz: {},
  gorseller: ['/g/1.jpg'],
  adlar: { tr: 'Vorticent CMS 100', en: 'Vorticent CMS 100' },
  adresler: { tr: '/tr/urunler/vorticent-cms-100', en: '/en/products/vorticent-cms-100' },
  debi: 1200,
  egri: [],
}

describe('katalogSeriHavuzu', () => {
  it('üst ailesi olmayan seride havuz serinin kendi modelleridir', async () => {
    const havuz = await katalogSeriHavuzu('tr', { ustAile: null, modeller: [MODEL], sutunlar: ['debi'] })
    expect(havuz?.map((m) => m.sku)).toEqual(['VRT-1'])
    expect(havuz?.[0]?.foto).toBe('/g/1.jpg')
  })

  it('üst ailesi olmayan seride model yoksa havuz yoktur (düğme çizilmez)', async () => {
    expect(await katalogSeriHavuzu('tr', { ustAile: null, modeller: [], sutunlar: [] })).toBeUndefined()
  })

  it('üst ailesi var ama bağlantısı yoksa havuz yoktur', async () => {
    expect(await katalogSeriHavuzu('tr', { ustAile: { ad: 'Aile' }, modeller: [MODEL], sutunlar: ['debi'] })).toBeUndefined()
  })
})
