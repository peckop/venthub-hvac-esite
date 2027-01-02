// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { modelOzellikleri, ozellikSozlugu, ozellikleriCoz, type OzellikSozlugu } from './ozellik'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

const ICLER = { tenant_id: 'kiraci-1', durum: 'yayinda', kaynak: 'ic-kaynak', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }

function grup(ozellik: SatirVerisi): SatirVerisi {
  return { id: 'g', kod: 'g', etiket_tr: 'Grup', etiket_en: 'Group', sira: 0, ...ICLER, ...ozellik }
}
function ozellik(ozellik: SatirVerisi): SatirVerisi {
  return { id: 'o', anahtar: 'o', etiket_tr: 'Özellik', etiket_en: 'Feature', grup: 'g', birim: null, bicim: null, sira: 0, ...ICLER, ...ozellik }
}
function deger(ozellik: SatirVerisi): SatirVerisi {
  return { id: 'd', ozellik_id: 'o', kod: 'd', etiket_tr: 'Değer', etiket_en: 'Value', sira: 0, ...ICLER, ...ozellik }
}

const PERFORMANS = grup({ id: 'g-perf', kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1 })
const ELEKTRIK = grup({ id: 'g-elek', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 2 })
const BOS_GRUP = grup({ id: 'g-bos', kod: 'olcu', etiket_tr: 'Ölçü', etiket_en: 'Dimensions', sira: 3 })
const DEBI = ozellik({ id: 'o-debi', anahtar: 'debi_m3h', etiket_tr: 'Debi', etiket_en: 'Airflow', grup: 'performans', birim: 'm³/h', bicim: 'sayi', sira: 1 })
const BASINC = ozellik({ id: 'o-basinc', anahtar: 'basinc_pa', etiket_tr: 'Basınç', etiket_en: null, grup: 'performans', birim: 'Pa', sira: 2 })
const GUC = ozellik({ id: 'o-guc', anahtar: 'guc_w', etiket_tr: 'Güç', etiket_en: 'Power', grup: 'elektrik', birim: 'W', sira: 1 })
const ATIS = ozellik({ id: 'o-atis', anahtar: 'atis_yonu', etiket_tr: 'Atış yönü', etiket_en: 'Discharge', grup: 'elektrik', sira: 2 })
const SESSIZ = ozellik({ id: 'o-sessiz', anahtar: 'sessiz_mod', etiket_tr: 'Sessiz mod', etiket_en: 'Quiet mode', grup: 'elektrik', sira: 3 })
const OLCU = ozellik({ id: 'o-olcu', anahtar: 'cap_mm', etiket_tr: 'Çap', etiket_en: 'Diameter', grup: 'olcu', birim: 'mm' })
const ATIS_YATAY = deger({ id: 'd-yatay', ozellik_id: 'o-atis', kod: 'yatay', etiket_tr: 'Yatay', etiket_en: 'Horizontal', sira: 1 })
const ATIS_DIKEY = deger({ id: 'd-dikey', ozellik_id: 'o-atis', kod: 'dikey', etiket_tr: 'Dikey', etiket_en: null, sira: 2 })

const SOZLUK: OzellikSozlugu = {
  gruplar: [
    { id: 'g-elek', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 2 },
    { id: 'g-perf', kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1 },
  ],
  ozellikler: [
    { id: 'o-atis', anahtar: 'atis_yonu', etiket_tr: 'Atış yönü', etiket_en: 'Discharge', grup: 'elektrik', birim: null, bicim: null, sira: 2 },
    { id: 'o-basinc', anahtar: 'basinc_pa', etiket_tr: 'Basınç', etiket_en: null, grup: 'performans', birim: 'Pa', bicim: null, sira: 2 },
    { id: 'o-debi', anahtar: 'debi_m3h', etiket_tr: 'Debi', etiket_en: 'Airflow', grup: 'performans', birim: 'm³/h', bicim: 'sayi', sira: 1 },
    { id: 'o-guc', anahtar: 'guc_w', etiket_tr: 'Güç', etiket_en: 'Power', grup: 'elektrik', birim: 'W', bicim: null, sira: 1 },
    { id: 'o-sessiz', anahtar: 'sessiz_mod', etiket_tr: 'Sessiz mod', etiket_en: 'Quiet mode', grup: 'elektrik', birim: null, bicim: null, sira: 3 },
    // Grubu sözlükte olmayan (yayında değil) özellik.
    { id: 'o-yetim', anahtar: 'yetim', etiket_tr: 'Yetim', etiket_en: 'Orphan', grup: 'olmayan-grup', birim: null, bicim: null, sira: 0 },
  ],
  degerler: [
    { id: 'd-yatay', ozellik_id: 'o-atis', kod: 'yatay', etiket_tr: 'Yatay', etiket_en: 'Horizontal', sira: 1 },
    { id: 'd-dikey', ozellik_id: 'o-atis', kod: 'dikey', etiket_tr: 'Dikey', etiket_en: null, sira: 2 },
  ],
}

describe('ozellikleriCoz', () => {
  it('teknik değerleri gruplara dizer: grup sırası, özellik sırası, birim ve ham değer', () => {
    const gruplar = ozellikleriCoz({ guc_w: 45, debi_m3h: 260, basinc_pa: 147 }, SOZLUK, 'tr')
    expect(gruplar.map((g) => g.kod)).toEqual(['performans', 'elektrik'])
    expect(gruplar[0]).toMatchObject({ kod: 'performans', etiket: 'Performans' })
    expect(gruplar[0]?.ozellikler.map((o) => [o.anahtar, o.etiket, o.birim, o.deger])).toEqual([
      ['debi_m3h', 'Debi', 'm³/h', 260],
      ['basinc_pa', 'Basınç', 'Pa', 147],
    ])
    expect(gruplar[1]?.ozellikler.map((o) => [o.anahtar, o.deger])).toEqual([['guc_w', 45]])
  })

  it('İngilizce etiket kullanılır; İngilizce etiketi boş olan satır Türkçe etikete düşer', () => {
    const gruplar = ozellikleriCoz({ debi_m3h: 260, basinc_pa: 147 }, SOZLUK, 'en')
    expect(gruplar[0]?.etiket).toBe('Performance')
    expect(gruplar[0]?.ozellikler.map((o) => o.etiket)).toEqual(['Airflow', 'Basınç'])
  })

  it('İngilizce etiket yalnız boşluksa da Türkçe etikete düşer', () => {
    const bosluklu: OzellikSozlugu = {
      ...SOZLUK,
      ozellikler: SOZLUK.ozellikler.map((o) => (o.anahtar === 'debi_m3h' ? { ...o, etiket_en: '   ' } : o)),
    }
    const [grup] = ozellikleriCoz({ debi_m3h: 260 }, bosluklu, 'en')
    expect(grup?.ozellikler[0]?.etiket).toBe('Debi')
  })

  it('KS-21: devir birimi "d/dk" İngilizce sayfada "rpm", Türkçede aynen; başka birim ve boş birim dile göre değişmez', () => {
    const devir: OzellikSozlugu = {
      ...SOZLUK,
      ozellikler: [
        ...SOZLUK.ozellikler,
        { id: 'o-devir', anahtar: 'rotational_speed_rpm', etiket_tr: 'Devir', etiket_en: 'Speed', grup: 'performans', birim: 'd/dk', bicim: null, sira: 3 },
      ],
    }
    const teknik = { rotational_speed_rpm: 2300, debi_m3h: 260, atis_yonu: 'yatay' }
    const birimler = (dil: 'tr' | 'en') => Object.fromEntries((ozellikleriCoz(teknik, devir, dil).flatMap((g) => g.ozellikler)).map((o) => [o.anahtar, o.birim]))
    expect(birimler('en')).toEqual({ rotational_speed_rpm: 'rpm', debi_m3h: 'm³/h', atis_yonu: null })
    expect(birimler('tr')).toEqual({ rotational_speed_rpm: 'd/dk', debi_m3h: 'm³/h', atis_yonu: null })
  })

  it('sözlükte olmayan anahtar ve grubu sözlükte olmayan özellik gösterilmez', () => {
    const gruplar = ozellikleriCoz({ debi_m3h: 260, bilinmeyen_anahtar: 5, yetim: 7 }, SOZLUK, 'tr')
    const anahtarlar = gruplar.flatMap((g) => g.ozellikler.map((o) => o.anahtar))
    expect(anahtarlar).toEqual(['debi_m3h'])
  })

  it('boş değerler (null, boş metin, boş dizi) çizilmez; sıfır ve false gerçek değerdir', () => {
    const gruplar = ozellikleriCoz({ debi_m3h: 0, basinc_pa: null, guc_w: '  ', atis_yonu: [], sessiz_mod: false }, SOZLUK, 'tr')
    const satirlar = gruplar.flatMap((g) => g.ozellikler.map((o) => [o.anahtar, o.deger]))
    expect(satirlar).toEqual([
      ['debi_m3h', 0],
      ['sessiz_mod', false],
    ])
  })

  it('hiç değeri olmayan grup düşer; teknik boşsa sonuç boştur', () => {
    expect(ozellikleriCoz({}, SOZLUK, 'tr')).toEqual([])
    expect(ozellikleriCoz({ guc_w: 45 }, SOZLUK, 'tr').map((g) => g.kod)).toEqual(['elektrik'])
  })

  it('kapalı değerli özellikte değer kodu etikete çevrilir; bilinmeyen kod ham kalır, etiket null', () => {
    const [grup] = ozellikleriCoz({ atis_yonu: 'dikey' }, SOZLUK, 'tr')
    expect(grup?.ozellikler[0]).toMatchObject({ anahtar: 'atis_yonu', deger: 'dikey', degerEtiketi: 'Dikey' })
    const [ingilizce] = ozellikleriCoz({ atis_yonu: 'yatay' }, SOZLUK, 'en')
    expect(ingilizce?.ozellikler[0]).toMatchObject({ degerEtiketi: 'Horizontal' })
    const [dikeyEn] = ozellikleriCoz({ atis_yonu: 'dikey' }, SOZLUK, 'en')
    expect(dikeyEn?.ozellikler[0]?.degerEtiketi).toBe('Dikey')
    const [bilinmeyen] = ozellikleriCoz({ atis_yonu: 'capraz' }, SOZLUK, 'tr')
    expect(bilinmeyen?.ozellikler[0]).toMatchObject({ deger: 'capraz', degerEtiketi: null })
  })

  it('nesne olmayan teknik (dizi, metin, sayı) boş sonuç verir', () => {
    expect(ozellikleriCoz([1, 2], SOZLUK, 'tr')).toEqual([])
    expect(ozellikleriCoz('x', SOZLUK, 'tr')).toEqual([])
    expect(ozellikleriCoz(5, SOZLUK, 'tr')).toEqual([])
  })
})

describe('ozellikSozlugu', () => {
  const tablolar = {
    katalog_ozellik_grup: [ELEKTRIK, grup({ id: 'g-taslak', kod: 'gizli', durum: 'taslak' }), PERFORMANS, BOS_GRUP],
    katalog_ozellik: [GUC, DEBI, ozellik({ id: 'o-taslak', anahtar: 'gizli_ozellik', durum: 'arsiv' }), BASINC, ATIS, SESSIZ, OLCU],
    katalog_ozellik_deger: [ATIS_DIKEY, ATIS_YATAY, deger({ id: 'd-taslak', kod: 'gizli', durum: 'taslak' })],
  }

  it('üç sözlük tablosunu da yalnız yayındaki satırlarla ve sırayla okur', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const sozluk = await ozellikSozlugu(istemci)
    expect(sozluk.gruplar.map((g) => g.kod)).toEqual(['performans', 'elektrik', 'olcu'])
    expect(sozluk.ozellikler.map((o) => o.anahtar)).toEqual(['cap_mm', 'debi_m3h', 'guc_w', 'atis_yonu', 'basinc_pa', 'sessiz_mod'])
    expect(sozluk.degerler.map((d) => d.kod)).toEqual(['yatay', 'dikey'])
  })

  it('iç kolonlar sızmaz', async () => {
    const { istemci } = sahteVeritabani({ tablolar })
    const sozluk = await ozellikSozlugu(istemci)
    for (const satir of [sozluk.gruplar[0], sozluk.ozellikler[0], sozluk.degerler[0]]) {
      for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) expect(satir, `${yasak} sızdı`).not.toHaveProperty(yasak)
    }
  })

  it('boş sözlük boş kümelerdir', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {} })
    expect(await ozellikSozlugu(istemci)).toEqual({ gruplar: [], ozellikler: [], degerler: [] })
  })

  it.each(['katalog_ozellik_grup', 'katalog_ozellik', 'katalog_ozellik_deger'])('%s okunamazsa hata yutulmaz', async (tablo) => {
    const { istemci } = sahteVeritabani({ tablolar, hatalar: { [tablo]: { message: 'koptu', code: '08006' } } })
    await expect(ozellikSozlugu(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo, kod: '08006' })
  })
})

describe('modelOzellikleri', () => {
  it('sözlüğü okuyup modelin teknik özelliğini gruplu satırlara çevirir', async () => {
    const tablolar = {
      katalog_ozellik_grup: [ELEKTRIK, PERFORMANS],
      katalog_ozellik: [GUC, DEBI, ATIS],
      katalog_ozellik_deger: [ATIS_YATAY],
    }
    const { istemci } = sahteVeritabani({ tablolar })
    const gruplar = await modelOzellikleri(istemci, { debi_m3h: 260, guc_w: 45, atis_yonu: 'yatay' }, 'en')
    expect(gruplar.map((g) => [g.etiket, g.ozellikler.map((o) => o.etiket)])).toEqual([
      ['Performance', ['Airflow']],
      ['Electrical', ['Power', 'Discharge']],
    ])
    expect(gruplar[1]?.ozellikler[1]).toMatchObject({ deger: 'yatay', degerEtiketi: 'Horizontal' })
  })

  it('sözlük okunamazsa hata yutulur DEĞİL, yükselir', async () => {
    const { istemci } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_ozellik: { message: 'izin yok', code: '42501' } } })
    await expect(modelOzellikleri(istemci, { debi_m3h: 1 }, 'tr')).rejects.toMatchObject({ tablo: 'katalog_ozellik', kod: '42501' })
  })
})
