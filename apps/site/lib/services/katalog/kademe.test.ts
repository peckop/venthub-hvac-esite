// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { KatalogOkumaHatasi } from './hata'
import { modelKademeleri } from './kademe'
import { sahteVeritabani, type SatirVerisi } from './test-destek'
import { KADEME_KOLONLARI } from './tipler'

/** Tablo satırı: vitrin kolonlarına ek olarak iç kolonlar (kaynak, kalite, tenant_id, durum) da vardır; servis bunları sızdırmamalı. */
function satir(ozellik: SatirVerisi): SatirVerisi {
  return {
    id: 'id',
    tenant_id: 'kiraci-1',
    model_id: 'mo-1',
    kademe_no: 1,
    etiket_tr: null,
    etiket_en: null,
    guc_w: null,
    akim_a: null,
    devir_dk: null,
    debi_m3h: null,
    basinc_pa: null,
    ses_lp_dba: null,
    egri_pq: null,
    egri_pw: null,
    ses_lw: null,
    ses_lp: null,
    basinc_turu: null,
    kalite: 'B',
    durum: 'yayinda',
    kaynak: { tur: 'turetilmis', yontem: 'ic-yontem' },
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...ozellik,
  }
}

const EN_DUSUK = satir({
  id: 'kd-1', kademe_no: 1, etiket_tr: 'En düşük', etiket_en: 'Lowest', guc_w: 12.5, devir_dk: 900, debi_m3h: 180, basinc_pa: 40, ses_lp_dba: 28.5,
  egri_pq: [[0, 60], [180, 0]], basinc_turu: 'statik', ses_lw: { emis: 40, ufleme: 38, govde: 36 },
})
const ORTA = satir({ id: 'kd-2', kademe_no: 2, etiket_tr: 'Orta', etiket_en: 'Medium', guc_w: 18, debi_m3h: 260, ses_lp_dba: 33 })
const EN_YUKSEK = satir({ id: 'kd-3', kademe_no: 3, etiket_tr: 'En yüksek', etiket_en: 'Highest', guc_w: 26, debi_m3h: 340, ses_lp_dba: 41, egri_pw: [[0, 26], [340, 30]] })
const BASKA_MODEL = satir({ id: 'kd-9', model_id: 'mo-2', kademe_no: 1, etiket_tr: 'Başka modelin' })

describe('modelKademeleri', () => {
  it('modelin yayındaki kademelerini kademe_no sırasıyla verir; başka modelin kademesi gelmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model_kademe: [EN_YUKSEK, BASKA_MODEL, EN_DUSUK, ORTA] } })
    const kademeler = await modelKademeleri(istemci, 'mo-1')
    expect(kademeler.map((k) => k.kademe_no)).toEqual([1, 2, 3])
    expect(kademeler.map((k) => k.id)).toEqual(['kd-1', 'kd-2', 'kd-3'])
  })

  it('taslak ve arşiv kademe gelmez (RLS taklit edilmese de servis kendisi süzer)', async () => {
    const taslak = satir({ id: 'kd-t', kademe_no: 4, durum: 'taslak' })
    const arsiv = satir({ id: 'kd-a', kademe_no: 5, durum: 'arsiv' })
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model_kademe: [EN_DUSUK, taslak, arsiv] } })
    expect((await modelKademeleri(istemci, 'mo-1')).map((k) => k.id)).toEqual(['kd-1'])
  })

  it('ölçü, eğri ve ses değerleri aynen geçer; boş alanlar null kalır (uydurulmaz)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model_kademe: [EN_DUSUK, ORTA] } })
    const [dusuk, orta] = await modelKademeleri(istemci, 'mo-1')
    expect(dusuk).toMatchObject({
      etiket_tr: 'En düşük',
      etiket_en: 'Lowest',
      guc_w: 12.5,
      devir_dk: 900,
      debi_m3h: 180,
      basinc_pa: 40,
      ses_lp_dba: 28.5,
      egri_pq: [[0, 60], [180, 0]],
      ses_lw: { emis: 40, ufleme: 38, govde: 36 },
      basinc_turu: 'statik',
    })
    expect(orta).toMatchObject({ akim_a: null, devir_dk: null, egri_pq: null, egri_pw: null, ses_lw: null, ses_lp: null, basinc_turu: null })
  })

  it('iç kolonlar sızmaz: tenant_id, durum, kaynak, kalite ve zaman damgası dönmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model_kademe: [EN_DUSUK] } })
    const [kademe] = await modelKademeleri(istemci, 'mo-1')
    expect(kademe).toBeDefined()
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'kalite', 'created_at', 'updated_at']) {
      expect(kademe, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('tek sorgu atar: izin listesi kolonları, model kimliği ve yayında süzgeci, kademe_no sırası', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_model_kademe: [EN_DUSUK] } })
    await modelKademeleri(istemci, 'mo-1')
    expect(cagrilar).toEqual([
      {
        tablo: 'katalog_model_kademe',
        secim: KADEME_KOLONLARI.join(','),
        suzgecler: [
          { tur: 'eq', kolon: 'model_id', deger: 'mo-1' },
          { tur: 'eq', kolon: 'durum', deger: 'yayinda' },
        ],
        siralar: [{ kolon: 'kademe_no', artan: true }],
        tekil: false,
      },
    ])
  })

  it('kademesi olmayan model boş dizidir (hata değil)', async () => {
    const { istemci } = sahteVeritabani({ tablolar: { katalog_model_kademe: [BASKA_MODEL] } })
    expect(await modelKademeleri(istemci, 'mo-1')).toEqual([])
    const bos = sahteVeritabani({ tablolar: {} })
    expect(await modelKademeleri(bos.istemci, 'mo-1')).toEqual([])
  })

  it('boş model kimliği sorgu atmadan boş dizi verir', async () => {
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { katalog_model_kademe: [EN_DUSUK] } })
    expect(await modelKademeleri(istemci, '')).toEqual([])
    expect(cagrilar).toEqual([])
  })

  it('veritabanı hatası yutulmaz ve boş diziye çevrilmez', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_model_kademe: { message: 'bağlantı koptu', code: '08006' } } })
    await expect(modelKademeleri(istemci, 'mo-1')).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_model_kademe', kod: '08006' })
    await expect(modelKademeleri(istemci, 'mo-1')).rejects.toBeInstanceOf(KatalogOkumaHatasi)
  })

  it('yetki hatası (42501) da yutulmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_model_kademe: { message: 'permission denied', code: '42501' } } })
    await expect(modelKademeleri(istemci, 'mo-1')).rejects.toMatchObject({ tablo: 'katalog_model_kademe', kod: '42501' })
  })
})
