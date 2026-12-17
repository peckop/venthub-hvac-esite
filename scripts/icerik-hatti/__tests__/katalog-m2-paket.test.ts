import { describe, expect, it } from 'vitest'

import {
  gorselSatirlari, kategoriSatirlari, modelSatirlari, modelSlug, slugSonekHatalari, teknikDonustur, uygulamaSatirlari,
} from '../katalog-m2-paket-kurallar.mjs'

const medya = (ad: string) => `https://medya.venthub.com.tr/urun/${ad}.webp`

describe('katalog M2 paket kuralları (KTL-141)', () => {
  it('KTL-152: model slug\'ından -p-<sku> soneki soyulur; soneksiz ya da boş adres olduğu gibi kalır; kapı sonekli satırı yakalar', () => {
    expect(modelSlug('/tr/urunler/vortice-lineo-100-260m3h-p-vrt-17160', 'VRT-17160')).toBe('vortice-lineo-100-260m3h')
    expect(modelSlug('/en/products/avens-5a-switch-p-ave-01801', 'AVE-01801')).toBe('avens-5a-switch')
    expect(modelSlug('/tr/urunler/zaten-soneksiz', 'X-1')).toBe('zaten-soneksiz')
    expect(modelSlug(undefined, 'X-1')).toBeNull()
    const katalog = { urun: { 'VRT-1': { f: 's', a: 'A' } } }
    const urun = { sku: 'VRT-1', values: { common: {}, channel_locale_specific: { default: {} } } }
    const r = modelSatirlari([urun], katalog, { model: { 'VRT-1': { tr: '/tr/urunler/ad-p-vrt-1', en: '/en/products/name-p-vrt-1' } } }, {})
    expect([r.satirlar[0].slug_tr, r.satirlar[0].slug_en]).toEqual(['ad', 'name'])
    expect(slugSonekHatalari([{ tablo: 'katalog_model', satirlar: r.satirlar }])).toEqual([])
    expect(slugSonekHatalari([{ tablo: 'katalog_model', satirlar: [{ sku: 'VRT-1', slug_tr: 'ad-p-vrt-1', slug_en: 'name' }] }])).toEqual(['VRT-1.slug_tr'])
    expect(slugSonekHatalari([{ tablo: 'katalog_aile', satirlar: [{ sku: 'VRT-1', slug_tr: 'ad-p-vrt-1' }] }])).toEqual([])
  })

  it('ölçü nesnesini sayıya, metin mantıksalı boolean\'a çevirir; ticari ve adres alanları tekniğe girmez', () => {
    const { teknik } = teknikDonustur(
      { weight_kg: { amount: '3.8000', unit: 'KILOGRAM' }, has_timer: 'false', motor_poles: '2', list_price_eur: '162', adres_tr: '/tr/x', image: 'a.png' },
      { motor_poles: { bicim: 'say' } },
    )
    expect(teknik).toEqual({ weight_kg: 3.8, has_timer: false, motor_poles: 2 })
  })

  it('kaynak etiketi olmayan ve güvenilmez listedeki eğri kademeye girmez', () => {
    const urun = (sku: string, kaynak?: string) => ({
      sku,
      values: { common: { pq_curve: '[[0,10],[5,1]]', ...(kaynak ? { pq_curve_kaynak: kaynak } : {}) }, channel_locale_specific: { default: {} } },
    })
    const katalog = { urun: { A: { f: 's', a: 'A' }, B: { f: 's', a: 'B' }, C: { f: 's', a: 'C' } } }
    const r = modelSatirlari(
      [urun('A', 'kitapcik_grafik'), urun('B'), urun('C', 'kitapcik_tablo')], katalog, { model: {} }, {}, new Set(['C']),
    )
    expect(r.kademeler.map((k: { model_id: { anahtar: string[] } }) => k.model_id.anahtar[0])).toEqual(['A'])
    expect(r.satirlar[1].teknik).toEqual({})
    expect(r.satirlar[2].teknik).toEqual({})
  })

  it('tek metin gelen seri görseli harflerine ayrılmaz; tekrar eden yol bir kez yazılır', () => {
    const katalog = { urun: { A: { f: 's', g: [medya('1')], gs: medya('2') }, B: { f: 's', g: [medya('3')] } }, aile: { s: { g: medya('3') } } }
    const r = gorselSatirlari(['A', 'B'], katalog)
    expect(r.satirlar.map((x) => [x.foto_turu, x.sira])).toEqual([['model', 0], ['seri', 1], ['model', 0]])
    expect(r.atlanan).toEqual([])
  })

  it('1. kademe gruba verilen kategori bağını kurmaz, raporlar', () => {
    const grup = { grup: [{ id: 'konut', sira: 1, tur: [] }, { id: 'nem', sira: 2, tur: [] }] }
    const adres = { kategori: { konut: { tr: '/tr/a', en: '/en/a', baglanti: ['nem'] }, nem: { tr: '/tr/b', en: '/en/b' } } }
    const r = kategoriSatirlari(grup, adres, { dal: {} })
    expect(r.baglanti).toEqual([])
    expect(r.aileBaglanti).toEqual([])
    expect(r.atlanan).toHaveLength(1)
  })

  it('açık etiketi olmayan seriye bölüm kuralından etiket türetilir; açık etiket ve hariç tutma kuralı ezer', () => {
    const uyg = {
      kumeler: {},
      mahaller: [],
      alanlar: [
        { id: 'konut', ad: { tr: 'Konut' }, bolumler: [
          { id: 'b1', ad: { tr: 'B1' }, kural: { etiket: 'konut', tur: ['banyo'] }, icerik: ['banyo'], cikar: ['haric-seri'] },
          { id: 'b2', ad: { tr: 'B2' }, kural: { etiket: 'konut', tur: [] }, icerik: ['elle-seri'], cikar: [] },
        ] },
        { id: 'ofis', ad: { tr: 'Ofis' }, bolumler: [{ id: 'b3', ad: { tr: 'B3' }, kural: { etiket: 'ofis', tur: ['banyo'] }, icerik: [], cikar: [] }] },
      ],
    }
    const aileler = new Set(['turetilen', 'haric-seri', 'acik', 'elle-seri', 'kuralsiz'])
    const kategori = new Map([['turetilen', 'banyo'], ['haric-seri', 'banyo'], ['acik', 'banyo'], ['elle-seri', 'baska'], ['kuralsiz', 'baska']])
    const r = uygulamaSatirlari(uyg, { seri: { acik: ['ofis'] } }, aileler, {}, kategori)
    const cift = r.aileUyg.map((x: { aile_id: { anahtar: string[] }; alan_id: { anahtar: string[] }; kaynak: string }) => `${x.aile_id.anahtar[0]}:${x.alan_id.anahtar[0]}:${x.kaynak}`)
    expect(cift.sort()).toEqual([
      'acik:ofis:design-seri-uygulama-etiket',
      'elle-seri:konut:design-uygulama-kural',
      'haric-seri:ofis:design-uygulama-kural',
      'turetilen:konut:design-uygulama-kural',
      'turetilen:ofis:design-uygulama-kural',
    ])
    // kategori bilgisi verilmeyince (eski çağrı) yalnız bölüm içeriğinden türetilir
    expect(uygulamaSatirlari(uyg, {}, aileler).aileUyg.map((x: { aile_id: { anahtar: string[] } }) => x.aile_id.anahtar[0])).toEqual(['elle-seri'])
  })

  it('kuralı olmayan bölümün türleri kural_tur olur; tür:seri hariç tutulur; etiketsiz seri kalem olur (KTL-162)', () => {
    const uyg = {
      kumeler: {},
      mahaller: [],
      alanlar: [{ id: 'ofis', ad: { tr: 'Ofis' }, bolumler: [
        { id: 'kuralsiz', ad: { tr: 'K' }, icerik: ['cati', 'baca'], cikar: [] },
        { id: 'kanal', ad: { tr: 'N' }, kural: { etiket: 'ofis', tur: ['kanal'] }, icerik: ['kanal', 'hucre'], cikar: ['kanal:radon'] },
      ] }],
    }
    const aileler = new Set(['lineo', 'radon', 'qbk'])
    const kategori = new Map([['lineo', 'kanal'], ['radon', 'kanal'], ['qbk', 'hucre']])
    const r = uygulamaSatirlari(uyg, { seri: { lineo: ['ofis'], radon: ['ofis'] } }, aileler, {}, kategori)
    expect(r.bolum.map((b: { kural_tur: string[] | null }) => b.kural_tur)).toEqual([['cati', 'baca'], ['kanal']])
    expect(r.kalem.map((k: { aile_id: { anahtar: string[] }; haric: boolean }) => `${k.aile_id.anahtar[0]}:${k.haric}`)).toEqual(['qbk:false', 'radon:true'])
  })

  it('sığınak mekân EN adresi yalnız çakışan eski değerdeyse düzeltilir', () => {
    const mahalAdresi = (en: string) => uygulamaSatirlari(
      { kumeler: {}, alanlar: [], mahaller: [{ id: 'siginak', tip: 't', ad: { tr: 'Sığınak' }, adres: { en } }] },
      {}, new Set(),
    ).mahal[0].adres_en
    expect(mahalAdresi('/en/application/shelter-ventilation')).toBe('/en/application/shelter-room-ventilation')
    expect(mahalAdresi('/en/application/bunker')).toBe('/en/application/bunker')
  })
})
