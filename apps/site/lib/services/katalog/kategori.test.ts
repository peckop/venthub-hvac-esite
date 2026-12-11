// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { KatalogOkumaHatasi } from './hata'
import { kategoriAgaci, kategoriGetir } from './kategori'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

/** Tablo satırı: vitrin kolonlarına ek olarak iç kolonlar (kaynak, tenant_id, durum) da vardır; servis bunları sızdırmamalı. */
function satir(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'id',
    tenant_id: 'kiraci-1',
    ust_id: null,
    kademe: 1,
    kod: 'kod',
    baslik: false,
    slug_tr: null,
    slug_en: null,
    ad_tr: 'Ad',
    ad_en: 'Name',
    kisa_ad_tr: null,
    kisa_ad_en: null,
    ikon: null,
    gorsel_yol: null,
    aciklama_tr: null,
    aciklama_en: null,
    kart_kolonlari: [],
    sira: 0,
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

const HAVALANDIRMA = satir({ id: 'k-hava', kod: 'havalandirma', slug_tr: 'havalandirma', slug_en: 'ventilation', ad_tr: 'Havalandırma', ad_en: 'Ventilation', sira: 2 })
const ISITMA = satir({ id: 'k-isitma', kod: 'isitma', slug_tr: 'isitma', slug_en: 'heating', ad_tr: 'Isıtma', ad_en: 'Heating', sira: 1 })
const FAN = satir({ id: 'k-fan', ust_id: 'k-hava', kademe: 2, kod: 'fanlar', slug_tr: 'fanlar', slug_en: 'fans', ad_tr: 'Fanlar', ad_en: 'Fans', sira: 1 })
const KANAL_FAN = satir({ id: 'k-kanal', ust_id: 'k-fan', kademe: 3, kod: 'kanal-fanlari', slug_tr: 'kanal-fanlari', slug_en: 'duct-fans', ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans', sira: 1 })
const AKSESUAR = satir({ id: 'k-aks', ust_id: 'k-hava', kademe: 2, kod: 'aksesuarlar', slug_tr: 'aksesuarlar', slug_en: 'accessories', ad_tr: 'Aksesuarlar', ad_en: 'Accessories', sira: 0 })

describe('kategoriAgaci', () => {
  it('yayındaki kategorileri ebeveyn-çocuk ağacına kurar; kardeşler sıra ve kod ile dizilir', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_kategori: [KANAL_FAN, FAN, HAVALANDIRMA, AKSESUAR, ISITMA] } })
    const agac = await kategoriAgaci(istemci)
    expect(agac.map((d) => d.kod)).toEqual(['isitma', 'havalandirma'])
    const hava = agac[1]
    expect(hava?.cocuklar.map((d) => d.kod)).toEqual(['aksesuarlar', 'fanlar'])
    const fan = hava?.cocuklar[1]
    expect(fan?.cocuklar.map((d) => d.kod)).toEqual(['kanal-fanlari'])
    expect(fan?.cocuklar[0]?.cocuklar).toEqual([])
  })

  it('taslak ve arşiv kategori ağaca girmez (RLS taklit edilmese de servis kendisi süzer)', async () => {
    const taslak = satir({ id: 'k-taslak', kod: 'taslak', slug_tr: 'taslak', slug_en: 'draft', durum: 'taslak' })
    const arsiv = satir({ id: 'k-arsiv', kod: 'arsiv', slug_tr: 'arsiv', slug_en: 'archive', durum: 'arsiv' })
    const { istemci } = sahteVeritabani({ tablolar: { katalog_kategori: [HAVALANDIRMA, taslak, arsiv] } })
    const agac = await kategoriAgaci(istemci)
    expect(agac.map((d) => d.kod)).toEqual(['havalandirma'])
  })

  it('yayında çocuk, taslak ebeveynle birlikte ağaçtan düşer (öksüz dal köke bağlanmaz)', async () => {
    const taslakEbeveyn = satir({ ...HAVALANDIRMA, durum: 'taslak' })
    const { istemci } = sahteVeritabani({ tablolar: { katalog_kategori: [taslakEbeveyn, FAN, KANAL_FAN, ISITMA] } })
    const agac = await kategoriAgaci(istemci)
    expect(agac.map((d) => d.kod)).toEqual(['isitma'])
  })

  it('iç kolonlar sızmaz: tenant_id, durum, kaynak ve zaman damgası dönmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_kategori: [HAVALANDIRMA] } })
    const [kok] = await kategoriAgaci(istemci)
    expect(kok).toBeDefined()
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) {
      expect(kok, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
    expect(kok).toMatchObject({ id: 'k-hava', slug_tr: 'havalandirma', slug_en: 'ventilation', ad_tr: 'Havalandırma', cocuklar: [] })
  })

  it('boş katalog boş ağaçtır', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {} })
    expect(await kategoriAgaci(istemci)).toEqual([])
  })

  it('veritabanı hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_kategori: { message: 'bağlantı koptu', code: '08006' } } })
    await expect(kategoriAgaci(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_kategori', kod: '08006' })
    await expect(kategoriAgaci(istemci)).rejects.toBeInstanceOf(KatalogOkumaHatasi)
  })
})

describe('kategoriGetir', () => {
  const tablolar = {
    katalog_kategori: [
      FAN,
      HAVALANDIRMA,
      satir({ id: 'k-taslak', kod: 'taslak', slug_tr: 'gizli', slug_en: 'hidden', durum: 'taslak' }),
      satir({ id: 'k-baslik', kod: 'baslik', baslik: true, slug_tr: 'baslik-slug', slug_en: 'heading-slug' }),
    ],
  }

  it('Türkçe adres parçasını slug_tr ile bulur', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const bulunan = await kategoriGetir(istemci, 'fanlar', 'tr')
    expect(bulunan).toMatchObject({ id: 'k-fan', kod: 'fanlar', ust_id: 'k-hava', kademe: 2 })
  })

  it('İngilizce adres parçasını slug_en ile bulur; Türkçe parça İngilizce aramada bulunmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await kategoriGetir(istemci, 'fans', 'en')).toMatchObject({ id: 'k-fan' })
    expect(await kategoriGetir(istemci, 'fanlar', 'en')).toBeNull()
    expect(await kategoriGetir(istemci, 'fans', 'tr')).toBeNull()
  })

  it('taslak kategori ve sayfasız başlık düğümü bulunmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    expect(await kategoriGetir(istemci, 'gizli', 'tr')).toBeNull()
    expect(await kategoriGetir(istemci, 'baslik-slug', 'tr')).toBeNull()
  })

  it('boş slug sorgu atmadan null verir', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar })
    expect(await kategoriGetir(istemci, '', 'tr')).toBeNull()
    expect(cagrilar).toEqual([])
  })

  it('iç kolonlar sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const bulunan = await kategoriGetir(istemci, 'fanlar', 'tr')
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) {
      expect(bulunan, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('veritabanı hatası yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { katalog_kategori: { message: 'izin yok', code: '42501' } } })
    await expect(kategoriGetir(istemci, 'fanlar', 'tr')).rejects.toMatchObject({ tablo: 'katalog_kategori', kod: '42501' })
  })
})
