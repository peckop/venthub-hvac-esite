// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { KatalogOkumaHatasi } from './hata'
import { kategoriSss } from './sss'
import { sahteVeritabani, type SatirVerisi } from './test-destek'
import { SSS_KOLONLARI } from './tipler'

/** Tablo satırı: vitrin kolonlarına ek olarak iç kolonlar (kaynak, tenant_id, durum) da vardır; servis bunları sızdırmamalı. */
function satir(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'id',
    tenant_id: 'kiraci-1',
    kategori_id: 'k-fan',
    sira: 0,
    soru_tr: 'Soru',
    soru_en: 'Question',
    cevap_tr: 'Cevap',
    cevap_en: 'Answer',
    durum: 'yayinda',
    kaynak: 'ic-kaynak',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

const ILK = satir({ id: 's-1', sira: 1, soru_tr: 'Fan nasıl seçilir?', soru_en: 'How to choose a fan?', cevap_tr: 'Debiye göre.', cevap_en: 'By airflow.' })
const IKINCI = satir({ id: 's-2', sira: 2, soru_tr: 'Ses seviyesi?', soru_en: 'Noise level?', cevap_tr: 'Kademeye bağlı.', cevap_en: 'Depends on the speed.' })
const UCUNCU = satir({ id: 's-3', sira: 3 })
const BASKA_KATEGORI = satir({ id: 's-9', kategori_id: 'k-isitma', sira: 1, soru_tr: 'Isıtma sorusu' })

describe('kategoriSss', () => {
  it('kategorinin yayındaki soru-cevaplarını sıra ile verir; başka kategorinin sorusu gelmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_kategori_sss: [UCUNCU, BASKA_KATEGORI, ILK, IKINCI] } })
    const sss = await kategoriSss(istemci, 'k-fan')
    expect(sss.map((s) => s.id)).toEqual(['s-1', 's-2', 's-3'])
  })

  it('sıra eşitliğinde kimlik ile dizilir (sonuç kararlıdır)', async () => {
    const a = satir({ id: 's-b', sira: 1 })
    const b = satir({ id: 's-a', sira: 1 })
    const { istemci } = sahteVeritabani({ tablolar: { katalog_kategori_sss: [a, b] } })
    expect((await kategoriSss(istemci, 'k-fan')).map((s) => s.id)).toEqual(['s-a', 's-b'])
  })

  it('taslak ve arşiv soru gelmez (RLS taklit edilmese de servis kendisi süzer)', async () => {
    const taslak = satir({ id: 's-t', sira: 4, durum: 'taslak' })
    const arsiv = satir({ id: 's-a', sira: 5, durum: 'arsiv' })
    const { istemci } = sahteVeritabani({ tablolar: { katalog_kategori_sss: [ILK, taslak, arsiv] } })
    expect((await kategoriSss(istemci, 'k-fan')).map((s) => s.id)).toEqual(['s-1'])
  })

  it('soru ve cevap iki dilde aynen geçer; eksik İngilizce metin null kalır (Türkçeden uydurulmaz)', async () => {
    const eksik = satir({ id: 's-e', sira: 6, soru_en: null, cevap_en: null })
    const { istemci } = sahteVeritabani({ tablolar: { katalog_kategori_sss: [ILK, eksik] } })
    const [ilk, ikinci] = await kategoriSss(istemci, 'k-fan')
    expect(ilk).toMatchObject({ soru_tr: 'Fan nasıl seçilir?', soru_en: 'How to choose a fan?', cevap_tr: 'Debiye göre.', cevap_en: 'By airflow.', kategori_id: 'k-fan', sira: 1 })
    expect(ikinci).toMatchObject({ soru_en: null, cevap_en: null, soru_tr: 'Soru', cevap_tr: 'Cevap' })
  })

  it('iç kolonlar sızmaz: tenant_id, durum, kaynak ve zaman damgası dönmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_kategori_sss: [ILK] } })
    const [soru] = await kategoriSss(istemci, 'k-fan')
    expect(soru).toBeDefined()
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) {
      expect(soru, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('tek sorgu atar: izin listesi kolonları, kategori kimliği ve yayında süzgeci, sıra ve kimlik sırası', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_kategori_sss: [ILK] } })
    await kategoriSss(istemci, 'k-fan')
    expect(cagrilar).toEqual([
      {
        tablo: 'katalog_kategori_sss',
        secim: SSS_KOLONLARI.join(','),
        suzgecler: [
          { tur: 'eq', kolon: 'kategori_id', deger: 'k-fan' },
          { tur: 'eq', kolon: 'durum', deger: 'yayinda' },
        ],
        siralar: [
          { kolon: 'sira', artan: true },
          { kolon: 'id', artan: true },
        ],
        tekil: false,
      },
    ])
  })

  it('SSS’i olmayan kategori boş dizidir (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_kategori_sss: [BASKA_KATEGORI] } })
    expect(await kategoriSss(istemci, 'k-fan')).toEqual([])
    const bos = sahteVeritabani({ tablolar: {} })
    expect(await kategoriSss(bos.istemci, 'k-fan')).toEqual([])
  })

  it('boş kategori kimliği sorgu atmadan boş dizi verir', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_kategori_sss: [ILK] } })
    expect(await kategoriSss(istemci, '')).toEqual([])
    expect(cagrilar).toEqual([])
  })

  it('veritabanı hatası yutulmaz ve boş diziye çevrilmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_kategori_sss: { message: 'bağlantı koptu', code: '08006' } } })
    await expect(kategoriSss(istemci, 'k-fan')).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_kategori_sss', kod: '08006' })
    await expect(kategoriSss(istemci, 'k-fan')).rejects.toBeInstanceOf(KatalogOkumaHatasi)
  })

  it('yetki hatası (42501) da yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_kategori_sss: { message: 'permission denied', code: '42501' } } })
    await expect(kategoriSss(istemci, 'k-fan')).rejects.toMatchObject({ tablo: 'katalog_kategori_sss', kod: '42501' })
  })
})
