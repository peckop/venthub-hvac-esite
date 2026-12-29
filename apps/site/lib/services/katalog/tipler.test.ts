// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, expectTypeOf, it } from 'vitest'
import type { Json } from '@db/database.types'
import {
  VITRIN_SECIMLERI,
  type KatalogAile,
  type KatalogKategori,
  type KatalogKategoriSss,
  type KatalogMarka,
  type KatalogModel,
  type KatalogModelKademe,
  type KatalogModelOzet,
  type KatalogUygulamaAlani,
  type KatalogVitrinAyari,
  type KatalogYasalMetin,
  type KatalogYasalOzet,
} from './tipler'

/**
 * URN-188 D1: vitrin satır tipleri ve kolon izin listeleri. Sözleşme: vitrin yalnız yayındaki katalog satırını okur;
 * fiyat ve stok tabloları ile iç (kaynak) kolonlar vitrin tipinde YOKTUR (rendering-cache-standard §2: fiyat RSC
 * yükünde taşınmaz; M2 §11: iç kolonlar anon için kolon düzeyinde kapalıdır, `select *` 42501 verir).
 * Beklenen değerler kodun kendisinden değil, şema belgesinden (M1/M2 migration yorumları) elle yazılmıştır.
 */
const OKUNABILIR_TABLOLAR = [
  'icerik_yasal',
  'icerik_yazi',
  'icerik_yazi_aile',
  'katalog_aile',
  'katalog_aile_uygulama',
  'katalog_kategori',
  'katalog_kategori_sss',
  'katalog_marka',
  'katalog_model',
  'katalog_model_gorsel',
  'katalog_model_kademe',
  'katalog_ozellik',
  'katalog_ozellik_deger',
  'katalog_ozellik_grup',
  'katalog_ust_aile',
  'uygulama_alani',
  'uygulama_bolum_kalemi',
  'uygulama_bolumu',
  'uygulama_mahal',
  'uygulama_mahal_parca',
  'vitrin_ayari',
]

// M2 §11 (`katalog_ic_kolon`): anon ve authenticated için kolon düzeyinde KAPALI iç kolonlar. `kaynak` ve `*_kaynak` her tabloda
// ayrıca ölçülür; buradakiler tabloya özel olanlardır (migration yorumundan elle yazıldı, koddan türetilmedi).
const TABLOYA_OZEL_IC_KOLONLAR: ReadonlyArray<readonly [string, string]> = [
  ['uygulama_alani', 'onay'],
  ['vitrin_ayari', 'sirket'],
  ['vitrin_ayari', 'yasal_deger'],
  ['vitrin_ayari', 'satis_kipi'],
]

// Anon için GRANT'i hiç olmayan üç tablo (M1: stok, fiyat listesi, model fiyatı).
const KAPALI_TABLOLAR = ['katalog_model_fiyat', 'katalog_model_stok', 'katalog_fiyat_listesi']

// Fiyat, stok ve vergi ailesi kolon adları (katalog_model_fiyat, katalog_model_stok, katalog_model.kdv_orani).
const FIYAT_STOK_KOLONLARI = [
  'net',
  'brut',
  'para_birimi',
  'turetilmis',
  'gecerli_bas',
  'gecerli_bit',
  'stok_adedi',
  'dusuk_stok_esigi',
  'depo_yeri',
  'barkod',
  'kdv_orani',
]

// Kolon adları dar birleşim tipindedir (derleme zamanında zaten sınırlıdır); çalışma zamanı sınaması için dizgiye genişletilir.
const girisler: Array<[string, { tablo: string; kolonlar: readonly string[] }]> = Object.entries(VITRIN_SECIMLERI)

describe('VITRIN_SECIMLERI', () => {
  it('yirmi dört seçim tanımlar ve yalnız yirmi bir okunabilir tabloya bakar (model üç seçim: liste, detay, site haritası adresi; yasal metin ikişer)', () => {
    expect(girisler).toHaveLength(24)
    const tablolar = [...new Set(girisler.map(([, secim]) => secim.tablo))].sort()
    expect(tablolar).toEqual(OKUNABILIR_TABLOLAR)
  })

  it('fiyat ve stok tablolarına hiçbir seçim bakmaz', () => {
    const tablolar = girisler.map(([, secim]) => secim.tablo)
    for (const kapali of KAPALI_TABLOLAR) expect(tablolar).not.toContain(kapali)
  })

  it('hiçbir seçimde iç kolon (kaynak, *_kaynak) yoktur', () => {
    for (const [ad, secim] of girisler) {
      const ic = secim.kolonlar.filter((kolon) => kolon === 'kaynak' || kolon.endsWith('_kaynak'))
      expect(ic, `${ad} iç kolon taşıyor`).toEqual([])
    }
  })

  it('hiçbir seçimde tabloya özel iç kolon yoktur (vitrin_ayari: sirket, yasal_deger, satis_kipi; uygulama_alani: onay)', () => {
    for (const [ad, secim] of girisler) {
      const ic = TABLOYA_OZEL_IC_KOLONLAR.filter(([tablo, kolon]) => secim.tablo === tablo && secim.kolonlar.includes(kolon))
      expect(ic, `${ad} tabloya özel iç kolon taşıyor`).toEqual([])
    }
    // Bekçi boş değil: iç kolonun ait olduğu tabloların seçimi gerçekten var.
    for (const [tablo] of TABLOYA_OZEL_IC_KOLONLAR) expect(girisler.some(([, secim]) => secim.tablo === tablo), tablo).toBe(true)
  })

  it('hiçbir seçimde fiyat, stok ya da vergi kolonu yoktur', () => {
    for (const [ad, secim] of girisler) {
      const yasak = secim.kolonlar.filter((kolon) => FIYAT_STOK_KOLONLARI.includes(kolon))
      expect(yasak, `${ad} fiyat/stok kolonu taşıyor`).toEqual([])
    }
  })

  it('her seçim boş değildir, kolonları tekildir ve kimliği içerir', () => {
    for (const [ad, secim] of girisler) {
      expect(secim.kolonlar.length, `${ad} boş`).toBeGreaterThan(0)
      expect(new Set(secim.kolonlar).size, `${ad} yinelenen kolon`).toBe(secim.kolonlar.length)
      expect(secim.kolonlar, `${ad} id yok`).toContain('id')
    }
  })

  it('model detay seçimi liste seçiminin üst kümesidir; ağır eğriler yalnız detaydadır', () => {
    const liste = VITRIN_SECIMLERI.modelOzet.kolonlar
    const detay = VITRIN_SECIMLERI.model.kolonlar
    for (const kolon of liste) expect(detay).toContain(kolon)
    expect(liste).not.toContain('hiz_profili')
    expect(liste).not.toContain('isi_egrisi')
    expect(detay).toContain('hiz_profili')
    expect(detay).toContain('isi_egrisi')
  })
})

describe('tipler.ts kaynağı', () => {
  const kaynak = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'tipler.ts'), 'utf8')

  it('fiyat ve stok tablolarının adını hiç anmaz (tipleri buradan dışa verilemez)', () => {
    for (const kapali of KAPALI_TABLOLAR) expect(kaynak).not.toContain(kapali)
  })
})

describe('kademe, SSS ve vitrin ayarı seçimleri (URN-195)', () => {
  it('kademe: ölçü ve eğri kolonları var; iç kaynak yok, kolonlar kademe_no ile kimliği içerir', () => {
    const kolonlar = VITRIN_SECIMLERI.kademe.kolonlar as readonly string[]
    expect(VITRIN_SECIMLERI.kademe.tablo).toBe('katalog_model_kademe')
    for (const beklenen of ['id', 'model_id', 'kademe_no', 'etiket_tr', 'etiket_en', 'guc_w', 'akim_a', 'devir_dk', 'debi_m3h', 'basinc_pa', 'ses_lp_dba', 'ses_lp_mesafe_m', 'egri_pq', 'egri_pw', 'ses_lw', 'ses_lp', 'basinc_turu']) {
      expect(kolonlar, beklenen).toContain(beklenen)
    }
    for (const yasak of ['kaynak', 'durum', 'tenant_id', 'created_at', 'updated_at']) expect(kolonlar, yasak).not.toContain(yasak)
  })

  it('SSS: soru ve cevap iki dilde var; kaynak, durum ve kiracı yok', () => {
    const kolonlar = VITRIN_SECIMLERI.sss.kolonlar as readonly string[]
    expect(VITRIN_SECIMLERI.sss.tablo).toBe('katalog_kategori_sss')
    for (const beklenen of ['id', 'kategori_id', 'sira', 'soru_tr', 'soru_en', 'cevap_tr', 'cevap_en']) expect(kolonlar, beklenen).toContain(beklenen)
    for (const yasak of ['kaynak', 'durum', 'tenant_id', 'created_at', 'updated_at']) expect(kolonlar, yasak).not.toContain(yasak)
  })

  it('vitrin ayarı: garanti süresi, stok gösterim kipi ve sosyal bağlantılar okunur (şirket, yasal değer ve satış kipi iç kolondur)', () => {
    expect(VITRIN_SECIMLERI.vitrinAyari.tablo).toBe('vitrin_ayari')
    expect([...VITRIN_SECIMLERI.vitrinAyari.kolonlar].sort()).toEqual(['garanti_yil', 'id', 'sosyal', 'stok_gosterimi'])
  })
})

describe('yasal metin seçimleri (URN-197)', () => {
  it('yasal: iki dilin başlığı ve gövdesi ile sürüm ve yürürlük var; iç kaynak, kiracı, durum ve zaman damgası yok', () => {
    const kolonlar = VITRIN_SECIMLERI.yasal.kolonlar as readonly string[]
    expect(VITRIN_SECIMLERI.yasal.tablo).toBe('icerik_yasal')
    expect([...kolonlar].sort()).toEqual(['baslik_en', 'baslik_tr', 'govde_en', 'govde_tr', 'id', 'kod', 'surum', 'yururluk'])
    for (const yasak of ['kaynak', 'durum', 'tenant_id', 'created_at', 'updated_at']) expect(kolonlar, yasak).not.toContain(yasak)
  })

  it('yasalOzet: yasalın üst kümesi değil alt kümesidir; ağır gövde yalnız tam seçimdedir', () => {
    const ozet = VITRIN_SECIMLERI.yasalOzet.kolonlar as readonly string[]
    const tam = VITRIN_SECIMLERI.yasal.kolonlar as readonly string[]
    expect(VITRIN_SECIMLERI.yasalOzet.tablo).toBe('icerik_yasal')
    expect([...ozet].sort()).toEqual(['baslik_en', 'baslik_tr', 'id', 'kod', 'surum', 'yururluk'])
    for (const kolon of ozet) expect(tam).toContain(kolon)
    expect(ozet).not.toContain('govde_tr')
    expect(ozet).not.toContain('govde_en')
    expect(tam).toContain('govde_tr')
    expect(tam).toContain('govde_en')
  })
})

describe('vitrin satır tipleri (derleme zamanı; tsc ile doğrulanır)', () => {
  it('yasal metin tiplerinde iç kolon yoktur ve kolon tipleri veritabanından türer (URN-197)', () => {
    expectTypeOf<KatalogYasalMetin>().not.toHaveProperty('kaynak')
    expectTypeOf<KatalogYasalMetin>().not.toHaveProperty('tenant_id')
    expectTypeOf<KatalogYasalMetin>().not.toHaveProperty('durum')
    expectTypeOf<KatalogYasalMetin['kod']>().toEqualTypeOf<string>()
    expectTypeOf<KatalogYasalMetin['baslik_tr']>().toEqualTypeOf<string>()
    expectTypeOf<KatalogYasalMetin['baslik_en']>().toEqualTypeOf<string | null>()
    expectTypeOf<KatalogYasalMetin['govde_tr']>().toEqualTypeOf<string | null>()
    expectTypeOf<KatalogYasalMetin['govde_en']>().toEqualTypeOf<string | null>()
    expectTypeOf<KatalogYasalMetin['surum']>().toEqualTypeOf<string>()
    expectTypeOf<KatalogYasalMetin['yururluk']>().toEqualTypeOf<string | null>()
    expectTypeOf<KatalogYasalOzet>().not.toHaveProperty('govde_tr')
    expectTypeOf<KatalogYasalOzet>().not.toHaveProperty('govde_en')
    expectTypeOf<KatalogYasalOzet>().not.toHaveProperty('kaynak')
    expectTypeOf<KatalogYasalOzet['yururluk']>().toEqualTypeOf<string | null>()
    expect(true).toBe(true)
  })

  it('yeni tiplerde iç kolon yoktur ve kolon tipleri veritabanından türer', () => {
    expectTypeOf<KatalogModelKademe>().not.toHaveProperty('kaynak')
    expectTypeOf<KatalogModelKademe>().not.toHaveProperty('tenant_id')
    expectTypeOf<KatalogModelKademe['kademe_no']>().toEqualTypeOf<number>()
    expectTypeOf<KatalogModelKademe['debi_m3h']>().toEqualTypeOf<number | null>()
    expectTypeOf<KatalogModelKademe['egri_pq']>().toEqualTypeOf<Json | null>()
    expectTypeOf<KatalogKategoriSss>().not.toHaveProperty('kaynak')
    expectTypeOf<KatalogKategoriSss['soru_tr']>().toEqualTypeOf<string>()
    expectTypeOf<KatalogKategoriSss['cevap_en']>().toEqualTypeOf<string | null>()
    expectTypeOf<KatalogVitrinAyari>().not.toHaveProperty('sirket')
    expectTypeOf<KatalogVitrinAyari>().not.toHaveProperty('yasal_deger')
    expectTypeOf<KatalogVitrinAyari>().not.toHaveProperty('satis_kipi')
    expectTypeOf<KatalogVitrinAyari>().not.toHaveProperty('kaynak')
    expectTypeOf<KatalogVitrinAyari['garanti_yil']>().toEqualTypeOf<number | null>()
    expectTypeOf<KatalogVitrinAyari['stok_gosterimi']>().toEqualTypeOf<string>()
    expect(true).toBe(true)
  })

  it('model tipinde fiyat, stok, vergi ve iç kaynak alanı yoktur', () => {
    expectTypeOf<KatalogModel>().not.toHaveProperty('kdv_orani')
    expectTypeOf<KatalogModel>().not.toHaveProperty('stok_adedi')
    expectTypeOf<KatalogModel>().not.toHaveProperty('kaynak')
    expectTypeOf<KatalogModel>().not.toHaveProperty('hiz_profili_kaynak')
    expectTypeOf<KatalogModel>().not.toHaveProperty('isi_egrisi_kaynak')
    expectTypeOf<KatalogModelOzet>().not.toHaveProperty('kdv_orani')
    expectTypeOf<KatalogModelOzet>().not.toHaveProperty('hiz_profili')
    expect(true).toBe(true)
  })

  it('kolon tipleri veritabanı tiplerinden türer', () => {
    expectTypeOf<KatalogModel['sku']>().toEqualTypeOf<string>()
    expectTypeOf<KatalogModel['teklif_modu']>().toEqualTypeOf<boolean>()
    expectTypeOf<KatalogModel['teknik']>().toEqualTypeOf<NonNullable<Json>>()
    expectTypeOf<KatalogModel['slug_en']>().toEqualTypeOf<string | null>()
    expectTypeOf<KatalogKategori['kademe']>().toEqualTypeOf<number>()
    expectTypeOf<KatalogKategori['slug_tr']>().toEqualTypeOf<string | null>()
    expectTypeOf<KatalogMarka['slug']>().toEqualTypeOf<string>()
    expectTypeOf<KatalogAile['kategori_id']>().toEqualTypeOf<string>()
    expectTypeOf<KatalogUygulamaAlani['adres_tr']>().toEqualTypeOf<string | null>()
    expectTypeOf<KatalogMarka>().not.toHaveProperty('kaynak')
    expect(true).toBe(true)
  })
})
