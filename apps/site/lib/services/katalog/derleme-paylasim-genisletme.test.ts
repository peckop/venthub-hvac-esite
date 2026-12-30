// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DERLEME_DIZINI_ENV, DERLEME_KIMLIGI_ENV } from '@/lib/supabase/derleme-kimligi'
import { derlemeKataloguKur } from './derleme-okuma'
import { tumModelKademeleri } from './kademe'
import { kategoriAgaci } from './kategori'
import { markaSerileri } from './marka'
import { aileModelleri, fotografliModeller, seriGorselYollari, topluAileModelleri, tumModelGorselleri } from './model'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

/**
 * ALT-490 (ALT-426/ALT-460 devamı): derlemede işçi süreçler AYNI tabloları yeniden okumasın. Her test iki "süreç" (iki sahte veritabanı, ortak paylaşım dizini ve derleme kimliği)
 * kurar: ilki canlıdan okur ve dosyaya yazar, ikincisi Supabase'e HİÇ istek atmaz; ve paylaşımlı çıktı paylaşımsız (doğrudan servis) çıktıyla BİREBİR aynıdır.
 * Paylaşım kapalıyken (çalışma anı, dev, test) okuyucular kendi dar sorgusunu aynen yapar.
 */

const ORTAK = { tenant_id: 'kiraci-1', kaynak: 'ic-kaynak', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }

const gorsel = (oz: SatirVerisi): SatirVerisi => ({ id: 'g', model_id: 'm-1', yol: 'a/x.webp', foto_turu: 'model', sira: 0, alt_tr: null, alt_en: null, durum: 'yayinda', ...ORTAK, ...oz })
const kademe = (oz: SatirVerisi): SatirVerisi => ({
  id: 'kd', model_id: 'm-1', kademe_no: 1, etiket_tr: 'I', etiket_en: 'I', guc_w: 10, akim_a: 1, devir_dk: 900, debi_m3h: 100, basinc_pa: 50, ses_lp_dba: 30, ses_lp_mesafe_m: 3, ses_lp: 30,
  egri_pq: [[0, 50]], egri_pw: [[0, 10]], durum: 'yayinda', ...ORTAK, ...oz,
})
const kategori = (oz: SatirVerisi): SatirVerisi => ({
  id: 'k', ust_id: null, kademe: 1, kod: 'k', baslik: false, slug_tr: 'k-tr', slug_en: 'k-en', ad_tr: 'K', ad_en: 'K', kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null,
  aciklama_tr: null, aciklama_en: null, kart_kolonlari: null, sira: 0, durum: 'yayinda', ...ORTAK, ...oz,
})
const model = (oz: SatirVerisi): SatirVerisi => ({
  id: 'm', aile_id: 'a-1', sku: 'SKU-1', model_kodu: null, ad_tr: 'M', ad_en: 'M', kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: 'm-tr', slug_en: 'm-en',
  teknik: { debi: 100 }, teklif_modu: false, ekstra: { a: 1 }, kontrol: null, hiz_profili: [[0, 1]], isi_egrisi: null, durum: 'yayinda', ...ORTAK, ...oz,
})

const TABLOLAR = (): Record<string, SatirVerisi[]> => ({
  katalog_model_gorsel: [
    gorsel({ id: 'g-1', model_id: 'm-1', yol: 'a/seri-1.webp', foto_turu: 'seri', sira: 2 }),
    gorsel({ id: 'g-2', model_id: 'm-1', yol: ' a/model-1.webp ', foto_turu: 'model', sira: 1 }),
    gorsel({ id: 'g-3', model_id: 'm-2', yol: '   ', foto_turu: 'model', sira: 0 }),
    gorsel({ id: 'g-4', model_id: 'm-2', yol: 'a/seri-2.webp', foto_turu: 'seri', sira: 0 }),
    gorsel({ id: 'g-5', model_id: 'm-3', yol: 'a/taslak.webp', foto_turu: 'model', sira: 0, durum: 'taslak' }),
    gorsel({ id: 'g-6', model_id: 'm-3', yol: 'a/model-3.webp', foto_turu: 'model', sira: 0 }),
  ],
  katalog_model_kademe: [
    kademe({ id: 'kd-2', model_id: 'm-1', kademe_no: 2, egri_pq: [[1, 2]] }),
    kademe({ id: 'kd-1', model_id: 'm-1', kademe_no: 1 }),
    kademe({ id: 'kd-3', model_id: 'm-2', kademe_no: 1 }),
    kademe({ id: 'kd-4', model_id: 'm-2', kademe_no: 2, durum: 'taslak' }),
  ],
  katalog_kategori: [
    kategori({ id: 'k-2', ust_id: 'k-1', kademe: 2, kod: 'b', slug_tr: 'b-tr', slug_en: 'b-en', sira: 1 }),
    kategori({ id: 'k-1', kod: 'a', slug_tr: 'a-tr', slug_en: 'a-en' }),
    kategori({ id: 'k-3', ust_id: 'k-1', kademe: 2, kod: 'a2', slug_tr: 'a2-tr', slug_en: 'a2-en', sira: 0 }),
    kategori({ id: 'k-4', ust_id: 'k-9', kademe: 2, kod: 'yetim', slug_tr: 'y-tr', slug_en: 'y-en' }),
    kategori({ id: 'k-5', kod: 'taslak', slug_tr: 't-tr', slug_en: 't-en', durum: 'taslak' }),
  ],
  katalog_model: [
    model({ id: 'm-2', aile_id: 'a-1', sku: 'SKU-2', slug_tr: 'm2-tr', slug_en: 'm2-en' }),
    model({ id: 'm-1', aile_id: 'a-1', sku: 'SKU-1', slug_tr: 'm1-tr', slug_en: 'm1-en', hiz_profili: [[0, 9]], isi_egrisi: { x: 1 } }),
    model({ id: 'm-3', aile_id: 'a-2', sku: 'SKU-3', slug_tr: 'm3-tr', slug_en: 'm3-en', durum: 'taslak' }),
  ],
})

const baglan = () => sahteVeritabani({ tablolar: TABLOLAR() })
const sayi = (istekler: readonly string[], tablo: string): number => istekler.filter((i) => i.includes(tablo)).length

let dizin: string

beforeEach(async () => {
  dizin = await mkdtemp(path.join(tmpdir(), 'vh-paylasim-genisletme-'))
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(dizin, { recursive: true, force: true })
})

const paylasimiAc = (kimlik = 'kimlik-genisletme'): void => {
  vi.stubEnv(DERLEME_KIMLIGI_ENV, kimlik)
  vi.stubEnv(DERLEME_DIZINI_ENV, dizin)
}

describe('galeri: üç okuyucu tek paylaşımlı okumadan', () => {
  it('ikinci süreç galeri tablosuna HİÇ istek atmaz; üç çıktı doğrudan okumayla BİREBİR aynı (sıra, kırpma, taslak)', async () => {
    const dogrudan = baglan()
    const beklenen = {
      hepsi: await tumModelGorselleri(dogrudan.istemci),
      seri: await seriGorselYollari(dogrudan.istemci),
      foto: await fotografliModeller(dogrudan.istemci),
    }
    expect(beklenen.seri).toEqual([
      { model_id: 'm-1', yol: 'a/seri-1.webp' },
      { model_id: 'm-2', yol: 'a/seri-2.webp' },
    ])
    expect(beklenen.foto).toEqual(['m-1', 'm-3'])

    paylasimiAc()
    const birinci = baglan()
    const g1 = { hepsi: await tumModelGorselleri(birinci.istemci), seri: await seriGorselYollari(birinci.istemci), foto: await fotografliModeller(birinci.istemci) }
    // İlk süreç galeriyi TEK paylaşımlı okumayla alır (üç ayrı süzgeçli okuma değil): tek sayfa, tek istek.
    expect(sayi(birinci.istekler, 'katalog_model_gorsel')).toBe(1)

    const ikinci = baglan()
    const g2 = { hepsi: await tumModelGorselleri(ikinci.istemci), seri: await seriGorselYollari(ikinci.istemci), foto: await fotografliModeller(ikinci.istemci) }
    expect(ikinci.istekler).toEqual([])
    expect(g1).toEqual(beklenen)
    expect(g2).toEqual(beklenen)
  })

  it('paylaşım KAPALIYKEN (çalışma anı) seri ve fotoğraf okuyucuları kendi dar süzgeçli sorgusunu atar (davranış değişmez)', async () => {
    const db = baglan()
    await seriGorselYollari(db.istemci)
    await fotografliModeller(db.istemci)
    const suzgecler = db.cagrilar.flatMap((c) => c.suzgecler.filter((s) => s.kolon === 'foto_turu').map((s) => s.deger))
    expect(suzgecler.sort()).toEqual(['model', 'seri'])
  })
})

describe('hız kademeleri: işçiler arası bir kez', () => {
  it('ikinci süreç kademe tablosuna HİÇ istek atmaz; harita (sıra, egri_pq/pw, taslak dışı) doğrudan okumayla BİREBİR aynı', async () => {
    const beklenen = await tumModelKademeleri(baglan().istemci)
    expect(beklenen.get('m-1')?.map((k) => k.kademe_no)).toEqual([1, 2])
    expect(beklenen.get('m-2')?.map((k) => k.id)).toEqual(['kd-3'])

    paylasimiAc()
    const birinci = baglan()
    const k1 = await tumModelKademeleri(birinci.istemci)
    const ikinci = baglan()
    const k2 = await tumModelKademeleri(ikinci.istemci)
    expect(sayi(birinci.istekler, 'katalog_model_kademe')).toBeGreaterThan(0)
    expect(ikinci.istekler).toEqual([])
    expect(k1).toEqual(beklenen)
    expect(k2).toEqual(beklenen)
    expect(k2.get('m-1')?.find((k) => k.kademe_no === 2)?.egri_pq).toEqual([[1, 2]])
  })
})

describe('kategori ağacı: anlık görüntüyle aynı satırlar', () => {
  it('vitrin ağacı paylaşımlı okumayla doğrudan okumayla AYNI; ikinci süreç istek atmaz; ağacı kuran kiracılı (panel) çağrı kendi sorgusunu atar', async () => {
    const beklenen = await kategoriAgaci(baglan().istemci)
    expect(beklenen.map((d) => d.kod)).toEqual(['a'])
    expect(beklenen[0]?.cocuklar.map((d) => d.kod)).toEqual(['a2', 'b'])

    paylasimiAc()
    const birinci = baglan()
    const a1 = await kategoriAgaci(birinci.istemci)
    const ikinci = baglan()
    const a2 = await kategoriAgaci(ikinci.istemci)
    expect(ikinci.istekler).toEqual([])
    expect(a1).toEqual(beklenen)
    expect(a2).toEqual(beklenen)

    // Panel çağrısı (kiracı verilir) paylaşıma girmez: kendi kiracılı sorgusu.
    const panel = baglan()
    await kategoriAgaci(panel.istemci, 'kiraci-1')
    expect(sayi(panel.istekler, 'katalog_kategori')).toBeGreaterThan(0)
  })
})

describe('model özeti: tam satırlardan türetilir', () => {
  it('paylaşım açıkken özet AYRI okunmaz (yalnız tam satır okuması); aileModelleri çıktısı doğrudan servisle BİREBİR aynı; ikinci süreç istek atmaz', async () => {
    const beklenen = await aileModelleri(baglan().istemci, 'a-1')
    expect(beklenen.map((m) => m.sku)).toEqual(['SKU-1', 'SKU-2'])
    expect(beklenen[0]).not.toHaveProperty('hiz_profili') // özet ağır alan taşımaz

    paylasimiAc()
    const birinci = baglan()
    const k1 = derlemeKataloguKur()
    const m1 = await k1.aileModelleri(birinci.istemci, 'a-1')
    // Yalnız TAM kolonlu okuma yapıldı; özet kolonlarına ayrı okuma yok (ağır alan okunur: model-tam tek paylaşım adı).
    const secimler = birinci.cagrilar.filter((c) => c.tablo === 'katalog_model').map((c) => c.secim ?? '')
    expect(secimler.length).toBeGreaterThan(0)
    expect(secimler.every((s) => s.includes('hiz_profili'))).toBe(true)
    expect(m1).toEqual(beklenen)

    const ikinci = baglan()
    const m2 = await derlemeKataloguKur().aileModelleri(ikinci.istemci, 'a-1')
    expect(ikinci.istekler).toEqual([])
    expect(m2).toEqual(beklenen)
  })
})

const aileSatiri = (oz: SatirVerisi): SatirVerisi => ({
  id: 'a', marka_id: 'mk', kategori_id: 'k-1', ust_aile_id: null, kod: 'a', seri_kodu: null, ad_tr: 'A', ad_en: 'A', kisa_ad_tr: null, kisa_ad_en: null, slug_tr: 'a-tr', slug_en: 'a-en',
  aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, olcu_cizimi: null, seri_kaydi: null, sira: 0, tur_sira: 0, durum: 'yayinda', ...ORTAK, ...oz,
})

/** Toplu seri ve marka okumaları için: sıra değerleri (geçerli, 0, kesirli, null), taslak model, modeli olmayan seri, taslak seri. */
const TOPLU_TABLOLAR = (): Record<string, SatirVerisi[]> => ({
  katalog_aile: [
    aileSatiri({ id: 'a-2', kod: 'b', sira: 2, slug_tr: 'b-tr', slug_en: 'b-en', tur_sira: 3 }),
    aileSatiri({ id: 'a-1', kod: 'a', sira: 1, slug_tr: 'a-tr', slug_en: 'a-en' }),
    aileSatiri({ id: 'a-3', kod: 'c', sira: 3, slug_tr: 'c-tr', slug_en: 'c-en' }),
    aileSatiri({ id: 'a-4', kod: 'd', sira: 4, slug_tr: 'd-tr', slug_en: 'd-en', durum: 'taslak' }),
  ],
  katalog_model: [
    model({ id: 'm-5', aile_id: 'a-1', sku: 'SKU-5', slug_tr: 'm5-tr', slug_en: 'm5-en', sira: 2 }),
    model({ id: 'm-1', aile_id: 'a-1', sku: 'SKU-1', slug_tr: 'm1-tr', slug_en: 'm1-en', sira: 1 }),
    model({ id: 'm-2', aile_id: 'a-1', sku: 'SKU-2', slug_tr: 'm2-tr', slug_en: 'm2-en', sira: 0 }),
    model({ id: 'm-3', aile_id: 'a-2', sku: 'SKU-3', slug_tr: 'm3-tr', slug_en: 'm3-en', sira: 1.5 }),
    model({ id: 'm-4', aile_id: 'a-2', sku: 'SKU-4', slug_tr: 'm4-tr', slug_en: 'm4-en', sira: null }),
    model({ id: 'm-6', aile_id: 'a-3', sku: 'SKU-6', slug_tr: 'm6-tr', slug_en: 'm6-en', durum: 'taslak', sira: 1 }),
    model({ id: 'm-7', aile_id: 'a-4', sku: 'SKU-7', slug_tr: 'm7-tr', slug_en: 'm7-en', sira: 1 }),
  ],
})
const topluBaglan = () => sahteVeritabani({ tablolar: TOPLU_TABLOLAR() })
const GRUP = ['a-3', 'a-1', 'a-2', 'a-9']

describe('toplu seri modelleri ve marka serileri: anlık görüntüden türer (ALT-490 b)', () => {
  it('paylaşım AÇIK: çıktı doğrudan servisle BİREBİR aynı (sıra, geçersiz sıra, taslak, modelsiz seri); ikinci süreç istek atmaz', async () => {
    const dogrudan = topluBaglan()
    const beklenenToplu = await topluAileModelleri(dogrudan.istemci, GRUP)
    const beklenenMarka = await markaSerileri(dogrudan.istemci)
    expect(beklenenToplu.modeller.get('a-1')?.map((m) => m.sku)).toEqual(['SKU-1', 'SKU-2', 'SKU-5'])
    expect([...(beklenenToplu.siralar.get('a-1') ?? [])]).toEqual([['m-1', 1], ['m-5', 2]])
    expect(beklenenToplu.siralar.has('a-2')).toBe(false)
    expect(beklenenToplu.modeller.has('a-3')).toBe(false)
    expect(beklenenMarka.map((s) => [s.id, s.model_sayisi])).toEqual([['a-1', 3], ['a-2', 2]])

    paylasimiAc()
    const birinci = topluBaglan()
    const k1 = derlemeKataloguKur()
    expect(await k1.topluAileModelleri(birinci.istemci, GRUP)).toEqual(beklenenToplu)
    expect(await k1.markaSerileri(birinci.istemci)).toEqual(beklenenMarka)
    // Türetme: doğrudan `in(aile_id)` okuması ve gömülü model okuması yok.
    expect(birinci.cagrilar.some((c) => c.suzgecler.some((s) => s.kolon === 'aile_id'))).toBe(false)
    expect(birinci.cagrilar.some((c) => (c.secim ?? '').includes('katalog_model('))).toBe(false)

    const ikinci = topluBaglan()
    const k2 = derlemeKataloguKur()
    expect(await k2.topluAileModelleri(ikinci.istemci, GRUP)).toEqual(beklenenToplu)
    expect(await k2.markaSerileri(ikinci.istemci)).toEqual(beklenenMarka)
    expect(ikinci.istekler).toEqual([])
  })

  it('paylaşım KAPALI (dev/test): türetme yine doğrudan servisle aynı çıktıyı verir', async () => {
    const dogrudan = topluBaglan()
    const beklenenToplu = await topluAileModelleri(dogrudan.istemci, GRUP)
    const beklenenMarka = await markaSerileri(dogrudan.istemci)
    const db = topluBaglan()
    const k = derlemeKataloguKur()
    expect(await k.topluAileModelleri(db.istemci, GRUP)).toEqual(beklenenToplu)
    expect(await k.markaSerileri(db.istemci)).toEqual(beklenenMarka)
  })

  it('tüketici dönen kopyayı bozsa anlık görüntü bozulmaz', async () => {
    const db = topluBaglan()
    const k = derlemeKataloguKur()
    const ilk = await k.topluAileModelleri(db.istemci, GRUP)
    ilk.modeller.get('a-1')?.splice(0)
    const marka = await k.markaSerileri(db.istemci)
    marka.splice(0)
    expect((await k.topluAileModelleri(db.istemci, GRUP)).modeller.get('a-1')).toHaveLength(3)
    expect(await k.markaSerileri(db.istemci)).toHaveLength(2)
  })

  it('anlık görüntü okuması düşerse bugünkü doğrudan okuma yoluna döner', async () => {
    const dogrudan = topluBaglan()
    const beklenen = await topluAileModelleri(dogrudan.istemci, GRUP)
    // İlk model okuması geçici hatayla düşer (anlık görüntü kurulamaz); doğrudan yol kendi okumasını yapar ve doğru çıktıyı verir.
    const db = sahteVeritabani({
      tablolar: TOPLU_TABLOLAR(),
      gecicihatalar: { katalog_model: [{ message: 'geçici', code: '57014' }] },
    })
    const k = derlemeKataloguKur()
    expect(await k.topluAileModelleri(db.istemci, GRUP)).toEqual(beklenen)
  })
})
