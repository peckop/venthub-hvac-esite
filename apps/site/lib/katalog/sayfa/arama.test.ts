// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogKategoriSss, KatalogMarka, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { ARAMA_SAYFA_BOYUTU, aramaOneriEslesmeleri, aramaSayfasi, aramaSutunlari, aramaSorgusu, aramaYap, type AramaYukleyicileri } from './arama'

/**
 * URN-203 D1: arama sonuç verisi. Sahte olan yalnız yükleyiciler (DB); eşleme (`aramaNorm`/`aramaBul`), rota tablosu ve sıralama
 * GERÇEKTİR. Beklenen adresler düz yazıdır (tohum `adres.json`), bağımsız kaynak.
 */

function kategori(o: Partial<KategoriDugumu>): KategoriDugumu {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [],
    sira: 0, cocuklar: [], ...o,
  } as KategoriDugumu
}

function aile(o: Partial<KatalogAile>): KatalogAile {
  return {
    id: 'a', marka_id: null, kategori_id: 'k', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null,
    sira: 0, ...o,
  } as KatalogAile
}

function model(o: Partial<KatalogModelOzet>): KatalogModelOzet {
  return {
    id: 'm', aile_id: 'a', sku: 'SKU-1', model_kodu: null, ad_tr: 'Model', ad_en: 'Model EN', kisa_aciklama_tr: null, kisa_aciklama_en: null,
    slug_tr: '', slug_en: '', teknik: {}, teklif_modu: true, ...o,
  } as KatalogModelOzet
}

const AGAC: KategoriDugumu[] = [
  kategori({
    id: 'k-konut', kod: 'konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products',
    slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products',
    cocuklar: [kategori({ id: 'k-banyo', ust_id: 'k-konut', kademe: 2, kod: 'banyo', ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans' })],
  }),
  kategori({ id: 'k-kanal', kod: 'kanal', ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans', gorsel_yol: 'https://medya.venthub.com.tr/kanal.webp' }),
]

const LINEO = aile({
  id: 'a-lineo', kategori_id: 'k-kanal', kod: 'lineo-quiet', ad_tr: 'Lineo Quiet Sessiz Kanal Fanları', ad_en: 'Lineo Quiet Inline Duct Fans',
  kisa_ad_tr: 'Lineo Quiet', kisa_ad_en: 'Lineo Quiet', slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-inline-duct-fans',
  kapak_gorsel_yol: 'https://medya.venthub.com.tr/lineo.webp',
})
const PUNTO = aile({ id: 'a-punto', kategori_id: 'k-banyo', kod: 'punto', ad_tr: 'Punto Banyo Fanı', ad_en: 'Punto Bathroom Fan' })
const ISIK = aile({ id: 'a-isik', kategori_id: 'k-banyo', kod: 'isik', ad_tr: 'Işık Panel Fanı', ad_en: 'Light Panel Fan' })
const SADECE_TR = aile({ id: 'a-tr', kategori_id: 'k-banyo', kod: 'sadece-tr', ad_tr: 'Yalnız Türkçe Seri', ad_en: '' })
const BOS_SERI = aile({ id: 'a-bos', kategori_id: 'k-banyo', kod: 'bos', ad_tr: 'Modelsiz Seri', ad_en: 'Seriesless' })

const MODEL_ADRESI = { tr: '/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160', en: '/en/products/vortice-lineo-100-quiet-inline-duct-fan-147pa-260m3h-p-vrt-17160' }

const LINEO_ILK = model({
  id: 'm-17160', aile_id: 'a-lineo', sku: 'VRT-17160', ad_tr: 'Lineo 100 Quiet Kanal Tipi Fan 147Pa 260 m³/h', ad_en: 'Lineo 100 Quiet Inline Duct Fan 147Pa 260 m³/h',
  slug_tr: 'vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h', slug_en: 'vortice-lineo-100-quiet-inline-duct-fan-147pa-260m3h',
})

/** 29 model daha: toplam 30 (24 + 6, iki sayfa). */
const LINEO_DIGER: KatalogModelOzet[] = Array.from({ length: 29 }, (_, i) =>
  model({ id: `m-lq-${i}`, aile_id: 'a-lineo', sku: `LQ-${String(i + 1).padStart(3, '0')}`, ad_tr: `Lineo Quiet Model ${i + 1}`, ad_en: `Lineo Quiet Model ${i + 1}` }),
)

const MODELLER: Record<string, KatalogModelOzet[]> = {
  'a-lineo': [LINEO_ILK, ...LINEO_DIGER],
  'a-punto': [model({ id: 'm-p1', aile_id: 'a-punto', sku: 'PNT-1', ad_tr: 'Punto Flo', ad_en: 'Punto Flo EN' })],
  'a-isik': [model({ id: 'm-i1', aile_id: 'a-isik', sku: 'ISK-1', ad_tr: 'Işık 100', ad_en: 'Light 100' })],
  'a-tr': [model({ id: 'm-t1', aile_id: 'a-tr', sku: 'TR-1', ad_tr: 'Yalnız Türkçe Model', ad_en: '' })],
  'a-bos': [],
}

function yukleyiciler(o: Partial<AramaYukleyicileri> = {}) {
  return {
    kategoriAgaci: vi.fn(async () => AGAC),
    yayindakiSeriler: vi.fn(async () => [LINEO, PUNTO, ISIK, SADECE_TR, BOS_SERI]),
    aileModelleri: vi.fn(async (aileId: string) => MODELLER[aileId] ?? []),
    markalar: vi.fn(async () => [] as KatalogMarka[]),
    ...o,
  } satisfies AramaYukleyicileri
}

describe('aramaSorgusu / aramaSayfasi (girdi temizliği)', () => {
  it('kırpar, boşlukları tekleştirir, denetim karakterlerini atar, ilk değeri alır', () => {
    expect(aramaSorgusu('  kanal \t  fanı \n')).toBe('kanal fanı')
    expect(aramaSorgusu(['ilk', 'ikinci'])).toBe('ilk')
    expect(aramaSorgusu(undefined)).toBe('')
    expect(aramaSorgusu('a\u0000b')).toBe('a b')
  })

  it('64 karakterde keser (kod noktası sayar, yarım vekil çift bırakmaz)', () => {
    expect(aramaSorgusu('a'.repeat(100))).toHaveLength(64)
    const kesik = aramaSorgusu('😀'.repeat(70))
    expect(Array.from(kesik)).toHaveLength(64)
  })

  it('sayfa: yalnız pozitif tam sayı; bozuk değer 1', () => {
    expect(aramaSayfasi('3')).toBe(3)
    expect(aramaSayfasi(['2', '5'])).toBe(2)
    for (const kotu of ['0', '-1', '1.5', 'abc', '', '1e3', '99999999999', undefined]) expect(aramaSayfasi(kotu)).toBe(1)
  })
})

describe('boş ve tek karakterli sorgu (AR-29, AR-30)', () => {
  it.each(['', ' ', '!', '-', '? ?'])('"%s" → bos durumu (yalnız "Ne arıyorsunuz?"), yükleyici çağrılmaz', async (q) => {
    const y = yukleyiciler()
    const sonuc = await aramaYap({ q, sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.durum).toBe('bos')
    expect(sonuc.toplam).toBe(0)
    expect(sonuc.seriler).toEqual([])
    expect(sonuc.modeller).toEqual([])
    expect(y.kategoriAgaci).not.toHaveBeenCalled()
    expect(y.yayindakiSeriler).not.toHaveBeenCalled()
    expect(y.aileModelleri).not.toHaveBeenCalled()
  })

  it.each(['a', '  a  ', '7'])('"%s" → ayrı durum yok: sonuçsuz ekranı; katalog taranmaz', async (q) => {
    const y = yukleyiciler()
    const sonuc = await aramaYap({ q, sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.durum).toBe('sonucsuz')
    expect(sonuc.q).toBe(q.trim())
    expect(sonuc.toplam).toBe(0)
    expect(y.yayindakiSeriler).not.toHaveBeenCalled()
    expect(y.aileModelleri).not.toHaveBeenCalled()
  })

  it('iki harf yeter', async () => {
    const sonuc = await aramaYap({ q: 'pu', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.durum).toBe('sonuc')
    expect(sonuc.seriler.map((s) => s.ad)).toEqual(['Punto Banyo Fanı'])
  })
})

describe('Türkçe harf farkı', () => {
  it.each(['isik', 'ISIK', 'ışık', 'IŞIK', 'Işık', 'İŞİK'])('"%s" Işık serisini ve modelini bulur', async (q) => {
    const sonuc = await aramaYap({ q, sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.durum).toBe('sonuc')
    expect(sonuc.seriler.map((s) => s.ad)).toEqual(['Işık Panel Fanı'])
    expect(sonuc.modeller.map((m) => m.sku)).toEqual(['ISK-1'])
  })

  it('ş/s farkı: "yalniz turkce" Türkçe seriyi bulur', async () => {
    const sonuc = await aramaYap({ q: 'yalniz turkce', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.seriler.map((s) => s.ad)).toEqual(['Yalnız Türkçe Seri'])
  })

  it('EN: adı İngilizce boş seri ve model listeye girmez (başka dilden ödünç alınmaz)', async () => {
    const sonuc = await aramaYap({ q: 'turkce', sayfa: 1, dil: 'en' }, yukleyiciler())
    expect(sonuc.seriler).toEqual([])
    expect(sonuc.modeller).toEqual([])
    const tr = await aramaYap({ q: 'turkce', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(tr.modeller.map((m) => m.sku)).toEqual(['TR-1'])
  })

  it('EN sorgusu EN adına bakar, TR adına bakmaz', async () => {
    const en = await aramaYap({ q: 'inline duct', sayfa: 1, dil: 'en' }, yukleyiciler())
    expect(en.seriler.map((s) => s.ad)).toEqual(['Lineo Quiet Inline Duct Fans'])
    const trdeEn = await aramaYap({ q: 'inline duct', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(trdeEn.seriler).toEqual([])
  })
})

describe('eşleme ve sıralama', () => {
  it('model kodu: "VRT-17160" ve "vrt 17160" aynı modeli bulur; bağlantı rota tablosundan', async () => {
    for (const q of ['VRT-17160', 'vrt 17160', 'vrt17160']) {
      const sonuc = await aramaYap({ q, sayfa: 1, dil: 'tr' }, yukleyiciler())
      expect(sonuc.modeller[0]).toMatchObject({ sku: 'VRT-17160', href: MODEL_ADRESI.tr, seriAd: 'Lineo Quiet' })
    }
  })

  it('EN model bağlantısı EN adresi', async () => {
    const sonuc = await aramaYap({ q: 'VRT-17160', sayfa: 1, dil: 'en' }, yukleyiciler())
    expect(sonuc.modeller[0]?.href).toBe(MODEL_ADRESI.en)
  })

  it('yazım hatası (≥4 harf, bir harf): "lineoo" sonuç değil "Bunu mu demek istediniz" verir (AR-9: eşleme yazım toleransı yok)', async () => {
    const sonuc = await aramaYap({ q: 'lineoo', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.durum).toBe('sonucsuz')
    expect(sonuc.seriler).toEqual([])
    expect(sonuc.bunuMu).toEqual({ ad: 'Lineo Quiet Sessiz Kanal Fanları', q: 'lineo' })
  })

  it('kısa kelimede (<4 harf) yazım hatası tolere edilmez', async () => {
    const sonuc = await aramaYap({ q: 'pux', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.durum).toBe('sonucsuz')
  })

  it('tam eşleşme önce, sonra baştan eşleşme, sonra içinde geçen', async () => {
    const y = yukleyiciler({
      yayindakiSeriler: vi.fn(async () => [
        aile({ id: 'a1', kategori_id: 'k-kanal', kod: 'x1', ad_tr: 'Süper Punto Plus', ad_en: 'a' }),
        aile({ id: 'a2', kategori_id: 'k-kanal', kod: 'x2', ad_tr: 'Punto Plus Uzun Ad', ad_en: 'b' }),
        aile({ id: 'a3', kategori_id: 'k-kanal', kod: 'x3', ad_tr: 'Punto', ad_en: 'c' }),
      ]),
      aileModelleri: vi.fn(async (id: string) => [model({ id: `m-${id}`, aile_id: id, sku: `S-${id}`, ad_tr: 'm', ad_en: 'm' })]),
    })
    const sonuc = await aramaYap({ q: 'punto', sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.seriler.map((s) => s.ad)).toEqual(['Punto', 'Punto Plus Uzun Ad', 'Süper Punto Plus'])
  })

  it('modeli olmayan seri sonuca girmez', async () => {
    const sonuc = await aramaYap({ q: 'modelsiz', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.seriler).toEqual([])
  })

  it('seri kartı bağlantısı rota tablosundan, kapak fotoğrafı satırdan', async () => {
    const sonuc = await aramaYap({ q: 'lineo quiet', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.seriler[0]).toMatchObject({
      slug: 'vortice-lineo-quiet-sessiz-kanal-fanlari',
      href: '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari',
      foto: 'https://medya.venthub.com.tr/lineo.webp',
      modelSayisi: 30,
    })
  })

  it('URN-449: model satırı fotoğrafı tek ortak kuraldan (kendi fotoğrafı, SKU adlı seri fotoğrafı etiketsiz; başka model seri kapağı etiketli)', async () => {
    const y = yukleyiciler({
      fotografliModeller: async () => ['m-lq-0'],
      seriGorselYollari: async () => [{ model_id: 'm-lq-2', yol: 'https://medya.venthub.com.tr/LQ-003.webp' }],
      modelGorselleri: async () => [],
      modelGalerileri: async () => new Map([['m-lq-0', [{ foto_turu: 'model', yol: 'https://medya.venthub.com.tr/kendi.webp' }]]]) as never,
    })
    // Ad eşleşen model isabet satırıdır: prototip (Arama.dc.html:71) `seriGorseli` vermez, etiket çizilmez; fotoğraf yine ortak kuraldandır.
    const isabet = await aramaYap({ q: 'lineo quiet', sayfa: 1, dil: 'tr' }, y)
    const isabetSatiri = (sku: string) => isabet.modeller.find((m) => m.sku === sku)
    expect(isabetSatiri('LQ-003')).toMatchObject({ foto: 'https://medya.venthub.com.tr/LQ-003.webp', seriGorseli: false })
    expect(isabetSatiri('LQ-001')).toMatchObject({ foto: 'https://medya.venthub.com.tr/kendi.webp', seriGorseli: false })
    expect(isabetSatiri('LQ-002')).toMatchObject({ foto: 'https://medya.venthub.com.tr/lineo.webp', seriGorseli: false })
    // Tür adıyla eşleşen tür bloğu satırı (`KT.modeller`): modelin fotoğrafı yoksa serinin kapağı, "Seri görseli" etiketiyle.
    const blok = await aramaYap({ q: 'kanal fanları', sayfa: 1, dil: 'tr' }, y)
    const blokSatiri = (sku: string) => blok.modeller.find((m) => m.sku === sku)
    expect(blokSatiri('LQ-003')).toMatchObject({ foto: 'https://medya.venthub.com.tr/LQ-003.webp', seriGorseli: false })
    expect(blokSatiri('LQ-001')).toMatchObject({ foto: 'https://medya.venthub.com.tr/kendi.webp', seriGorseli: false })
    expect(blokSatiri('LQ-002')).toMatchObject({ foto: 'https://medya.venthub.com.tr/lineo.webp', seriGorseli: true })
  })
})

describe('doğrudan git', () => {
  it('kategori adı baştan eşleşirse doğrudan git; seriler ve modeller o kategoridendir', async () => {
    const sonuc = await aramaYap({ q: 'kanal fan', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.dogrudan).toEqual({ ad: 'Kanal Fanları', seriSayisi: 1, modelSayisi: 30, foto: 'https://medya.venthub.com.tr/kanal.webp' })
    expect(sonuc.seriler.map((s) => s.slug)).toEqual(['vortice-lineo-quiet-sessiz-kanal-fanlari'])
    expect(sonuc.modelToplam).toBe(30)
    // AR-7 (prototip): doğrudan git kartı da sayılır; görünen = 1 kart + 1 seri + 30 model.
    expect(sonuc.toplam).toBe(1 + 1 + 30)
  })

  it('URN-405: altında tür olan kök (prototip adres.json seviye "grup": Konut Havalandırma Ürünleri) tür adayı değildir, doğrudan git kartı olmaz', async () => {
    const sonuc = await aramaYap({ q: 'konut havalandirma', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.dogrudan).toBeNull()
  })

  describe('URN-405: doğrudan git koşulu prototip katalog.js:188-190 (birinci aday yakın, ikinci yakın değil)', () => {
    const kur = (agac: ReturnType<typeof kategori>[], aileler: ReturnType<typeof aile>[]) => {
      const modeller = (id: string) => [model({ id: `m-${id}`, aile_id: id, sku: `SKU-${id}`, ad_tr: `Model ${id}`, ad_en: `Model ${id}` })]
      return yukleyiciler({ kategoriAgaci: vi.fn(async () => agac), yayindakiSeriler: vi.fn(async () => aileler), aileModelleri: vi.fn(async (id: string) => modeller(id)) })
    }
    const ara = async (q: string, y: ReturnType<typeof kur>) => aramaYap({ q, sayfa: 1, dil: 'tr' }, y)

    it('birinci aday yakın (baştan), ikinci aday yakın değil (sözcük başı, puan 2): doğrudan dolu; seriler yalnız o türün serileri, model sayısına göre azalan', async () => {
      const agac = [
        kategori({ id: 'k-kanal', kod: 'duct-fans', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'Duct Fans' }),
        kategori({ id: 'k-elk', kod: 'electric-duct-heaters', ad_tr: 'Elektrikli Kanal Isıtıcıları', ad_en: 'Electric Duct Heaters' }),
      ]
      const aileler = [
        aile({ id: 'a-az', kategori_id: 'k-kanal', kod: 'a-az', ad_tr: 'Az Modelli Seri', ad_en: 'Few' }),
        aile({ id: 'a-cok', kategori_id: 'k-kanal', kod: 'a-cok', ad_tr: 'Çok Modelli Seri', ad_en: 'Many' }),
        aile({ id: 'a-isi', kategori_id: 'k-elk', kod: 'a-isi', ad_tr: 'Kanal Isıtıcı Serisi', ad_en: 'Heater' }),
      ]
      const modeller: Record<string, KatalogModelOzet[]> = {
        'a-az': [model({ id: 'm1', aile_id: 'a-az', sku: 'S-1', ad_tr: 'M1', ad_en: 'M1' })],
        'a-cok': [model({ id: 'm2', aile_id: 'a-cok', sku: 'S-2', ad_tr: 'M2', ad_en: 'M2' }), model({ id: 'm3', aile_id: 'a-cok', sku: 'S-3', ad_tr: 'M3', ad_en: 'M3' })],
        'a-isi': [model({ id: 'm4', aile_id: 'a-isi', sku: 'S-4', ad_tr: 'M4', ad_en: 'M4' })],
      }
      const y = yukleyiciler({ kategoriAgaci: vi.fn(async () => agac), yayindakiSeriler: vi.fn(async () => aileler), aileModelleri: vi.fn(async (id: string) => modeller[id] ?? []) })
      const sonuc = await ara('kanal', y)
      expect(sonuc.dogrudan).toMatchObject({ ad: 'Kanal Tipi Fanlar', seriSayisi: 2, modelSayisi: 3 })
      expect(sonuc.seriler.map((s) => s.ad)).toEqual(['Çok Modelli Seri', 'Az Modelli Seri'])
    })

    it('iki aday da yakın (ikisi baştan eşleşir): doğrudan yok', async () => {
      const agac = [
        kategori({ id: 'k-a', kod: 'a', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'A' }),
        kategori({ id: 'k-b', kod: 'b', ad_tr: 'Kanal Isıtıcıları Tipi', ad_en: 'B' }),
      ]
      const aileler = [aile({ id: 'a-a', kategori_id: 'k-a', kod: 'a-a', ad_tr: 'Seri A', ad_en: 'A' }), aile({ id: 'a-b', kategori_id: 'k-b', kod: 'a-b', ad_tr: 'Seri B', ad_en: 'B' })]
      expect((await ara('kanal', kur(agac, aileler))).dogrudan).toBeNull()
    })

    it('ikinci yakın aday olumsuz ekli ("…sız") olsa da yakın sayılır: doğrudan yok; tek olumsuz aday da gitmez', async () => {
      const agac = [
        kategori({ id: 'k-a', kod: 'a', ad_tr: 'Isıtıcı Fanlar', ad_en: 'A' }),
        kategori({ id: 'k-b', kod: 'b', ad_tr: 'Isıtıcısız Fanlar', ad_en: 'B' }),
      ]
      const aileler = [aile({ id: 'a-a', kategori_id: 'k-a', kod: 'a-a', ad_tr: 'Seri A', ad_en: 'A' }), aile({ id: 'a-b', kategori_id: 'k-b', kod: 'a-b', ad_tr: 'Seri B', ad_en: 'B' })]
      expect((await ara('isitici', kur(agac, aileler))).dogrudan).toBeNull()
    })

    it('altında tür olan kök ikinci yakın aday SAYILMAZ: "Kanal Isıtıcıları" (kök, 2 alt) varken Kanal Tipi Fanlar doğrudan gider (canlı "kanal" aramasının kutusu)', async () => {
      const agac = [
        kategori({
          id: 'k-isitici', kod: 'isitici', ad_tr: 'Kanal Isıtıcıları', ad_en: 'Duct Heaters',
          cocuklar: [
            kategori({ id: 'k-sulu', ust_id: 'k-isitici', kademe: 2, kod: 'water-coil-duct-heaters', ad_tr: 'Sulu Bataryalı Kanal Isıtıcıları', ad_en: 'W' }),
            kategori({ id: 'k-elk', ust_id: 'k-isitici', kademe: 2, kod: 'electric-duct-heaters', ad_tr: 'Elektrikli Kanal Isıtıcıları', ad_en: 'E' }),
          ],
        }),
        kategori({ id: 'k-kanal', kod: 'duct-fans', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'Duct Fans' }),
      ]
      const aileler = [
        aile({ id: 'a-kanal', kategori_id: 'k-kanal', kod: 'a-kanal', ad_tr: 'Kanal Serisi', ad_en: 'K' }),
        aile({ id: 'a-sulu', kategori_id: 'k-sulu', kod: 'a-sulu', ad_tr: 'Sulu Batarya', ad_en: 'S' }),
        aile({ id: 'a-elk', kategori_id: 'k-elk', kod: 'a-elk', ad_tr: 'Elektrikli Kanal Isıtıcı', ad_en: 'E' }),
      ]
      const sonuc = await ara('kanal', kur(agac, aileler))
      expect(sonuc.dogrudan?.ad).toBe('Kanal Tipi Fanlar')
      expect(sonuc.seriler.map((s) => s.ad)).toEqual(['Kanal Serisi'])
    })

    it('altı olmayan kök (prototip "grup-tur": Nem Alma, Jet Fanlar) tür sayılır, doğrudan gider', async () => {
      const agac = [kategori({ id: 'k-nem', kod: 'dehumidifiers', ad_tr: 'Nem Alma Cihazları', ad_en: 'Dehumidifiers' })]
      const aileler = [aile({ id: 'a-nem', kategori_id: 'k-nem', kod: 'a-nem', ad_tr: 'Nem Serisi', ad_en: 'N' })]
      expect((await ara('nem alma', kur(agac, aileler))).dogrudan?.ad).toBe('Nem Alma Cihazları')
    })
  })

  it('kategori yalnız içinde geçiyorsa (puan 2+) doğrudan git olmaz', async () => {
    const sonuc = await aramaYap({ q: 'fanlari', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.dogrudan).toBeNull()
  })

  it('prototip katalog.js:191: baştan eşleşen iki tür aynı yakınlıktaysa doğrudan git yok; olumsuz ekli ("…sız") tek tür de doğrudan gitmez; kesin eşleşme gider', async () => {
    const kur = (adlar: string[]) => {
      const agac = adlar.map((ad, i) => kategori({ id: `k${i}`, kod: `k${i}`, ad_tr: ad, ad_en: ad }))
      const aileler = adlar.map((_, i) => aile({ id: `a${i}`, kategori_id: `k${i}`, kod: `a-${i}`, ad_tr: `Seri ${i}`, ad_en: `Series ${i}` }))
      const modeller = (id: string) => [model({ id: `m-${id}`, aile_id: id, sku: `SKU-${id}`, ad_tr: `Model ${id}`, ad_en: `Model ${id}` })]
      return yukleyiciler({ kategoriAgaci: vi.fn(async () => agac), yayindakiSeriler: vi.fn(async () => aileler), aileModelleri: vi.fn(async (id: string) => modeller(id)) })
    }
    expect((await aramaYap({ q: 'isitici', sayfa: 1, dil: 'tr' }, kur(['Isıtıcı Tipi A', 'Isıtıcı Tipi B']))).dogrudan).toBeNull()
    expect((await aramaYap({ q: 'isitici', sayfa: 1, dil: 'tr' }, kur(['Isıtıcısız Fanlar']))).dogrudan).toBeNull()
    expect((await aramaYap({ q: 'isitici', sayfa: 1, dil: 'tr' }, kur(['Isıtıcı Fanlar']))).dogrudan?.ad).toBe('Isıtıcı Fanlar')
    // Tam eşleşen tür de ikinci yakın tür varken doğrudan gitmez (esD yalnız eş anlamlı sözlüğünden gelir, sitede yok).
    expect((await aramaYap({ q: 'isitici', sayfa: 1, dil: 'tr' }, kur(['Isıtıcı', 'Isıtıcı Tipi B']))).dogrudan).toBeNull()
    expect((await aramaYap({ q: 'isitici', sayfa: 1, dil: 'tr' }, kur(['Isıtıcı']))).dogrudan?.ad).toBe('Isıtıcı')
  })

  it('URN-339: tür bloğu satırı markasız (prototip r[0], katalog.js:423; VARIO çift marka dahil), arama isabet satırı markalı kalır (katalog.js:174)', async () => {
    const agac = [kategori({ id: 'k-kanal', kod: 'duct-fans', ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans' })]
    const a = aile({ id: 'a-vario', kategori_id: 'k-kanal', marka_id: 'mk', kod: 'vortice-vario', ad_tr: 'Vario', ad_en: 'Vario' })
    const modeller = [
      model({ id: 'm1', aile_id: 'a-vario', sku: 'VRT-12615', ad_tr: 'VARIO 150/6” AR', ad_en: 'Vortice VORTICE VARIO 150/6” AR' }),
      model({ id: 'm2', aile_id: 'a-vario', sku: 'VRT-1', ad_tr: 'Vortice CA 100', ad_en: 'Vortice CA 100' }),
    ]
    const y = yukleyiciler({
      kategoriAgaci: vi.fn(async () => agac),
      yayindakiSeriler: vi.fn(async () => [a]),
      aileModelleri: vi.fn(async () => modeller),
      markalar: vi.fn(async () => [{ id: 'mk', ad: 'Vortice', slug: 'vortice' }] as KatalogMarka[]),
    })
    const tur = await aramaYap({ q: 'duct fans', sayfa: 1, dil: 'en' }, y)
    expect(tur.modeller.map((m) => m.ad).sort()).toEqual(['CA 100', 'VARIO 150/6” AR'])
    const isabet = await aramaYap({ q: 'VRT-12615', sayfa: 1, dil: 'en' }, y)
    expect(isabet.modeller.map((m) => m.ad)).toEqual(['Vortice VARIO 150/6” AR']) // markalı, ama marka bir kez (veride çift yazılı önek atılır)
  })

  it('KTL-391: markasız seri (marka_id boş) düşmez: tür bloğunda ve SKU isabetinde modeli çıkar, ad marka uydurmaz; markalı kardeşi markalı kalır', async () => {
    const agac = [kategori({ id: 'k-kanal', kod: 'duct-fans', ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans' })]
    const aileler = [
      aile({ id: 'a-yalin', kategori_id: 'k-kanal', kod: 'yalin-seri', ad_tr: 'Yalın', ad_en: 'Plain' }),
      aile({ id: 'a-vario', kategori_id: 'k-kanal', marka_id: 'mk', kod: 'vortice-vario', ad_tr: 'Vario', ad_en: 'Vario' }),
    ]
    const modeller: Record<string, KatalogModelOzet[]> = {
      'a-yalin': [model({ id: 'y1', aile_id: 'a-yalin', sku: 'YLN-1', ad_tr: 'Yalın 100', ad_en: 'Plain 100' })],
      'a-vario': [model({ id: 'v1', aile_id: 'a-vario', sku: 'VRT-9', ad_tr: 'Vario 150', ad_en: 'Vario 150' })],
    }
    const y = yukleyiciler({
      kategoriAgaci: vi.fn(async () => agac),
      yayindakiSeriler: vi.fn(async () => aileler),
      aileModelleri: vi.fn(async (id: string) => modeller[id] ?? []),
      markalar: vi.fn(async () => [{ id: 'mk', ad: 'Vortice', slug: 'vortice' }] as KatalogMarka[]),
    })
    const tur = await aramaYap({ q: 'duct fans', sayfa: 1, dil: 'en' }, y)
    expect(tur.modeller.map((m) => m.sku).sort()).toEqual(['VRT-9', 'YLN-1'])
    const isabet = await aramaYap({ q: 'YLN-1', sayfa: 1, dil: 'en' }, y)
    expect(isabet.modeller.map((m) => m.ad)).toEqual(['Plain 100'])
    const markali = await aramaYap({ q: 'VRT-9', sayfa: 1, dil: 'en' }, y)
    expect(markali.modeller.map((m) => m.ad)).toEqual(['Vortice Vario 150'])
  })

  it('URN-414: tür modelleri prototip sırasında: mekân seri sırası, sonra KARARLI "değerleri tam olanlar önce" (KT.modeller, katalog.js:372; "çatı fanı": ses değeri olmayan Slimroof ES en sonda)', async () => {
    const agac = [kategori({ id: 'k-cati', kod: 'roof-fans', ad_tr: 'Çatı Fanları', ad_en: 'Roof Fans' })]
    const aileler = [
      aile({ id: 'a-sl', kategori_id: 'k-cati', kod: 'vortice-slimroof-es', ad_tr: 'Slimroof ES', ad_en: 'Slimroof ES' }),
      aile({ id: 'a-tre', kategori_id: 'k-cati', kod: 'vortice-torrette-tr-e', ad_tr: 'Torrette TR-E', ad_en: 'Torrette TR-E' }),
      aile({ id: 'a-rad', kategori_id: 'k-cati', kod: 'vortice-radon-range-roof', ad_tr: 'Radon Serisi', ad_en: 'Radon Range' }),
    ]
    const tam = { max_delivery_m3h: 1000, noise_level_db_a: 50 }
    const eksik = { max_delivery_m3h: 460 }
    const modeller: Record<string, KatalogModelOzet[]> = {
      'a-sl': [model({ id: 's1', aile_id: 'a-sl', sku: 'SL-1', teknik: eksik }), model({ id: 's2', aile_id: 'a-sl', sku: 'SL-2', teknik: eksik })],
      'a-tre': [model({ id: 't1', aile_id: 'a-tre', sku: 'TR-1', teknik: tam }), model({ id: 't2', aile_id: 'a-tre', sku: 'TR-2', teknik: eksik }), model({ id: 't3', aile_id: 'a-tre', sku: 'TR-3', teknik: tam })],
      'a-rad': [model({ id: 'r1', aile_id: 'a-rad', sku: 'RD-1', teknik: tam })],
    }
    const y = yukleyiciler({ kategoriAgaci: vi.fn(async () => agac), yayindakiSeriler: vi.fn(async () => aileler), aileModelleri: vi.fn(async (id: string) => modeller[id] ?? []) })
    const sonuc = await aramaYap({ q: 'Çatı Fanları', sayfa: 1, dil: 'tr' }, y)
    // Dolu (debi+ses): TR-1, TR-3 (Torrette TR-E), RD-1 (Radon); sonra yarım doluluklar mekân sırasıyla: Slimroof SL-1, SL-2, Torrette TR-2.
    expect(sonuc.modeller.map((m) => m.sku)).toEqual(['TR-1', 'TR-3', 'RD-1', 'SL-1', 'SL-2', 'TR-2'])
  })

  it('URN-374 + URN-403: tür bloğu ve isabet satırının seri sütunu aynı yazıcıdan gelir (kısa ad + kısa tekil tür); marka ayrı alanda olduğundan seri adında yok, ad başındaki marka atılır', async () => {
    const agac = [kategori({ id: 'k-kanal', kod: 'duct-fans', ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans' })]
    const a = aile({ id: 'a-qbk', kategori_id: 'k-kanal', marka_id: 'mk', kod: 'vortice-qbk', ad_tr: 'Vortice Vort QBK HE Comfort', ad_en: 'Vortice Vort QBK HE Comfort' })
    const y = yukleyiciler({
      kategoriAgaci: vi.fn(async () => agac),
      yayindakiSeriler: vi.fn(async () => [a]),
      aileModelleri: vi.fn(async () => [model({ id: 'm1', aile_id: 'a-qbk', sku: 'VRT-45780', ad_tr: 'QBK 100', ad_en: 'QBK 100' })]),
      markalar: vi.fn(async () => [{ id: 'mk', ad: 'Vortice', slug: 'vortice' }] as KatalogMarka[]),
    })
    const tur = await aramaYap({ q: 'duct fans', sayfa: 1, dil: 'en' }, y)
    // Kısa ad yok, uzun ad "Vortice …" ile başlıyor: marka ayrı alanda, satırdan atılır; kategori `duct-fans` → "In-Duct Fan".
    // URN-189 (TSR-308, prototip katalog.js:423 `seri: s.ad`): model satırının seri sütunu yalnız kısa ad; "· tür" eki satırdan kalktı (seri KARTI değişmedi).
    expect(tur.modeller.map((m) => m.seriAd)).toEqual(['Vort QBK HE Comfort'])
    const isabet = await aramaYap({ q: 'VRT-45780', sayfa: 1, dil: 'en' }, y)
    // İsabet satırı prototipte "kod · seri" ve seri markalı (konumAd, katalog.js:130; OPS 26 Aralık): tür bloğundaki "kısa ad · tür" yazımından ayrılır.
    expect(isabet.modeller.map((m) => m.seriAd)).toEqual(['Vortice Vort QBK HE Comfort'])
  })

  it('URN-339 (prototip katalog.js:173): kök (grup) kategorisi Doğrudan git kartı olmaz; yalnız tür (dal). "hava perdesi", "air curtain", "fan" prototiple aynı: kart yok', async () => {
    const dugumler = [
      kategori({
        id: 'k-perde', kod: 'perde', ad_tr: 'Hava Perdeleri', ad_en: 'Air Curtains', slug_tr: 'hava-perdeleri', slug_en: 'air-curtains',
        cocuklar: [
          kategori({ id: 'k-ist', ust_id: 'k-perde', kademe: 2, kod: 'unheated-air-curtains', ad_tr: 'Isıtıcısız Hava Perdeleri', ad_en: 'Unheated Air Curtains' }),
          kategori({ id: 'k-elk', ust_id: 'k-perde', kademe: 2, kod: 'electric-heated-air-curtains', ad_tr: 'Elektrikli Isıtmalı Hava Perdeleri', ad_en: 'Electrically Heated Air Curtains' }),
        ],
      }),
      kategori({
        id: 'k-fan', kod: 'fanlar', ad_tr: 'Fanlar', ad_en: 'Fans',
        cocuklar: [kategori({ id: 'k-kanal', ust_id: 'k-fan', kademe: 2, kod: 'duct-fans', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'Inline Duct Fans' })],
      }),
    ]
    const aileler = [
      aile({ id: 'a-ist', kategori_id: 'k-ist', kod: 'a-ist', ad_tr: 'Seri A', ad_en: 'Series A' }),
      aile({ id: 'a-elk', kategori_id: 'k-elk', kod: 'a-elk', ad_tr: 'Seri B', ad_en: 'Series B' }),
      aile({ id: 'a-kanal', kategori_id: 'k-kanal', kod: 'a-kanal', ad_tr: 'Seri C', ad_en: 'Series C' }),
    ]
    const y = yukleyiciler({
      kategoriAgaci: vi.fn(async () => dugumler),
      yayindakiSeriler: vi.fn(async () => aileler),
      aileModelleri: vi.fn(async (id: string) => [model({ id: `m-${id}`, aile_id: id, sku: `SKU-${id}`, ad_tr: `Model ${id}`, ad_en: `Model ${id}` })]),
    })
    expect((await aramaYap({ q: 'hava perdesi', sayfa: 1, dil: 'tr' }, y)).dogrudan).toBeNull()
    expect((await aramaYap({ q: 'air curtain', sayfa: 1, dil: 'en' }, y)).dogrudan).toBeNull()
    expect((await aramaYap({ q: 'fan', sayfa: 1, dil: 'tr' }, y)).dogrudan).toBeNull()
  })

  it('doğrudan git kategoride kalırken adı eşleşen başka kategorideki seri de listede kalır ("jet": Jet Fanlar türü + SEAT JET serisi)', async () => {
    const agac = [kategori({ id: 'k-jet', kod: 'jet', ad_tr: 'Jet Fanlar', ad_en: 'Jet Fans' }), kategori({ id: 'k-koroz', kod: 'koroz', ad_tr: 'Korozyona Dayanıklı Fanlar', ad_en: 'Corrosion Resistant Fans' })]
    const vjet = aile({ id: 'a-vjet', kategori_id: 'k-jet', kod: 'vortice-jet-a', ad_tr: 'Vortice Vort JET-A', ad_en: 'Vortice Vort JET-A' })
    const sjet = aile({ id: 'a-sjet', kategori_id: 'k-koroz', kod: 'jet-serisi', ad_tr: 'SEAT JET', ad_en: 'SEAT JET Series', kisa_ad_tr: 'JET', kisa_ad_en: 'JET' })
    const modeller: Record<string, KatalogModelOzet[]> = {
      'a-vjet': [model({ id: 'm-v1', aile_id: 'a-vjet', sku: 'VRT-1', ad_tr: 'VORT JET-A 315/2', ad_en: 'VORT JET-A 315/2' })],
      'a-sjet': [model({ id: 'm-s1', aile_id: 'a-sjet', sku: 'SEA-1', ad_tr: 'JET 25 EC', ad_en: 'JET 25 EC' })],
    }
    const y = yukleyiciler({ kategoriAgaci: vi.fn(async () => agac), yayindakiSeriler: vi.fn(async () => [vjet, sjet]), aileModelleri: vi.fn(async (id: string) => modeller[id] ?? []) })
    const sonuc = await aramaYap({ q: 'jet', sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.dogrudan).toMatchObject({ ad: 'Jet Fanlar', seriSayisi: 1, modelSayisi: 1 })
    // Prototip Arama.dc.html:58-60: doğrudan tür bulunduysa Seriler yalnız o türün serileridir; başka türün ad eşleşmeli serisi (SEAT JET) karışmaz, modeller listede kalır.
    expect(sonuc.seriler.map((s) => s.ad)).toEqual(['Vortice Vort JET-A'])
    expect(sonuc.modeller.map((m) => m.sku).sort()).toEqual(['SEA-1', 'VRT-1'])
  })

  it('doğrudan gitte adı eşleşmeyen başka kategori serisi listeye girmez', async () => {
    const agac = [kategori({ id: 'k-jet', kod: 'jet', ad_tr: 'Jet Fanlar', ad_en: 'Jet Fans' }), kategori({ id: 'k-koroz', kod: 'koroz', ad_tr: 'Korozyona Dayanıklı Fanlar', ad_en: 'Corrosion Resistant Fans' })]
    const vjet = aile({ id: 'a-vjet', kategori_id: 'k-jet', kod: 'vortice-jet-a', ad_tr: 'Vortice Vort JET-A', ad_en: 'Vortice Vort JET-A' })
    const baska = aile({ id: 'a-baska', kategori_id: 'k-koroz', kod: 'baska', ad_tr: 'Başka Seri', ad_en: 'Other Series' })
    const modeller: Record<string, KatalogModelOzet[]> = {
      'a-vjet': [model({ id: 'm-v1', aile_id: 'a-vjet', sku: 'VRT-1', ad_tr: 'VORT JET-A 315/2', ad_en: 'VORT JET-A 315/2' })],
      'a-baska': [model({ id: 'm-b1', aile_id: 'a-baska', sku: 'BSK-1', ad_tr: 'Baska 1', ad_en: 'Other 1' })],
    }
    const y = yukleyiciler({ kategoriAgaci: vi.fn(async () => agac), yayindakiSeriler: vi.fn(async () => [vjet, baska]), aileModelleri: vi.fn(async (id: string) => modeller[id] ?? []) })
    const sonuc = await aramaYap({ q: 'jet', sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.seriler.map((s) => s.ad)).toEqual(['Vortice Vort JET-A'])
  })

  it('doğrudan gitte öteki eşleşen modeller de eklenir, tekrar yok', async () => {
    const sonuc = await aramaYap({ q: 'kanal fan', sayfa: 1, dil: 'tr' }, yukleyiciler())
    const skular = sonuc.modeller.map((m) => m.sku)
    expect(new Set(skular).size).toBe(skular.length)
  })

  it('AR-18: ad kategoriyle baştan değil içeriden eşleşirse (doğrudan git yok) kategorinin TÜM modelleri listeye girer', async () => {
    // "fan": Kanal Fanları + Banyo Fanları adlarında geçer (puan 2); modellerin çoğunun kendi adında "fan" yok ("Lineo Quiet Model 7", "Punto Flo").
    // Önce yalnız kendi adında "fan" geçen 1 model sayılıyordu (canlıda 24); prototipte tür bulunduysa türün bütün modelleri gelir (217).
    const sonuc = await aramaYap({ q: 'fan', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.dogrudan).toBeNull()
    // Kanal Fanları: 30 (Lineo), Banyo Fanları: Punto 1 + Işık 1 + Yalnız Türkçe 1 = 3
    expect(sonuc.modelToplam).toBe(33)
    const skular = sonuc.modeller.map((m) => m.sku)
    expect(new Set(skular).size).toBe(skular.length)
  })

  it('AR-18: tür modelleri en çok 3 kategoriden gelir (puan, sonra kısa ad); kalan kategorinin modeli yalnız kendi adı eşleşirse girer', async () => {
    const agac = [
      kategori({ id: 'k-a', kod: 'a', ad_tr: 'Duman Fanları', ad_en: 'A' }),
      kategori({ id: 'k-b', kod: 'b', ad_tr: 'Plug Fanlar', ad_en: 'B' }),
      kategori({ id: 'k-c', kod: 'c', ad_tr: 'Radyal Fanlar', ad_en: 'C' }),
      kategori({ id: 'k-d', kod: 'd', ad_tr: 'Santrifüj Fan Takımı Özel', ad_en: 'D' }),
    ]
    const seriler = ['a', 'b', 'c', 'd'].map((k) => aile({ id: `a-${k}`, kategori_id: `k-${k}`, kod: `s-${k}`, ad_tr: `Seri ${k}`, ad_en: `Series ${k}` }))
    const modeller: Record<string, KatalogModelOzet[]> = Object.fromEntries(
      ['a', 'b', 'c', 'd'].map((k) => [`a-${k}`, [model({ id: `m-${k}`, aile_id: `a-${k}`, sku: `X-${k}`, ad_tr: `Urun ${k}`, ad_en: `Item ${k}` })]]),
    )
    const y = yukleyiciler({
      kategoriAgaci: vi.fn(async () => agac),
      yayindakiSeriler: vi.fn(async () => seriler),
      aileModelleri: vi.fn(async (id: string) => modeller[id] ?? []),
    })
    const sonuc = await aramaYap({ q: 'fan', sayfa: 1, dil: 'tr' }, y)
    // Puan eşit (2); kısa ad önce: "Plug Fanlar" (11), "Radyal Fanlar" (13), "Duman Fanları" (13, alfabe: Duman < Radyal), "Santrifüj…" dışarıda.
    expect(sonuc.modeller.map((m) => m.sku).sort()).toEqual(['X-a', 'X-b', 'X-c'])
  })

  it('AR-18: tür modelleri sıranın başındadır, kendi adı eşleşen model tekrarlanmaz', async () => {
    const sonuc = await aramaYap({ q: 'fan', sayfa: 1, dil: 'tr' }, yukleyiciler())
    const lineoIlk = sonuc.modeller.filter((m) => m.sku === 'VRT-17160')
    expect(lineoIlk).toHaveLength(1)
  })

  it('kategorinin modeli yoksa doğrudan git çıkmaz', async () => {
    const y = yukleyiciler({ aileModelleri: vi.fn(async () => []) })
    const sonuc = await aramaYap({ q: 'kanal fan', sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.dogrudan).toBeNull()
  })
})

describe('sayfalama (24 model)', () => {
  it('30 model: sayfa 1 = 24, sayfa 2 = 6; toplam ve sayfa sayısı', async () => {
    expect(ARAMA_SAYFA_BOYUTU).toBe(24)
    const bir = await aramaYap({ q: 'lineo', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(bir.modelToplam).toBe(30)
    expect(bir.sayfaSayisi).toBe(2)
    expect(bir.sayfa).toBe(1)
    expect(bir.modeller).toHaveLength(24)
    const iki = await aramaYap({ q: 'lineo', sayfa: 2, dil: 'tr' }, yukleyiciler())
    expect(iki.sayfa).toBe(2)
    expect(iki.modeller).toHaveLength(6)
    const hepsi = [...bir.modeller, ...iki.modeller].map((m) => m.sku)
    expect(new Set(hepsi).size).toBe(30)
  })

  it('aralık dışı sayfa son sayfaya, sıfır ve negatif ilk sayfaya iner', async () => {
    const uzak = await aramaYap({ q: 'lineo', sayfa: 99, dil: 'tr' }, yukleyiciler())
    expect(uzak.sayfa).toBe(2)
    expect(uzak.modeller).toHaveLength(6)
    const eksi = await aramaYap({ q: 'lineo', sayfa: -3, dil: 'tr' }, yukleyiciler())
    expect(eksi.sayfa).toBe(1)
  })

  it('model yokken sayfa sayısı 1', async () => {
    const sonuc = await aramaYap({ q: 'punto', sayfa: 5, dil: 'tr' }, yukleyiciler())
    expect(sonuc.sayfaSayisi).toBe(1)
    expect(sonuc.sayfa).toBe(1)
  })
})

describe('sonuçsuz, "bunu mu demek istediniz" ve gevşetme', () => {
  it('hiçbir şey bulunmazsa sonuçsuz; öneri ve gevşetme boş', async () => {
    const sonuc = await aramaYap({ q: 'xqzvwk', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc).toMatchObject({ durum: 'sonucsuz', toplam: 0, dogrudan: null, seriler: [], modeller: [], sayfalar: [], gevsek: null, bunuMu: null })
    expect(sonuc.q).toBe('xqzvwk')
  })

  it('katalog boşsa (veri yok) sonuçsuz, hata değil', async () => {
    const y = yukleyiciler({ kategoriAgaci: vi.fn(async () => []), yayindakiSeriler: vi.fn(async () => []) })
    const sonuc = await aramaYap({ q: 'lineo', sayfa: 1, dil: 'tr' }, y)
    expect(sonuc.durum).toBe('sonucsuz')
    expect(y.aileModelleri).not.toHaveBeenCalled()
  })

  it('yazım hatası: sonuç yokken katalog sözcüğüne düzeltme önerir, sonuç yine boştur (prototip kuralı: eşleme tolerans taşımaz)', async () => {
    const sonuc = await aramaYap({ q: 'sessizz', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.durum).toBe('sonucsuz')
    expect(sonuc.bunuMu).toMatchObject({ q: 'sessiz' })
    const iki = await aramaYap({ q: 'fanalri', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(iki.durum).toBe('sonucsuz')
    // URN-371: ad ve sorgu ek atılmış biçimde karşılaştırılır (prototip `soz`): "fanlari" → "fan"; aynı puanda kısa ad önde (prototip `sirala`).
    expect(iki.bunuMu).toEqual({ ad: 'Işık Panel Fanı', q: 'fanlari' })
  })

  it('AR-9: "kanall fan" (kanal sözcüğünde fazladan harf) sonuç vermez, "Kanal Fanları" önerir', async () => {
    const sonuc = await aramaYap({ q: 'kanall fan', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.durum).toBe('sonucsuz')
    expect(sonuc.toplam).toBe(0)
    expect(sonuc.seriler).toEqual([])
    expect(sonuc.modeller).toEqual([])
    expect(sonuc.bunuMu).toEqual({ ad: 'Kanal Fanları', q: 'kanal fan' })
  })

  it('AR-9: öneri koşulu, sonucu olmayan her yanlış yazımda aynıdır (6 sorgu)', async () => {
    const beklenen: Record<string, string> = {
      kanall: 'kanal',
      fanlarr: 'fanlari',
      sessizz: 'sessiz',
      lineoo: 'lineo',
      puntoo: 'punto',
      banyoo: 'banyo',
    }
    for (const [q, dogru] of Object.entries(beklenen)) {
      const sonuc = await aramaYap({ q, sayfa: 1, dil: 'tr' }, yukleyiciler())
      expect(sonuc.durum, q).toBe('sonucsuz')
      expect(sonuc.bunuMu?.q, q).toBe(dogru)
    }
  })

  it('AR-9: sonucu olan sorguda öneri çıkmaz (öneri yalnız boş sonuçta)', async () => {
    for (const q of ['kanal fan', 'lineo', 'punto']) expect((await aramaYap({ q, sayfa: 1, dil: 'tr' }, yukleyiciler())).bunuMu, q).toBeNull()
  })

  it('rakamlı ve korunan sözcükler düzeltilmez', async () => {
    const sonuc = await aramaYap({ q: 'avens', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.bunuMu).toBeNull()
  })

  it('gevşetme: sayı içeren sözcük önce atılır, gevşek çift (özgün, kullanılan) döner', async () => {
    const sonuc = await aramaYap({ q: 'lineo quiet 99999', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.durum).toBe('sonuc')
    expect(sonuc.gevsek).toEqual({ q: 'lineo quiet 99999', q2: 'lineo quiet' })
    expect(sonuc.seriler.map((s) => s.slug)).toEqual(['vortice-lineo-quiet-sessiz-kanal-fanlari'])
  })

  it('gevşetme: yalnız sayı kalacaksa gevşetilmez', async () => {
    const sonuc = await aramaYap({ q: 'xqzvwk 99999', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.durum).toBe('sonucsuz')
    expect(sonuc.gevsek).toBeNull()
  })

  it('tek sözcük gevşetilmez', async () => {
    const sonuc = await aramaYap({ q: 'xqzvwk', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.gevsek).toBeNull()
  })

  it('doğrudan bulunan sorguda gevşek/öneri yok', async () => {
    const sonuc = await aramaYap({ q: 'kanal fan', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.gevsek).toBeNull()
    expect(sonuc.bunuMu).toBeNull()
  })
})

describe('sayfalar grubu', () => {
  it('"teklif" teklif sayfasını verir; adres rota tablosundan, iki dilde', async () => {
    const tr = await aramaYap({ q: 'teklif', sayfa: 1, dil: 'tr' }, yukleyiciler())
    // Prototip canlı doğrulaması: "teklif" → Teklif iste + Nasıl teklif alınır ("teklif nasil" sözcüğü sorguyla başlar).
    expect(tr.sayfalar).toEqual([
      { anahtar: 't.teklif-iste', href: '/tr/teklif-iste' },
      { anahtar: 't.nasil-teklif-alinir', href: '/tr/destek' },
    ])
    expect(tr.durum).toBe('sonuc')
    expect(tr.toplam).toBe(2)
    const en = await aramaYap({ q: 'quote', sayfa: 1, dil: 'en' }, yukleyiciler())
    expect(en.sayfalar).toEqual([{ anahtar: 't.teklif-iste', href: '/en/request-quote' }])
  })

  it('TR sözcüğü EN sayfasında sayfa vermez', async () => {
    const en = await aramaYap({ q: 'teklif', sayfa: 1, dil: 'en' }, yukleyiciler())
    expect(en.sayfalar).toEqual([])
  })

  it('sayfa sözcüğü yalnız tam, "sözcük + boşluk" ya da ≥3 harflik baş eşleşmesidir', async () => {
    const iletisim = await aramaYap({ q: 'ilet', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(iletisim.sayfalar.map((s) => s.anahtar)).toEqual(['t.iletisim'])
    const kisa = await aramaYap({ q: 'il', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(kisa.sayfalar).toEqual([])
  })
})

describe('hata yolları ve değişmezlik', () => {
  it('yükleyici hatası yutulmaz', async () => {
    const y = yukleyiciler({ yayindakiSeriler: vi.fn(async () => { throw new Error('ağ yok') }) })
    await expect(aramaYap({ q: 'lineo', sayfa: 1, dil: 'tr' }, y)).rejects.toThrow('ağ yok')
  })

  it('model okuması düşerse tüm arama düşer (yarım sonuç dönmez)', async () => {
    const y = yukleyiciler({ aileModelleri: vi.fn(async (id: string) => { if (id === 'a-punto') throw new Error('model okunamadı'); return MODELLER[id] ?? [] }) })
    await expect(aramaYap({ q: 'lineo', sayfa: 1, dil: 'tr' }, y)).rejects.toThrow('model okunamadı')
  })

  it('yükleyiciden gelen satırlar değişmez', async () => {
    const once = JSON.stringify([AGAC, LINEO, MODELLER])
    await aramaYap({ q: 'kanal fan', sayfa: 1, dil: 'tr' }, yukleyiciler())
    await aramaYap({ q: 'lineo quiet 99999', sayfa: 2, dil: 'en' }, yukleyiciler())
    expect(JSON.stringify([AGAC, LINEO, MODELLER])).toBe(once)
  })

  it('her model okuması seri başına bir kez yapılır', async () => {
    const y = yukleyiciler()
    await aramaYap({ q: 'lineo quiet 99999', sayfa: 1, dil: 'tr' }, y)
    expect(y.aileModelleri).toHaveBeenCalledTimes(5)
    expect(y.kategoriAgaci).toHaveBeenCalledTimes(1)
    expect(y.yayindakiSeriler).toHaveBeenCalledTimes(1)
  })
})

describe('gevşetme maliyet tavanı (URN-203 D3 güvenlik bulgusu 1)', () => {
  it('çok sözcüklü sorguda gevşetme denenmez (tek istekte onlarca tam tarama açılmaz)', async () => {
    const uzun = `lineo quiet ${Array.from({ length: 12 }, () => '1').join(' ')}`
    const sonuc = await aramaYap({ q: uzun, sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.gevsek).toBeNull()
  })

  it('tavan altındaki sorguda gevşetme eskisi gibi çalışır', async () => {
    const sonuc = await aramaYap({ q: 'lineo quiet 99999', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.gevsek).toEqual({ q: 'lineo quiet 99999', q2: 'lineo quiet' })
  })
})

describe('doğrulayıcı bulguları: ek kilit testleri (URN-203 #3111 hükmü)', () => {
  it('yazım hatası: "lineo qiet" → öneri "lineo quiet" (1 harf), liste boş', async () => {
    const sonuc = await aramaYap({ q: 'lineo qiet', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.durum).toBe('sonucsuz')
    expect(sonuc.bunuMu?.q).toBe('lineo quiet')
  })

  it('gevşetme: kalanda rakamsız ≥3 harfli sözcük yoksa gevşetilmez ("xqzvwk 17160")', async () => {
    const sonuc = await aramaYap({ q: 'xqzvwk 17160', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.gevsek).toBeNull()
  })

  it('gevşetme: sayı içeren sözcük sıradan bağımsız önce atılır ("lineo 99999 quiet")', async () => {
    const sonuc = await aramaYap({ q: 'lineo 99999 quiet', sayfa: 1, dil: 'tr' }, yukleyiciler())
    expect(sonuc.gevsek).toEqual({ q: 'lineo 99999 quiet', q2: 'lineo quiet' })
  })

  it('düzeltme önerisi yok: katalogda yakın sözcük olmayan sorguda bunuMu null ("pux" 3 harf, "zzzzzzzz" uzak)', async () => {
    for (const q of ['pux', 'zzzzzzzz']) expect((await aramaYap({ q, sayfa: 1, dil: 'tr' }, yukleyiciler())).bunuMu).toBeNull()
  })
})

describe('model satırı değer sütunları ve motor (AR-21, AR-22)', () => {
  const TEKNIK = { max_delivery_m3h: 260, noise_level_db_a: 24.5, motor_type: 'EC', max_static_pressure_pa: 147 }
  const teknikli = (teknik: KatalogModelOzet['teknik']) => yukleyiciler({ aileModelleri: vi.fn(async (aileId: string) => (aileId === 'a-lineo' ? [{ ...LINEO_ILK, teknik }] : (MODELLER[aileId] ?? []))) })

  // Prototip iki hâl (OPS, Arama.dc.html:67-71): ürün TÜRÜ bulunduysa satırda debi + ses VAR (KT.modeller(t, ['debi','ses'])); model/seri ADI ya da kodu aranınca
  // (R.model isabeti) `degerler: []`. Tür sorgusu "Kanal Fanları", isabet sorgusu SKU.
  const turdeSatir = async (dil: 'tr' | 'en', teknik: KatalogModelOzet['teknik']) => {
    const sonuc = await aramaYap({ q: dil === 'tr' ? 'Kanal Fanları' : 'Duct Fans', sayfa: 1, dil }, teknikli(teknik))
    return sonuc.modeller.find((m) => m.sku === 'VRT-17160')
  }

  it('tür bloğu: debi ve ses `teknik` alanından, dilin yerelinde ve birimiyle; motor tipi ayrı alan', async () => {
    const tr = await turdeSatir('tr', TEKNIK)
    expect(tr?.degerler).toEqual([{ v: '260', birim: 'm³/h' }, { v: '24,5', birim: 'dB(A)' }])
    expect(tr?.motor).toBe('EC')
    const en = await turdeSatir('en', TEKNIK)
    expect(en?.degerler).toEqual([{ v: '260', birim: 'm³/h', ek: '(153 CFM)' }, { v: '24.5', birim: 'dB(A)' }]) // EN: ABD birimi parantezle (prototip ekBirim)
  })

  it('tür bloğu: değeri olmayan sütunun v\'si null (satır "—" yazar, "0" yazılmaz); motor yoksa alan yok', async () => {
    const sonuc = await turdeSatir('tr', { max_delivery_m3h: 260 })
    expect(sonuc?.degerler).toEqual([{ v: '260', birim: 'm³/h' }, { v: null }])
    expect(sonuc).not.toHaveProperty('motor')
    const bos = await turdeSatir('tr', {})
    expect(bos?.degerler).toEqual([{ v: null }, { v: null }])
  })

  it('isabet satırı (model kodu ya da adı aranınca): değer ve motor yok, ad ve seri markalı (prototip R.model: degerler [], "Vortice Lineo 100" / "Vortice Lineo")', async () => {
    const sonuc = await aramaYap({ q: 'VRT-17160', sayfa: 1, dil: 'tr' }, teknikli(TEKNIK))
    expect(sonuc.modeller[0]?.degerler).toEqual([])
    expect(sonuc.modeller[0]).not.toHaveProperty('motor')
    const agac = [kategori({ id: 'k-kanal', kod: 'duct-fans', ad_tr: 'Kanal Fanları', ad_en: 'Duct Fans' })]
    const a = aile({ id: 'a-lineo', kategori_id: 'k-kanal', marka_id: 'mk', kod: 'lineo', ad_tr: 'Lineo', ad_en: 'Lineo' })
    const markali = yukleyiciler({
      kategoriAgaci: vi.fn(async () => agac),
      yayindakiSeriler: vi.fn(async () => [a]),
      aileModelleri: vi.fn(async () => [model({ id: 'm1', aile_id: 'a-lineo', sku: 'VRT-17144', ad_tr: 'Lineo 100', ad_en: 'Lineo 100' })]),
      markalar: vi.fn(async () => [{ id: 'mk', ad: 'Vortice', slug: 'vortice' }] as KatalogMarka[]),
    })
    const isabet = await aramaYap({ q: 'VRT-17144', sayfa: 1, dil: 'tr' }, markali)
    expect(isabet.modeller.map((m) => [m.ad, m.seriAd, m.degerler.length])).toEqual([['Vortice Lineo 100', 'Vortice Lineo', 0]])
  })

  it('aramaSutunlari: debi+ses varsa ikisi; yoksa kategorinin ilk ikisi; kategori bilinmiyorsa debi+ses', () => {
    expect(aramaSutunlari(['debi', 'basinc', 'ses'])).toEqual(['debi', 'ses'])
    expect(aramaSutunlari(['guc', 'akim', 'gerilim'])).toEqual(['guc', 'akim'])
    // AR-22: debisi olan kategoride ses sütunu yoksa güç ses yuvasına düşmez (yuva "—")
    expect(aramaSutunlari(['debi', 'guc', 'akim'])).toEqual(['debi', 'ses'])
    expect(aramaSutunlari(undefined)).toEqual(['debi', 'ses'])
  })
})

describe('aramaOneriEslesmeleri (AR-P2: markalar 3, ürün grupları 2, ürün türleri 3)', () => {
  const MARKA = { id: 'm1', slug: 'vortice', ad: ' Vortice ', logo_yol: 'https://medya.venthub.com.tr/vortice.svg' } as KatalogMarka

  it('ad eşleşen marka (logo https), kök kategori ürün grubu, alt kategori ürün türü; modeli olmayan çıkmaz; kısa sorguda boş', async () => {
    const y = yukleyiciler({ markalar: vi.fn(async () => [MARKA]) })
    const m = await aramaOneriEslesmeleri({ q: 'vortice', dil: 'tr' }, y)
    expect(m.markalar).toEqual([{ ad: 'Vortice', logo: 'https://medya.venthub.com.tr/vortice.svg', href: expect.stringContaining('vortice') }])
    const k = await aramaOneriEslesmeleri({ q: 'konut', dil: 'tr' }, yukleyiciler())
    expect(k.gruplar.map((g) => g.ad)).toEqual(['Konut Havalandırma Ürünleri'])
    expect(k.turler).toEqual([])
    const b = await aramaOneriEslesmeleri({ q: 'banyo', dil: 'tr' }, yukleyiciler())
    expect(b.turler.map((t) => t.ad)).toEqual(['Banyo Fanları'])
    expect(b.turler[0]?.modelSayisi).toBe(3)
    expect(b.gruplar).toEqual([])
    expect(await aramaOneriEslesmeleri({ q: 'k', dil: 'tr' }, yukleyiciler())).toEqual({ markalar: [], gruplar: [], turler: [], sss: [] })
  })

  it('SSS (AR-P2, OPS-812): sorgu sözcüklerinin hepsi soru + cevap + tür adında geçerse; en çok 3; satır tür sayfasına gider; okuyucu yoksa grup yok', async () => {
    const soru = (id: string, tr: string, cevap: string, en: string) => ({ id, kategori_id: 'k-banyo', sira: 1, soru_tr: tr, soru_en: en, cevap_tr: cevap, cevap_en: cevap }) as KatalogKategoriSss
    const sorular = [
      soru('1', 'Banyo fanı sessiz mi?', 'Düşük ses seviyeli modeller vardır.', 'Is the bath fan quiet?'),
      soru('2', 'Bakım nasıl yapılır?', 'Filtre yılda bir temizlenir.', 'How is maintenance done?'),
      soru('3', 'Kablo kesiti nedir?', 'Banyo içinde 3 x 1 mm2.', 'Cable size?'),
      soru('4', 'Montaj nerede olmalı?', 'Banyo tavanında.', 'Where to mount?'),
    ]
    const sss = vi.fn(async () => sorular)
    const m = await aramaOneriEslesmeleri({ q: 'banyo sessiz', dil: 'tr' }, yukleyiciler({ sss }))
    expect(m.sss).toEqual([{ ad: 'Banyo fanı sessiz mi?', alt: 'Banyo Fanları' }])
    const t = await aramaOneriEslesmeleri({ q: 'banyo', dil: 'tr' }, yukleyiciler({ sss }))
    expect(t.sss.map((x) => x.ad)).toEqual(['Banyo fanı sessiz mi?', 'Bakım nasıl yapılır?', 'Kablo kesiti nedir?'])
    const en = await aramaOneriEslesmeleri({ q: 'bath fan', dil: 'en' }, yukleyiciler({ sss }))
    expect(en.sss.map((x) => x.ad)).toEqual(['Is the bath fan quiet?', 'How is maintenance done?', 'Cable size?'])
    const yok = await aramaOneriEslesmeleri({ q: 'banyo', dil: 'tr' }, yukleyiciler())
    expect(yok.sss).toEqual([])
    // Tek okuma: öneri başına tür sayısı kadar değil, bir kez çağrılır.
    sss.mockClear()
    await aramaOneriEslesmeleri({ q: 'banyo', dil: 'tr' }, yukleyiciler({ sss }))
    expect(sss).toHaveBeenCalledTimes(1)
  })

  it('SSS okuması düşerse yalnız SSS grubu boş kalır; ürün grupları ve türler gelir', async () => {
    const sss = vi.fn(async (): Promise<readonly KatalogKategoriSss[]> => { throw new Error('veritabanı yok') })
    const m = await aramaOneriEslesmeleri({ q: 'banyo', dil: 'tr' }, yukleyiciler({ sss }))
    expect(m.sss).toEqual([])
    expect([...m.gruplar, ...m.turler].map((x) => x.ad)).toContain('Banyo Fanları')
  })
})

describe('AR-2: üst aile doğrudan git (prototip "lineo" → Lineo sayfası)', () => {
  const LINEO_ES = aile({ id: 'a-lineo-es', kategori_id: 'k-kanal', ust_aile_id: 'u-lineo', kod: 'lineo-es', ad_tr: 'Lineo ES Kanal Fanları', ad_en: 'Lineo ES Duct Fans', slug_tr: 'lineo-es-kanal-fanlari', slug_en: 'lineo-es-duct-fans' })
  const LINEO_UST = aile({ ...LINEO, ust_aile_id: 'u-lineo' })
  const UST = { id: 'u-lineo', marka_id: 'mk', kod: 'lineo', ad: 'Vortice Lineo', slug_tr: 'vortice-lineo-serisi', slug_en: 'vortice-lineo-series', sira: 0 }
  const markalar = [{ id: 'mk', ad: 'Vortice', slug: 'vortice' }] as KatalogMarka[]
  const y = (o: Partial<AramaYukleyicileri> = {}) =>
    yukleyiciler({
      yayindakiSeriler: vi.fn(async () => [LINEO_UST, LINEO_ES, PUNTO]),
      aileModelleri: vi.fn(async (id: string) => (id === 'a-lineo-es' ? [model({ id: 'm-es1', aile_id: 'a-lineo-es', sku: 'ES-1', ad_tr: 'Lineo ES 100', ad_en: 'Lineo ES 100' })] : (MODELLER[id] ?? []))),
      markalar: vi.fn(async () => markalar),
      ustAile: vi.fn(async (id: string) => (id === 'u-lineo' ? UST : null)),
      ...o,
    })

  it('sorgu üst aile adıyla (marka ön eksiz) eşleşince doğrudan git aile sayfasıdır; serileri ve modelleri ailenin', async () => {
    const sonuc = await aramaYap({ q: 'lineo', sayfa: 1, dil: 'tr' }, y())
    expect(sonuc.dogrudan?.ad).toBe('Vortice Lineo')
    expect(sonuc.dogrudan?.href).toMatch(/vortice-lineo-serisi/)
    expect(sonuc.dogrudan?.seriSayisi).toBe(2)
    expect(sonuc.seriler.map((s) => s.ad)).toEqual(expect.arrayContaining(['Lineo Quiet Sessiz Kanal Fanları', 'Lineo ES Kanal Fanları']))
  })

  it('marka ve kısa sorgu üst aileye daraltmaz: "vortice", "vort", "li" doğrudan yok; "lineo", "lin", "vortice lineo", "vortice lin" aile', async () => {
    for (const q of ['vortice', 'vort', 'li']) expect((await aramaYap({ q, sayfa: 1, dil: 'tr' }, y())).dogrudan, q).toBeNull()
    for (const q of ['lineo', 'lin', 'vortice lineo', 'vortice lin']) expect((await aramaYap({ q, sayfa: 1, dil: 'tr' }, y())).dogrudan?.ad, q).toBe('Vortice Lineo')
  })

  it('gerçek ad çifti (canlı bulgu): "vortice" marka aramasıdır, kısa adı "Vorticel" olan aileye gitmez; "vorticel" ve "vortice vorticel" aileye gider', async () => {
    const VTC_UST = { id: 'u-vorticel', marka_id: 'mk', kod: 'vorticel', ad: 'Vortice Vorticel', slug_tr: 'vortice-vorticel-serisi', slug_en: 'vortice-vorticel-series', sira: 1 }
    const VTC_A = aile({ id: 'a-vtc-a', kategori_id: 'k-kanal', ust_aile_id: 'u-vorticel', kod: 'vorticel-a', ad_tr: 'Vorticel A Aspiratör', ad_en: 'Vorticel A Extractor', slug_tr: 'vorticel-a-aspirator', slug_en: 'vorticel-a-extractor' })
    const VTC_B = aile({ id: 'a-vtc-b', kategori_id: 'k-kanal', ust_aile_id: 'u-vorticel', kod: 'vorticel-b', ad_tr: 'Vorticel B Aspiratör', ad_en: 'Vorticel B Extractor', slug_tr: 'vorticel-b-aspirator', slug_en: 'vorticel-b-extractor' })
    const yv = y({
      yayindakiSeriler: vi.fn(async () => [VTC_A, VTC_B, PUNTO]),
      aileModelleri: vi.fn(async (id: string) => (id.startsWith('a-vtc') ? [model({ id: `m-${id}`, aile_id: id, sku: `V-${id}`, ad_tr: 'Vorticel 100', ad_en: 'Vorticel 100' })] : (MODELLER[id] ?? []))),
      ustAile: vi.fn(async (id: string) => (id === 'u-vorticel' ? VTC_UST : null)),
    })
    for (const q of ['vortice', 'vorti', 'vort']) expect((await aramaYap({ q, sayfa: 1, dil: 'tr' }, yv)).dogrudan, q).toBeNull()
    for (const q of ['vorticel', 'vortice vorticel']) expect((await aramaYap({ q, sayfa: 1, dil: 'tr' }, yv)).dogrudan?.ad, q).toBe('Vortice Vorticel')
  })

  it('aile doğrudanında adı eşleşen öteki seri de listede kalır (ailenin serileri önde)', async () => {
    const OTEKI = aile({ id: 'a-lin', kategori_id: 'k-banyo', kod: 'lin', ad_tr: 'Linea Panel Fanı', ad_en: 'Linea Panel Fan' })
    const sonuc = await aramaYap(
      { q: 'lin', sayfa: 1, dil: 'tr' },
      y({
        yayindakiSeriler: vi.fn(async () => [LINEO_UST, LINEO_ES, OTEKI]),
        aileModelleri: vi.fn(async (id: string) => (id === 'a-lin' ? [model({ id: 'm-l1', aile_id: 'a-lin', sku: 'LN-1', ad_tr: 'Linea 100', ad_en: 'Linea 100' })] : id === 'a-lineo-es' ? [model({ id: 'm-es1', aile_id: 'a-lineo-es', sku: 'ES-1', ad_tr: 'Lineo ES 100', ad_en: 'Lineo ES 100' })] : (MODELLER[id] ?? []))),
      }),
    )
    expect(sonuc.dogrudan?.ad).toBe('Vortice Lineo')
    expect(sonuc.dogrudan?.seriSayisi).toBe(2)
    expect(sonuc.seriler.map((s) => s.ad).slice(-1)).toEqual(['Linea Panel Fanı'])
  })

  it('üst aile okuyucusu verilmezse ya da tek serili üst ailede doğrudan git yoktur (davranış değişmez)', async () => {
    const yok = await aramaYap({ q: 'lineo', sayfa: 1, dil: 'tr' }, yukleyiciler({ yayindakiSeriler: vi.fn(async () => [LINEO_UST, LINEO_ES]) }))
    expect(yok.dogrudan).toBeNull()
    const tek = await aramaYap({ q: 'lineo', sayfa: 1, dil: 'tr' }, y({ yayindakiSeriler: vi.fn(async () => [LINEO_UST, PUNTO]) }))
    expect(tek.dogrudan).toBeNull()
  })

  it('tür doğrudanı üst aileden önce gelir; ilgisiz sorguda doğrudan yok', async () => {
    const tur = await aramaYap({ q: 'kanal', sayfa: 1, dil: 'tr' }, y())
    expect(tur.dogrudan?.ad).toBe('Kanal Fanları')
    const yok = await aramaYap({ q: 'punto', sayfa: 1, dil: 'tr' }, y())
    expect(yok.dogrudan).toBeNull()
  })
})
