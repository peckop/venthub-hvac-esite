// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { aileGetir } from './aile'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

function satir(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'id',
    tenant_id: 'kiraci-1',
    marka_id: 'm-vortice',
    kategori_id: 'k-kanal',
    ust_aile_id: null,
    kod: 'kod',
    seri_kodu: null,
    ad_tr: 'Ad',
    ad_en: 'Name',
    kisa_ad_tr: null,
    kisa_ad_en: null,
    slug_tr: 'slug-tr',
    slug_en: 'slug-en',
    aciklama_tr: null,
    aciklama_en: null,
    kapak_gorsel_yol: null,
    sira: 0,
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

const LINEO = satir({ id: 'a-lineo', kod: 'lineo-quiet', ad_tr: 'Lineo Quiet', ad_en: 'Lineo Quiet', slug_tr: 'lineo-quiet-kanal-fani', slug_en: 'lineo-quiet-duct-fan', seri_kodu: 'LQ' })
const TASLAK = satir({ id: 'a-taslak', kod: 'gizli', slug_tr: 'gizli-seri', slug_en: 'hidden-series', durum: 'taslak' })

describe('aileGetir', () => {
  const tablolar = { katalog_aile: [LINEO, TASLAK] }

  it('Türkçe slug ile seriyi bulur ve ilişki kimliklerini taşır', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await aileGetir(istemci, 'lineo-quiet-kanal-fani', 'tr')).toMatchObject({
      id: 'a-lineo',
      marka_id: 'm-vortice',
      kategori_id: 'k-kanal',
      ust_aile_id: null,
      seri_kodu: 'LQ',
    })
  })

  it('İngilizce slug yalnız İngilizce aramada bulunur', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await aileGetir(istemci, 'lineo-quiet-duct-fan', 'en')).toMatchObject({ id: 'a-lineo' })
    expect(await aileGetir(istemci, 'lineo-quiet-duct-fan', 'tr')).toBeNull()
    expect(await aileGetir(istemci, 'lineo-quiet-kanal-fani', 'en')).toBeNull()
  })

  it('taslak seri bulunmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await aileGetir(istemci, 'gizli-seri', 'tr')).toBeNull()
  })

  it('boş slug sorgu atmadan null verir', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await aileGetir(istemci, '', 'en')).toBeNull()
    expect(cagrilar).toEqual([])
  })

  it('iç kolonlar sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const aile = await aileGetir(istemci, 'lineo-quiet-kanal-fani', 'tr')
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) {
      expect(aile, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('veritabanı hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_aile: { message: 'izin yok', code: '42501' } } })
    await expect(aileGetir(istemci, 'lineo-quiet-kanal-fani', 'tr')).rejects.toMatchObject({ tablo: 'katalog_aile', kod: '42501' })
  })
})
