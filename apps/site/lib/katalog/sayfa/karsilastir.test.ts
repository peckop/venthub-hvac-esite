import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAileAgir, KatalogKategori, KatalogMarka, KatalogMarkaSerisi, KatalogModel, KatalogModelGorsel, KatalogModelKademe } from '@/lib/services/katalog/tipler'
import { KARSILASTIR_ADAY_EN_COK, birimAyir, sonBirimAyir, karsilastirEgrileri, karsilastirVerisi, skulerAyikla, type KarsilastirYukleyicileri } from './karsilastir'
import type { ModelEtiketleri } from './model-sayfasi'

/**
 * URN-270 (KS-5, KS-6, KS-7): karşılaştır verisi. Sahte olan yalnız okumalar; kural, rota tablosu ve ürün sayfasının teknik grup biçimi GERÇEKTİR.
 */

const ETIKET: ModelEtiketleri = { evet: 'Evet', hayir: 'Hayır', hiz: (n) => `${n}. hız` }

const model = (ek: Partial<KatalogModel>): KatalogModel => ({
  id: 'm-1',
  aile_id: 'a-lq',
  sku: 'VRT-1',
  model_kodu: null,
  ad_tr: 'Lineo A · Quiet',
  ad_en: 'Lineo A EN · Quiet',
  kisa_aciklama_tr: null,
  kisa_aciklama_en: null,
  slug_tr: 'lineo-a',
  slug_en: 'lineo-a-en',
  teknik: { max_absorbed_power_w: 27, max_delivery_m3h: 260, pq_curve: '[[0, 150], [130, 75], [260, 1]]' },
  teklif_modu: true,
  ekstra: null,
  kontrol: null,
  hiz_profili: null,
  isi_egrisi: null,
  ...ek,
})

const A = model({})
const B = model({ id: 'm-2', sku: 'VRT-2', ad_tr: 'Lineo B', ad_en: 'Lineo B EN', slug_tr: 'lineo-b', slug_en: 'lineo-b-en', teknik: { max_absorbed_power_w: 35, max_delivery_m3h: 320, pq_curve: '[[0, 200], [320, 2]]' } })
const C = model({ id: 'm-3', sku: 'VRT-3', ad_tr: 'Lineo C', ad_en: 'Lineo C EN', slug_tr: 'lineo-c', slug_en: 'lineo-c-en', teknik: { max_absorbed_power_w: 27 } })
const DIGER = model({ id: 'm-4', sku: 'SEA-1', aile_id: 'a-baska', ad_tr: 'Baska Grup', ad_en: 'Other Group', slug_tr: 'baska', slug_en: 'other' })

// KTL-391: markasız seride `marka_id` boştur; veri tipi yenilenene dek fikstür boş kimliği de kabul eder.
const seri = (id: string, kategori: string, ek: Partial<Omit<KatalogMarkaSerisi, 'marka_id'>> & { marka_id?: string | null } = {}): KatalogMarkaSerisi => ({
  id, marka_id: 'mk-1', kategori_id: kategori, ust_aile_id: null, kisa_ad_kayit: null, kod: id, seri_kodu: null, ad_tr: 'Lineo Quiet Serisi', ad_en: 'Lineo Quiet Series',
  kisa_ad_tr: 'Lineo Quiet', kisa_ad_en: 'Lineo Quiet', slug_tr: `${id}-tr`, slug_en: `${id}-en`, aciklama_tr: null, aciklama_en: null,
  kapak_gorsel_yol: 'https://medya.example/seri.webp', sira: 1, model_sayisi: 3, ...ek,
} as KatalogMarkaSerisi)
const MARKA = { id: 'mk-1', kod: 'vortice', slug: 'vortice', ad: 'Vortice', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null, yetkili_distributor: false, web_url: null, logo_yol: null, foto_yollari: [], sira: 1 } as KatalogMarka
const kat = (ek: Partial<KatalogKategori>): KatalogKategori => ({
  id: 'k', ust_id: null, kademe: 1, kod: 'k', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'K', ad_en: 'K', kisa_ad_tr: null, kisa_ad_en: null,
  ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 1, ...ek,
})
const AGAC: KategoriDugumu[] = [
  { ...kat({ id: 'k-fan', kod: 'fan', ad_tr: 'Konut Havalandırma', ad_en: 'Residential', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products' }), cocuklar: [{ ...kat({ id: 'k-kanal', ust_id: 'k-fan', kademe: 2, kod: 'kanal', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'Duct Fans', slug_tr: 'kanal-tipi-fanlar', slug_en: 'duct-fans' }), cocuklar: [] }] },
  { ...kat({ id: 'k-isitma', kod: 'isitma', ad_tr: 'Isıtma', ad_en: 'Heating', slug_tr: 'isitma', slug_en: 'heating' }), cocuklar: [{ ...kat({ id: 'k-perde', ust_id: 'k-isitma', kademe: 2, kod: 'perde', slug_tr: 'perde', slug_en: 'curtain' }), cocuklar: [] }] },
]
const SERILER = [seri('a-lq', 'k-kanal', { slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-inline-duct-fans' }), seri('a-baska', 'k-perde')]

const SOZLUK = {
  gruplar: [{ id: 'g-1', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 1 }],
  ozellikler: [
    { id: 'o-1', anahtar: 'max_absorbed_power_w', etiket_tr: 'Güç', etiket_en: 'Power', grup: 'elektrik', birim: 'W', bicim: null, sira: 1 },
    { id: 'o-2', anahtar: 'max_delivery_m3h', etiket_tr: 'Debi', etiket_en: 'Airflow', grup: 'elektrik', birim: 'm³/h', bicim: null, sira: 2 },
  ],
  degerler: [],
}

function yukleyiciler(ek: Partial<KarsilastirYukleyicileri> = {}): KarsilastirYukleyicileri {
  const hepsi = [A, B, C, DIGER]
  return {
    model: async (sku) => hepsi.find((m) => m.sku === sku) ?? null,
    seriler: async () => SERILER,
    seriAgir: async () => null,
    markalar: async () => [MARKA],
    kategoriAgaci: async () => AGAC,
    gorseller: async () => [],
    kademeler: async () => [],
    ozellikSozlugu: async () => SOZLUK,
    aileModelleri: async () => [A, B, C],
    ...ek,
  }
}

describe('skulerAyikla', () => {
  it('büyük harfe çevirir, tekilleştirir, virgül ve boşlukla ayırır, en çok 4 alır, bozuk biçimi eler', () => {
    expect(skulerAyikla('vrt-1, VRT-1 vrt-2,,vrt-3,vrt-4,vrt-5')).toEqual(['VRT-1', 'VRT-2', 'VRT-3', 'VRT-4'])
    expect(skulerAyikla("VRT-1,<script>,a'b,../x")).toEqual(['VRT-1'])
    expect(skulerAyikla(null)).toEqual([])
    expect(skulerAyikla('')).toEqual([])
  })

  it('KS-6: aday sınırı verilirse 8 koda kadar alınır (varsayılan 4 değişmez)', () => {
    const ham = 'a1,a2,a3,a4,a5,a6,a7,a8,a9,a10'
    expect(skulerAyikla(ham)).toHaveLength(4)
    expect(skulerAyikla(ham, KARSILASTIR_ADAY_EN_COK)).toHaveLength(8)
  })
})

describe('karsilastirVerisi', () => {
  it('URN-387 K5: faz "1~"/"3~", çap "100" + birim "mm" (prototip: hücrede yalnız sayı); fazAdlari/capOnEki verilirse eski biçim', async () => {
    const sozluk = {
      ...SOZLUK,
      ozellikler: [
        { id: 'o-3', anahtar: 'phase', etiket_tr: 'Faz', etiket_en: 'Phase', grup: 'elektrik', birim: '', bicim: null, sira: 3 },
        { id: 'o-4', anahtar: 'diameter_mm', etiket_tr: 'Çap', etiket_en: 'Diameter', grup: 'elektrik', birim: 'mm', bicim: null, sira: 4 },
      ],
    }
    const p1 = model({ teknik: { phase: 1, diameter_mm: 100 } })
    const p3 = model({ id: 'm-2', sku: 'VRT-2', teknik: { phase: '3', diameter_mm: 125 } })
    const y = yukleyiciler({ ozellikSozlugu: async () => sozluk, model: async (s) => (s === 'VRT-1' ? p1 : p3) })
    const etiket: ModelEtiketleri = { ...ETIKET, fazAdlari: { mono: 'Monofaze', tri: 'Trifaze' }, capOnEki: '\u00D8' }
    const v = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', y, etiket)
    expect(v.satirlar.map((s) => [s.ad, s.degerler])).toEqual([['Faz', ['Monofaze', 'Trifaze']], ['Çap', ['\u00D8100 mm', '\u00D8125 mm']]])
    const ham = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', y, ETIKET)
    expect(ham.satirlar.find((s) => s.ad === 'Çap')?.degerler).toEqual(['100', '125'])
    expect(ham.satirlar.find((s) => s.ad === 'Çap')?.birim).toBe('mm')
    expect(ham.satirlar.find((s) => s.ad === 'Faz')?.degerler).toEqual(['1~', '3~'])
  })

  it('KS-14/KS-12 (OPS 23 Aralık): Genel (Marka, Ürün, Ürün türü) başta, boyut grubunda harf harf ölçüler (URN-447: çizim yoksa adıyla), sonda Diğer özellikler; değeri olmayan satır YOK', async () => {
    const agac = AGAC.map((k) => ({ ...k, cocuklar: k.cocuklar.map((c) => (c.id === 'k-kanal' ? { ...c, kod: 'duct-fans' } : c)) }))
    const sozluk = {
      gruplar: [{ id: 'g-1', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 1 }],
      ozellikler: [
        { id: 'o-1', anahtar: 'max_delivery_m3h', etiket_tr: 'Debi', etiket_en: 'Airflow', grup: 'elektrik', birim: 'm³/h', bicim: null, sira: 1 },
        { id: 'o-2', anahtar: 'erp_compliant', etiket_tr: 'ErP uyumu', etiket_en: 'ErP compliant', grup: 'elektrik', birim: '', bicim: null, sira: 2 },
        { id: 'o-3', anahtar: 'size_a_mm', etiket_tr: 'Ölçü A', etiket_en: 'Dimension A', grup: 'elektrik', birim: 'mm', bicim: null, sira: 3 },
        { id: 'o-4', anahtar: 'electrical_protection_class', etiket_tr: 'Elektriksel koruma sınıfı', etiket_en: 'Electrical protection class', grup: 'elektrik', birim: '', bicim: null, sira: 4 },
      ],
      degerler: [],
    }
    const m1 = model({ teknik: { max_delivery_m3h: 260, erp_compliant: true, size_a_mm: 210, size_b_mm: 150 } })
    const m2 = model({ id: 'm-2', sku: 'VRT-2', teknik: { max_delivery_m3h: 320, erp_compliant: false, size_a_mm: 230, size_b_mm: 150 } })
    const y = yukleyiciler({ kategoriAgaci: async () => agac, ozellikSozlugu: async () => sozluk, model: async (s) => (s === 'VRT-1' ? m1 : m2) })
    const etiket: ModelEtiketleri = { ...ETIKET, karsilastirAdlari: { genel: 'Genel', marka: 'Marka', urun: 'Ürün', tur: 'Ürün türü', olcuHarf: 'Ölçü {harf}', diger: 'Diğer özellikler' } }
    const v = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', y, etiket)
    const grupSirasi = [...new Set(v.satirlar.map((s) => s.grup))]
    expect(grupSirasi[0]).toBe('Genel')
    expect(grupSirasi.at(-1)).toBe('Çalışma koşulu')
    expect(v.satirlar.filter((s) => s.grup === 'Genel').map((s) => [s.ad, s.degerler])).toEqual([
      ['Marka', ['Vortice', 'Vortice']],
      ['Ürün', ['Vortice Lineo Quiet', 'Vortice Lineo Quiet']], // URN-387: prototip konumAd (marka + kısa ad)
      ['Ürün türü', ['Kanal Tipi Fanlar', 'Kanal Tipi Fanlar']],
    ])
    // URN-447: çizimi olmayan seride her harf kendi satırıdır, boyut grubunda; "Diğer özellikler"de ikinci kez yazılmaz.
    expect(v.satirlar.filter((s) => s.grup === 'Boyut ve ağırlık')).toEqual([
      { grup: 'Boyut ve ağırlık', ad: 'Ölçü A', birim: 'mm', degerler: ['210', '230'] },
      { grup: 'Boyut ve ağırlık', ad: 'Ölçü B', birim: 'mm', degerler: ['150', '150'] },
    ])
    expect(v.olcu).toMatchObject({ grup: 'Boyut ve ağırlık', bolumler: [], cizimYok: 'seri' })
    expect(v.satirlar.some((s) => s.grup === 'Diğer özellikler')).toBe(false)
    // URN-339: ErP uyumu türün teknik listesinde (Çalışma koşulu).
    expect(v.satirlar.find((s) => s.ad === 'ErP uyumu')).toMatchObject({ grup: 'Çalışma koşulu', degerler: ['Evet', null] })
    // Elektriksel koruma sınıfı hiçbir modelde yok: satır uydurulmaz.
    expect(v.satirlar.some((s) => s.ad === 'Elektriksel koruma sınıfı')).toBe(false)
    // Adlar verilmezse (eski çağıran) yeni satırlar çizilmez.
    const eski = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', y, ETIKET)
    expect(eski.satirlar.some((s) => s.grup === 'Genel' || s.grup === 'Boyut ve ağırlık')).toBe(false)
    expect(eski.olcu).toBeUndefined()
  })

  it('KTL-391: markasız seri (marka_id boş) düşmez: model karşılaştırılır, marka alanı ve Marka satırı yazılmaz, Ürün satırı yalnız seri kısa adıdır (uydurma marka yok)', async () => {
    const markasiz = [seri('a-lq', 'k-kanal', { marka_id: null, slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-inline-duct-fans' })]
    const etiket: ModelEtiketleri = { ...ETIKET, karsilastirAdlari: { genel: 'Genel', marka: 'Marka', urun: 'Ürün', tur: 'Ürün türü', olcuHarf: 'Ölçü {harf}', diger: 'Diğer özellikler' } }
    const v = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', yukleyiciler({ seriler: async () => markasiz }), etiket)
    expect(v.modeller.map((m) => m.sku)).toEqual(['VRT-1', 'VRT-2'])
    expect(v.modeller.every((m) => m.marka === undefined)).toBe(true)
    expect(v.satirlar.some((s) => s.ad === 'Marka')).toBe(false)
    expect(v.satirlar.find((s) => s.ad === 'Ürün')?.degerler).toEqual(['Lineo Quiet', 'Lineo Quiet'])
    const markali = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', yukleyiciler(), etiket)
    expect(markali.modeller.map((m) => m.marka)).toEqual(['Vortice', 'Vortice'])
  })

  it('KS-14 (prototip Karsilastir.dc.html:86): Diğer özellikler grubunda "Sensörler" satırı; sensör adları sonek atılıp virgülle birleşir, false olan sensör sayılmaz, sensörü olmayan modelde hücre boş, hiçbir modelde yoksa satır YOK', async () => {
    const agac = AGAC.map((k) => ({ ...k, cocuklar: k.cocuklar.map((c) => (c.id === 'k-kanal' ? { ...c, kod: 'duct-fans' } : c)) }))
    const sozluk = {
      gruplar: [{ id: 'g-1', kod: 'diger', etiket_tr: 'Diğer', etiket_en: 'Other', sira: 1 }],
      ozellikler: [
        { id: 'o-1', anahtar: 'co2_sensor', etiket_tr: 'CO₂ sensörü', etiket_en: 'CO₂ sensor', grup: 'diger', birim: '', bicim: 'evet', sira: 1 },
        { id: 'o-2', anahtar: 'temp_sensor', etiket_tr: 'Sıcaklık sensörü', etiket_en: 'Temperature sensor', grup: 'diger', birim: '', bicim: 'evet', sira: 2 },
        { id: 'o-3', anahtar: 'voc_sensor', etiket_tr: 'VOC sensörü', etiket_en: 'VOC sensor', grup: 'diger', birim: '', bicim: 'evet', sira: 3 },
      ],
      degerler: [],
    }
    const m1 = model({ teknik: { co2_sensor: true, temp_sensor: true, voc_sensor: false } })
    const m2 = model({ id: 'm-2', sku: 'VRT-2', teknik: { max_delivery_m3h: 320 } })
    const y = yukleyiciler({ kategoriAgaci: async () => agac, ozellikSozlugu: async () => sozluk, model: async (s) => (s === 'VRT-1' ? m1 : m2) })
    const etiket: ModelEtiketleri = { ...ETIKET, karsilastirAdlari: { genel: 'Genel', marka: 'Marka', urun: 'Ürün', tur: 'Ürün türü', olcuHarf: 'Ölçü {harf}', diger: 'Diğer özellikler', sensorler: 'Sensörler' } }
    const tr = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', y, etiket)
    expect(tr.satirlar.find((s) => s.ad === 'Sensörler')).toEqual({ grup: 'Diğer özellikler', ad: 'Sensörler', degerler: ['CO₂, Sıcaklık', null] })
    const en = await karsilastirVerisi(['VRT-1'], 'en', y, { ...etiket, karsilastirAdlari: { ...etiket.karsilastirAdlari!, sensorler: 'Sensors' } })
    expect(en.satirlar.find((s) => s.ad === 'Sensors')?.degerler).toEqual(['CO₂, Temperature'])
    const yok = await karsilastirVerisi(['VRT-2'], 'tr', y, etiket)
    expect(yok.satirlar.some((s) => s.ad === 'Sensörler')).toBe(false)
    // Adı verilmeyen eski çağıranda satır çizilmez.
    const eski = await karsilastirVerisi(['VRT-1'], 'tr', y, { ...etiket, karsilastirAdlari: { genel: 'Genel', marka: 'Marka', urun: 'Ürün', tur: 'Ürün türü', olcuHarf: 'Ölçü {harf}', diger: 'Diğer özellikler' } })
    expect(eski.satirlar.some((s) => s.ad === 'Sensörler')).toBe(false)
  })

  it('OPS 24 Aralık (prototip Karsilastir.dc.html:78-86): Karşılaştır tablosunda "Elektriksel koruma sınıfı" Diğer özellikler grubunda ve "En düşük çalışma sıcaklığı" ayrıca çizilir; model sayfasının tek sıcaklık aralığı değişmez', async () => {
    const agac = AGAC.map((k) => ({ ...k, cocuklar: k.cocuklar.map((c) => (c.id === 'k-kanal' ? { ...c, kod: 'duct-fans' } : c)) }))
    const sozluk = {
      gruplar: [{ id: 'g-1', kod: 'ortam', etiket_tr: 'Ortam', etiket_en: 'Environment', sira: 1 }],
      ozellikler: [
        { id: 'o-1', anahtar: 'min_operating_temperature_c', etiket_tr: 'En düşük çalışma sıcaklığı', etiket_en: 'Minimum operating temperature', grup: 'ortam', birim: '°C', bicim: null, sira: 1 },
        { id: 'o-2', anahtar: 'max_operating_temperature_c', etiket_tr: 'En yüksek çalışma sıcaklığı', etiket_en: 'Maximum operating temperature', grup: 'ortam', birim: '°C', bicim: null, sira: 2 },
        { id: 'o-3', anahtar: 'electrical_protection_class', etiket_tr: 'Elektriksel koruma sınıfı', etiket_en: 'Electrical protection class', grup: 'ortam', birim: '', bicim: null, sira: 3 },
      ],
      degerler: [],
    }
    const m1 = model({ teknik: { min_operating_temperature_c: -25, max_operating_temperature_c: 50, electrical_protection_class: 'Class II' } })
    const m2 = model({ id: 'm-2', sku: 'VRT-2', teknik: { min_operating_temperature_c: -10, max_operating_temperature_c: 40, electrical_protection_class: 'Class I' } })
    const y = yukleyiciler({ kategoriAgaci: async () => agac, ozellikSozlugu: async () => sozluk, model: async (s) => (s === 'VRT-1' ? m1 : m2) })
    const etiket: ModelEtiketleri = { ...ETIKET, karsilastirAdlari: { genel: 'Genel', marka: 'Marka', urun: 'Ürün', tur: 'Ürün türü', olcuHarf: 'Ölçü {harf}', diger: 'Diğer özellikler' } }
    const v = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', y, etiket)
    const sat = (ad: string) => v.satirlar.find((s) => s.ad === ad)
    expect(sat('Elektriksel koruma sınıfı')).toMatchObject({ grup: 'Diğer özellikler', degerler: ['Class II', 'Class I'] })
    expect(sat('En düşük çalışma sıcaklığı')?.grup).toBe('Diğer özellikler')
    expect(sat('En düşük çalışma sıcaklığı')?.degerler.every((d) => d !== null)).toBe(true)
    // Aralık satırı (URN-350) Çalışma koşulu'nda kalır.
    expect(sat('Çalışma sıcaklığı')?.grup).toBe('Çalışma koşulu')
    const sirasi = v.satirlar.filter((s) => s.grup === 'Diğer özellikler').map((s) => s.ad)
    expect(sirasi.indexOf('Elektriksel koruma sınıfı')).toBeLessThan(sirasi.indexOf('En düşük çalışma sıcaklığı'))
    // Adlar verilmezse (eski çağıran) satır eski yerinde kalır.
    const eski = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', y, ETIKET)
    expect(eski.satirlar.find((s) => s.ad === 'Elektriksel koruma sınıfı')?.grup).toBe('Çalışma koşulu')
  })

  it('URN-338: Karşılaştır aynı teknik tablosunu kullanır; ikinci paket satırları (frekans, iki sıcaklık, SEC, motor ömrü) değeri olan modelde dolu, olmayanda boş', async () => {
    const agac = AGAC.map((k) => ({ ...k, cocuklar: k.cocuklar.map((c) => (c.id === 'k-kanal' ? { ...c, kod: 'duct-fans' } : c)) }))
    const sozluk = {
      gruplar: [{ id: 'g-1', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 1 }],
      ozellikler: [{ id: 'o-1', anahtar: 'voltage_v', etiket_tr: 'Gerilim', etiket_en: 'Voltage', grup: 'elektrik', birim: 'V', bicim: null, sira: 1 }],
      degerler: [],
    }
    const m1 = model({ teknik: { voltage_v: 230, frequency_hz: 50, frequency_alt_hz: 60, max_operating_temperature_c: 120, max_ambient_temp_c: 40, sec_kwh_m2_yil: -5.5, motor_life_h: 30000 } })
    const m2 = model({ id: 'm-2', sku: 'VRT-2', teknik: { voltage_v: 230, frequency_hz: 50 } })
    const y = yukleyiciler({ kategoriAgaci: async () => agac, ozellikSozlugu: async () => sozluk, model: async (s) => (s === 'VRT-1' ? m1 : m2) })
    const v = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', y, ETIKET)
    const satir = (ad: string) => v.satirlar.find((s) => s.ad === ad)?.degerler
    // URN-405 (OPS kararı: prototip Karsilastir.dc.html:82-85 kazanır, URN-398'in Besleme gizlemesi geri alındı): Besleme satırı çizilir, besleme değeri olan modelde Gerilim satırı yazılmaz (kesişim 0).
    expect(satir('Besleme')).toEqual(['230 V · 50/60 Hz', '230 V · 50 Hz'])
    expect(v.satirlar.some((s) => s.ad === 'Gerilim')).toBe(false)
    expect(v.satirlar.some((s) => s.ad === 'Frekans')).toBe(false)
    expect(satir('En yüksek çalışma sıcaklığı')).toBeUndefined()
    expect(satir('Çalışma sıcaklığı')).toEqual(['40 °C (en yüksek 120 °C)', null])
    expect(satir('SEC (ortalama iklim)')).toEqual(['-5,5', null])
    expect(satir('Motor ömrü')).toEqual(['30.000', null])
  })

  it('URN-330: teknikte ölçü yoksa Ölçüler satırı serinin ölçü çizimi tablosundan (model sayfasıyla aynı kaynak); tabloda kaydı olmayan modelde null, çizimi olmayan seride satır YOK', async () => {
    const olcuCizimi = { harf: ['A', 'B', 'C', 'D', 'E'], olcu: { 'VRT-1': { A: 159, B: '160', C: 100, D: 47, E: 99 } }, birim: 'mm' }
    const etiket: ModelEtiketleri = { ...ETIKET, karsilastirAdlari: { genel: 'Genel', marka: 'Marka', urun: 'Ürün', tur: 'Ürün türü', olcuHarf: 'Ölçü {harf}', diger: 'Diğer özellikler' } }
    // Ölçü çizimi liste okumasından değil, serinin ağır alanlarının kimlikle okumasından gelir (ALT-460).
    const serilerle = (cizim: unknown): Partial<KarsilastirYukleyicileri> => ({ seriAgir: async (id) => (id === 'a-lq' ? { olcu_cizimi: cizim as KatalogAileAgir['olcu_cizimi'], seri_kaydi: null } : null) })
    const v = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', yukleyiciler(serilerle(olcuCizimi)), etiket)
    const olculer = (x: typeof v) => x.satirlar.filter((s) => s.ad.startsWith('Ölçü ')).map((s) => [s.ad, s.birim, ...s.degerler])
    expect(olculer(v)).toEqual([['Ölçü A', 'mm', '159', null], ['Ölçü B', 'mm', '160', null], ['Ölçü C', 'mm', '100', null], ['Ölçü D', 'mm', '47', null], ['Ölçü E', 'mm', '99', null]])
    const en = await karsilastirVerisi(['VRT-1'], 'en', yukleyiciler(serilerle(olcuCizimi)), etiket)
    expect(en.satirlar.filter((s) => s.grup === 'Size and weight')).toHaveLength(5)
    const yok = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', yukleyiciler(), etiket)
    expect(olculer(yok)).toEqual([])
    expect(yok.olcu).toBeUndefined()
    // Teknikte size_<harf>_mm varsa aynı harfte o kazanır; çizimdeki kalan harfler yine yazılır (URN-387 K4: prototip bütün harfleri yazar).
    const teknikli = model({ teknik: { size_a_mm: 210 } })
    const t = await karsilastirVerisi(['VRT-1'], 'tr', yukleyiciler({ ...serilerle(olcuCizimi), model: async () => teknikli }), etiket)
    expect(olculer(t).map((s) => s[2])).toEqual(['210', '160', '100', '47', '99'])
  })

  it('URN-447: çizimi kayıtlı modellerde ölçüler tabloya değil çizim bölümüne gider; Ağırlık bölümden sonra diye işaretlenir, ayrı çizim ya da farklı ölçü "aynı" sayılmaz', async () => {
    const agac = AGAC.map((k) => ({ ...k, cocuklar: k.cocuklar.map((c) => (c.id === 'k-kanal' ? { ...c, kod: 'duct-fans' } : c)) }))
    const sozluk = {
      gruplar: [{ id: 'g-1', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 1 }],
      ozellikler: [
        { id: 'o-1', anahtar: 'weight_kg', etiket_tr: 'Ağırlık', etiket_en: 'Weight', grup: 'elektrik', birim: 'kg', bicim: null, sira: 1 },
        { id: 'o-2', anahtar: 'size_a_mm', etiket_tr: 'Ölçü A', etiket_en: 'Dimension A', grup: 'elektrik', birim: 'mm', bicim: null, sira: 2 },
      ],
      degerler: [],
    }
    const etiket: ModelEtiketleri = { ...ETIKET, karsilastirAdlari: { genel: 'Genel', marka: 'Marka', urun: 'Ürün', tur: 'Ürün türü', olcuHarf: 'Ölçü {harf}', diger: 'Diğer özellikler' } }
    const m1 = model({ teknik: { weight_kg: 3, size_a_mm: 210 } })
    const m2 = model({ id: 'm-2', sku: 'VRT-2', teknik: { weight_kg: 3, size_a_mm: 210 } })
    const cizim = (b2: number, ayri = false) => ({
      harf: ['A', 'B'],
      olcu: { 'VRT-1': { B: 1 }, 'VRT-2': { B: b2 } },
      cizim: [{ gorsel: 'https://medya.example/1.png', modeller: ayri ? ['VRT-1'] : [] }, ...(ayri ? [{ gorsel: 'https://medya.example/2.png', modeller: ['VRT-2'] }] : [])],
    })
    const oku = (c: unknown) =>
      karsilastirVerisi(
        ['VRT-1', 'VRT-2'],
        'tr',
        yukleyiciler({ kategoriAgaci: async () => agac, ozellikSozlugu: async () => sozluk, model: async (s) => (s === 'VRT-1' ? m1 : m2), seriAgir: async () => ({ olcu_cizimi: c as KatalogAileAgir['olcu_cizimi'], seri_kaydi: null }) }),
        etiket,
      )
    const v = await oku(cizim(1))
    expect(v.satirlar.filter((s) => s.grup === 'Boyut ve ağırlık' || s.ad.startsWith('Ölçü'))).toEqual([{ grup: 'Boyut ve ağırlık', ad: 'Ağırlık', birim: 'kg', degerler: ['3', '3'], olcudenSonra: true }])
    expect(v.olcu).toMatchObject({ grup: 'Boyut ve ağırlık', sira: 1, cizimsiz: [] })
    expect(v.olcu?.cizimYok).toBeUndefined()
    expect(v.olcu?.bolumler[0]).toMatchObject({ uye: [0, 1], seriAdi: 'Vortice Lineo Quiet', satirlar: [{ harf: 'A', degerler: ['210', '210'] }, { harf: 'B', degerler: ['1', '1'] }] })
    expect(v.farkYok).toBe(true)
    expect((await oku(cizim(2))).farkYok).toBe(false)
    const ayri = await oku(cizim(1, true))
    expect(ayri.olcu?.bolumler.map((b) => b.uye)).toEqual([[0], [1]])
    expect(ayri.farkYok).toBe(false)
  })

  it('URN-447: "Çalışma sıcaklığı" tek satırdır: bir modelde ortam, ötekinde en yüksek çalışma değeri kayıtlı olsa da aynı satırda yan yana durur', async () => {
    const agac = AGAC.map((k) => ({ ...k, cocuklar: k.cocuklar.map((c) => (c.id === 'k-kanal' ? { ...c, kod: 'duct-fans' } : c)) }))
    const m1 = model({ teknik: { max_operating_temperature_c: 40 } })
    const m2 = model({ id: 'm-2', sku: 'VRT-2', teknik: { max_ambient_temp_c: 50 } })
    const y = yukleyiciler({ kategoriAgaci: async () => agac, model: async (s) => (s === 'VRT-1' ? m1 : m2) })
    for (const [dil, ad] of [['tr', 'Çalışma sıcaklığı'], ['en', 'Operating temperature']] as const) {
      const v = await karsilastirVerisi(['VRT-1', 'VRT-2'], dil, y, ETIKET)
      // Bağımsız okuma: iki ayrı büyüklük niteliksiz yan yana durmaz; her hücre kendi büyüklüğünü söyler.
      const sicaklik = v.satirlar.filter((s) => s.ad === ad)
      expect(sicaklik.map((s) => s.degerler)).toEqual([dil === 'tr' ? ['40 °C (en yüksek)', '50 °C (ortam)'] : ['40 °C (max)', '50 °C (ambient)']])
    }
  })

  it('ALT-460: ağır alan yalnız ölçü satırı çizilecekse ve seçilen modelin KENDİ serisi için okunur (kimlikle, model başına); etiket ya da seri yoksa hiç okunmaz', async () => {
    const istenen: string[] = []
    const kayitli = (ek: Partial<KarsilastirYukleyicileri> = {}) => yukleyiciler({ seriAgir: async (id) => { istenen.push(id); return null }, ...ek })
    const etiket: ModelEtiketleri = { ...ETIKET, karsilastirAdlari: { genel: 'Genel', marka: 'Marka', urun: 'Ürün', tur: 'Ürün türü', olcuHarf: 'Ölçü {harf}', diger: 'Diğer özellikler' } }
    await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', kayitli(), etiket)
    expect(istenen).toEqual(['a-lq', 'a-lq'])
    istenen.length = 0
    await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', kayitli(), ETIKET)
    expect(istenen).toEqual([])
    await karsilastirVerisi(['VRT-1'], 'tr', kayitli({ seriler: async () => [] }), etiket)
    expect(istenen).toEqual([])
  })

  it('URN-387 K3: boyut grubunda Ölçüler satırı Kanal çapı ve Pervane çapından sonra, Ağırlık\'tan ÖNCE durur (prototip sözlük sırası); Ağırlık yoksa sonda', async () => {
    const agac = AGAC.map((k) => ({ ...k, cocuklar: k.cocuklar.map((c) => (c.id === 'k-kanal' ? { ...c, kod: 'duct-fans' } : c)) }))
    const sozluk = {
      gruplar: [{ id: 'g-1', kod: 'boyut', etiket_tr: 'Boyut', etiket_en: 'Size', sira: 1 }],
      ozellikler: [
        { id: 'o-1', anahtar: 'diameter_mm', etiket_tr: 'Çap', etiket_en: 'Diameter', grup: 'boyut', birim: 'mm', bicim: null, sira: 1 },
        { id: 'o-2', anahtar: 'weight_kg', etiket_tr: 'Ağırlık', etiket_en: 'Weight', grup: 'boyut', birim: 'kg', bicim: null, sira: 2 },
      ],
      degerler: [],
    }
    const etiket: ModelEtiketleri = { ...ETIKET, karsilastirAdlari: { genel: 'Genel', marka: 'Marka', urun: 'Ürün', tur: 'Ürün türü', olcuHarf: 'Ölçü {harf}', diger: 'Diğer özellikler' } }
    const m1 = model({ teknik: { diameter_mm: 100, weight_kg: 3.8, size_a_mm: 210 } })
    const m2 = model({ id: 'm-2', sku: 'VRT-2', teknik: { diameter_mm: 125, weight_kg: 3.6, size_a_mm: 230 } })
    const y = yukleyiciler({ kategoriAgaci: async () => agac, ozellikSozlugu: async () => sozluk, model: async (s) => (s === 'VRT-1' ? m1 : m2) })
    const v = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', y, etiket)
    const boyut = v.satirlar.filter((s) => s.grup !== 'Genel' && s.grup !== 'Diğer özellikler').map((s) => s.ad)
    expect(boyut.slice(-3)).toEqual(['Kanal çapı / ağız', 'Ölçü A', 'Ağırlık'])
    const agirliksiz = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', yukleyiciler({ kategoriAgaci: async () => agac, ozellikSozlugu: async () => sozluk, model: async (s) => (s === 'VRT-1' ? model({ teknik: { diameter_mm: 100, size_a_mm: 210 } }) : model({ id: 'm-2', sku: 'VRT-2', teknik: { diameter_mm: 125, size_a_mm: 230 } })) }), etiket)
    expect(agirliksiz.satirlar.at(-1)?.ad).toBe('Ölçü A')
  })

  it('2 model: tablo ürün sayfası biçiminde, ortak satırlar birimli, fan eğrisi bu yanıtta yok (URN-447: ayrı istek); ad TR/EN', async () => {
    const v = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', yukleyiciler(), ETIKET)
    expect(v.modeller.map((m) => [m.sku, m.ad, m.marka])).toEqual([['VRT-1', 'Lineo A · Quiet', 'Vortice'], ['VRT-2', 'Lineo B', 'Vortice']])
    expect(v.satirlar).toEqual([
      { grup: 'Elektrik', ad: 'Güç', birim: 'W', degerler: ['27', '35'] },
      { grup: 'Elektrik', ad: 'Debi', birim: 'm³/h', degerler: ['260', '320'] },
    ])
    expect(v.farkYok).toBe(false)
    expect(JSON.stringify(v)).not.toContain('"pq"')
    expect(v.grup).toEqual({ ad: 'Konut Havalandırma', href: '/tr/urunler/konut-havalandirma-urunleri' })
    const en = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'en', yukleyiciler(), ETIKET)
    expect(en.modeller.map((m) => m.ad)).toEqual(['Lineo A EN · Quiet', 'Lineo B EN'])
    expect(en.satirlar[0]).toEqual({ grup: 'Electrical', ad: 'Power', birim: 'W', degerler: ['27', '35'] })
    expect(en.modeller[0]?.adlar).toEqual({ tr: 'Vortice Lineo A · Quiet', en: 'Vortice Lineo A EN · Quiet' })
    // Teklif listesine "Ekle": iki dilin adresi, sayfa dili ne olursa olsun aynı; sayfa dilinin adresi `href` ile aynı (adres yoksa ikisi de boş).
    // Bu fikstürün SKU'ları rota tohumunda yok: adres çözülemezse `null` kalır, uydurma yol yazılmaz.
    expect(v.modeller[0]?.adresler).toEqual(en.modeller[0]?.adresler)
    expect(v.modeller[0]?.adresler.tr ?? undefined).toBe(v.modeller[0]?.href)
    expect(en.modeller[0]?.adresler.en ?? undefined).toBe(en.modeller[0]?.href)
  })

  it('KS-6 (prototip Karsilastir.dc:52): bilinmeyen kod düşer, SONRA en çok 4 model kalır (YOK + 5 kod → ilk 4 bilinen)', async () => {
    const dort = model({ id: 'm-6', sku: 'VRT-4', ad_tr: 'Lineo D', ad_en: 'Lineo D EN', slug_tr: 'lineo-d', slug_en: 'lineo-d-en' })
    const bes = model({ id: 'm-7', sku: 'VRT-5', ad_tr: 'Lineo E', ad_en: 'Lineo E EN', slug_tr: 'lineo-e', slug_en: 'lineo-e-en' })
    const y = yukleyiciler({ model: async (sku) => [A, B, C, dort, bes].find((m) => m.sku === sku) ?? null })
    const v = await karsilastirVerisi(['YOK-9', 'VRT-1', 'VRT-2', 'VRT-3', 'VRT-4', 'VRT-5'], 'tr', y, ETIKET)
    expect(v.modeller.map((m) => m.sku)).toEqual(['VRT-1', 'VRT-2', 'VRT-3', 'VRT-4'])
  })

  it('KS-6: 9 kod verilirse en çok 8 aday okunur', async () => {
    const model = vi.fn(yukleyiciler().model)
    await karsilastirVerisi(['VRT-1', 'VRT-2', 'VRT-3', 'V-4', 'V-5', 'V-6', 'V-7', 'V-8', 'V-9'], 'tr', yukleyiciler({ model }), ETIKET)
    expect(model).toHaveBeenCalledTimes(KARSILASTIR_ADAY_EN_COK)
  })

  it('KS-6: iki farklı gruptan model ikisi de çizilir; ortak olmayan satırlar boş değerle; kırıntı grubu ilk modelinki', async () => {
    const baska = model({ id: 'm-8', sku: 'SEA-2', aile_id: 'a-baska', ad_tr: 'Baska', ad_en: 'Other', slug_tr: 'baska-2', slug_en: 'other-2', teknik: { max_delivery_m3h: 400 } })
    const y = yukleyiciler({ model: async (sku) => [A, baska].find((m) => m.sku === sku) ?? null })
    const v = await karsilastirVerisi(['VRT-1', 'SEA-2'], 'tr', y, ETIKET)
    expect(v.modeller.map((m) => m.sku)).toEqual(['VRT-1', 'SEA-2'])
    expect(v.satirlar.find((s) => s.ad === 'Güç')?.degerler).toEqual(['27', null])
    expect(v.satirlar.find((s) => s.ad === 'Debi')?.degerler).toEqual(['260', '400'])
    expect(v.grup).toEqual({ ad: 'Konut Havalandırma', href: '/tr/urunler/konut-havalandirma-urunleri' })
  })

  it('KS-6: grubu çözülemeyen (serisi olmayan) model de düşmez', async () => {
    const yetim = model({ id: 'm-9', sku: 'YTM-1', aile_id: 'a-yok', ad_tr: 'Yetim', ad_en: 'Orphan', slug_tr: 'yetim', slug_en: 'orphan' })
    const y = yukleyiciler({ model: async (sku) => [A, yetim].find((m) => m.sku === sku) ?? null })
    const v = await karsilastirVerisi(['VRT-1', 'YTM-1'], 'tr', y, ETIKET)
    expect(v.modeller.map((m) => m.sku)).toEqual(['VRT-1', 'YTM-1'])
  })

  it('KS-7 (URN-279): EN adı boş model listeden düşmez; ad önce TR adına, o da yoksa SKU\'ya düşer', async () => {
    const enBos = model({ id: 'm-7', sku: 'VRT-7', ad_tr: 'Lineo Y', ad_en: '  ', slug_tr: 'lineo-y', slug_en: 'lineo-y-en' })
    const adsiz = model({ id: 'm-8', sku: 'VRT-8', ad_tr: '', ad_en: null, slug_tr: 'lineo-z', slug_en: 'lineo-z-en' })
    const y = yukleyiciler({ model: async (s) => (s === 'VRT-7' ? enBos : s === 'VRT-8' ? adsiz : A) })
    const en = await karsilastirVerisi(['VRT-1', 'VRT-7', 'VRT-8'], 'en', y, ETIKET)
    expect(en.modeller.map((m) => m.sku)).toEqual(['VRT-1', 'VRT-7', 'VRT-8'])
    expect(en.modeller.map((m) => m.ad)).toEqual(['Lineo A EN · Quiet', 'Lineo Y', 'VRT-8'])
  })

  it('değerleri aynı modellerde farkYok; eksik değer null kalır', async () => {
    const ayni = await karsilastirVerisi(['VRT-1', 'VRT-1'], 'tr', yukleyiciler(), ETIKET)
    expect(ayni.modeller).toHaveLength(1)
    const v = await karsilastirVerisi(['VRT-1', 'VRT-3'], 'tr', yukleyiciler(), ETIKET)
    expect(v.satirlar.find((s) => s.ad === 'Debi')?.degerler).toEqual(['260', null])
    const ikiz = model({ id: 'm-9', sku: 'VRT-9', teknik: A.teknik })
    const f = await karsilastirVerisi(['VRT-1', 'VRT-9'], 'tr', yukleyiciler({ model: async (s) => (s === 'VRT-9' ? ikiz : A) }), ETIKET)
    expect(f.farkYok).toBe(true)
  })

  it('karsilastirEgrileri: okuma model sayfasıyla ortak (OPS-967): kademe eğrisi VARSA bütün kademeler, düşükten yükseğe (pq_curve dolu olsa bile); kademede yoksa pq_curve; ikisi de yoksa boş', async () => {
    const kademe = (n: number, pq: string): KatalogModelKademe => ({ id: `kd${n}`, model_id: 'm-3', kademe_no: n, etiket_tr: null, etiket_en: null, guc_w: null, akim_a: null, devir_dk: null, debi_m3h: null, basinc_pa: null, ses_lp_dba: null, ses_lp_mesafe_m: null, egri_pq: JSON.parse(pq), egri_pw: null, ses_lw: null, ses_lp: null, basinc_turu: null })
    const kademeler = vi.fn(async () => [kademe(1, '[[0,10],[5,1]]'), kademe(2, '[[0,20],[9,2]]')])
    const v = await karsilastirEgrileri(['VRT-1', 'YOK-1', 'VRT-3'], 'tr', yukleyiciler({ kademeler }), ETIKET)
    // VRT-1: hem pq_curve hem kademe eğrisi dolu → kademe kazanır (eskiden pq_curve kazanırdı); VRT-3: yalnız kademe; bilinmeyen kod düşer.
    const ikisi = [{ ad: '1. hız', pq: [[0, 10], [5, 1]] }, { ad: '2. hız', pq: [[0, 20], [9, 2]] }]
    expect(v).toEqual([{ sku: 'VRT-1', kademeler: ikisi }, { sku: 'VRT-3', kademeler: ikisi }])
    expect(kademeler).toHaveBeenCalledTimes(2)
    // Hiçbir kademede eğri yoksa modelin pq_curve'ü (iki kaynak da boş değilken kural sırası: kademe → pq_curve); o da yoksa boş dizi.
    const bosKademe = vi.fn(async () => [{ ...kademe(1, '[[0,1],[2,1]]'), egri_pq: null }])
    const yalnizKayitli = await karsilastirEgrileri(['VRT-1', 'VRT-3'], 'tr', yukleyiciler({ kademeler: bosKademe }), ETIKET)
    expect(yalnizKayitli).toEqual([{ sku: 'VRT-1', kademeler: [{ ad: '1. hız', pq: [[0, 150], [130, 75], [260, 1]] }] }, { sku: 'VRT-3', kademeler: [] }])
    // Tablo verisi kademe okumaz: ağır parça ikinci istektedir.
    kademeler.mockClear()
    await karsilastirVerisi(['VRT-1', 'VRT-3'], 'tr', yukleyiciler({ kademeler }), ETIKET)
    expect(kademeler).not.toHaveBeenCalled()
  })

  it('ses (URN-341): öneri özeti yalnız teknik noise_lpa_3m_db (3 m) değerini okur; 2 m ölçülü kademe Lp\'si bu yüzeye girmez, yarıştırılmaz', async () => {
    const iki = (n: number, dba: number): KatalogModelKademe => ({ id: `kd${n}`, model_id: 'm-5', kademe_no: n, etiket_tr: null, etiket_en: null, guc_w: null, akim_a: null, devir_dk: null, debi_m3h: null, basinc_pa: null, ses_lp_dba: dba, ses_lp_mesafe_m: 2, egri_pq: null, egri_pw: null, ses_lw: null, ses_lp: null, basinc_turu: null })
    const kardes = model({ id: 'm-5', sku: 'VRT-5', ad_tr: 'Lineo K', ad_en: 'Lineo K EN', slug_tr: 'lineo-k', slug_en: 'lineo-k-en', teknik: { max_delivery_m3h: 300, noise_lpa_3m_db: 31.5 } })
    const kademeler = vi.fn(async () => [iki(1, 22.7)])
    const v = await karsilastirVerisi(['VRT-1'], 'tr', yukleyiciler({ kademeler, aileModelleri: async () => [A, kardes] }), ETIKET)
    // Prototip Karsilastir.dc.html:68: aday etiketi yalnız İLK değeri taşır (debi); ikinci değer ("· 383 Pa") yazılmaz. Ses 3 m değeri debi yoksa gelir.
    expect(v.oneri.find((o) => o.sku === 'VRT-5')?.ozet).toBe('300 m³/h')
    expect(JSON.stringify(v)).not.toMatch(/22[.,]7/)
    const sesli = model({ id: 'm-6', sku: 'VRT-6', ad_tr: 'Lineo S', ad_en: 'Lineo S EN', slug_tr: 'lineo-s', slug_en: 'lineo-s-en', teknik: { noise_lpa_3m_db: 31.5 } })
    const s = await karsilastirVerisi(['VRT-1'], 'tr', yukleyiciler({ kademeler, aileModelleri: async () => [A, sesli] }), ETIKET)
    expect(s.oneri.find((o) => o.sku === 'VRT-6')?.ozet).toContain('31,5')
  })

  it('tek model önerisi: aday adı markasızdır (EN adı marka ile başlasa da; prototip m.ad), ozet tek değerdir', async () => {
    const markali = model({ id: 'm-7', sku: 'VRT-7', ad_tr: 'CA 100 MD', ad_en: 'Vortice CA 100 MD', slug_tr: 'ca-100-md', slug_en: 'ca-100-md-en', teknik: { max_delivery_m3h: 340, max_static_pressure_pa: 383 } })
    const en = await karsilastirVerisi(['VRT-1'], 'en', yukleyiciler({ aileModelleri: async () => [A, markali] }), ETIKET)
    const o = en.oneri.find((x) => x.sku === 'VRT-7')
    expect(o?.ad).toBe('CA 100 MD')
    expect(o?.ozet).not.toMatch(/Pa/)
    // Doğrulayıcı uyarısı: marka ile tire/ayraç ayrılmışsa baştaki ayraç kalmaz.
    const tireli = model({ id: 'm-8', sku: 'VRT-8', ad_tr: 'CA 125 MD', ad_en: 'Vortice - CA 125 MD', slug_tr: 'ca-125-md', slug_en: 'ca-125-md-en', teknik: { max_delivery_m3h: 450 } })
    const t = await karsilastirVerisi(['VRT-1'], 'en', yukleyiciler({ aileModelleri: async () => [A, tireli] }), ETIKET)
    expect(t.oneri.find((x) => x.sku === 'VRT-8')?.ad).toBe('CA 125 MD')
  })

  it('sonBirimAyir (URN-391 K-c): ortak son sözcük birim olur; birimler farklıysa ya da tek sözcükse satır değişmez', () => {
    const s = { grup: 'G', ad: 'Ölçüler', degerler: ['A 1 · B 2 mm', null, 'A 3 mm'] }
    expect(sonBirimAyir(s)).toEqual({ grup: 'G', ad: 'Ölçüler', birim: 'mm', degerler: ['A 1 · B 2', null, 'A 3'] })
    const karisik = { grup: 'G', ad: 'Ölçüler', degerler: ['A 1 mm', 'A 3 cm'] }
    expect(sonBirimAyir(karisik)).toBe(karisik)
    const tek = { grup: 'G', ad: 'Ölçüler', degerler: ['mm'] }
    expect(sonBirimAyir(tek)).toBe(tek)
  })

  it('birimAyir (prototip: hücrede yalnız sayı, birim satır adının altında): yalnız hepsi "sayı birim" ve birim aynıysa ayrılır; bileşik, aralık, karışık birim ve boş satır olduğu gibi kalır', () => {
    expect(birimAyir({ grup: 'g', ad: 'Debi', degerler: ['770 m³/h', '260 m³/h'] })).toEqual({ grup: 'g', ad: 'Debi', birim: 'm³/h', degerler: ['770', '260'] })
    expect(birimAyir({ grup: 'g', ad: 'Debi', degerler: ['770 m³/h', null] })).toMatchObject({ birim: 'm³/h', degerler: ['770', null] })
    for (const degerler of [['230 V · 50 Hz', '230 V · 50/60 Hz'], ['−25 / +50 °C', '10 °C'], ['770 m³/h', '260 Pa'], ['AC', 'EC'], [null, null]]) {
      expect(birimAyir({ grup: 'g', ad: 'x', degerler }), degerler.join('|')).toEqual({ grup: 'g', ad: 'x', degerler })
    }
  })

  it('URN-398 (prototip Karsilastir.dc.html:82-92): Gerilim biçimleri "230 V", "400/690 V", "220–240 V" ortak V birimiyle satır adının altına çıkar; birimsiz ya da farklı birimli hücre varsa satır olduğu gibi kalır', async () => {
    const agac = AGAC.map((k) => ({ ...k, cocuklar: k.cocuklar.map((c) => (c.id === 'k-kanal' ? { ...c, kod: 'duct-fans' } : c)) }))
    const sozluk = {
      gruplar: [{ id: 'g-1', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 1 }],
      ozellikler: [{ id: 'o-1', anahtar: 'voltage_v', etiket_tr: 'Gerilim', etiket_en: 'Voltage', grup: 'elektrik', birim: 'V', bicim: null, sira: 1 }],
      degerler: [],
    }
    const m = (id: string, teknik: NonNullable<KatalogModel['teknik']>) => model({ id, sku: id, teknik })
    const bul = (liste: KatalogModel[]) => yukleyiciler({ kategoriAgaci: async () => agac, ozellikSozlugu: async () => sozluk, model: async (s) => liste.find((x) => x.sku === s) ?? null })
    const uc = [m('G-1', { voltage_v: 230 }), m('G-2', { voltage_v: '400/690' }), m('G-3', { min_voltage_v: 220, max_voltage_v: 240 })]
    const v = await karsilastirVerisi(['G-1', 'G-2', 'G-3'], 'tr', bul(uc), ETIKET)
    // URN-405: besleme değeri olan modelde (Gerilim'den türetilir) kıyasta Besleme satırı çizilir, Gerilim satırı yazılmaz (prototip Karsilastir.dc.html:82-85, OPS kararı).
    expect(v.satirlar.some((s) => s.ad === 'Gerilim')).toBe(false)
    expect(v.satirlar.find((s) => s.ad === 'Besleme')?.degerler).toEqual(['230 V', '400/690 V', '220\u2013240 V'])
    const en = await karsilastirVerisi(['G-1', 'G-3'], 'en', bul(uc), ETIKET)
    expect(en.satirlar.some((s) => s.ad === 'Voltage')).toBe(false)
    expect(en.satirlar.find((s) => s.ad === 'Supply')?.degerler).toEqual(['230 V', '220\u2013240 V'])
  })

  it('foto (URN-448, ortak kural): model fotoğrafı, yoksa SKU adlı seri fotoğrafı, hiç yoksa seri kapağı', async () => {
    const g = (ek: Partial<KatalogModelGorsel>): KatalogModelGorsel => ({ id: 'g', model_id: 'm-1', yol: 'https://medya.example/m1.webp', foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null, ...ek })
    const v = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', yukleyiciler({ gorseller: async (id) => (id === 'm-1' ? [g({ foto_turu: 'seri', yol: 'https://medya.example/VRT-1.webp' }), g({})] : []) }), ETIKET)
    expect(v.modeller.map((m) => m.foto)).toEqual(['https://medya.example/m1.webp', 'https://medya.example/seri.webp'])
    const skuAdli = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', yukleyiciler({ gorseller: async (id) => (id === 'm-1' ? [g({ foto_turu: 'seri', yol: 'https://medya.example/x.webp' }), g({ foto_turu: 'seri', yol: 'https://medya.example/s/vrt-1.WEBP' })] : [g({ id: 'g2', model_id: 'm-2', foto_turu: 'seri', yol: 'https://medya.example/s/VRT-1.webp' })]) }), ETIKET)
    // m-1: SKU adlı seri fotoğrafı; m-2: başka modelin SKU adlı dosyası onun değildir, kendi seri satırı (etiket bu tabloda çizilmez).
    expect(skuAdli.modeller.map((m) => m.foto)).toEqual(['https://medya.example/s/vrt-1.WEBP', 'https://medya.example/s/VRT-1.webp'])
  })

  it('tek model: aynı seriden en çok 6 öneri (kendisi hariç), seri bağlantısı; iki modelde öneri yok', async () => {
    const v = await karsilastirVerisi(['VRT-1'], 'tr', yukleyiciler(), ETIKET)
    expect(v.modeller).toHaveLength(1)
    expect(v.oneri.map((o) => o.sku)).toEqual(['VRT-2', 'VRT-3'])
    expect(v.seri?.ad).toBe('Lineo Quiet')
    expect(v.seri?.href).toBe('/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari')
    const iki = await karsilastirVerisi(['VRT-1', 'VRT-2'], 'tr', yukleyiciler(), ETIKET)
    expect(iki.oneri).toEqual([])
  })

  it('hiç model bulunamazsa boş veri (hata değil); okuma hatası fırlatılır', async () => {
    const bos = await karsilastirVerisi(['YOK-1'], 'tr', yukleyiciler(), ETIKET)
    expect(bos).toEqual({ modeller: [], satirlar: [], farkYok: false, oneri: [] })
    await expect(karsilastirVerisi(['VRT-1'], 'tr', yukleyiciler({ seriler: async () => { throw new Error('db') } }), ETIKET)).rejects.toThrow('db')
  })
})
