// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { KatalogOkumaHatasi } from './hata'
import { sahteVeritabani, type SatirVerisi } from './test-destek'
import { VITRIN_AYARI_KOLONLARI } from './tipler'
import { vitrinAyari } from './vitrin-ayari'

/**
 * Tablo satırı: vitrin kolonlarına ek olarak iç kolonlar vardır. `sirket`, `yasal_deger` ve `satis_kipi` M2 §11'de anon için kolon
 * düzeyinde KAPALIDIR (sahte motor bu kolonlar seçilirse 42501 verir); servis hiçbirini seçmez ve sızdırmaz.
 */
function satir(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'va-1',
    tenant_id: 'kiraci-1',
    garanti_yil: 2,
    stok_gosterimi: 'gizle',
    sosyal: [],
    sirket: { unvan: 'ic-unvan' },
    yasal_deger: { vergi_no: 'ic-deger' },
    satis_kipi: 'ic-yer-tutucu',
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

describe('vitrinAyari', () => {
  it('yayındaki ayar satırını verir: kimlik, garanti süresi ve stok gösterim kipi', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { vitrin_ayari: [satir({})] } })
    expect(await vitrinAyari(istemci)).toEqual({ id: 'va-1', garanti_yil: 2, stok_gosterimi: 'gizle', sosyal: [] })
  })

  it('garanti süresi tanımsızsa null kalır (garanti iddiası uydurulmaz); stok kipi değerleri aynen geçer', async () => {
    for (const kip of ['sor', 'goster', 'gizle']) {
      const { istemci } = sahteVeritabani({ tablolar: { vitrin_ayari: [satir({ garanti_yil: null, stok_gosterimi: kip })] } })
      expect(await vitrinAyari(istemci)).toMatchObject({ garanti_yil: null, stok_gosterimi: kip })
    }
  })

  it('iç kolonlar sızmaz: şirket, yasal değer, satış kipi, kaynak, kiracı, durum ve zaman damgası dönmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { vitrin_ayari: [satir({})] } })
    const ayar = await vitrinAyari(istemci)
    expect(ayar).not.toBeNull()
    for (const yasak of ['sirket', 'yasal_deger', 'satis_kipi', 'kaynak', 'tenant_id', 'durum', 'created_at', 'updated_at']) {
      expect(ayar, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('tek sorgu atar: izin listesi kolonları, yayında süzgeci ve tekil sonuç (sıra yok)', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { vitrin_ayari: [satir({})] } })
    await vitrinAyari(istemci)
    expect(cagrilar).toEqual([
      {
        tablo: 'vitrin_ayari',
        secim: VITRIN_AYARI_KOLONLARI.join(','),
        suzgecler: [{ tur: 'eq', kolon: 'durum', deger: 'yayinda' }],
        siralar: [],
        tekil: true,
      },
    ])
  })

  it('taslak ve arşiv ayar satırı yayında sayılmaz: null (ayar yok, varsayılanı çizen taraf bilir)', async () => {
    for (const durum of ['taslak', 'arsiv']) {
      const { istemci } = sahteVeritabani({ tablolar: { vitrin_ayari: [satir({ durum })] } })
      expect(await vitrinAyari(istemci), durum).toBeNull()
    }
  })

  it('ayar satırı hiç yoksa null verir (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {} })
    expect(await vitrinAyari(istemci)).toBeNull()
  })

  it('birden çok yayında satır (kiracı başına tek satır kuralı ihlali) yutulmaz: KatalogOkumaHatasi', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { vitrin_ayari: [satir({ id: 'va-1' }), satir({ id: 'va-2' })] } })
    await expect(vitrinAyari(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'vitrin_ayari', kod: 'PGRST116' })
  })

  it('veritabanı hatası yutulmaz ve boş sonuca çevrilmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { vitrin_ayari: { message: 'bağlantı koptu', code: '08006' } } })
    await expect(vitrinAyari(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'vitrin_ayari', kod: '08006' })
    await expect(vitrinAyari(istemci)).rejects.toBeInstanceOf(KatalogOkumaHatasi)
  })

  it('yetki hatası (42501) da yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { vitrin_ayari: { message: 'permission denied for column sirket', code: '42501' } } })
    await expect(vitrinAyari(istemci)).rejects.toMatchObject({ tablo: 'vitrin_ayari', kod: '42501' })
  })
})
