// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogMarka, KatalogModelGorsel, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { anaSayfaVerisi, type AnaSayfaYukleyicileri } from './anasayfa-yukle'

/**
 * URN-212: ana sayfa verisinin okunması. Sahte olan yalnız yükleyiciler (DB); kurucular, rota tablosu ve seçim kuralları
 * GERÇEKTİR. Beklenen adresler düz yazıdır (tohum `adres.json`).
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

function modeller(seri: string, n: number): KatalogModelOzet[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `${seri}-m${i + 1}`, aile_id: `a-${seri}`, sku: `${seri.toUpperCase()}-${i + 1}`, model_kodu: null, ad_tr: `${seri} ${i + 1}`, ad_en: `${seri} ${i + 1}`,
    kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: '', slug_en: '', teknik: {}, teklif_modu: true,
  })) as KatalogModelOzet[]
}

function marka(o: Partial<KatalogMarka>): KatalogMarka {
  return {
    id: 'mk', kod: 'kod', slug: 'vortice', ad: 'Vortice', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null,
    yetkili_distributor: false, web_url: null, logo_yol: 'https://medya.venthub.com.tr/vortice.png', foto_yollari: [], sira: 1, ...o,
  } as KatalogMarka
}

const AGAC: KategoriDugumu[] = [
  kategori({
    id: 'k-konut', kod: 'konut', ad_tr: 'Konut Havalandırma Ürünleri', ad_en: 'Residential Ventilation Products',
    slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products',
    cocuklar: [kategori({ id: 'k-banyo', ust_id: 'k-konut', kademe: 2, kod: 'bathroom-toilet-fans', slug_tr: 'banyo-fanlari' })],
  }),
  kategori({ id: 'k-perde', kod: 'perde', ad_tr: 'Hava Perdeleri', ad_en: 'Air Curtains', slug_tr: 'hava-perdeleri', slug_en: 'air-curtains' }),
  kategori({
    id: 'k-igk', kod: 'igk', ad_tr: 'Isı Geri Kazanım Cihazları', ad_en: 'Heat Recovery Units',
    slug_tr: 'isi-geri-kazanim-cihazlari', slug_en: 'heat-recovery-units',
    cocuklar: [kategori({ id: 'k-hrv', ust_id: 'k-igk', kademe: 2, kod: 'ducted-central-hrv' })],
  }),
  kategori({
    id: 'k-ticari', kod: 'ticari-fan', ad_tr: 'Ticari ve Endüstriyel Fanlar', ad_en: 'Commercial and Industrial Fans',
    slug_tr: 'ticari-ve-endustriyel-fanlar', slug_en: 'commercial-and-industrial-fans',
    cocuklar: [
      kategori({ id: 'k-kanal', ust_id: 'k-ticari', kademe: 2, kod: 'duct-fans' }),
      kategori({ id: 'k-aksiyel', ust_id: 'k-ticari', kademe: 2, kod: 'axial-industrial-fans' }),
    ],
  }),
]

/** Kategori kimliği -> bağlı seriler; seri kimliği -> model sayısı. */
const SERILER: Record<string, KatalogAile[]> = {
  'k-kanal': [aile({ id: 'a-lineo', kod: 'lineo', marka_id: 'mk-vortice', slug_tr: 'lineo' })],
  'k-aksiyel': [aile({ id: 'a-vorticel', kod: 'vorticel', marka_id: 'mk-vortice' })],
  'k-banyo': [aile({ id: 'a-punto', kod: 'punto', marka_id: 'mk-vortice' }), aile({ id: 'a-ariett', kod: 'ariett', marka_id: '' })],
  'k-hrv': [aile({ id: 'a-phantom', kod: 'phantom' })],
  'k-perde': [aile({ id: 'a-perdeli', kod: 'perdeli' })],
}
const MODEL_SAYILARI: Record<string, number> = { lineo: 5, vorticel: 4, punto: 6, ariett: 2, phantom: 2, perdeli: 9 }

function yukleyiciler(o: Partial<AnaSayfaYukleyicileri> = {}) {
  const y = {
    kategoriAgaci: vi.fn(async () => AGAC),
    kategoriSerileri: vi.fn(async (kategoriId: string) => SERILER[kategoriId] ?? []),
    aileModelleri: vi.fn(async (aileId: string) => modeller(aileId.replace(/^a-/, ''), MODEL_SAYILARI[aileId.replace(/^a-/, '')] ?? 0)),
    modelGorselleri: vi.fn(async (modelId: string): Promise<KatalogModelGorsel[]> => [
      { id: `g-${modelId}`, model_id: modelId, yol: `https://medya.venthub.com.tr/${modelId}.webp`, foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null } as KatalogModelGorsel,
    ]),
    markaListesi: vi.fn(async () => [marka({ id: 'mk-vortice', slug: 'vortice', ad: 'Vortice' })]),
    fotografliModeller: vi.fn(async (): Promise<readonly string[]> => []),
    modelSayilari: vi.fn(async () => [{ kategori_id: 'k-ticari', model_sayisi: 10, kapak_gorsel_yol: null }, { kategori_id: 'k-konut', model_sayisi: 5, kapak_gorsel_yol: null }]),
    // Mahal tabloları boş: mahal seçimi yok (D3'ün kendi sınaması anasayfa-mahal.test.ts'te).
    mahalListesi: vi.fn(async () => []),
    mahalParcalari: vi.fn(async () => []),
    uygulamaBolumleri: vi.fn(async () => []),
    bolumKalemleri: vi.fn(async () => []),
    uygulamaAlanlari: vi.fn(async () => []),
    aileUygulamaEtiketleri: vi.fn(async () => []),
    yayindakiSeriler: vi.fn(async () => []),
    seriGorselYollari: vi.fn(async () => []),
    // Bilgi Merkezi (D4) boş: kendi sınaması anasayfa-rehber.test.ts'te.
    rehberListesi: vi.fn(async () => []),
    rehberAileBaglari: vi.fn(async () => []),
    ...o,
  }
  return y
}

describe('anaSayfaVerisi', () => {
  it('toplam model sayısı kategori sayımlarının toplamıdır; mahal tabloları boşsa mahal null (Genel düzeni bozulmaz)', async () => {
    const veri = await anaSayfaVerisi('tr', yukleyiciler())
    expect(veri.modelSayisi).toBe(15)
    expect(veri.mahal).toBeNull()
    expect(veri.seritler.length).toBeGreaterThan(0)
  })

  it('mahal okuması düşerse ana sayfa verisi de düşer (hata yutulmaz; ISR son iyi sayfayı korur)', async () => {
    await expect(anaSayfaVerisi('tr', yukleyiciler({ mahalListesi: async () => { throw new Error('mahal koptu') } }))).rejects.toThrow('mahal koptu')
  })

  it('ticari-fan, konut ve igk şeritleri bu sırayla; diğer kök okunmaz', async () => {
    const y = yukleyiciler()
    const veri = await anaSayfaVerisi('tr', y)
    // igk yalnız 2 model (en az 3 kart gerekir): şerit çizilmez ve yerine başka kök (perde) GELMEZ.
    expect(veri.seritler.map((s) => s.kod)).toEqual(['ticari-fan', 'konut'])
    expect(veri.seritler.map((s) => s.id)).toEqual(['as-g-ticari-fan', 'as-g-konut'])
    expect(veri.seritler.map((s) => s.ad)).toEqual(['Ticari ve Endüstriyel Fanlar', 'Konut Havalandırma Ürünleri'])
    expect(y.kategoriSerileri).not.toHaveBeenCalledWith('k-perde')
  })

  it('her kökün kendisi ve altındaki kategorilerin serileri okunur', async () => {
    const kategoriSerileri = vi.fn(async (kategoriId: string) => SERILER[kategoriId] ?? [])
    await anaSayfaVerisi('tr', yukleyiciler({ kategoriSerileri }))
    const okunan = kategoriSerileri.mock.calls.map((c) => c[0]).sort()
    expect(okunan).toEqual(['k-aksiyel', 'k-banyo', 'k-hrv', 'k-igk', 'k-kanal', 'k-konut', 'k-ticari'])
  })

  it('kategori şeridinin "Tümü" adresi rota tablosundan, dile göre', async () => {
    const tr = await anaSayfaVerisi('tr', yukleyiciler())
    expect(tr.seritler.map((s) => s.href)).toEqual(['/tr/urunler/ticari-ve-endustriyel-fanlar', '/tr/urunler/konut-havalandirma-urunleri'])
    const en = await anaSayfaVerisi('en', yukleyiciler())
    expect(en.seritler.map((s) => s.href)).toEqual(['/en/products/commercial-and-industrial-fans', '/en/products/residential-ventilation-products'])
    expect(en.seritler.map((s) => s.ad)).toEqual(['Commercial and Industrial Fans', 'Residential Ventilation Products'])
  })

  it('kartlar: şerit başına en çok 10, her seriden sırayla; fotoğraf yalnız seçilen modeller için okunur', async () => {
    const y = yukleyiciler()
    const veri = await anaSayfaVerisi('tr', y)
    const ticari = veri.seritler[0]
    expect(ticari?.kartlar.map((k) => k.urun.sku)).toEqual(['LINEO-1', 'VORTICEL-1', 'LINEO-2', 'VORTICEL-2', 'LINEO-3', 'VORTICEL-3', 'LINEO-4', 'VORTICEL-4', 'LINEO-5'])
    const konut = veri.seritler[1]
    expect(konut?.kartlar.map((k) => k.urun.sku)).toEqual(['PUNTO-1', 'ARIETT-1', 'PUNTO-2', 'ARIETT-2', 'PUNTO-3', 'PUNTO-4', 'PUNTO-5', 'PUNTO-6'])
    const kartSayisi = veri.seritler.reduce((t, s) => t + s.kartlar.length, 0)
    expect(y.modelGorselleri).toHaveBeenCalledTimes(kartSayisi)
    expect(ticari?.kartlar[0]?.urun.gorseller).toEqual(['https://medya.venthub.com.tr/lineo-m1.webp'])
  })

  it('model fotoğrafı olanlar BİR kez okunur (tüm şeritler için) ve seçimi yönetir: fotoğraflı seri ve model önce (prototip seritSec)', async () => {
    const fotografliModeller = vi.fn(async () => ['vorticel-m3'])
    const veri = await anaSayfaVerisi('tr', yukleyiciler({ fotografliModeller }))
    expect(fotografliModeller).toHaveBeenCalledTimes(1)
    // vorticel (4 model, m3 fotoğraflı) lineo'dan (5 model, fotoğrafsız) önce gelir ve ilk turda m3'ü verir.
    expect(veri.seritler[0]?.kartlar.map((k) => k.urun.sku)).toEqual(['VORTICEL-3', 'LINEO-1', 'VORTICEL-1', 'LINEO-2', 'VORTICEL-2', 'LINEO-3', 'VORTICEL-4', 'LINEO-4', 'LINEO-5'])
    // Fotoğraf kümesi yalnız o modelleri etkiler: konut şeridi fotoğrafsız kalır, sırası değişmez.
    expect(veri.seritler[1]?.kartlar.map((k) => k.urun.sku).slice(0, 4)).toEqual(['PUNTO-1', 'ARIETT-1', 'PUNTO-2', 'ARIETT-2'])
  })

  it('kök grup kimliği "ak" ile başlayan kökün şeridi çizilmez (prototip: aksesuar grubu şeride girmez)', async () => {
    const agac = [
      // Kök kodu bilerek `aksesuar` içermez: yalnız "^ak" kuralı ölçülür (SERI_ELENEN kalıbı ayrı).
      kategori({ id: 'k-ak', kod: 'akustik', ad_tr: 'Akustik', ad_en: 'Acoustic', slug_tr: 'akustik', slug_en: 'acoustic', cocuklar: [] }),
    ]
    const veri = await anaSayfaVerisi('tr', yukleyiciler({ kategoriAgaci: async () => agac, kategoriSerileri: async () => [aile({ id: 'a-lineo', kod: 'lineo' })] }))
    expect(veri.seritler).toEqual([])
  })

  it('açılış ekranının kontrol grubu adı (AN-17, karar 409): kök kodu "kontrol" olan kategorinin dildeki adı; kök ya da adı yoksa yok', async () => {
    const kontrol = kategori({ id: 'k-kontrol', kod: 'kontrol', ad_tr: ' Elektrik Aksesuarları ', ad_en: 'Electrical Accessories', slug_tr: 'aksesuarlar', slug_en: 'accessories', cocuklar: [] })
    const adli = await anaSayfaVerisi('tr', yukleyiciler({ kategoriAgaci: async () => [kontrol] }))
    expect(adli.kontrolGrubuAdi).toBe('Elektrik Aksesuarları')
    expect((await anaSayfaVerisi('en', yukleyiciler({ kategoriAgaci: async () => [kontrol] }))).kontrolGrubuAdi).toBe('Electrical Accessories')
    const adsiz = kategori({ id: 'k-kontrol', kod: 'kontrol', ad_tr: ' ', ad_en: null, slug_tr: 'aksesuarlar', slug_en: 'accessories', cocuklar: [] })
    expect(await anaSayfaVerisi('tr', yukleyiciler({ kategoriAgaci: async () => [adsiz] }))).not.toHaveProperty('kontrolGrubuAdi')
    expect(await anaSayfaVerisi('tr', yukleyiciler({ kategoriAgaci: async () => [] }))).not.toHaveProperty('kontrolGrubuAdi')
  })

  it('kartta marka adı marka listesinden; serinin markası yoksa marka alanı yok', async () => {
    const veri = await anaSayfaVerisi('tr', yukleyiciler())
    expect(veri.seritler[0]?.kartlar[0]?.urun.marka).toBe('Vortice')
    const ariett = veri.seritler[1]?.kartlar.find((k) => k.urun.sku === 'ARIETT-1')
    expect(ariett?.urun.marka).toBeUndefined()
  })

  it('markalar logosu olanlardan, rota adresiyle', async () => {
    const veri = await anaSayfaVerisi('tr', yukleyiciler())
    expect(veri.markalar.map((m) => [m.ad, m.href])).toEqual([['Vortice', '/tr/markalar/vortice']])
    const logosuz = await anaSayfaVerisi('tr', yukleyiciler({ markaListesi: async () => [marka({ logo_yol: null })] }))
    expect(logosuz.markalar).toEqual([])
  })

  it('adı o dilde boş kök adaylığa girmez, yerine ağaçtaki sıradaki kök gelir (igk 3 karttan az: şerit yok)', async () => {
    const agac = AGAC.map((d) => (d.kod === 'ticari-fan' ? { ...d, ad_en: '' } : d))
    const veri = await anaSayfaVerisi('en', yukleyiciler({ kategoriAgaci: async () => agac }))
    expect(veri.seritler.map((s) => s.kod)).toEqual(['konut', 'perde'])
  })

  it('boş katalog: şerit yok, marka yok, hata yok', async () => {
    const veri = await anaSayfaVerisi('tr', yukleyiciler({ kategoriAgaci: async () => [], markaListesi: async () => [] }))
    expect(veri).toEqual({ seritler: [], sonSeritKartli: false, seriGrubu: {}, markalar: [], modelSayisi: 15, mahal: null, rehberler: [] })
  })

  it('"Tüm ürün ağacı →" son ADAYIN şeridine bağlıdır (prototip `gi === grSec.length - 1`): son aday kartsızsa sonSeritKartli false, kartlıysa true', async () => {
    // Varsayılan düzenek: igk (üçüncü aday) yalnız 2 model verir, şerit çizilmez ve yerine başkası gelmez.
    const kartsiz = await anaSayfaVerisi('tr', yukleyiciler())
    expect(kartsiz.seritler.map((s) => s.kod)).toEqual(['ticari-fan', 'konut'])
    expect(kartsiz.sonSeritKartli).toBe(false)
    // igk 4 modele çıkınca üç şerit de çizilir ve son aday kartlıdır.
    const kartli = await anaSayfaVerisi('tr', yukleyiciler({ aileModelleri: async (aileId) => modeller(aileId.replace(/^a-/, ''), 4) }))
    expect(kartli.seritler.map((s) => s.kod)).toEqual(['ticari-fan', 'konut', 'igk'])
    expect(kartli.sonSeritKartli).toBe(true)
  })

  it('seri -> kök kategori haritası: son bakılan ürünün serisinden grup bulunur (kökün torunlarındaki seriler köke bağlanır)', async () => {
    const aileler = Object.entries(SERILER).flatMap(([kategoriId, seriler]) => seriler.map((s) => ({ ...s, kategori_id: kategoriId })))
    const veri = await anaSayfaVerisi('tr', yukleyiciler({ yayindakiSeriler: async () => aileler }))
    expect(veri.seriGrubu).toEqual({ lineo: 'ticari-fan', vorticel: 'ticari-fan', punto: 'konut', ariett: 'konut', phantom: 'igk', perdeli: 'perde' })
  })

  it('"Tümü →" hiç düşmez (URN-262 AN-45): tablo çözmüyorsa slug\'dan kurulan adres, slug da yoksa Ürünler kökü', async () => {
    const agac = [
      kategori({ id: 'k-ticari', kod: 'ticari-fan', ad_tr: 'Ticari', slug_tr: 'tabloda-olmayan-grup', cocuklar: [kategori({ id: 'k-kanal', ust_id: 'k-ticari', kademe: 2, kod: 'duct-fans' })] }),
      kategori({ id: 'k-konut', kod: 'konut', ad_tr: 'Konut', slug_tr: null, cocuklar: [kategori({ id: 'k-banyo', ust_id: 'k-konut', kademe: 2, kod: 'bathroom-toilet-fans' })] }),
    ]
    const veri = await anaSayfaVerisi('tr', yukleyiciler({ kategoriAgaci: async () => agac, aileModelleri: async (aileId) => modeller(aileId.replace(/^a-/, ''), 4) }))
    expect(veri.seritler.map((s) => [s.kod, s.href])).toEqual([
      ['ticari-fan', '/tr/urunler/tabloda-olmayan-grup'],
      ['konut', '/tr/urunler'],
    ])
  })

  it('hiçbir kökün serisi yoksa şerit yok', async () => {
    const veri = await anaSayfaVerisi('tr', yukleyiciler({ kategoriSerileri: async () => [] }))
    expect(veri.seritler).toEqual([])
  })

  it('yükleyici hatası yutulmaz', async () => {
    await expect(anaSayfaVerisi('tr', yukleyiciler({ kategoriAgaci: async () => { throw new Error('koptu') } }))).rejects.toThrow('koptu')
    await expect(anaSayfaVerisi('tr', yukleyiciler({ aileModelleri: async () => { throw new Error('model koptu') } }))).rejects.toThrow('model koptu')
    await expect(anaSayfaVerisi('tr', yukleyiciler({ markaListesi: async () => { throw new Error('marka koptu') } }))).rejects.toThrow('marka koptu')
    await expect(anaSayfaVerisi('tr', yukleyiciler({ modelGorselleri: async () => { throw new Error('foto koptu') } }))).rejects.toThrow('foto koptu')
    await expect(anaSayfaVerisi('tr', yukleyiciler({ fotografliModeller: async () => { throw new Error('foto listesi koptu') } }))).rejects.toThrow('foto listesi koptu')
  })
})

describe('anaSayfaVerisi özellik satırları (URN-245)', () => {
  it('şerit kartı kategorisinin sütunlarını taşır (kanal fanı: debi, basınç, ses)', async () => {
    const aileModelleri = async (aileId: string) => modeller(aileId.replace(/^a-/, ''), 3).map((m) => ({ ...m, teknik: { max_delivery_m3h: 385, max_pressure_pa: 510, rated_power_w: 80 } }))
    // Canlıda serinin `kategori_id`si bağlı olduğu kategoridir; ortak fikstür bunu taşımadığı için burada verilir.
    const kategoriSerileri = async (kategoriId: string) => (SERILER[kategoriId] ?? []).map((s) => ({ ...s, kategori_id: kategoriId }))
    const veri = await anaSayfaVerisi('tr', yukleyiciler({ aileModelleri, kategoriSerileri }))
    const lineo = veri.seritler[0]?.kartlar.find((k) => k.urun.sku === 'LINEO-1')
    expect(lineo?.urun.degerler?.map((d) => d.k)).toEqual(['debi', 'basinc'])
  })
})
