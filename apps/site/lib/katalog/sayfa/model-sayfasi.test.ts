import { describe, expect, it } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type {
  KatalogKategori,
  KatalogMarka,
  KatalogMarkaSerisi,
  KatalogModel,
  KatalogModelGorsel,
  KatalogModelKademe,
  KatalogModelOzet,
  KatalogVitrinAyari,
} from '@/lib/services/katalog/tipler'
import { seriKaydiOku } from './seri-kaydi'
import { GARANTI_KAYNAGI_DOGRULANDI, egriNoktalari, metinSayisiniYerelle, modelSayfaVerisi, sonektenBirim, tabloyaGirer, type ModelEtiketleri, type ModelYukleyicileri, modelAksesuarlari } from './model-sayfasi'

/**
 * Model sayfası verisi (TSR-150 MD): sahte olan yalnız okumalar; kural, rota tablosu ve sözlük sütunları GERÇEKTİR. Beklenen değerler
 * canlı ölçümden (16 Aralık, VRT-17160: tek kademe satırı yalnız P-Q eğrisi taşıyor) ve şartnamedeki değerlerden düz yazılmıştır.
 */

const PARCA = 'vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160'
const ETIKET: ModelEtiketleri = { evet: 'Evet', hayir: 'Hayır', hiz: (n) => `${n}. hız` }

const TEKNIK = {
  diameter_mm: 100,
  max_delivery_m3h: 260,
  max_pressure_pa: 147.1,
  max_absorbed_power_w: 27,
  noise_level_db_a: 26.1,
  size_a_mm: 210,
  size_b_mm: 294.5,
  weight_kg: 3.8,
  erp_compliant: true,
  pq_curve: '[[0, 149.7], [130, 75], [260, 0.1]]',
}

const MODEL: KatalogModel = {
  id: 'm-1',
  aile_id: 'a-lq',
  sku: 'VRT-17160',
  model_kodu: null,
  ad_tr: 'Lineo 100 Quiet',
  ad_en: 'Lineo 100 Quiet EN',
  kisa_aciklama_tr: 'Sessiz kanal fanı.',
  kisa_aciklama_en: 'Quiet duct fan.',
  slug_tr: 'vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h',
  slug_en: 'vortice-lineo-100-quiet-inline-duct-fan-147pa-260m3h',
  teknik: TEKNIK,
  teklif_modu: true,
  ekstra: null,
  kontrol: null,
  hiz_profili: null,
  isi_egrisi: null,
}

const KARDES: KatalogModelOzet = {
  ...MODEL,
  id: 'm-2',
  sku: 'VRT-17161',
  ad_tr: 'Lineo 125 Quiet',
  ad_en: 'Lineo 125 Quiet EN',
  slug_tr: 'vortice-lineo-125-quiet-kanal-tipi-fan',
  slug_en: 'vortice-lineo-125-quiet-inline-duct-fan',
  teknik: { ...TEKNIK, diameter_mm: 125, max_delivery_m3h: 320 },
}

const SERI: KatalogMarkaSerisi = {
  id: 'a-lq',
  marka_id: 'mk-1',
  kategori_id: 'k-kanal',
  ust_aile_id: null, kisa_ad_kayit: null,
  kod: 'lq',
  seri_kodu: null,
  ad_tr: 'Lineo Quiet Sessiz Kanal Fanları',
  ad_en: 'Lineo Quiet Inline Duct Fans',
  kisa_ad_tr: 'Lineo Quiet',
  kisa_ad_en: 'Lineo Quiet',
  slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari',
  slug_en: 'vortice-lineo-quiet-inline-duct-fans',
  aciklama_tr: null,
  aciklama_en: null,
  kapak_gorsel_yol: 'https://medya.example/seri.webp',
  sira: 1,
  model_sayisi: 2,
}

const MARKA: KatalogMarka = {
  id: 'mk-1',
  kod: 'vortice',
  slug: 'vortice',
  ad: 'Vortice',
  grup: null,
  merkez: null,
  mensei_tr: null,
  mensei_en: null,
  kurulus_yili: null,
  yetkili_distributor: false,
  web_url: null,
  logo_yol: 'https://medya.example/vortice.svg',
  foto_yollari: [],
  sira: 1,
}

const KATEGORI = (ek: Partial<KatalogKategori>): KatalogKategori => ({
  id: 'k',
  ust_id: null,
  kademe: 1,
  kod: 'k',
  baslik: false,
  slug_tr: null,
  slug_en: null,
  ad_tr: 'K',
  ad_en: 'K',
  kisa_ad_tr: null,
  kisa_ad_en: null,
  ikon: null,
  gorsel_yol: null,
  aciklama_tr: null,
  aciklama_en: null,
  kart_kolonlari: [],
  sira: 1,
  ...ek,
})

const AGAC: KategoriDugumu[] = [
  {
    ...KATEGORI({ id: 'k-konut', kod: 'konut', ad_tr: 'Konut Havalandırma', ad_en: 'Residential', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products' }),
    cocuklar: [
      { ...KATEGORI({ id: 'k-kanal', ust_id: 'k-konut', kademe: 2, kod: 'kanal', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'Duct Fans', slug_tr: 'kanal-tipi-fanlar', slug_en: 'duct-fans' }), cocuklar: [] },
    ],
  },
]

const KADEME = (ek: Partial<KatalogModelKademe>): KatalogModelKademe => ({
  id: 'kd',
  model_id: 'm-1',
  kademe_no: 1,
  etiket_tr: null,
  etiket_en: null,
  guc_w: null,
  akim_a: null,
  devir_dk: null,
  debi_m3h: null,
  basinc_pa: null,
  ses_lp_dba: null,
  ses_lp_mesafe_m: null,
  egri_pq: null,
  egri_pw: null,
  ses_lw: null,
  ses_lp: null,
  basinc_turu: null,
  ...ek,
})

const AYAR: KatalogVitrinAyari = { id: 'v', garanti_yil: 2, stok_gosterimi: 'sor', sosyal: [] }

function yukleyiciler(ek: Partial<ModelYukleyicileri> = {}): ModelYukleyicileri {
  return {
    model: async () => MODEL,
    seriler: async () => [SERI],
    seriAgir: async () => null,
    markalar: async () => [MARKA],
    kategoriAgaci: async () => AGAC,
    gorseller: async () => [],
    kademeler: async () => [],
    ozellikSozlugu: async () => ({
      gruplar: [{ id: 'g-1', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 1 }],
      ozellikler: [
        { id: 'o-1', anahtar: 'max_absorbed_power_w', etiket_tr: 'Güç', etiket_en: 'Power', grup: 'elektrik', birim: 'W', bicim: null, sira: 1 },
        { id: 'o-2', anahtar: 'erp_compliant', etiket_tr: 'ErP uyumlu', etiket_en: 'ErP compliant', grup: 'elektrik', birim: null, bicim: null, sira: 2 },
      ],
      degerler: [],
    }),
    aileModelleri: async () => [MODEL, KARDES],
    sss: async () => [{ id: 's-1', kategori_id: 'k-kanal', sira: 1, soru_tr: 'Sessiz mi?', soru_en: 'Quiet?', cevap_tr: 'Evet.', cevap_en: 'Yes.' }],
    vitrinAyari: async () => AYAR,
    ...ek,
  }
}

describe('modelSayfaVerisi', () => {
  it('kapak: ad, kod, seri adı, marka, çap ve değerler katalogdan; kademe yok → ses kartı çizilmez (URN-399, prototip Urun.dc.html:97-101)', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(v).not.toBeNull()
    expect(v?.ad).toBe('Lineo 100 Quiet')
    expect(v?.kod).toBe('VRT-17160')
    expect(v?.seriAdi).toBe('Lineo Quiet')
    expect(v?.seriSlug).toBe('lq')
    expect(v?.cap).toBe(100)
    expect(v?.marka).toMatchObject({ ad: 'Vortice', logo: 'https://medya.example/vortice.svg', href: '/tr/markalar/vortice' })
    expect(v?.kapakDegerleri).toEqual([
      { kod: 'debi', v: '260', birim: 'm³/h', enYuksek: true },
      { kod: 'basinc', v: '147,1', birim: 'Pa', enYuksek: true },
      { kod: 'guc', v: '27', birim: 'W' },
    ])
  })

  it('URN-442: kapak etiket türü kaydın anahtarından gelir: max_* en yüksek, nominal_* işaretsiz, karışık kayıtta her değer kendi türünü söyler; değer değişmez', async () => {
    const turOf = async (teknik: Record<string, unknown>) => {
      const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ model: async () => ({ ...MODEL, teknik: { rated_power_w: 27, ...teknik } as KatalogModel['teknik'] }) }), ETIKET)
      return v?.kapakDegerleri.filter((d) => d.kod === 'debi' || d.kod === 'basinc').map((d) => ({ kod: d.kod, v: d.v, enYuksek: d.enYuksek === true }))
    }
    expect(await turOf({ max_delivery_m3h: 1145, max_static_pressure_pa: 329.5 })).toEqual([
      { kod: 'debi', v: '1.145', enYuksek: true },
      { kod: 'basinc', v: '329,5', enYuksek: true },
    ])
    expect(await turOf({ nominal_delivery_m3h: 100, nominal_static_pressure_pa: 353 })).toEqual([
      { kod: 'debi', v: '100', enYuksek: false },
      { kod: 'basinc', v: '353', enYuksek: false },
    ])
    expect(await turOf({ max_delivery_m3h: 260, nominal_static_pressure_pa: 120 })).toEqual([
      { kod: 'debi', v: '260', enYuksek: true },
      { kod: 'basinc', v: '120', enYuksek: false },
    ])
    expect(await turOf({ nominal_delivery_m3h: 260, max_pressure_pa: 120 })).toEqual([
      { kod: 'debi', v: '260', enYuksek: false },
      { kod: 'basinc', v: '120', enYuksek: true },
    ])
  })

  it('kapak (EN): debi ve basınç kartı ABD birimini parantezle taşır (prototip ekBirim); Türkçede ek yok, güç ve ses değişmez', async () => {
    const en = await modelSayfaVerisi(PARCA, 'en', yukleyiciler(), ETIKET)
    expect(en?.kapakDegerleri.map((d) => ({ kod: d.kod, ek: d.ek }))).toEqual([
      { kod: 'debi', ek: '(153 CFM)' },
      { kod: 'basinc', ek: '(0.59 in. wg)' },
      { kod: 'guc', ek: undefined },
    ])
    const tr = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(tr?.kapakDegerleri.some((d) => d.ek !== undefined)).toBe(false)
  })

  it('MD-15: kapak ve Teknik aynı Lp değerini yazar: kademeli modelde aralık, kademesizde tek değer; ses kaydı hiç yoksa kart yok', async () => {
    const sozluk = async () => ({
      gruplar: [{ id: 'g-1', kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1 }],
      ozellikler: [{ id: 'o-1', anahtar: 'noise_level_db_a', etiket_tr: 'Ses basıncı', etiket_en: 'Sound pressure', grup: 'performans', birim: null, bicim: null, sira: 1 }],
      degerler: [],
    })
    const teknikSes = (v: Awaited<ReturnType<typeof modelSayfaVerisi>>) => v?.teknik.flatMap((g) => g.satirlar).find((s) => s.ad === 'Ses basıncı')?.v
    // Kademesiz (URN-399, OPS 25 Aralık; prototip Urun.dc.html:97-101): kapakta kart YOK, Teknik'te tek değer kalır (OPS-624/802).
    const kademesiz = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ ozellikSozlugu: sozluk }), ETIKET)
    expect(kademesiz?.kapakDegerleri.some((d) => d.kod === 'ses')).toBe(false)
    expect(teknikSes(kademesiz)).toBe('26,1 dB(A)')
    // Kademeli: kapak aralığı, Teknik aynı aralık; ham 26,1 sayfada görünmez.
    const kademeli = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ ozellikSozlugu: sozluk, kademeler: async () => [KADEME({ kademe_no: 1, ses_lp_dba: 22.8 }), KADEME({ kademe_no: 2, ses_lp_dba: 35.3 })] }), ETIKET)
    expect(kademeli?.kapakDegerleri.find((d) => d.kod === 'ses')?.v).toBe('22,8–35,3')
    expect(teknikSes(kademeli)).toBe('22,8–35,3 dB(A)')
    expect(JSON.stringify(kademeli?.teknik)).not.toContain('26,1')
    // Hiç ses kaydı yok: kart yok, Teknik'te de satır yok.
    const sesiz: Record<string, number | string | boolean> = { ...TEKNIK }
    delete sesiz['noise_level_db_a']
    const yok = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ ozellikSozlugu: sozluk, model: async () => ({ ...MODEL, teknik: sesiz }) }), ETIKET)
    expect(yok?.kapakDegerleri.some((d) => d.kod === 'ses')).toBe(false)
    expect(teknikSes(yok)).toBeUndefined()
  })

  it('MD-46: komşu tablosu dört değeri taşır; bu modelin Ses sütunu kapakla aynı Lp\'nin en yükseği (kademe varsa), komşular kendi kaydından', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ kademe_no: 1, ses_lp_dba: 22.8 }), KADEME({ kademe_no: 2, ses_lp_dba: 35.3 })] }), ETIKET)
    expect(v?.komsular.map((k) => k.tablo)).toEqual([
      { debi: '260', basinc: '147,1', guc: '27', ses: '35,3', sesMesafe: null },
      // OPS 24 Aralık (prototip Urun.dc.html:138): komşunun mesafesiz yedek alan değeri (26,1) bu tabloya girmez.
      { debi: '320', basinc: '147,1', guc: '27', ses: null, sesMesafe: null },
    ])
  })

  it('seri tablosunda Ses satırı yalnız Lp kaydı olan modelde çizilir: kademesiz ve yalnız yedek alanı olan modelde komşu ses hücreleri boş, Teknik satırı değişmez', async () => {
    const kademesiz = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(kademesiz?.komsular.map((k) => k.tablo.ses)).toEqual([null, null])
    expect(kademesiz?.kapakDegerleri.some((d) => d.kod === 'ses')).toBe(false)
  })

  it('MD-28: sınır metni yalnız seri kaydının özetinden gelir; ekstra (panel öne çıkan maddeleri) hiçbir dilde sınır olarak gösterilmez (prototipte ayrı yeri yok)', async () => {
    const al = (ekstra: KatalogModel['ekstra'], dil: 'tr' | 'en') => modelSayfaVerisi(PARCA, dil, yukleyiciler({ model: async () => ({ ...MODEL, ekstra }) }), ETIKET)
    for (const dil of ['tr', 'en'] as const) {
      expect((await al(['Yağlı havada kullanmayın.'], dil))?.sinir).toBeNull()
      expect((await al({ sinir_tr: 'Eski nesne biçimi.' }, dil))?.sinir).toBeNull()
      expect((await al(null, dil))?.sinir).toBeNull()
    }
  })

  it('MD-50: aksesuar kaynağı yok, liste boş (bölüm "kayıt yok" metniyle çizilir)', async () => {
    expect((await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET))?.aksesuarlar).toEqual([])
  })

  it('ses aralığı yalnız kademe Lp değerlerinden (en düşük–en yüksek); tek kademede tek değer', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ kademe_no: 1, ses_lp_dba: 22.8 }), KADEME({ kademe_no: 3, ses_lp_dba: 35.3 }), KADEME({ kademe_no: 2, ses_lp_dba: 30.8 })] }), ETIKET)
    expect(v?.kapakDegerleri.at(-1)).toEqual({ kod: 'ses', v: '22,8–35,3', birim: 'dB(A)', lp: true })
    const tek = await modelSayfaVerisi(PARCA, 'en', yukleyiciler({ kademeler: async () => [KADEME({ ses_lp_dba: 26.1 })] }), ETIKET)
    expect(tek?.kapakDegerleri.at(-1)).toEqual({ kod: 'ses', v: '26.1', birim: 'dB(A)', lp: true })
  })

  it('tur (MD-54): seri sayfasıyla aynı okuyucu; türdeki öteki seriler kategori sırasında, kendisi hariç', async () => {
    const ote = { ...SERI, id: 'a-es', kod: 'vortice-lineo-es', slug_tr: 'vortice-lineo-es-kanal-tipi-fanlar', slug_en: 'vortice-lineo-es-inline-duct-fans', model_sayisi: 5 }
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriler: async () => [SERI, ote] }), ETIKET)
    expect(v?.tur?.seriSayisi).toBe(2)
    expect(v?.tur?.otekiler.map((o) => [o.slug, o.modelSayisi])).toEqual([['vortice-lineo-es-kanal-tipi-fanlar', 5]])
  })

  it('URN-449: komşu satırların fotoğrafı tek ortak kuraldan (SKU adlı seri fotoğrafı etiketsiz, serinin kapağı etiketli); okumalar bağlı değilse kapak etiketsiz', async () => {
    const v = await modelSayfaVerisi(
      PARCA,
      'tr',
      yukleyiciler({
        fotografliModeller: async () => [],
        seriGorselYollari: async () => [{ model_id: 'm-2', yol: 'https://medya.example/VRT-17161.webp' }],
        modelGalerileri: async () => new Map(),
      }),
      ETIKET,
    )
    const komsu = (sku: string) => v?.komsular.find((k) => k.sku === sku)
    expect(komsu('VRT-17161')).toMatchObject({ gorsel: 'https://medya.example/VRT-17161.webp' })
    expect(komsu('VRT-17161')?.seriGorseli).toBeUndefined()
    expect(komsu(MODEL.sku)).toMatchObject({ gorsel: 'https://medya.example/seri.webp', seriGorseli: true })
    const eski = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(eski?.komsular.every((k) => k.gorsel === 'https://medya.example/seri.webp' && k.seriGorseli === undefined)).toBe(true)
  })

  it('tur: seri tek başınaysa öteki seri yok (satır çizilmez), seri bilinmiyorsa null', async () => {
    const tek = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(tek?.tur?.otekiler).toEqual([])
    const yok = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriler: async () => [] }), ETIKET)
    expect(yok?.tur).toBeNull()
  })

  it('konum: kategori zinciri, seri (birden çok modelde, bağlantılı) ve son öğe model; tek modelli seride seri katı yok', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(v?.konum.map((k) => k.ad)).toEqual(['Konut Havalandırma', 'Kanal Tipi Fanlar', 'Lineo Quiet', 'Lineo 100 Quiet'])
    expect(v?.konum.at(-1)).toEqual({ ad: 'Lineo 100 Quiet' })
    const tek = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ aileModelleri: async () => [MODEL] }), ETIKET)
    expect(tek?.konum.map((k) => k.ad)).toEqual(['Konut Havalandırma', 'Kanal Tipi Fanlar', 'Lineo 100 Quiet'])
  })

  it('kasa serisinin modeli (prototip kart:false): kırıntıdaki seri halkası ve seriye dön doğrudan üst serinin kasalar bölümüne gider (308\'e uğramaz)', async () => {
    const kasa = { ...SERI, kod: 'avens-qe-b-kasa', ad_tr: 'AVenS QE-B Kasa', kisa_ad_tr: 'QE-B Kasa', slug_tr: 'avens-qe-b-kasa', slug_en: 'avens-qe-b-housing' }
    const ust = { ...SERI, id: 'a-ust', kod: 'vortice-vort-quadro-evo', slug_tr: 'vortice-vort-quadro-evo', slug_en: 'vortice-vort-quadro-evo' }
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriler: async () => [kasa, ust] }), ETIKET)
    expect(v?.seriHref).toBe('/tr/urunler/vortice-vort-quadro-evo#k-kasalar')
    expect(v?.konum.find((k) => k.ad === 'QE-B Kasa')?.href).toBe('/tr/urunler/vortice-vort-quadro-evo#k-kasalar')
    const en = await modelSayfaVerisi(PARCA, 'en', yukleyiciler({ seriler: async () => [kasa, ust] }), ETIKET)
    expect(en?.seriHref).toBe('/en/products/vortice-vort-quadro-evo#k-kasalar')
  })

  it('MD-4: seri bir üst aileye bağlıysa konumda "Lineo serisi" katı (kategori ile seri arasında, bağlantılı); satırı okunamazsa ya da etiket verilmezse kat yok', async () => {
    const bagli = { ...SERI, ust_aile_id: 'u-lineo' }
    const UST = { id: 'u-lineo', marka_id: 'mk-1', kod: 'lineo', ad: 'Lineo', slug_tr: 'vortice-lineo-serisi', slug_en: 'vortice-lineo-range', sira: 1 }
    const etiket: ModelEtiketleri = { ...ETIKET, ustAileAdi: (ad) => `${ad} serisi` }
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriler: async () => [bagli], ustAile: async () => UST }), etiket)
    expect(v?.konum.map((k) => k.ad)).toEqual(['Konut Havalandırma', 'Kanal Tipi Fanlar', 'Lineo serisi', 'Lineo Quiet', 'Lineo 100 Quiet'])
    expect(v?.konum.find((k) => k.ad === 'Lineo serisi')?.href).toBeDefined()
    const yok = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriler: async () => [bagli], ustAile: async () => null }), etiket)
    expect(yok?.konum.map((k) => k.ad)).toEqual(['Konut Havalandırma', 'Kanal Tipi Fanlar', 'Lineo Quiet', 'Lineo 100 Quiet'])
    const etiketsiz = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriler: async () => [bagli], ustAile: async () => UST }), ETIKET)
    expect(etiketsiz?.konum.map((k) => k.ad)).toEqual(['Konut Havalandırma', 'Kanal Tipi Fanlar', 'Lineo Quiet', 'Lineo 100 Quiet'])
  })

  it('galeri (URN-448, OPS hükmü A): model fotoğrafları önce; yoksa dosya adı SKU olan seri fotoğrafı etiketsiz; hiçbiri yoksa seri görseli etiketli', async () => {
    const g = (ek: Partial<KatalogModelGorsel>): KatalogModelGorsel => ({ id: 'g', model_id: 'm-1', yol: 'https://medya.example/m1.webp', foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null, ...ek })
    // Model fotoğrafı her zaman önce: SKU adlı seri fotoğrafı galeriye karışmaz.
    const model = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ gorseller: async () => [g({}), g({ yol: 'https://medya.example/vortice/VRT-17160.webp', foto_turu: 'seri' }), g({ yol: '  ' })] }), ETIKET)
    expect(model?.gorseller).toEqual(['https://medya.example/m1.webp'])
    expect(model?.seriGorseli).toBe(false)
    // Model fotoğrafı yok, SKU adlı seri fotoğrafı var (büyük/küçük harf ve ?query önemsiz): modelin kendi fotoğrafı, etiketsiz.
    const skuAdli = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ gorseller: async () => [g({ foto_turu: 'seri', yol: 'https://medya.example/s/baska.webp' }), g({ foto_turu: 'seri', yol: 'https://medya.example/s/vrt-17160.WEBP?v=2' })] }), ETIKET)
    expect(skuAdli?.gorseller).toEqual(['https://medya.example/s/vrt-17160.WEBP?v=2'])
    expect(skuAdli?.seriGorseli).toBe(false)
    // Başka bir modelin SKU'su adlı seri fotoğrafı bu modelin değildir: modelin kendi seri satırı, o da SKU adlı değil, "Seri görseli".
    const baskasi = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ gorseller: async () => [g({ foto_turu: 'seri', yol: 'https://medya.example/s/VRT-17161.webp' })] }), ETIKET)
    expect(baskasi?.gorseller).toEqual(['https://medya.example/s/VRT-17161.webp'])
    expect(baskasi?.seriGorseli).toBe(true)
    // Modelin hiç satırı yok: serinin kapağı "Seri görseli" etiketiyle.
    const kapak = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ gorseller: async () => [] }), ETIKET)
    expect(kapak?.gorseller).toEqual(['https://medya.example/seri.webp'])
    expect(kapak?.seriGorseli).toBe(true)
  })

  it('eğri: kademe satırında yoksa modelin katalog eğrisi (JSON dizgisi); bozuk eğri bölüm açmaz', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(v?.egri).toEqual([{ ad: '1. hız', pq: [[0, 149.7], [130, 75], [260, 0.1]] }])
    const kademeli = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ kademe_no: 2, egri_pq: [[0, 100], [50, 0]] }), KADEME({ kademe_no: 1, egri_pq: [[0, 80], [40, 0]] })] }), ETIKET)
    expect(kademeli?.egri.map((e) => e.ad)).toEqual(['1. hız', '2. hız'])
    const bozuk = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ model: async () => ({ ...MODEL, teknik: { ...TEKNIK, pq_curve: 'bozuk' } }) }), ETIKET)
    expect(bozuk?.egri).toEqual([])
  })

  it('güç eğrisi (URN-344): kademenin egri_pw alanı eğriyle birlikte taşınır; yoksa ya da tek noktaysa alan hiç eklenmez', async () => {
    const v = await modelSayfaVerisi(
      PARCA,
      'tr',
      yukleyiciler({
        kademeler: async () => [
          KADEME({ kademe_no: 1, egri_pq: [[0, 80], [40, 0]], egri_pw: [[0, 10], [40, 14.5]] }),
          KADEME({ kademe_no: 2, egri_pq: [[0, 100], [50, 0]] }),
          KADEME({ kademe_no: 3, egri_pq: [[0, 120], [60, 0]], egri_pw: [[0, 10]] }),
        ],
      }),
      ETIKET,
    )
    expect(v?.egri).toEqual([
      { ad: '1. hız', pq: [[0, 80], [40, 0]], pw: [[0, 10], [40, 14.5]] },
      { ad: '2. hız', pq: [[0, 100], [50, 0]] },
      { ad: '3. hız', pq: [[0, 120], [60, 0]] },
    ])
  })

  it('kademe tablosu: yalnız sayı taşıyan satırlar; tamamen boş kademe (VRT-17160 canlı hâli) tabloya girmez', async () => {
    const bos = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ egri_pq: [[0, 1], [1, 0]] })] }), ETIKET)
    expect(bos?.kademeTablosu).toEqual([])
    const dolu = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ kademe_no: 2, debi_m3h: 1855.5, devir_dk: 1455, etiket_tr: 'Orta' }), KADEME({ kademe_no: 1, debi_m3h: 150 })] }), ETIKET)
    expect(dolu?.kademeTablosu).toEqual([
      { ad: '1. hız', debi: '150', basinc: null, guc: null, akim: null, devir: null },
      { ad: 'Orta', debi: '1.855,5', basinc: null, guc: null, akim: null, devir: '1.455' },
    ])
  })

  it('teknik gruplar: sözlükteki özellikler biçimli (birim, evet/hayır); ölçü harfleri ayrı ve sıralı', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(v?.teknik).toEqual([{ kod: 'elektrik', ad: 'Elektrik', satirlar: [{ ad: 'Güç', v: '27 W' }, { ad: 'ErP uyumlu', v: 'Evet' }] }])
    expect(v?.olculer).toEqual([{ ad: 'A', v: '210' }, { ad: 'B', v: '294,5' }])
    const en = await modelSayfaVerisi(PARCA, 'en', yukleyiciler(), ETIKET)
    expect(en?.teknik[0]?.ad).toBe('Electrical')
    expect(en?.olculer[1]).toEqual({ ad: 'B', v: '294.5' })
  })

  it('URN-264: eğri, iç kaynak alanları, dizi/nesne ve JSON metni özellik tablosuna girmez; birimsiz güç anahtar sonekinden W alır', async () => {
    const sozluk = async () => ({
      gruplar: [{ id: 'g-1', kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1 }],
      ozellikler: [
        { id: 'o-1', anahtar: 'max_absorbed_power_w', etiket_tr: 'Çekilen güç (en çok)', etiket_en: 'Power', grup: 'performans', birim: null, bicim: null, sira: 1 },
        { id: 'o-2', anahtar: 'pq_curve', etiket_tr: 'Basınç-debi eğrisi', etiket_en: 'PQ curve', grup: 'performans', birim: null, bicim: null, sira: 2 },
        { id: 'o-3', anahtar: 'pq_curve_kaynak', etiket_tr: 'Eğri kaynağı', etiket_en: 'Curve source', grup: 'performans', birim: null, bicim: null, sira: 3 },
        { id: 'o-4', anahtar: 'pq_curve_kaynak_ref', etiket_tr: 'Eğri kaynak atfı', etiket_en: 'Curve ref', grup: 'performans', birim: null, bicim: null, sira: 4 },
        { id: 'o-5', anahtar: 'ham_dizi', etiket_tr: 'Ham dizi', etiket_en: 'Raw array', grup: 'performans', birim: null, bicim: null, sira: 5 },
        { id: 'o-6', anahtar: 'ham_nesne', etiket_tr: 'Ham nesne', etiket_en: 'Raw object', grup: 'performans', birim: null, bicim: null, sira: 6 },
      ],
      degerler: [],
    })
    const teknik = {
      max_absorbed_power_w: 25,
      pq_curve: '[[0, 298.5], [25, 265]]',
      pq_curve_kaynak: 'kitapcik_grafik',
      pq_curve_kaynak_ref: 'Vortice 2024 s.12',
      ham_dizi: [[0, 1], [2, 3]],
      ham_nesne: { a: 1 },
    }
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ ozellikSozlugu: sozluk, model: async () => ({ ...MODEL, teknik }) }), ETIKET)
    expect(v?.teknik).toEqual([{ kod: 'performans', ad: 'Performans', satirlar: [{ ad: 'Çekilen güç (en çok)', v: '25 W' }] }])
    expect(JSON.stringify(v?.teknik)).not.toMatch(/kitapcik|\[\[|⟦/)
  })

  it('tabloyaGirer ve sonektenBirim: sınıf kuralı', () => {
    expect(tabloyaGirer('pq_curve', '[[0,1]]')).toBe(false)
    expect(tabloyaGirer('x_kaynak', 'a')).toBe(false)
    expect(tabloyaGirer('x_kaynak_ref', 'a')).toBe(false)
    expect(tabloyaGirer('x', [1])).toBe(false)
    expect(tabloyaGirer('x', { a: 1 })).toBe(false)
    expect(tabloyaGirer('x', null)).toBe(false)
    expect(tabloyaGirer('x', ' [1,2]')).toBe(false)
    expect(tabloyaGirer('x', 'metin')).toBe(true)
    expect(tabloyaGirer('x', 0)).toBe(true)
    expect(tabloyaGirer('x', false)).toBe(true)
    expect(sonektenBirim('max_absorbed_power_w')).toBe('W')
    expect(sonektenBirim('noise_level_db_a')).toBe('dB(A)')
    expect(sonektenBirim('absorbed_current_a')).toBe('A')
    expect(sonektenBirim('diameter_mm')).toBe('mm')
    expect(sonektenBirim('ip_rating')).toBe('')
  })

  it('komşular: serinin modelleri, çap ve debi ile; teklif listesi için iki dilin adı ve adresi', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(v?.komsular.map((k) => [k.sku, k.cap, k.debi])).toEqual([['VRT-17160', 100, '260'], ['VRT-17161', 125, '320']])
    expect(v?.komsular[1]?.adlar).toEqual({ tr: 'Vortice Lineo 125 Quiet', en: 'Vortice Lineo 125 Quiet EN' })
    // Rota tablosunda olmayan adres bağlantı almaz (404'e götürmez): kardeşin sahte slug'ı tabloda yok, kendi adresi var.
    expect(v?.komsular[1]?.adresler.tr).toBeNull()
    expect(v?.komsular[1]?.href).toBeUndefined()
    expect(v?.komsular[0]?.adresler.tr).toBe('/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160')
    expect(v?.adresler.en).toBe('/en/products/vortice-lineo-100-quiet-inline-duct-fan-147pa-260m3h-p-vrt-17160')
  })

  it('SSS dilin sorusu ve cevabı (ikisi de dolu olan); garanti süresi kaynağı doğrulanana kadar null (MD-22), ayarda 2 yıl yazsa da', async () => {
    const v = await modelSayfaVerisi(PARCA, 'en', yukleyiciler(), ETIKET)
    expect(v?.sss).toEqual([{ soru: 'Quiet?', cevap: 'Yes.' }])
    expect(GARANTI_KAYNAGI_DOGRULANDI).toBe(false)
    expect(v?.garantiYil).toBeNull()
    const yok = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ vitrinAyari: async () => null, sss: async () => [] }), ETIKET)
    expect(yok?.garantiYil).toBeNull()
    expect(yok?.sss).toEqual([])
  })

  it('model yok ya da bu dilde adı boş: null (çağıran "bulunamadı" çizer); seri okunamıyorsa model yine döner', async () => {
    expect(await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ model: async () => null }), ETIKET)).toBeNull()
    expect(await modelSayfaVerisi(PARCA, 'en', yukleyiciler({ model: async () => ({ ...MODEL, ad_en: ' ' }) }), ETIKET)).toBeNull()
    const seriz = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriler: async () => [] }), ETIKET)
    expect(seriz?.ad).toBe('Lineo 100 Quiet')
    expect(seriz?.marka).toBeUndefined()
    expect(seriz?.komsular).toEqual([])
  })

  it('okuma hatası yutulmaz (sayfa önbelleğe girmez)', async () => {
    await expect(modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => Promise.reject(new Error('ağ yok')) }), ETIKET)).rejects.toThrow('ağ yok')
  })
})

/**
 * Ses bölümü verisi (URN-260, MD-40..44). Beklenen sayılar şartnamedeki prototip ölçümüdür (Lineo 100 Quiet, VRT-17160):
 * Lp emiş 22,8/30,8/35,3; üfleme 22,5/30,3/35,1; gövde 16/23,5/28,4; Lw emiş 40,3/48,3/52,8; üfleme 40/47,8/52,6; gövde 36,5/44/48,9.
 */
const SES_KADEMELERI = (): KatalogModelKademe[] => [
  KADEME({ kademe_no: 3, etiket_tr: 'En yüksek', etiket_en: 'Highest', ses_lp_dba: 35.3, ses_lp: { emis: 35.3, ufleme: 35.1, govde: 28.4 }, ses_lw: { emis: 52.8, ufleme: 52.6, govde: 48.9 } }),
  KADEME({ kademe_no: 1, etiket_tr: 'En düşük', etiket_en: 'Lowest', ses_lp_dba: 22.8, ses_lp: { emis: 22.8, ufleme: 22.5, govde: 16 }, ses_lw: { emis: 40.3, ufleme: 40, govde: 36.5 } }),
  KADEME({ kademe_no: 2, etiket_tr: 'Orta', etiket_en: 'Medium', ses_lp_dba: 30.8, ses_lp: { emis: 30.8, ufleme: 30.3, govde: 23.5 }, ses_lw: { emis: 48.3, ufleme: 47.8, govde: 44 } }),
]

describe('modelSayfaVerisi: ses bölümü (URN-260)', () => {
  it('Lp ve Lw tabloları kademe sırasıyla (girdi sırası karışık), satırlar emiş, üfleme, gövde; sayılar TR biçiminde', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => SES_KADEMELERI() }), ETIKET)
    expect(v?.ses?.lp.kolonlar).toEqual(['En düşük', 'Orta', 'En yüksek'])
    const mesafesiz = [null, null, null]
    expect(v?.ses?.lp.satirlar).toEqual([
      { kod: 'emis', degerler: ['22,8', '30,8', '35,3'], mesafeler: mesafesiz },
      { kod: 'ufleme', degerler: ['22,5', '30,3', '35,1'], mesafeler: mesafesiz },
      { kod: 'govde', degerler: ['16', '23,5', '28,4'], mesafeler: mesafesiz },
    ])
    expect(v?.ses?.lw?.satirlar).toEqual([
      { kod: 'emis', degerler: ['40,3', '48,3', '52,8'], mesafeler: mesafesiz },
      { kod: 'ufleme', degerler: ['40', '47,8', '52,6'], mesafeler: mesafesiz },
      { kod: 'govde', degerler: ['36,5', '44', '48,9'], mesafeler: mesafesiz },
    ])
    expect(v?.ses?.emisHizlari).toEqual([
      { ad: 'En düşük', db: 22.8 },
      { ad: 'Orta', db: 30.8 },
      { ad: 'En yüksek', db: 35.3 },
    ])
  })

  it('yalnız ses_lp_dba dolu kademeler (ses_lp boş, KTL-217): Lp tablosu tek "oda" satırıdır; kademesi boş olan hücre null, ses_lp doluysa o kazanır', async () => {
    const kademeler = async () => [
      KADEME({ kademe_no: 1, etiket_tr: 'Düşük', etiket_en: 'Low', ses_lp_dba: 43.2, ses_lp: null }),
      KADEME({ kademe_no: 2, etiket_tr: 'Yüksek', etiket_en: 'High', ses_lp_dba: null, ses_lp: null }),
      KADEME({ kademe_no: 3, etiket_tr: 'En yüksek', etiket_en: 'Top', ses_lp_dba: 48, ses_lp: null }),
    ]
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler }), ETIKET)
    expect(v?.ses?.lp.kolonlar).toEqual(['Düşük', 'En yüksek'])
    expect(v?.ses?.lp.satirlar).toEqual([{ kod: 'oda', degerler: ['43,2', '48'], mesafeler: [null, null] }])
    expect(v?.ses?.lw).toBeNull()
    const karma = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ kademe_no: 1, etiket_tr: 'Düşük', etiket_en: 'Low', ses_lp_dba: 43.2, ses_lp: { emis: 40 } })] }), ETIKET)
    expect(karma?.ses?.lp.satirlar).toEqual([{ kod: 'emis', degerler: ['40'], mesafeler: [null] }])
  })

  it('EN: kademe adları ve sayı biçimi İngilizce (nokta)', async () => {
    const v = await modelSayfaVerisi(PARCA, 'en', yukleyiciler({ kademeler: async () => SES_KADEMELERI() }), ETIKET)
    expect(v?.ses?.lp.kolonlar).toEqual(['Lowest', 'Medium', 'Highest'])
    expect(v?.ses?.lp.satirlar[0]).toEqual({ kod: 'emis', degerler: ['22.8', '30.8', '35.3'], mesafeler: [null, null, null] })
  })

  it('kapak aralığı ve Lp tablosunun emiş satırı aynı en düşük ve en yüksek kademe değerini verir (MD-15 ile MD-42 tutarlı)', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => SES_KADEMELERI() }), ETIKET)
    expect(v?.kapakDegerleri.at(-1)).toEqual({ kod: 'ses', v: '22,8–35,3', birim: 'dB(A)', lp: true })
    const emis = v?.ses?.lp.satirlar[0]?.degerler
    expect([emis?.[0], emis?.at(-1)]).toEqual(['22,8', '35,3'])
  })

  it('Lp yoksa ses hiç yok: Lp hiçbir yerde yazılı değilse (ses_lp_dba da boş), yalnız Lw olsa da, ses_lp nesne dışı olsa da', async () => {
    const yok = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ kademe_no: 1, ses_lp_dba: null })] }), ETIKET)
    expect(yok?.ses).toBeNull()
    const yalnizLw = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ ses_lw: { emis: 40 } })] }), ETIKET)
    expect(yalnizLw?.ses).toBeNull()
    const bozuk = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ ses_lp: [22.8] }), KADEME({ kademe_no: 2, ses_lp: 'x' }), KADEME({ kademe_no: 3, ses_lp: {} })] }), ETIKET)
    expect(bozuk?.ses).toBeNull()
    expect((await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET))?.ses).toBeNull()
  })

  it('Lw yoksa yalnız lw boş; Lp kalır', async () => {
    const lwsiz = SES_KADEMELERI().map((k) => ({ ...k, ses_lw: null }))
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => lwsiz }), ETIKET)
    expect(v?.ses?.lw).toBeNull()
    expect(v?.ses?.lp.satirlar).toHaveLength(3)
  })

  it('"oda" satırı yalnız kayıtta varsa çıkar; kayıtta olmayan satır (üfleme) çıkmaz; sayı olmayan ve sonsuz değer yok sayılır', async () => {
    const kademeler = [
      KADEME({ kademe_no: 1, ses_lp: { emis: 20, oda: 18.5, ufleme: 'x' } }),
      KADEME({ kademe_no: 2, ses_lp: { emis: 25, oda: Infinity } }),
    ]
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => kademeler }), ETIKET)
    expect(v?.ses?.lp.satirlar).toEqual([
      { kod: 'emis', degerler: ['20', '25'], mesafeler: [null, null] },
      { kod: 'oda', degerler: ['18,5', null], mesafeler: [null, null] },
    ])
    const odasiz = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => SES_KADEMELERI() }), ETIKET)
    expect(odasiz?.ses?.lp.satirlar.map((s) => s.kod)).toEqual(['emis', 'ufleme', 'govde'])
  })

  it('emiş kaydı yoksa SoundTable ölçeği boş (üfleme ve gövde ölçeğe girmez)', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ ses_lp: { ufleme: 22, govde: 18 } }), KADEME({ kademe_no: 2, ses_lp: { ufleme: 30, govde: 25 } })] }), ETIKET)
    expect(v?.ses?.emisHizlari).toEqual([])
    expect(v?.ses?.lp.satirlar.map((s) => s.kod)).toEqual(['ufleme', 'govde'])
  })

  it('adsız kademe "{n}. hız" adını alır; yalnız Lw değeri olan kademe Lp kolonuna girmez', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: async () => [KADEME({ kademe_no: 1, ses_lp: { emis: 20 } }), KADEME({ kademe_no: 2, ses_lw: { emis: 41 } })] }), ETIKET)
    expect(v?.ses?.lp.kolonlar).toEqual(['1. hız'])
    expect(v?.ses?.lw?.kolonlar).toEqual(['2. hız'])
  })
})

describe('egriNoktalari', () => {
  it.each([
    [[[0, 1], [2, 3]], [[0, 1], [2, 3]]],
    ['[[0, 1], [2, 3]]', [[0, 1], [2, 3]]],
    [[[0, 1]], null],
    [[[0, 'a'], [1, 2], [3, 4]], [[1, 2], [3, 4]]],
    ['bozuk', null],
    [null, null],
    [{ a: 1 }, null],
  ])('%j → %j', (girdi, beklenen) => {
    expect(egriNoktalari(girdi)).toEqual(beklenen)
  })
})

describe('modelSayfaVerisi: Ürün hakkında, SSS ve teknik gruplama (OPS 22 Aralık, prototip Urun.dc.html)', () => {
  const KAYIT = {
    bloklar: [{ baslik: { tr: 'Kullanım yeri ve sınırlar', en: 'Use and limits' }, ogeler: [{ b: { tr: 'Kullanım yeri', en: 'Use' }, t: { tr: 'Kanal içi sessiz havalandırma (s.10).', en: 'Quiet in-duct ventilation (p.10).' } }] }],
    sss: [{ s: { tr: 'Sessiz mi?', en: 'Quiet?' }, c: { tr: 'Evet (s.5).', en: 'Yes.' } }],
  }
  const TUR_AGACI: KategoriDugumu[] = [{ ...KATEGORI({ id: 'k-kanal', kod: 'duct-fans', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'Duct Fans', slug_tr: 'kanal-tipi-fanlar', slug_en: 'duct-fans' }), cocuklar: [] }]
  const TAM_SOZLUK = async () => ({
    gruplar: [
      { id: 'g-1', kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1 },
      { id: 'g-2', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 2 },
      { id: 'g-3', kod: 'olcu', etiket_tr: 'Ölçüler', etiket_en: 'Dimensions', sira: 3 },
    ],
    ozellikler: [
      { id: 'o-1', anahtar: 'max_delivery_m3h', etiket_tr: 'Debi (en çok)', etiket_en: 'Airflow (max)', grup: 'performans', birim: 'm³/h', bicim: null, sira: 1 },
      { id: 'o-2', anahtar: 'weight_kg', etiket_tr: 'Ağırlık', etiket_en: 'Weight', grup: 'olcu', birim: 'kg', bicim: null, sira: 2 },
      { id: 'o-3', anahtar: 'max_absorbed_power_w', etiket_tr: 'Çekilen güç (en çok)', etiket_en: 'Power', grup: 'elektrik', birim: null, bicim: null, sira: 3 },
    ],
    degerler: [],
  })

  it('seri kaydındaki "Kullanım yeri" Ürün hakkında olur (sayfa atfı ayıklanır) ve SSS seri kaydından gelir; kategori SSS devreye girmez', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: null, seri_kaydi: KAYIT }) }), ETIKET)
    expect(v?.aciklama).toBe('Kanal içi sessiz havalandırma.')
    expect(v?.sss).toEqual([{ soru: 'Sessiz mi?', cevap: 'Evet.' }])
    const en = await modelSayfaVerisi(PARCA, 'en', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: null, seri_kaydi: KAYIT }) }), ETIKET)
    expect(en?.aciklama).toBe('Quiet in-duct ventilation.')
  })

  it('MD-31/32: serinin ölçü çizimi bu modele daralır (tek model sütunu, modelin çizimleri, tüm harfler); çizim ya da modelin harf değeri yoksa alan yok', async () => {
    const ham = {
      harf: ['A', 'B', 'C'],
      olcu: { 'VRT-17160': { A: 252, B: 23, C: 106.5 }, 'VRT-17161': { A: 260, B: 25 } },
      birim: 'mm',
      cizim: [
        { gorsel: 'https://medya.example/olcu/a.png', modeller: ['VRT-17160'] },
        { gorsel: 'https://medya.example/olcu/genel.png', modeller: [] },
      ],
    }
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: ham, seri_kaydi: null }) }), ETIKET)
    expect(v?.olcu?.harf).toEqual(['A', 'B', 'C'])
    expect(v?.olcu?.modeller.map((m) => m.kod)).toEqual(['VRT-17160'])
    expect(v?.olcu?.cizimler.map((c) => c.src)).toEqual(['https://medya.example/olcu/a.png'])
    // Seride çizim yok: bugünkü satırlar (olculer) kalır, uydurma çizim yok.
    const cizimsiz = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: { ...ham, cizim: [] }, seri_kaydi: null }) }), ETIKET)
    expect(cizimsiz?.olcu).toBeUndefined()
    // Modelin kendi harf değeri yok.
    const baska = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: { ...ham, olcu: { 'VRT-17161': { A: 260 } } }, seri_kaydi: null }) }), ETIKET)
    expect(baska?.olcu).toBeUndefined()
    expect((await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET))?.olcu).toBeUndefined()
  })

  it('ALT-460: ağır alanlar liste okumasından değil, modelin KENDİ serisi için kimlikle TEK okumadan gelir; seri listede yoksa ağır veri çizilmez', async () => {
    const istenen: string[] = []
    const agir = { olcu_cizimi: { harf: ['A'], olcu: { 'VRT-17160': { A: 252 } }, cizim: [{ gorsel: 'https://medya.example/olcu/a.png', modeller: ['VRT-17160'] }] }, seri_kaydi: KAYIT }
    const yuk = yukleyiciler({ seriAgir: async (id) => { istenen.push(id); return agir } })
    const v = await modelSayfaVerisi(PARCA, 'tr', yuk, ETIKET)
    expect(istenen).toEqual([MODEL.aile_id])
    expect(v?.olcu?.harf).toEqual(['A'])
    expect(v?.aciklama).toBe('Kanal içi sessiz havalandırma.')
    // Seri satırı okunamıyorsa (liste boş) ağır veri de çizilmez: model yine çizilir.
    const seriYok = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriler: async () => [], seriAgir: async () => agir }), ETIKET)
    expect(seriYok?.olcu).toBeUndefined()
    expect(seriYok?.aksesuarlar).toEqual([])
    expect(seriYok?.aciklama).not.toBe('Kanal içi sessiz havalandırma.')
  })

  it('olcuYeri cizim: tablo yok (harf/model boş), modelin çizimi var; modele çizim yoksa alan yok (bugünkü satırlar); alan yoksa mevcut davranış', async () => {
    const cizimSeri = { harf: [], olcu: {}, birim: 'mm', olcuYeri: 'cizim', cizim: [{ gorsel: 'https://medya.example/olcu/a.png', modeller: ['VRT-17160'] }, { gorsel: 'https://medya.example/olcu/b.png', modeller: ['VRT-99'] }] }
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: cizimSeri, seri_kaydi: null }) }), ETIKET)
    expect(v?.olcu?.olcuYeri).toBe('cizim')
    expect(v?.olcu?.harf).toEqual([])
    expect(v?.olcu?.modeller).toEqual([])
    expect(v?.olcu?.cizimler.map((c) => c.src)).toEqual(['https://medya.example/olcu/a.png'])
    // Tablo verisi de gelse olcuYeri cizim iken tablo çizilmez.
    const tabloluAma = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: { ...cizimSeri, harf: ['A'], olcu: { 'VRT-17160': { A: 252 } } }, seri_kaydi: null }) }), ETIKET)
    expect(tabloluAma?.olcu?.harf).toEqual([])
    expect(tabloluAma?.olcu?.modeller).toEqual([])
    // Bu modeli anan çizim yok ve genel çizim de yok: alan yok.
    const baska = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: { ...cizimSeri, cizim: [{ gorsel: 'https://medya.example/olcu/b.png', modeller: ['VRT-99'] }] }, seri_kaydi: null }) }), ETIKET)
    expect(baska?.olcu).toBeUndefined()
    // olcuYeri tablo: mevcut davranış (harf tablosu).
    const tablo = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: { harf: ['A'], olcu: { 'VRT-17160': { A: 252 } }, olcuYeri: 'tablo', cizim: [{ gorsel: 'https://medya.example/olcu/a.png', modeller: [] }] }, seri_kaydi: null }) }), ETIKET)
    expect(tablo?.olcu?.harf).toEqual(['A'])
    expect(tablo?.olcu?.modeller.map((m) => m.kod)).toEqual(['VRT-17160'])
  })

  it('MD-50: aksesuarlar seri kaydından gelir ve modele göre süzülür (kod geçen, "tüm modeller", kod aralığı); sayfa atfı ayıklanır, kaynak satırı taşınır', async () => {
    const o = (b: string, tr: string, en: string) => ({ b: { tr: b, en: b }, t: { tr, en } })
    const kayit = {
      aksesuar: {
        kaynak: { tr: 'Katalog s.15', en: 'Catalogue p.15' },
        ogeler: [
          o('C5 0.5', 'Hız anahtarı; 17160 ve 17161 için (s.15)', 'Speed switch; for 17160 and 17161 (p.15)'),
          o('C 1.5', 'Tüm modeller', 'All models'),
          o('POT-IT', '17170–17176 ES modelleri için', 'For ES models 17170–17176'),
          o('POT', 'Yalnız 17180 için', 'For 17180 only'),
          o('TRIO', 'Aralık 17150-17165 (s.21)', 'Range 17150-17165 (p.21)'),
        ],
      },
    }
    const yuk = yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: null, seri_kaydi: kayit }) })
    const v = await modelSayfaVerisi(PARCA, 'tr', yuk, ETIKET)
    expect(v?.aksesuarlar).toEqual([
      { ad: 'C5 0.5', aciklama: 'Hız anahtarı; 17160 ve 17161 için' },
      { ad: 'C 1.5', aciklama: 'Tüm modeller' },
      { ad: 'TRIO', aciklama: 'Aralık 17150-17165' },
    ])
    expect(v?.aksesuarKaynak).toBe('Katalog s.15')
    expect(v?.aksesuarSeriDolu).toBe(true)
    const en = await modelSayfaVerisi(PARCA, 'en', yuk, ETIKET)
    expect(en?.aksesuarlar.map((x) => x.ad)).toEqual(['C5 0.5', 'C 1.5', 'TRIO'])
    expect(en?.aksesuarlar[1]?.aciklama).toBe('All models')
  })

  it('URN-426: seri_kaydi.katalogKaynak dolu ise modelin verisine bu dilin metniyle taşınır; alan yok, boş ya da o dil yoksa `katalogKaynak` anahtarı hiç yoktur', async () => {
    const kaynak = { tr: 'Kaynak: Vortice LINEO kataloğu, Mayıs 2026 (193047)', en: 'Source: Vortice LINEO catalogue, May 2026 (193047)' }
    const yuk = (kayit: NonNullable<Awaited<ReturnType<ModelYukleyicileri['seriAgir']>>>['seri_kaydi']) => yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: null, seri_kaydi: kayit }) })
    const tr = await modelSayfaVerisi(PARCA, 'tr', yuk({ kisaAd: { tr: 'A', en: 'A' }, katalogKaynak: kaynak }), ETIKET)
    expect(tr?.katalogKaynak).toBe('Kaynak: Vortice LINEO kataloğu, Mayıs 2026 (193047)')
    const en = await modelSayfaVerisi(PARCA, 'en', yuk({ kisaAd: { tr: 'A', en: 'A' }, katalogKaynak: kaynak }), ETIKET)
    expect(en?.katalogKaynak).toBe('Source: Vortice LINEO catalogue, May 2026 (193047)')
    for (const kayit of [null, { kisaAd: { tr: 'A', en: 'A' } }, { kisaAd: { tr: 'A', en: 'A' }, katalogKaynak: { tr: '', en: '' } }, { kisaAd: { tr: 'A', en: 'A' }, katalogKaynak: { tr: 'Kaynak: X' } }]) {
      const v = await modelSayfaVerisi(PARCA, 'en', yuk(kayit), ETIKET)
      expect(v).not.toBeNull()
      expect(v !== null && 'katalogKaynak' in v).toBe(false)
    }
  })

  it('MD-50: ES modelinin kodu kod aralığının içindeyse POT-IT çıkar; ES olmayan modelde çıkmaz', () => {
    const ogeler = [{ b: 'POT-IT', t: '17170–17176 ES modelleri için' }]
    expect(modelAksesuarlari(ogeler, 'VRT-17170').map((x) => x.ad)).toEqual(['POT-IT'])
    expect(modelAksesuarlari(ogeler, 'VRT-17173').map((x) => x.ad)).toEqual(['POT-IT'])
    expect(modelAksesuarlari(ogeler, 'VRT-17176').map((x) => x.ad)).toEqual(['POT-IT'])
    expect(modelAksesuarlari(ogeler, 'VRT-17160')).toEqual([])
    expect(modelAksesuarlari(ogeler, 'VRT-17177')).toEqual([])
  })

  it('MD-50: aksesuar listesi bloklar içindeki "Aksesuarlar" bloğundaysa (CA MD kaydı) yedek yoldan okunur ve modele göre süzülür, TR ve EN', async () => {
    const blok = { baslik: { tr: 'Aksesuarlar', en: 'Accessories' }, kaynak: { tr: 'Katalog s.9', en: 'Catalogue p.9' }, ogeler: [
      { b: { tr: 'CA-MU', en: 'CA-MU' }, t: { tr: 'Montaj ayağı, 16153 ve 16154 için (s.9)', en: 'Mounting foot, for 16153 and 16154 (p.9)' } },
      { b: { tr: 'CA-G', en: 'CA-G' }, t: { tr: 'Tüm modeller (s.9)', en: 'All models (p.9)' } },
      { b: { tr: 'CA-X', en: 'CA-X' }, t: { tr: 'Yalnız 16200 için', en: 'For 16200 only' } },
    ] }
    for (const dil of ['tr', 'en'] as const) {
      const k = seriKaydiOku({ bloklar: [blok] }, dil)
      expect(modelAksesuarlari(k?.aksesuar?.ogeler ?? [], 'VRT-16153').map((x) => x.ad)).toEqual(['CA-MU', 'CA-G'])
      expect(modelAksesuarlari(k?.aksesuar?.ogeler ?? [], 'VRT-16200').map((x) => x.ad)).toEqual(['CA-G', 'CA-X'])
    }
  })

  it('MD-50: kayıt yoksa liste boş ve seri dolu değil; liste var ama modele ait satır yoksa liste boş, seri dolu', async () => {
    const yok = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: null, seri_kaydi: null }) }), ETIKET)
    expect(yok?.aksesuarlar).toEqual([])
    expect(yok?.aksesuarSeriDolu).toBeUndefined()
    expect(yok?.aksesuarKaynak).toBeUndefined()
    const baskaModel = { aksesuar: { ogeler: [{ b: { tr: 'POT', en: 'POT' }, t: { tr: 'Yalnız 17180 için', en: 'For 17180 only' } }] } }
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: null, seri_kaydi: baskaModel }) }), ETIKET)
    expect(v?.aksesuarlar).toEqual([])
    expect(v?.aksesuarSeriDolu).toBe(true)
  })

  it('seri özet metni (ozetMetin) Ürün hakkında ve Ne zaman uygun değil olur; başka çapın cümlesi düşer (modelin çapı 100)', async () => {
    const ham = { ozetMetin: { metin: { tr: 'Gövde ses emici. Ø100’de 3,8 kg. Ø150’de 4,5 kg.', en: 'x' }, sinir: { tr: 'Yer dar ve ses ikincilse Lineo yeterli.', en: 'y' } } }
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriAgir: async () => ({ olcu_cizimi: null, seri_kaydi: ham }) }), ETIKET)
    expect(v?.aciklama).toBe('Gövde ses emici. Ø100’de 3,8 kg.')
    expect(v?.sinir).toBe('Yer dar ve ses ikincilse Lineo yeterli.')
  })

  it('seriTamAdi tam seri adıdır (kısa ad değil); komşuda debiSayi sayı olarak taşınır', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(v?.seriAdi).toBe('Lineo Quiet')
    expect(v?.seriTamAdi).toBe('Lineo Quiet Sessiz Kanal Fanları')
    expect(v?.komsular.every((k) => typeof k.debiSayi === 'number' || k.debiSayi === undefined)).toBe(true)
  })

  it('kısa seri adı: kısa_ad boşsa seri_kaydi.kisaAd (liste satırında kisa_ad_kayit), o da yoksa tam ad', async () => {
    const bos = { ...SERI, kisa_ad_tr: null, kisa_ad_en: null }
    const kisa = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriler: async () => [{ ...bos, kisa_ad_kayit: { tr: 'Lineo Quiet', en: 'Lineo Quiet' } }] }), ETIKET)
    expect(kisa?.seriAdi).toBe('Lineo Quiet')
    const tam = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ seriler: async () => [bos] }), ETIKET)
    expect(tam?.seriAdi).toBe(SERI.ad_tr)
  })

  it('seri kaydı yoksa: modelin kısa açıklaması ve kategori SSS yedeği (uydurma yok)', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler(), ETIKET)
    expect(v?.sss).toEqual([{ soru: 'Sessiz mi?', cevap: 'Evet.' }])
    const hic = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ model: async () => ({ ...MODEL, kisa_aciklama_tr: null, kisa_aciklama_en: null }), sss: async () => [] }), ETIKET)
    expect(hic?.aciklama).toBeNull()
    expect(hic?.sss).toEqual([])
  })

  it('kategori türü prototip sözlüğünde varsa teknik tablo prototip gruplarıyla gelir; Ağırlık Boyut ve ağırlık grubunda', async () => {
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kategoriAgaci: async () => TUR_AGACI, ozellikSozlugu: TAM_SOZLUK }), ETIKET)
    expect(v?.teknik.map((g) => g.ad)).toEqual(['Performans', 'Elektrik', 'Boyut ve ağırlık'])
    expect(v?.teknik[0]?.satirlar).toEqual([{ ad: 'Debi', v: '260 m³/h' }])
    expect(v?.teknik[2]?.satirlar).toEqual([{ ad: 'Ağırlık', v: '3,8 kg' }])
  })

  it('URN-338 (OPS-832 ikinci paket): sözlükte anahtarı olmayan modelde de frekans 50/60 Hz, iki sıcaklık, SEC ve motor ömrü satırı çıkar; değeri olmayan modelde çıkmaz', async () => {
    const teknik = { ...TEKNIK, voltage_v: 230, frequency_hz: 50, frequency_alt_hz: 60, max_operating_temperature_c: 120, max_ambient_temp_c: 40, sec_kwh_m2_yil: -5.5, motor_life_h: 30000 }
    const sozluk = async () => ({
      gruplar: [{ id: 'g-2', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 2 }],
      ozellikler: [{ id: 'o-9', anahtar: 'voltage_v', etiket_tr: 'Gerilim', etiket_en: 'Voltage', grup: 'elektrik', birim: 'V', bicim: null, sira: 1 }],
      degerler: [],
    })
    const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kategoriAgaci: async () => TUR_AGACI, ozellikSozlugu: sozluk, model: async () => ({ ...MODEL, teknik }) }), ETIKET)
    const satir = Object.fromEntries((v?.teknik ?? []).flatMap((g) => g.satirlar.map((s) => [s.ad, s.v])))
    expect(satir['Besleme']).toBe('230 V · 50/60 Hz')
    expect(satir['En yüksek çalışma sıcaklığı']).toBeUndefined()
    expect(satir['Çalışma sıcaklığı']).toBe('40 °C (en yüksek 120 °C)')
    expect(satir['SEC (ortalama iklim)']).toBe('-5,5 kWh/m²·yıl')
    expect(satir['Motor ömrü']).toBe('30.000 saat')
    const yok = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kategoriAgaci: async () => TUR_AGACI, ozellikSozlugu: sozluk }), ETIKET)
    const yokSatir = (yok?.teknik ?? []).flatMap((g) => g.satirlar.map((s) => s.ad))
    expect(yokSatir).not.toContain('Motor ömrü')
    expect(yokSatir).not.toContain('SEC (ortalama iklim)')
    expect(yokSatir).not.toContain('En yüksek çalışma sıcaklığı')
  })

  it('Tasarım 24 Aralık: Teknik özellikler tablosunda faz prototip değeri "1~" / "3~" yazılır (ham "1" / "3" değil)', async () => {
    const sozluk = async () => ({
      gruplar: [{ id: 'g-2', kod: 'elektrik', etiket_tr: 'Elektrik', etiket_en: 'Electrical', sira: 2 }],
      ozellikler: [{ id: 'o-8', anahtar: 'phase', etiket_tr: 'Faz', etiket_en: 'Phase', grup: 'elektrik', birim: null, bicim: null, sira: 1 }],
      degerler: [],
    })
    for (const [faz, beklenen] of [[1, '1~'], [3, '3~']] as const) {
      const v = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kategoriAgaci: async () => TUR_AGACI, ozellikSozlugu: sozluk, model: async () => ({ ...MODEL, teknik: { ...TEKNIK, phase: faz } }) }), ETIKET)
      const satir = Object.fromEntries((v?.teknik ?? []).flatMap((g) => g.satirlar.map((s) => [s.ad, s.v])))
      expect(satir['Faz']).toBe(beklenen)
    }
  })
})

/**
 * Ses ölçüm mesafesi (URN-341): kademe satırındaki `ses_lp_mesafe_m` her yüzeyde VERİDEN okunur; sabit "3 m" yoktur. Her yüzey (kapak, Teknik, Ses bölümü
 * tabloları ve SoundTable beslemesi, komşu tablosu) dört senaryoda sınanır: 2 m, 3 m, mesafe boş, karışık mesafe. `noise_lpa_3m_db` alanı her zaman 3 m'dir.
 */
describe('modelSayfaVerisi: ses ölçüm mesafesi (URN-341)', () => {
  const ETIKET_M: ModelEtiketleri = { ...ETIKET, sesMesafeli: (v, m) => `${v} (${m} m)` }
  const SOZLUK = async () => ({
    gruplar: [{ id: 'g-1', kod: 'performans', etiket_tr: 'Performans', etiket_en: 'Performance', sira: 1 }],
    ozellikler: [{ id: 'o-1', anahtar: 'noise_lpa_3m_db', etiket_tr: 'Ses basıncı', etiket_en: 'Sound pressure', grup: 'performans', birim: 'dB(A)', bicim: null, sira: 1 }],
    degerler: [],
  })
  // Canlı VRT-11523 örneği: `noise_lpa_3m_db` 25,2 (3 m alanı); kademe Lp'leri 2 m'de ölçülmüş 22,2 ve 32,2; 1. kademede ses yok.
  const QUADRO_TEKNIK = { ...TEKNIK, noise_lpa_3m_db: 25.2 }
  const KOMSU_3M: KatalogModelOzet = { ...KARDES, teknik: { ...KARDES.teknik as Record<string, number>, noise_lpa_3m_db: 31.5 } }
  const kademeler = (m2: number | null, m3: number | null) => async () => [
    KADEME({ kademe_no: 1 }),
    KADEME({ kademe_no: 2, ses_lp_dba: 22.2, ses_lp_mesafe_m: m2 }),
    KADEME({ kademe_no: 3, ses_lp_dba: 32.2, ses_lp_mesafe_m: m3 }),
  ]
  const yukle = (k: () => Promise<KatalogModelKademe[]>) =>
    modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ kademeler: k, ozellikSozlugu: SOZLUK, model: async () => ({ ...MODEL, teknik: QUADRO_TEKNIK }), aileModelleri: async () => [{ ...MODEL, teknik: QUADRO_TEKNIK }, KOMSU_3M] }), ETIKET_M)
  const tekSes = (v: Awaited<ReturnType<typeof yukle>>) => v?.teknik.flatMap((g) => g.satirlar).find((s) => s.ad === 'Ses basıncı')?.v
  const kapakSes = (v: Awaited<ReturnType<typeof yukle>>) => v?.kapakDegerleri.find((d) => d.kod === 'ses')

  it('2 m: kapak mesafeyi taşır; Teknik\'in ses satırı kademe sesidir (en yüksek kademe, 2 m), ham 3 m alanı yerine geçer (VRT-11523 prototip 32,2); Lp tablosu tek mesafe', async () => {
    const v = await yukle(kademeler(2, 2))
    expect(kapakSes(v)).toEqual({ kod: 'ses', v: '22,2–32,2', birim: 'dB(A)', lp: true, mesafe: 2 })
    expect(tekSes(v)).toBe('32,2 dB(A) (2 m)')
    expect(v?.ses?.lp.mesafe).toEqual({ tur: 'tek', m: 2 })
    expect(v?.ses?.lp.satirlar).toEqual([{ kod: 'oda', degerler: ['22,2', '32,2'], mesafeler: [2, 2] }])
    expect(v?.ses?.lw).toBeNull()
  })

  it('3 m: kapak 3 m, Teknik kapakla aynı aralığı mesafesiyle yazar', async () => {
    const v = await yukle(kademeler(3, 3))
    expect(kapakSes(v)).toEqual({ kod: 'ses', v: '22,2–32,2', birim: 'dB(A)', lp: true, mesafe: 3 })
    expect(tekSes(v)).toBe('22,2–32,2 dB(A) (3 m)')
    expect(v?.ses?.lp.mesafe).toEqual({ tur: 'tek', m: 3 })
  })

  it('mesafe boş: hiçbir yüzeyde mesafe yazılmaz (kapakta mesafe alanı yok, Teknik eskisi gibi, tablo mesafesiz)', async () => {
    const v = await yukle(kademeler(null, null))
    expect(kapakSes(v)).toEqual({ kod: 'ses', v: '22,2–32,2', birim: 'dB(A)', lp: true })
    expect(tekSes(v)).toBe('22,2–32,2 dB(A)')
    expect(v?.ses?.lp.mesafe).toEqual({ tur: 'yok' })
    expect(v?.ses?.lp.satirlar[0]?.mesafeler).toEqual([null, null])
  })

  it('karışık mesafe (2 m ve 3 m): kapak ve Teknik tek aralık YAZMAZ, her parça kendi mesafesini söyler; tablo başlığında iddia yok, hücreler kendi mesafesini taşır', async () => {
    const v = await yukle(kademeler(2, 3))
    expect(kapakSes(v)).toEqual({ kod: 'ses', v: '22,2 (2 m) · 32,2 (3 m)', birim: 'dB(A)', lp: true })
    expect(tekSes(v)).toBe('25,2 dB(A) (3 m)')
    expect(v?.ses?.lp.mesafe).toEqual({ tur: 'karisik' })
    expect(v?.ses?.lp.satirlar).toEqual([{ kod: 'oda', degerler: ['22,2', '32,2'], mesafeler: [2, 3] }])
  })

  it('karışık: bilinen ve bilinmeyen mesafe de karışıktır (bilinmeyenin mesafesi yazılmaz)', async () => {
    const v = await yukle(kademeler(2, null))
    expect(kapakSes(v)?.v).toBe('22,2 (2 m) · 32,2')
    expect(v?.ses?.lp.mesafe).toEqual({ tur: 'karisik' })
  })

  it('komşu tablosu: bu modelin ses hücresi kendi kademe mesafesiyle, komşunun hücresi 3 m alanıyla gelir (satır başlığı kararını tablo kurucusu verir)', async () => {
    const iki = await yukle(kademeler(2, 2))
    expect(iki?.komsular.map((k) => [k.sku, k.tablo.ses, k.tablo.sesMesafe])).toEqual([['VRT-17160', '32,2', 2], ['VRT-17161', '31,5', 3]])
    const uc = await yukle(kademeler(3, 3))
    expect(uc?.komsular.map((k) => k.tablo.sesMesafe)).toEqual([3, 3])
    const bos = await yukle(kademeler(null, null))
    expect(bos?.komsular.map((k) => [k.tablo.ses, k.tablo.sesMesafe])).toEqual([['32,2', null], ['31,5', 3]])
    // Karışıkta tek bir kademenin değeri yazılır (en yüksek kademe), mesafeler arası "en yüksek" aranmaz.
    const karisik = await yukle(kademeler(3, 2))
    expect(karisik?.komsular[0]?.tablo).toMatchObject({ ses: '32,2', sesMesafe: 2 })
  })

  it('SoundTable beslemesi: emiş değerleri aynı mesafedeyse ölçek beslenir ve mesafe notu için bildirilir; karışıkta ölçek BOŞTUR (2 m ve 3 m kıyaslanmaz)', async () => {
    const emisli = (m1: number | null, m2: number | null) => async () => [
      KADEME({ kademe_no: 1, ses_lp: { emis: 22.8 }, ses_lp_mesafe_m: m1 }),
      KADEME({ kademe_no: 2, ses_lp: { emis: 30.8 }, ses_lp_mesafe_m: m2 }),
    ]
    const iki = await yukle(emisli(2, 2))
    expect(iki?.ses?.emisHizlari).toHaveLength(2)
    expect(iki?.ses?.emisMesafe).toBe(2)
    const bos = await yukle(emisli(null, null))
    expect(bos?.ses?.emisHizlari).toHaveLength(2)
    expect(bos?.ses?.emisMesafe).toBeNull()
    const karisik = await yukle(emisli(2, 3))
    expect(karisik?.ses?.emisHizlari).toEqual([])
    expect(karisik?.ses?.emisMesafe).toBeNull()
    // Değerler yine Lp tablosunda, hücre mesafesiyle durur.
    expect(karisik?.ses?.lp.satirlar).toEqual([{ kod: 'emis', degerler: ['22,8', '30,8'], mesafeler: [2, 3] }])
  })

  it('Lw tablosunda mesafe yoktur (güç düzeyi mesafesizdir); geçersiz mesafe (0, negatif) bilinmiyor sayılır', async () => {
    const v = await yukle(async () => [KADEME({ kademe_no: 1, ses_lp_dba: 22.2, ses_lp_mesafe_m: 0, ses_lw: { emis: 40 } }), KADEME({ kademe_no: 2, ses_lp_dba: 30, ses_lp_mesafe_m: -3, ses_lw: { emis: 45 } })])
    expect(v?.ses?.lw?.mesafe).toEqual({ tur: 'yok' })
    expect(v?.ses?.lp.mesafe).toEqual({ tur: 'yok' })
    expect(kapakSes(v)?.mesafe).toBeUndefined()
  })

  it('kademesiz model: tek `noise_lpa_3m_db` değeri kapakta kart OLMAZ (URN-399, prototip kuralı); komşu hücresi 3 m, yedek alan mesafesizdir', async () => {
    const v = await yukle(async () => [])
    expect(kapakSes(v)).toBeUndefined()
    expect(v?.komsular.map((k) => k.tablo.sesMesafe)).toEqual([3, 3])
    const yedek = await modelSayfaVerisi(PARCA, 'tr', yukleyiciler({ ozellikSozlugu: SOZLUK }), ETIKET_M)
    expect(yedek?.komsular.map((k) => k.tablo.sesMesafe)).toEqual([null, null])
  })
})

describe('URN-446 / KTL-400: metin tutulan sayısal alan Türkçede virgüllü', () => {
  it('birimli alanda noktalı ondalık dizgi TR\'de virgül olur, EN\'de nokta kalır', () => {
    expect(metinSayisiniYerelle('88.9', 'tr-TR', true)).toBe('88,9')
    expect(metinSayisiniYerelle('88.90', 'tr-TR', true)).toBe('88,90')
    expect(metinSayisiniYerelle('-3.5', 'tr-TR', true)).toBe('-3,5')
    expect(metinSayisiniYerelle('88.9', 'en-GB', true)).toBe('88.9')
  })
  it('kod, belge numarası, ölçü aralığı, birimsiz alan ve zaten virgüllü değer bozulmaz', () => {
    expect(metinSayisiniYerelle('1.2.3', 'tr-TR', true)).toBe('1.2.3')
    expect(metinSayisiniYerelle('3.5-4.2', 'tr-TR', true)).toBe('3.5-4.2')
    expect(metinSayisiniYerelle('2.5', 'tr-TR', false)).toBe('2.5')
    expect(metinSayisiniYerelle('VRT-16153', 'tr-TR', true)).toBe('VRT-16153')
    expect(metinSayisiniYerelle('M5/G3', 'tr-TR', true)).toBe('M5/G3')
    expect(metinSayisiniYerelle('88,9', 'tr-TR', true)).toBe('88,9')
  })
})
