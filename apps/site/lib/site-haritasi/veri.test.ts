// @vitest-environment node
import { sahteVeritabani } from '@/lib/services/katalog/test-destek'
import { describe, expect, it } from 'vitest'
import { siteHaritasiSerileri } from './veri'

/** Site haritasının seri okuması (URN-242): yayındaki seriler ve gömülü yayındaki model kimlikleri. */
const aile = (id: string, sira: number, durum = 'yayinda') => ({
  id,
  kategori_id: 'k',
  ad_tr: id,
  ad_en: id,
  kisa_ad_tr: null,
  kisa_ad_en: null,
  slug_tr: id,
  slug_en: id,
  sira,
  kod: id,
  durum,
})

describe('siteHaritasiSerileri', () => {
  it('yalnız yayındaki seri ve modeli, kategori sayfasındaki sırayla (sira, kod)', async () => {
    const db = sahteVeritabani({
      tablolar: {
        katalog_aile: [aile('b', 2), aile('a', 1), aile('taslak', 0, 'taslak')],
        katalog_model: [
          { id: 'm1', aile_id: 'a', durum: 'yayinda' },
          { id: 'm2', aile_id: 'a', durum: 'taslak' },
        ],
      },
    })
    const sonuc = await siteHaritasiSerileri(db.istemci)
    expect(sonuc.map((s) => [s.id, s.katalog_model.length])).toEqual([
      ['a', 1],
      ['b', 0],
    ])
  })

  it('okuma hatası yutulmaz', async () => {
    const db = sahteVeritabani({ tablolar: {}, hatalar: { katalog_aile: { message: 'koptu', code: '42501' } } })
    await expect(siteHaritasiSerileri(db.istemci)).rejects.toThrow()
  })
})
