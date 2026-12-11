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
  type KatalogMarka,
  type KatalogModel,
  type KatalogModelOzet,
  type KatalogUygulamaAlani,
} from './tipler'

/**
 * URN-188 D1: vitrin satır tipleri ve kolon izin listeleri. Sözleşme: vitrin yalnız yayındaki katalog satırını okur;
 * fiyat ve stok tabloları ile iç (kaynak) kolonlar vitrin tipinde YOKTUR (rendering-cache-standard §2: fiyat RSC
 * yükünde taşınmaz; M2 §11: iç kolonlar anon için kolon düzeyinde kapalıdır, `select *` 42501 verir).
 * Beklenen değerler kodun kendisinden değil, şema belgesinden (M1/M2 migration yorumları) elle yazılmıştır.
 */
const OKUNABILIR_TABLOLAR = [
  'katalog_aile',
  'katalog_aile_uygulama',
  'katalog_kategori',
  'katalog_marka',
  'katalog_model',
  'katalog_model_gorsel',
  'katalog_ozellik',
  'katalog_ozellik_deger',
  'katalog_ozellik_grup',
  'katalog_ust_aile',
  'uygulama_alani',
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
  it('on iki seçim tanımlar ve yalnız on bir okunabilir tabloya bakar (model iki seçim: liste ve detay)', () => {
    expect(girisler).toHaveLength(12)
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

describe('vitrin satır tipleri (derleme zamanı; tsc ile doğrulanır)', () => {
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
