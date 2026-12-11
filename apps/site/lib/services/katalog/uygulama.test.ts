// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { aileUygulamaAlanlari, uygulamaAlanlari } from './uygulama'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

function alan(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'id',
    tenant_id: 'kiraci-1',
    kume_id: null,
    kod: 'kod',
    sira: 0,
    ad_tr: 'Ad',
    ad_en: 'Name',
    adres_tr: null,
    adres_en: null,
    onay: 'onayli',
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

function baglanti(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'b',
    tenant_id: 'kiraci-1',
    aile_id: 'a-lineo',
    alan_id: 'u-mutfak',
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

const MUTFAK = alan({ id: 'u-mutfak', kod: 'mutfak', sira: 2, ad_tr: 'Mutfak', ad_en: 'Kitchen', adres_tr: '/tr/uygulama-alanlari/mutfak', adres_en: '/en/applications/kitchen' })
const OTOPARK = alan({ id: 'u-otopark', kod: 'otopark', sira: 1, ad_tr: 'Otopark', ad_en: 'Car park' })
const BINA_B = alan({ id: 'u-b', kod: 'b-alani', sira: 3 })
const BINA_A = alan({ id: 'u-a', kod: 'a-alani', sira: 3 })
const TASLAK = alan({ id: 'u-taslak', kod: 'gizli', durum: 'taslak' })

describe('uygulamaAlanlari', () => {
  it('yayındaki uygulama alanlarını sıra, sonra kod ile dizer; taslak girmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { uygulama_alani: [MUTFAK, BINA_B, TASLAK, OTOPARK, BINA_A] } })
    const liste = await uygulamaAlanlari(istemci)
    expect(liste.map((a) => a.kod)).toEqual(['otopark', 'mutfak', 'a-alani', 'b-alani'])
  })

  it('adresler ve adlar gelir; iç alanlar (onay, kaynak, kiracı, durum) sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { uygulama_alani: [MUTFAK] } })
    const [ilk] = await uygulamaAlanlari(istemci)
    expect(ilk).toMatchObject({ id: 'u-mutfak', ad_tr: 'Mutfak', ad_en: 'Kitchen', adres_tr: '/tr/uygulama-alanlari/mutfak' })
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'onay', 'created_at', 'updated_at']) {
      expect(ilk, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('boş katalog boş liste; hata yutulmaz', async () => {
    expect(await uygulamaAlanlari(sahteVeritabani({ tablolar: {} }).istemci)).toEqual([])
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { uygulama_alani: { message: 'koptu', code: '08006' } } })
    await expect(uygulamaAlanlari(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'uygulama_alani', kod: '08006' })
  })
})

describe('aileUygulamaAlanlari', () => {
  const tablolar = {
    katalog_aile_uygulama: [
      baglanti({ id: 'b-1', alan_id: 'u-mutfak' }),
      baglanti({ id: 'b-2', alan_id: 'u-otopark' }),
      baglanti({ id: 'b-3', alan_id: 'u-taslak' }),
      baglanti({ id: 'b-4', alan_id: 'u-a', durum: 'taslak' }),
      baglanti({ id: 'b-5', aile_id: 'a-baska', alan_id: 'u-b' }),
    ],
    uygulama_alani: [MUTFAK, OTOPARK, TASLAK, BINA_A, BINA_B],
  }

  it('serinin yayındaki bağlantılarının yayındaki alanlarını sıra ile verir', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const liste = await aileUygulamaAlanlari(istemci, 'a-lineo')
    // u-taslak alanı taslak, b-4 bağlantısı taslak, b-5 başka serinin: üçü de dışarıda.
    expect(liste.map((a) => a.kod)).toEqual(['otopark', 'mutfak'])
  })

  it('iç alanlar sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const [ilk] = await aileUygulamaAlanlari(istemci, 'a-lineo')
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'onay']) expect(ilk, `${yasak} sızdı`).not.toHaveProperty(yasak)
  })

  it('bağlantısı olmayan seri için boş liste verir ve alan tablosuna hiç sorgu atmaz', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await aileUygulamaAlanlari(istemci, 'a-yok')).toEqual([])
    expect(cagrilar.map((c) => c.tablo)).toEqual(['katalog_aile_uygulama'])
  })

  it('bağlantı tablosu hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_aile_uygulama: { message: 'izin yok', code: '42501' } } })
    await expect(aileUygulamaAlanlari(istemci, 'a-lineo')).rejects.toMatchObject({ tablo: 'katalog_aile_uygulama', kod: '42501' })
  })

  it('alan tablosu hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { uygulama_alani: { message: 'koptu', code: '08006' } } })
    await expect(aileUygulamaAlanlari(istemci, 'a-lineo')).rejects.toMatchObject({ tablo: 'uygulama_alani', kod: '08006' })
  })
})
