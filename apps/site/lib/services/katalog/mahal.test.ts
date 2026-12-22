// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { aileUygulamaEtiketleri, bolumKalemleri, mahalListesi, mahalParcalari, uygulamaBolumleri, yayindakiSeriler } from './mahal'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

/**
 * URN-212 D3: ana sayfa mahal seçiminin okumaları. Her okuma yalnız yayındaki satırı, yalnız izinli kolonları (iç kolon `kaynak` yok) ve
 * benzersiz son anahtarlı TAM sırayla okur; PostgREST 1000 satır sınırı (sahte motor da 1000'de keser) sayfalamayla aşılır.
 */
const ORTAK = { tenant_id: 'kiraci-1', durum: 'yayinda', kaynak: 'ic-kaynak', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }

const mahal = (o: SatirVerisi): SatirVerisi => ({
  id: 'm', kod: 'konut', tip: 'bina', ad_tr: 'Konut', ad_en: 'Residential', mekanlar: [], baslik_tr: null, baslik_en: null, alt_tr: null, alt_en: null,
  adres_tr: '/tr/uygulama/konut', adres_en: null, hikaye_gorsel: null, hikaye_ust_tr: null, hikaye_ust_en: null, hikaye_baslik_tr: null,
  hikaye_baslik_en: null, hikaye_metin_tr: null, hikaye_metin_en: null, hikaye_tam: false, ...ORTAK, ...o,
})
const parca = (o: SatirVerisi): SatirVerisi => ({ id: 'p', mahal_id: 'm', bolum_id: 'b', sira: 0, ...ORTAK, ...o })
const bolum = (o: SatirVerisi): SatirVerisi => ({
  id: 'b', alan_id: 'u', kod: 'banyo', sira: 0, ad_tr: 'Banyo', ad_en: 'Bath', kural_etiket: null, kural_tur: [], ana_sayfa: false, ...ORTAK, ...o,
})
const kalem = (o: SatirVerisi): SatirVerisi => ({ id: 'k', bolum_id: 'b', aile_id: 'a', sira: 0, haric: false, kosul_tr: null, kosul_en: null, kosul_kaynak: 'ic', ...ORTAK, ...o })
const etiket = (o: SatirVerisi): SatirVerisi => ({ id: 'e', aile_id: 'a', alan_id: 'u', ...ORTAK, ...o })
const aile = (o: SatirVerisi): SatirVerisi => ({
  id: 'a', marka_id: null, kategori_id: 'k', ust_aile_id: null, kod: 'seri', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series', kisa_ad_tr: null, kisa_ad_en: null,
  slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0, ...ORTAK, ...o,
})

const IC_KOLONLAR = ['tenant_id', 'durum', 'kaynak', 'kosul_kaynak', 'created_at', 'updated_at', 'adres_tr', 'adres_en', 'kosul_tr', 'kosul_en']

describe('mahalListesi', () => {
  it('yayındaki mahalleri kod sırasıyla verir; taslak girmez; iç kolon ve adres taşınmaz, hikâye kolonları (üst, başlık, görsel, tam) taşınır (URN-233)', async () => {
    const { istemci } = sahteVeritabani({
      tablolar: { uygulama_mahal: [mahal({ id: '2', kod: 'ofis-ticari' }), mahal({ id: '3', kod: 'gizli', durum: 'taslak' }), mahal({ id: '1', kod: 'konut' })] },
    })
    const liste = await mahalListesi(istemci)
    expect(liste.map((m) => m.kod)).toEqual(['konut', 'ofis-ticari'])
    for (const yasak of IC_KOLONLAR) expect(liste[0], `${yasak} sızdı`).not.toHaveProperty(yasak)
    expect(liste[0]).toMatchObject({ id: '1', tip: 'bina', ad_tr: 'Konut', ad_en: 'Residential', mekanlar: [] })
    for (const kolon of ['hikaye_ust_tr', 'hikaye_ust_en', 'hikaye_baslik_tr', 'hikaye_baslik_en', 'hikaye_gorsel', 'hikaye_tam']) expect(liste[0], `${kolon} okunmadı`).toHaveProperty(kolon)
  })

  it('1000 satır sınırı: 1206 satır sayfa sayfa okunur ve hiçbiri düşmez (sahte motor 1000\'de keser)', async () => {
    const satirlar = Array.from({ length: 1206 }, (_, i) => mahal({ id: `m-${String(i).padStart(4, '0')}`, kod: `k-${String(i).padStart(4, '0')}` }))
    const { istemci, cagrilar } = sahteVeritabani({ tablolar: { uygulama_mahal: satirlar } })
    expect(await mahalListesi(istemci)).toHaveLength(1206)
    expect(cagrilar.map((c) => c.aralik)).toEqual([{ bas: 0, son: 499 }, { bas: 500, son: 999 }, { bas: 1000, son: 1499 }])
  })

  it('veri yoksa boş liste; hata yutulmaz (tablo ve kod hatada taşınır)', async () => {
    expect(await mahalListesi(sahteVeritabani({ tablolar: { uygulama_mahal: [] } }).istemci)).toEqual([])
    const hatali = sahteVeritabani({ tablolar: { uygulama_mahal: [] }, hatalar: { uygulama_mahal: { message: 'koptu', code: '08006' } } })
    await expect(mahalListesi(hatali.istemci)).rejects.toMatchObject({ tablo: 'uygulama_mahal', kod: '08006' })
  })
})

describe('mahalParcalari', () => {
  it('yayındaki parçaları mahal, sıra, kimlik sırasıyla verir; taslak girmez; iç kolon yok', async () => {
    const { istemci } = sahteVeritabani({
      tablolar: {
        uygulama_mahal_parca: [
          parca({ id: 'p3', mahal_id: 'm-2', sira: 0 }),
          parca({ id: 'p2', mahal_id: 'm-1', sira: 1 }),
          parca({ id: 'p1', mahal_id: 'm-1', sira: 0 }),
          parca({ id: 'p9', mahal_id: 'm-1', sira: 5, durum: 'taslak' }),
        ],
      },
    })
    const liste = await mahalParcalari(istemci)
    expect(liste.map((p) => p.id)).toEqual(['p1', 'p2', 'p3'])
    for (const yasak of IC_KOLONLAR) expect(liste[0], `${yasak} sızdı`).not.toHaveProperty(yasak)
  })

  it('hata yutulmaz', async () => {
    const hatali = sahteVeritabani({ tablolar: { uygulama_mahal_parca: [] }, hatalar: { uygulama_mahal_parca: { message: 'koptu', code: '08006' } } })
    await expect(mahalParcalari(hatali.istemci)).rejects.toMatchObject({ tablo: 'uygulama_mahal_parca' })
  })
})

describe('uygulamaBolumleri', () => {
  it('yayındaki bölümleri kural alanları ve `ana_sayfa` işaretiyle verir; taslak girmez; iç kolon taşınmaz', async () => {
    const { istemci } = sahteVeritabani({
      tablolar: {
        uygulama_bolumu: [
          bolum({ id: 'b2', alan_id: 'u', kod: 'kontrol', sira: 1 }),
          bolum({ id: 'b1', alan_id: 'u', kod: 'banyo', sira: 0, kural_etiket: 'konut', kural_tur: ['bathroom-toilet-fans'] }),
          bolum({ id: 'b3', alan_id: 'u', kod: 'gizli', sira: 2, durum: 'taslak' }),
        ],
      },
    })
    const liste = await uygulamaBolumleri(istemci)
    expect(liste.map((b) => b.id)).toEqual(['b1', 'b2'])
    expect(liste[0]).toMatchObject({ kural_etiket: 'konut', kural_tur: ['bathroom-toilet-fans'], ad_tr: 'Banyo', ad_en: 'Bath' })
    for (const yasak of IC_KOLONLAR) expect(liste[0], `${yasak} sızdı`).not.toHaveProperty(yasak)
  })
})

describe('bolumKalemleri', () => {
  it('yayındaki kalemleri (ekle ve haric) bölüm, sıra, kimlik sırasıyla verir; koşul metni ve iç kolon taşınmaz', async () => {
    const { istemci } = sahteVeritabani({
      tablolar: {
        uygulama_bolum_kalemi: [
          kalem({ id: 'k2', bolum_id: 'b-2', sira: 0 }),
          kalem({ id: 'k1', bolum_id: 'b-1', sira: 0, haric: true }),
          kalem({ id: 'k3', bolum_id: 'b-1', sira: 1, durum: 'arsiv' }),
        ],
      },
    })
    const liste = await bolumKalemleri(istemci)
    expect(liste).toEqual([
      { id: 'k1', bolum_id: 'b-1', aile_id: 'a', sira: 0, haric: true },
      { id: 'k2', bolum_id: 'b-2', aile_id: 'a', sira: 0, haric: false },
    ])
  })
})

describe('aileUygulamaEtiketleri', () => {
  it('yayındaki tüm seri etiketlerini verir; 1000 satır sınırı sayfalamayla aşılır', async () => {
    const satirlar = Array.from({ length: 1100 }, (_, i) => etiket({ id: `e-${String(i).padStart(4, '0')}`, aile_id: `a-${i}` }))
    const { istemci } = sahteVeritabani({ tablolar: { katalog_aile_uygulama: [...satirlar, etiket({ id: 'e-taslak', durum: 'taslak' })] } })
    const liste = await aileUygulamaEtiketleri(istemci)
    expect(liste).toHaveLength(1100)
    expect(liste[0]).toEqual({ id: 'e-0000', aile_id: 'a-0', alan_id: 'u' })
  })
})

describe('yayindakiSeriler', () => {
  it('yayındaki tüm serileri sıra, kod, kimlik sırasıyla verir; taslak girmez; iç kolon taşınmaz', async () => {
    const { istemci } = sahteVeritabani({
      tablolar: { katalog_aile: [aile({ id: 'a2', kod: 'b', sira: 1 }), aile({ id: 'a1', kod: 'z', sira: 0 }), aile({ id: 'a3', kod: 'a', sira: 1 }), aile({ id: 'a4', durum: 'taslak' })] },
    })
    const liste = await yayindakiSeriler(istemci)
    expect(liste.map((a) => a.id)).toEqual(['a1', 'a3', 'a2'])
    for (const yasak of ['tenant_id', 'durum', 'kaynak', 'created_at', 'updated_at']) expect(liste[0], `${yasak} sızdı`).not.toHaveProperty(yasak)
  })
})
