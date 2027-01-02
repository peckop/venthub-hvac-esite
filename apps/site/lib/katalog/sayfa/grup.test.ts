// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogKategori, KatalogKategoriSss, KatalogMarka, KatalogMarkaSerisi, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { grupIcerigi, soyKimlikleri, type GrupYukleyicileri } from './grup'

/**
 * Ürün grubu içeriği (TSR-150 GR). SAF + DI: yükleyiciler sahte, adresler GERÇEK rota tablosundan (tohum) doğrulanır. Beklenen değerler
 * bilerek düz yazıdır (bağımsız kaynak).
 */

function dugum(o: Partial<KategoriDugumu>): KategoriDugumu {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [],
    sira: 0, cocuklar: [], ...o,
  } as KategoriDugumu
}

// KTL-391: markasız seride `marka_id` boştur; veri tipi yenilenene dek fikstür boş kimliği de kabul eder.
function seri(o: Partial<Omit<KatalogMarkaSerisi, 'marka_id'>> & { marka_id?: string | null }): KatalogMarkaSerisi {
  return {
    id: 'a', marka_id: 'm1', kategori_id: 'k-banyo', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null,
    sira: 0, model_sayisi: 1, ...o,
  } as KatalogMarkaSerisi
}

function model(o: Partial<KatalogModelOzet>): KatalogModelOzet {
  return {
    id: 'mo', aile_id: 'a', sku: 'AVE-01801', model_kodu: null, ad_tr: 'Model', ad_en: 'Model', kisa_aciklama_tr: null,
    kisa_aciklama_en: null, slug_tr: null, slug_en: null, teknik: {}, teklif_modu: false, ...o,
  } as KatalogModelOzet
}

const GRUP = dugum({
  id: 'k-konut', kod: 'konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products',
  slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products', aciklama_tr: 'Evler için havalandırma.', aciklama_en: null,
  cocuklar: [
    dugum({ id: 'k-banyo', ust_id: 'k-konut', kademe: 2, kod: 'banyo', ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans', slug_tr: 'banyo-fanlari', gorsel_yol: '/g/banyo.png' }),
    dugum({ id: 'k-bos', ust_id: 'k-konut', kademe: 2, kod: 'bos', ad_tr: '  ', ad_en: '' }),
  ],
})

const KATEGORI = { id: 'k-konut' } as KatalogKategori
const MARKALAR = [{ id: 'm1', ad: 'Vortice' }, { id: 'm2', ad: 'AVenS' }] as KatalogMarka[]

interface Ayar {
  kategori?: KatalogKategori | null
  seriler?: KatalogMarkaSerisi[]
  modeller?: Record<string, KatalogModelOzet[]>
  sss?: KatalogKategoriSss[]
  agac?: KategoriDugumu[]
  baglanti?: readonly string[]
  alanlar?: Record<string, string[]>
  sayimlar?: Array<{ kategori_id: string; model_sayisi: number; kapak_gorsel_yol: null }>
}

function yukleyiciler(a: Ayar = {}): GrupYukleyicileri {
  return {
    kategori: async () => (a.kategori === undefined ? KATEGORI : a.kategori),
    kategoriAgaci: async () => a.agac ?? [GRUP],
    modelSayilari: async () => a.sayimlar ?? [{ kategori_id: 'k-banyo', model_sayisi: 2, kapak_gorsel_yol: null }, { kategori_id: 'k-konut', model_sayisi: 1, kapak_gorsel_yol: null }],
    seriler: async () => a.seriler ?? [],
    markalar: async () => MARKALAR,
    aileModelleri: async (id) => a.modeller?.[id] ?? [],
    sss: async () => a.sss ?? [],
    bulucuVerisi: async () => null,
    baglantilar: async () => a.baglanti ?? [],
    ...(a.alanlar === undefined ? {} : { aileAlanKodlari: async () => new Map(Object.entries(a.alanlar ?? {}).map(([id, k]) => [id, new Set(k)])) }),
  }
}

const SERILER = [
  seri({ id: 's-banyo', kategori_id: 'k-banyo', ad_tr: 'Punto Evo', ad_en: 'Punto Evo', kapak_gorsel_yol: '/g/punto.png', model_sayisi: 2 }),
  // Doğrudan gruba bağlı seri (bilinen bulgu: kartta sayılıyor, listede yoktu).
  seri({ id: 's-dogrudan', kategori_id: 'k-konut', marka_id: 'm2', ad_tr: 'Ofis Serisi', ad_en: 'Office', model_sayisi: 1 }),
]
const MODELLER = {
  's-banyo': [
    model({ id: 'm-1', sku: 'AVE-01801', ad_tr: 'Punto 100', ad_en: 'Punto 100', slug_tr: 'avens-5a-hiz-anahtari', model_kodu: 'P100', teknik: { max_delivery_m3h: 95, noise_level_db_a: 31.5 } }),
    model({ id: 'm-2', sku: 'X-2', ad_tr: 'Punto 120', ad_en: '', teknik: { max_delivery_m3h: 120 } }),
  ],
  's-dogrudan': [model({ id: 'm-3', sku: 'X-3', ad_tr: 'Ofis 1', ad_en: 'Office 1' })],
}

describe('soyKimlikleri', () => {
  it('düğüm ve bu dilde adı dolu soyu; adı boş dal ve altı yok', () => {
    expect(soyKimlikleri(GRUP, 'tr')).toEqual(['k-konut', 'k-banyo'])
    const derin = dugum({ id: 'a', cocuklar: [dugum({ id: 'b', cocuklar: [dugum({ id: 'c' }), dugum({ id: 'd', ad_tr: '', ad_en: '' })] })] })
    expect(soyKimlikleri(derin, 'en')).toEqual(['a', 'b', 'c'])
  })
})

describe('grupIcerigi', () => {
  it('kategori yoksa ya da ağaçta bulunmuyorsa null', async () => {
    expect(await grupIcerigi('x', 'tr', yukleyiciler({ kategori: null }))).toBeNull()
    expect(await grupIcerigi('x', 'tr', yukleyiciler({ agac: [] }))).toBeNull()
  })

  it('başlık sayısı listelenen satır sayısıdır: doğrudan gruba bağlı seri de listededir (Jet Fanlar / 203-193 bulgusu)', async () => {
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler: SERILER, modeller: MODELLER }))
    expect(g?.modeller.map((m) => m.sku)).toEqual(['AVE-01801', 'X-2', 'X-3'])
    expect(g?.modelSayisi).toBe(3)
    expect(g?.turSayisi).toBe(1)
  })

  it('KTL-391: markasız seri (marka_id boş) düşmez; tür kartında ve model satırında marka alanı yoktur, markalı kardeşi aynı kalır', async () => {
    const seriler = [
      seri({ id: 's-markali', kategori_id: 'k-banyo', ad_tr: 'Punto Evo', ad_en: 'Punto Evo', model_sayisi: 1 }),
      seri({ id: 's-markasiz', kategori_id: 'k-banyo', marka_id: null, ad_tr: 'Yalın Seri', ad_en: 'Plain Series', model_sayisi: 1 }),
    ]
    const modeller = { 's-markali': [model({ id: 'm-1', sku: 'A-1' })], 's-markasiz': [model({ id: 'm-2', sku: 'B-1' })] }
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler, modeller }))
    expect(g?.modeller.map((m) => m.sku).sort()).toEqual(['A-1', 'B-1'])
    expect(g?.modeller.find((m) => m.sku === 'B-1')?.marka).toBeUndefined()
    expect(g?.modeller.find((m) => m.sku === 'B-1')?.markaKodlari).toBeUndefined()
    expect(g?.modeller.find((m) => m.sku === 'A-1')?.marka).toBe('Vortice')
    const kartlar = g?.turler.find((t) => t.id === 'k-banyo')?.seriler ?? []
    expect(kartlar.map((s) => [s.ad, s.marka])).toEqual(expect.arrayContaining([['Punto Evo', 'Vortice'], ['Yalın Seri', undefined]]))
    expect(g?.turler.find((t) => t.id === 'k-banyo')?.markalar).toBe('Vortice')
  })

  it('GR-67 (prototip: "1 ürün türü · 37 model"): alt kategorisi olmayan grup kendi başına tek türdür; seriler o türün altında, kart adres taşımaz', async () => {
    const jet = dugum({ id: 'k-jet', kod: 'jet-fans', ad_tr: 'Jet Fanlar', ad_en: 'Jet Fans', slug_tr: 'jet-fanlar', slug_en: 'jet-fans', gorsel_yol: '/g/jet.png', cocuklar: [] })
    const seriler = [seri({ id: 's-jet', kategori_id: 'k-jet', ad_tr: 'Jet A', ad_en: 'Jet A', model_sayisi: 2 })]
    const y = { ...yukleyiciler({ agac: [jet], kategori: { id: 'k-jet' } as KatalogKategori, seriler, modeller: { 's-jet': [model({ id: 'j-1', sku: 'J-1' }), model({ id: 'j-2', sku: 'J-2' })] } }), modelSayilari: async () => [{ kategori_id: 'k-jet', model_sayisi: 2, kapak_gorsel_yol: null }] }
    const g = await grupIcerigi('jet-fanlar', 'tr', y)
    expect(g?.turSayisi).toBe(1)
    expect(g?.turler[0]).toMatchObject({ id: 'k-jet', ad: 'Jet Fanlar', modelSayisi: 2 })
    expect(g?.turler[0]?.href).toBeUndefined()
    expect(g?.turler[0]?.seriler.map((s) => s.ad)).toEqual(['Jet A'])
    expect(g?.modelSayisi).toBe(2)
  })

  it('URN-339/5: türün serileri prototipteki mekân sırasıyla (veri sırası AVenS önce olsa da Comfort, Sal, AVenS aspiratör, HF/S); bilinmeyen kod sona', async () => {
    const jet = dugum({ id: 'k-jet', kod: 'jet-fans', ad_tr: 'Jet Fanlar', ad_en: 'Jet Fans', slug_tr: 'jet-fanlar', slug_en: 'jet-fans', gorsel_yol: '/g/jet.png', cocuklar: [] })
    const sira = [['avens-hucreli-hf-s', 'HF/S'], ['bilinmeyen-seri', 'Bilinmeyen'], ['avens-hucreli-aspiratorler', 'AVenS Asp'], ['vortice-qbk-he-sal', 'Sal'], ['vortice-qbk-he-comfort', 'Comfort']] as const
    const seriler = sira.map(([kod, ad], i) => seri({ id: `s-${i}`, kategori_id: 'k-jet', kod, ad_tr: ad, ad_en: ad, model_sayisi: 1 }))
    const modeller = Object.fromEntries(seriler.map((s, i) => [s.id, [model({ id: `m-${i}`, sku: `M-${i}` })]]))
    const y = { ...yukleyiciler({ agac: [jet], kategori: { id: 'k-jet' } as KatalogKategori, seriler, modeller }), modelSayilari: async () => [{ kategori_id: 'k-jet', model_sayisi: 5, kapak_gorsel_yol: null }] }
    const g = await grupIcerigi('jet-fanlar', 'tr', y)
    expect(g?.turler[0]?.seriler.map((s) => s.ad)).toEqual(['Comfort', 'Sal', 'AVenS Asp', 'HF/S', 'Bilinmeyen'])
  })

  it('kasa serisi (prototip kart:false) tür kartı olarak çizilmez; modelleri listede ve sayıda kalır', async () => {
    const kasa = seri({ id: 's-kasa', kategori_id: 'k-banyo', kod: 'avens-qe-b-kasa', ad_tr: 'AVenS QE-B Kasa', ad_en: 'AVenS QE-B Housing', model_sayisi: 1 })
    const g = await grupIcerigi(
      'konut-havalandirma-urunleri',
      'tr',
      yukleyiciler({ seriler: [...SERILER, kasa], modeller: { ...MODELLER, 's-kasa': [model({ id: 'k-1', sku: 'AVE-11560', ad_tr: 'QE-B K90', ad_en: 'QE-B K90' })] } }),
    )
    expect(g?.turler.flatMap((t) => t.seriler.map((s) => s.ad))).not.toContain('AVenS QE-B Kasa')
    expect(g?.modeller.map((m) => m.sku)).toContain('AVE-11560')
    expect(g?.modelSayisi).toBe(4)
  })

  it('GR-41: model satırının seri kimliği seri KODUdur (dilden bağımsız); adres parçası bulucunun seri: hedefiyle eşleşmezdi', async () => {
    const quiet = seri({ id: 's-quiet', kategori_id: 'k-banyo', kod: 'vortice-lineo-quiet', ad_tr: 'Lineo Quiet', slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-silent-duct-fans', model_sayisi: 1 })
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler: [quiet], modeller: { 's-quiet': [model({ id: 'q-1', sku: 'Q-1' })] } }))
    expect(g?.modeller.map((m) => m.seriKimlik)).toEqual(['vortice-lineo-quiet'])
  })

  it('GR-53: çocuksuz "grup-tür" kökü (Nem Alma) kendisi tür olarak ilgili türlerde çıkar; kartı seri sayfasına gider', async () => {
    const nem = dugum({ id: 'k-nem', kod: 'dehumidifiers', ad_tr: 'Nem Alma Cihazları', ad_en: 'Dehumidifiers', slug_tr: 'nem-alma-cihazlari', slug_en: 'dehumidifiers', cocuklar: [] })
    const deumido = seri({ id: 's-deumido', kategori_id: 'k-nem', ad_tr: 'Vortice Deumido', ad_en: 'Vortice Deumido', slug_tr: 'vortice-deumido-nem-alma-cihazlari', slug_en: 'vortice-deumido-dehumidifiers', model_sayisi: 3 })
    const y = yukleyiciler({
      agac: [GRUP, nem],
      seriler: [...SERILER, deumido],
      modeller: MODELLER,
      baglanti: ['dehumidifiers'],
      sayimlar: [{ kategori_id: 'k-banyo', model_sayisi: 2, kapak_gorsel_yol: null }, { kategori_id: 'k-konut', model_sayisi: 1, kapak_gorsel_yol: null }, { kategori_id: 'k-nem', model_sayisi: 3, kapak_gorsel_yol: null }],
    })
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', y)
    expect(g?.ilgili).toMatchObject([{ kod: 'dehumidifiers', ad: 'Nem Alma Cihazları', modelSayisi: 3, href: '/tr/urunler/vortice-deumido-nem-alma-cihazlari' }])
  })

  it('GR-52/53: ilgili ürün türleri başka grubun türünden gelir; tek serili türün kartı seri sayfasına gider; kendi altındaki, modeli olmayan ve ağaçta olmayan bağlantı çıkmaz', async () => {
    const hrv = dugum({
      id: 'k-igk', kod: 'igk', ad_tr: 'Isı Geri Kazanım', ad_en: 'Heat Recovery', slug_tr: 'isi-geri-kazanim',
      cocuklar: [
        dugum({ id: 'k-tek-oda', ust_id: 'k-igk', kademe: 2, kod: 'single-room-hrv', ad_tr: 'Tek Oda Isı Geri Kazanım Cihazları', ad_en: 'Decentralised Heat Recovery Units', slug_tr: 'tek-oda-isi-geri-kazanim-cihazlari', slug_en: 'decentralised-heat-recovery-units', gorsel_yol: '/g/tek-oda.png' }),
        dugum({ id: 'k-bos-tur', ust_id: 'k-igk', kademe: 2, kod: 'dehumidifiers', ad_tr: 'Nem Alma', ad_en: 'Dehumidifiers', slug_tr: 'nem-alma-cihazlari' }),
      ],
    })
    const mono = seri({ id: 's-mono', kategori_id: 'k-tek-oda', ad_tr: 'Vortice VORT MONO', ad_en: 'Vortice VORT MONO', slug_tr: 'vortice-vort-mono', slug_en: 'vortice-vort-mono', model_sayisi: 8 })
    const y = yukleyiciler({
      agac: [GRUP, hrv],
      seriler: [...SERILER, mono],
      modeller: MODELLER,
      baglanti: ['single-room-hrv', 'dehumidifiers', 'banyo', 'yok-boyle-tur'],
      sayimlar: [{ kategori_id: 'k-banyo', model_sayisi: 2, kapak_gorsel_yol: null }, { kategori_id: 'k-konut', model_sayisi: 1, kapak_gorsel_yol: null }, { kategori_id: 'k-tek-oda', model_sayisi: 8, kapak_gorsel_yol: null }],
    })
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', y)
    expect(g?.ilgili).toEqual([
      { kod: 'single-room-hrv', slug: 'tek-oda-isi-geri-kazanim-cihazlari', ad: 'Tek Oda Isı Geri Kazanım Cihazları', modelSayisi: 8, href: '/tr/urunler/vortice-vort-mono', foto: '/g/tek-oda.png' },
    ])
    // İlgili tür grubun kendi sayısına katılmaz.
    expect(g?.modelSayisi).toBe(3)
  })

  it('GR-52/53: bağlantısı olmayan grupta ilgili tür listesi boştur; bağlantı okuma hatası yutulmaz', async () => {
    expect((await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler: SERILER, modeller: MODELLER })))?.ilgili).toEqual([])
    const y = { ...yukleyiciler({ seriler: SERILER, modeller: MODELLER }), baglantilar: async () => Promise.reject(new Error('bağlantı okunamadı')) }
    await expect(grupIcerigi('konut-havalandirma-urunleri', 'tr', y)).rejects.toThrow('bağlantı okunamadı')
  })

  it('tür: adı boş tür çıkmaz; ad, adres, fotoğraf, sayı ve marka yazısı verilir', async () => {
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler: SERILER, modeller: MODELLER }))
    expect(g?.turler).toHaveLength(1)
    expect(g?.turler[0]).toMatchObject({ id: 'k-banyo', ad: 'Banyo Fanları', href: '/tr/urunler/banyo-fanlari', foto: '/g/banyo.png', modelSayisi: 2, markalar: 'Vortice' })
    expect(g?.turler[0]?.seriler.map((s) => s.ad)).toEqual(['Punto Evo'])
    expect(g?.turAdlari).toEqual({ 'k-banyo': 'Banyo Fanları', 'k-konut': 'Konut Havalandırma Ürünleri' })
    expect(g?.kapakFoto).toBe('/g/banyo.png')
  })

  it('URN-372/G3 (prototip UrunGrubu.dc.html:61): kademesi tanımlı grupta türler kademe sırasıyla, kademesizler sona; her türde kademe adı ve toplamı', async () => {
    const kontrol = dugum({
      id: 'k-kontrol', kod: 'kontrol', ad_tr: 'Kontrol', ad_en: 'Control', slug_tr: 'kontrol',
      cocuklar: [
        dugum({ id: 'k-mek', ust_id: 'k-kontrol', kademe: 2, kod: 'mekanik-aksesuar', ad_tr: 'Mekanik', ad_en: 'Mech', slug_tr: 'mekanik' }),
        dugum({ id: 'k-diger', ust_id: 'k-kontrol', kademe: 2, kod: 'baska-tur', ad_tr: 'Başka', ad_en: 'Other', slug_tr: 'baska' }),
        dugum({ id: 'k-fc', ust_id: 'k-kontrol', kademe: 2, kod: 'frequency-converters', ad_tr: 'Frekans', ad_en: 'FC', slug_tr: 'frekans' }),
        dugum({ id: 'k-sc', ust_id: 'k-kontrol', kademe: 2, kod: 'speed-controllers', ad_tr: 'Hız', ad_en: 'SC', slug_tr: 'hiz' }),
      ],
    })
    const g = await grupIcerigi('kontrol', 'tr', yukleyiciler({
      kategori: { id: 'k-kontrol' } as KatalogKategori,
      agac: [kontrol],
      sayimlar: [{ kategori_id: 'k-mek', model_sayisi: 4, kapak_gorsel_yol: null }, { kategori_id: 'k-diger', model_sayisi: 3, kapak_gorsel_yol: null }, { kategori_id: 'k-fc', model_sayisi: 35, kapak_gorsel_yol: null }, { kategori_id: 'k-sc', model_sayisi: 2, kapak_gorsel_yol: null }, { kategori_id: 'k-kontrol', model_sayisi: 44, kapak_gorsel_yol: null }],
    }))
    expect(g?.turler.map((t) => [t.kod, t.kademe?.ad, t.kademe?.modelSayisi])).toEqual([
      ['frequency-converters', 'Elektrik Aksesuarları', 37],
      ['speed-controllers', 'Elektrik Aksesuarları', 37],
      ['mekanik-aksesuar', 'Mekanik Aksesuarlar', 4],
      ['baska-tur', undefined, undefined],
    ])
  })

  it('model satırı: değerler sütun sırasıyla, eksik değer null; adres rota tablosundan; seri görseli', async () => {
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler: SERILER, modeller: MODELLER }))
    expect(g?.sutunlar).toEqual(['debi', 'basinc', 'ses'])
    const ilk = g?.modeller[0]
    expect(ilk).toMatchObject({ sku: 'AVE-01801', kod: 'P100', marka: 'Vortice', seri: 'Punto Evo', tur: 'k-banyo', gorsel: '/g/punto.png', href: '/tr/urunler/avens-5a-hiz-anahtari-p-ave-01801' })
    expect(ilk?.degerler).toEqual([{ v: '95', birim: 'm³/h' }, { v: null }, { v: '31,5', birim: 'dB(A)' }])
    expect(g?.modeller[1]?.degerler).toEqual([{ v: '120', birim: 'm³/h' }, { v: null }, { v: null }])
    expect(g?.modeller[2]).toMatchObject({ tur: 'k-konut', marka: 'AVenS', marka_suz: 'AVenS' })
  })

  it('URN-449: model fotoğrafı tek ortak kuraldan: kendi fotoğrafı etiketsiz, SKU adlı seri fotoğrafı etiketsiz, başka model seri kapağı etiketli', async () => {
    const y: GrupYukleyicileri = {
      ...yukleyiciler({ seriler: SERILER, modeller: MODELLER }),
      fotografliModeller: async () => ['m-1'],
      seriGorselYollari: async () => [{ model_id: 'm-2', yol: 'https://medya/x-2.webp' }, { model_id: 'm-3', yol: 'https://medya/baska-model.webp' }],
      modelGorselleri: async () => [],
      modelGalerileri: async () => new Map([['m-1', [{ foto_turu: 'model', yol: '/g/kendi.png' }]]]) as never,
    }
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', y)
    const bySku = new Map(g?.modeller.map((m) => [m.sku, m]))
    expect(bySku.get('AVE-01801')).toMatchObject({ gorsel: '/g/kendi.png', seriGorseli: false })
    expect(bySku.get('X-2')).toMatchObject({ gorsel: 'https://medya/x-2.webp', seriGorseli: false })
    expect(bySku.get('X-3')).toMatchObject({ gorsel: 'https://medya/baska-model.webp', seriGorseli: true })
  })

  it('URN-372/G2 (prototip katalog.js modeller()): varsayılan sıra değerleri tam olan modeller önce; eşitte veri sırası korunur', async () => {
    const eksikli = { 's-banyo': [
      model({ id: 'a', sku: 'A-1', ad_tr: 'A', ad_en: 'A', teknik: {} }),
      model({ id: 'b', sku: 'B-1', ad_tr: 'B', ad_en: 'B', teknik: { max_delivery_m3h: 95 } }),
      model({ id: 'c', sku: 'C-1', ad_tr: 'C', ad_en: 'C', teknik: { max_delivery_m3h: 95, noise_level_db_a: 31.5 } }),
      model({ id: 'd', sku: 'D-1', ad_tr: 'D', ad_en: 'D', teknik: { max_delivery_m3h: 80 } }),
    ] }
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler: [SERILER[0] as KatalogMarkaSerisi], modeller: eksikli }))
    expect(g?.modeller.map((m) => m.sku)).toEqual(['C-1', 'B-1', 'D-1', 'A-1'])
  })

  it('GR-65 + URN-403: model satırı "SKU · motor · seri": kod yoksa SKU, motor teknikten; seri satırı kısa ad, marka ayrı alanda olduğundan seri adında yok', async () => {
    const seriler = [seri({ id: 's-ca', kategori_id: 'k-banyo', marka_id: 'm1', ad_tr: 'Vortice CA ES', ad_en: 'Vortice CA ES', model_sayisi: 2 })]
    const modeller = {
      's-ca': [
        model({ id: 'm-a', sku: 'VRT-16200', ad_tr: 'CA 100 ES', ad_en: 'CA 100 ES', teknik: { motor_type: 'EC', diameter_mm: 100, ip_rating: 'IPX4' } }),
        model({ id: 'm-b', sku: 'VRT-16201', model_kodu: ' P125 ', ad_tr: 'CA 125 ES', ad_en: 'CA 125 ES', teknik: { motor_type: '  ', diameter_mm: 'yüz' } }),
      ],
    }
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler, modeller }))
    const [a, b] = g?.modeller ?? []
    expect(a).toMatchObject({ kod: 'VRT-16200', motor: 'EC', cap: 100, koruma: 'IPX4', seri: 'CA ES' })
    expect(b).toMatchObject({ kod: 'P125', seri: 'CA ES' })
    expect(b?.motor).toBeUndefined()
    expect(b?.cap).toBeUndefined()
    expect(b?.koruma).toBeUndefined()
  })

  it('GR-41: serisinin bağlı olduğu uygulama alanı kodları modele girer; bağ ya da okuyucu yoksa alan yoktur', async () => {
    const seriler = [seri({ id: 's-ca', kategori_id: 'k-banyo', marka_id: 'm1', ad_tr: 'Vortice CA ES', ad_en: 'Vortice CA ES', model_sayisi: 1 })]
    const modeller = { 's-ca': [model({ id: 'm-a', sku: 'VRT-1', ad_tr: 'A', ad_en: 'A', teknik: {} })] }
    const bagli = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler, modeller, alanlar: { 's-ca': ['konut', 'ofis-ticari'] } }))
    expect(bagli?.modeller[0]?.alanKodlari).toEqual(['konut', 'ofis-ticari'])
    const bagsiz = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler, modeller, alanlar: {} }))
    expect(bagsiz?.modeller[0]?.alanKodlari).toBeUndefined()
    const okuyucusuz = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler, modeller }))
    expect(okuyucusuz?.modeller[0]?.alanKodlari).toBeUndefined()
  })

  it('GR-61: besleme fazı sayı ya da metin ("1", "3") olarak okunur; başka değer girmez', async () => {
    const seriler = [seri({ id: 's-ca', kategori_id: 'k-banyo', marka_id: 'm1', ad_tr: 'Vortice CA ES', ad_en: 'Vortice CA ES', model_sayisi: 4 })]
    const modeller = {
      's-ca': [
        model({ id: 'm-a', sku: 'VRT-1', ad_tr: 'A', ad_en: 'A', teknik: { phase: 3 } }),
        model({ id: 'm-b', sku: 'VRT-2', ad_tr: 'B', ad_en: 'B', teknik: { phase: '1' } }),
        model({ id: 'm-c', sku: 'VRT-3', ad_tr: 'C', ad_en: 'C', teknik: { phase: ' 3 ' } }),
        model({ id: 'm-d', sku: 'VRT-4', ad_tr: 'D', ad_en: 'D', teknik: { phase: 'üç' } }),
      ],
    }
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler, modeller }))
    expect(g?.modeller.map((m) => m.faz)).toEqual([3, 1, 3, undefined])
  })

  it('UK-26: kontrol alanı olmayan model de "sade" (sensörsüz) sayılır; nemölçer ve zaman rölesi kendi değerini taşır', async () => {
    const seriler = [seri({ id: 's-ca', kategori_id: 'k-banyo', marka_id: 'm1', ad_tr: 'Vortice CA ES', ad_en: 'Vortice CA ES', model_sayisi: 3 })]
    const modeller = {
      's-ca': [
        model({ id: 'm-a', sku: 'VRT-1', ad_tr: 'A', ad_en: 'A', teknik: {} }),
        model({ id: 'm-b', sku: 'VRT-2', ad_tr: 'B', ad_en: 'B', teknik: { has_humidistat: true } }),
        model({ id: 'm-c', sku: 'VRT-3', ad_tr: 'C', ad_en: 'C', teknik: { has_timer: true } }),
      ],
    }
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler, modeller }))
    expect(g?.modeller.map((m) => m.kontrol)).toEqual(['sade', 'nem', 'zaman'])
  })

  it('HS-143: teknik.pq_curve (en yüksek hız eğrisi) satıra egri olarak girer; bozuk ya da tek noktalı eğri girmez', async () => {
    const seriler = [seri({ id: 's-ca', kategori_id: 'k-banyo', marka_id: 'm1', ad_tr: 'Vortice CA ES', ad_en: 'Vortice CA ES', model_sayisi: 3 })]
    const modeller = {
      's-ca': [
        model({ id: 'm-a', sku: 'VRT-1', ad_tr: 'A', ad_en: 'A', teknik: { pq_curve: [[0, 200], [100, 150], [300, 0]] } }),
        model({ id: 'm-b', sku: 'VRT-2', ad_tr: 'B', ad_en: 'B', teknik: { pq_curve: [[0, 200]] } }),
        model({ id: 'm-c', sku: 'VRT-3', ad_tr: 'C', ad_en: 'C', teknik: { pq_curve: 'bozuk' } }),
      ],
    }
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler, modeller }))
    const [a, b, c] = g?.modeller ?? []
    expect(a?.egri).toEqual([[0, 200], [100, 150], [300, 0]])
    expect(b?.egri).toBeUndefined()
    expect(c?.egri).toBeUndefined()
  })

  it('İngilizce: adı o dilde boş model satırı listeye ve sayıya girmez; tanım yoksa null', async () => {
    const g = await grupIcerigi('residential-ventilation-products', 'en', yukleyiciler({ seriler: SERILER, modeller: MODELLER }))
    expect(g?.tanim).toBeNull()
    expect(g?.modeller.map((m) => m.sku)).toEqual(['AVE-01801', 'X-3'])
    expect(g?.modelSayisi).toBe(2)
  })

  it('İngilizce: adı o dilde boş tür çıkmaz, Türkçe ad cümleye ödünç girmez', async () => {
    const agac = [dugum({ ...GRUP, cocuklar: [dugum({ id: 'k-banyo', ust_id: 'k-konut', kod: 'banyo', ad_tr: 'Banyo Fanları', ad_en: '', slug_tr: 'banyo-fanlari' })] })]
    const g = await grupIcerigi('residential-ventilation-products', 'en', yukleyiciler({ agac, seriler: SERILER, modeller: MODELLER }))
    expect(g?.turler).toEqual([])
    expect(JSON.stringify(g)).not.toContain('Banyo Fanları')
    expect(g?.turAdlari).toEqual({ 'k-konut': 'Residential Ventilation Products' })
  })

  it('tanım kırpılarak gelir; modeli olmayan seri listede yok', async () => {
    const g = await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler: [...SERILER, seri({ id: 's-bos', model_sayisi: 0 })], modeller: MODELLER }))
    expect(g?.tanim).toBe('Evler için havalandırma.')
    expect(g?.modeller).toHaveLength(3)
  })

  it('SSS: iki dilde dolu soru ve cevap alınır, eksik dil düşer (TR ile doldurulmaz)', async () => {
    const sss = [
      { soru_tr: 'Soru 1', soru_en: 'Question 1', cevap_tr: 'Cevap 1', cevap_en: 'Answer 1' },
      { soru_tr: 'Soru 2', soru_en: null, cevap_tr: 'Cevap 2', cevap_en: null },
    ] as KatalogKategoriSss[]
    const y = yukleyiciler({ seriler: SERILER, modeller: MODELLER, sss })
    expect((await grupIcerigi('konut-havalandirma-urunleri', 'tr', y))?.sss).toEqual([{ soru: 'Soru 1', cevap: 'Cevap 1' }, { soru: 'Soru 2', cevap: 'Cevap 2' }])
    expect((await grupIcerigi('residential-ventilation-products', 'en', y))?.sss).toEqual([{ soru: 'Question 1', cevap: 'Answer 1' }])
  })

  it('okuma hatası yutulmaz: model okuması düşerse içerik de düşer', async () => {
    const y = { ...yukleyiciler({ seriler: SERILER, modeller: MODELLER }), aileModelleri: async () => { throw new Error('ağ yok') } }
    await expect(grupIcerigi('konut-havalandirma-urunleri', 'tr', y)).rejects.toThrow('ağ yok')
  })

  it('girdi değişmez: ağaç ve seri listesi okumadan sonra aynı', async () => {
    const onceki = JSON.stringify([GRUP, SERILER])
    await grupIcerigi('konut-havalandirma-urunleri', 'tr', yukleyiciler({ seriler: SERILER, modeller: MODELLER }))
    expect(JSON.stringify([GRUP, SERILER])).toBe(onceki)
  })
})
