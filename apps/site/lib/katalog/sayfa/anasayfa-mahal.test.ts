// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type {
  KatalogAile,
  KatalogAileUygulama,
  KatalogBolumKalemi,
  KatalogMahal,
  KatalogMahalParcasi,
  KatalogModelGorsel,
  KatalogModelOzet,
  KatalogUygulamaAlani,
  KatalogUygulamaBolumu,
} from '@/lib/services/katalog/tipler'
import type { AnaSayfaYukleyicileri } from './anasayfa-yukle'
import { BINA_SIRASI, GENEL_MEKANLAR, mahalDunyasiOku, mahalVerisi } from './anasayfa-mahal'

/**
 * URN-212 D3: mahal verisinin bileşimi. Sahte olan yalnız yükleyiciler (DB); seçim kuralları (`mahal.ts`) ve kart kurucusu GERÇEKTİR.
 * Beklenenler düz yazıdır: sekme sırası prototipin sırası (konut, ofis-ticari, endustriyel-tesis, magaza-avm, spor-spa; tabloda `sira` yok).
 */

const kat = (id: string, kod: string, ust: string | null = null, cocuklar: KategoriDugumu[] = []): KategoriDugumu =>
  ({ id, ust_id: ust, kademe: ust === null ? 1 : 2, kod, baslik: false, slug_tr: null, slug_en: null, ad_tr: kod, ad_en: kod, kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 0, cocuklar }) as KategoriDugumu
const AGAC: KategoriDugumu[] = [kat('k-konut', 'konut', null, [kat('k-banyo', 'bathroom-toilet-fans', 'k-konut'), kat('k-kanal', 'duct-fans', 'k-konut')])]

const aile = (kod: string, kategori: string, o: Partial<KatalogAile> = {}): KatalogAile =>
  ({ id: `a-${kod}`, marka_id: 'mk-1', kategori_id: kategori, ust_aile_id: null, kod, seri_kodu: null, ad_tr: `Seri ${kod}`, ad_en: `Series ${kod}`, kisa_ad_tr: null, kisa_ad_en: null, slug_tr: `${kod}-tr`, slug_en: `${kod}-en`, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0, ...o }) as KatalogAile
const modeller = (kod: string, n: number): KatalogModelOzet[] =>
  Array.from({ length: n }, (_, i) => ({ id: `m-${kod}-${i + 1}`, aile_id: `a-${kod}`, sku: `${kod.toUpperCase()}-${i + 1}`, model_kodu: null, ad_tr: `M ${kod} ${i + 1}`, ad_en: `M ${kod} ${i + 1}`, kisa_aciklama_tr: null, kisa_aciklama_en: null, slug_tr: `m-${kod}-${i + 1}`, slug_en: `m-${kod}-${i + 1}`, teknik: {}, teklif_modu: true })) as KatalogModelOzet[]
const mahal = (kod: string, tip: string, o: Partial<KatalogMahal> = {}): KatalogMahal =>
  ({ id: `h-${kod}`, kod, tip, ad_tr: `TR ${kod}`, ad_en: `EN ${kod}`, mekanlar: [], baslik_tr: null, baslik_en: null, alt_tr: null, alt_en: null, hikaye_metin_tr: null, hikaye_metin_en: null, ...o }) as KatalogMahal
const gorsel = (modelId: string): KatalogModelGorsel => ({ id: `g-${modelId}`, model_id: modelId, yol: `https://medya.venthub.com.tr/${modelId}.webp`, foto_turu: 'model', sira: 1, alt_tr: null, alt_en: null }) as KatalogModelGorsel

const SERILER = [aile('b1', 'k-banyo'), aile('b2', 'k-banyo'), aile('c1', 'k-kanal'), aile('c2', 'k-kanal')]
const ALANLAR = [{ id: 'u-konut', kod: 'konut', kume_id: null, sira: 0, ad_tr: 'Konut', ad_en: 'Residential', adres_tr: null, adres_en: null }] as KatalogUygulamaAlani[]
const BOLUMLER = [
  { id: 'bo-banyo', alan_id: 'u-konut', kod: 'banyo', sira: 0, ad_tr: 'Banyo ve tuvalet', ad_en: 'Bathroom', kural_etiket: 'konut', kural_tur: ['bathroom-toilet-fans'] },
  { id: 'bo-kanal', alan_id: 'u-konut', kod: 'kanal', sira: 1, ad_tr: 'Mutfak ve kanal', ad_en: 'Kitchen and duct', kural_etiket: 'konut', kural_tur: ['duct-fans'] },
] as KatalogUygulamaBolumu[]
const ETIKETLER = SERILER.map((s) => ({ id: `e-${s.kod}`, aile_id: s.id, alan_id: 'u-konut' })) as KatalogAileUygulama[]
const MAHALLER = [
  mahal('spor-spa', 'bina'),
  mahal('konut', 'bina', { mekanlar: ['banyo-tuvalet', 'olmayan-mekan', 'mutfak'], baslik_tr: 'Konutta doğru model', alt_tr: 'Alt TR', hikaye_metin_tr: 'Hikâye TR' }),
  mahal('ofis-ticari', 'bina'),
  mahal('banyo-tuvalet', 'mekan', { alt_tr: null, hikaye_metin_tr: 'Banyo hikâyesi', hikaye_metin_en: null }),
  mahal('mutfak', 'mekan'),
  mahal('adsiz', 'bina', { ad_tr: '  ', ad_en: 'No TR' }),
]
const PARCALAR = [
  { id: 'p1', mahal_id: 'h-konut', bolum_id: 'bo-banyo', sira: 0 },
  { id: 'p2', mahal_id: 'h-konut', bolum_id: 'bo-kanal', sira: 1 },
  { id: 'p3', mahal_id: 'h-banyo-tuvalet', bolum_id: 'bo-banyo', sira: 0 },
] as KatalogMahalParcasi[]

function yukleyiciler(o: Partial<AnaSayfaYukleyicileri> = {}): AnaSayfaYukleyicileri {
  return {
    kategoriAgaci: async () => AGAC,
    kategoriSerileri: async () => [],
    aileModelleri: vi.fn(async (id: string) => modeller(id.replace(/^a-/, ''), 3)),
    modelGorselleri: vi.fn(async (id: string) => [gorsel(id)]),
    fotografliModeller: async () => [],
    seriGorselYollari: async () => [],
    markaListesi: async () => [],
    modelSayilari: async () => [],
    mahalListesi: async () => MAHALLER,
    mahalParcalari: async () => PARCALAR,
    uygulamaBolumleri: async () => BOLUMLER,
    bolumKalemleri: async () => [] as KatalogBolumKalemi[],
    uygulamaAlanlari: async () => ALANLAR,
    aileUygulamaEtiketleri: async () => ETIKETLER,
    yayindakiSeriler: async () => SERILER,
    rehberListesi: async () => [],
    rehberAileBaglari: async () => [],
    ...o,
  }
}
const BAGLAM = { markaAdlari: new Map([['mk-1', 'Vortice']]), fotografli: new Set<string>() }
const calistir = async (dil: 'tr' | 'en', y: AnaSayfaYukleyicileri, fotografli: ReadonlySet<string> = BAGLAM.fotografli) => {
  const okuma = await mahalDunyasiOku(dil, y, AGAC, await y.yayindakiSeriler())
  return mahalVerisi(dil, y, AGAC, BAGLAM.markaAdlari, fotografli, okuma, { bant: new Set(), seriGorselleri: [] })
}

describe('mahalVerisi', () => {
  it('sekmeler yalnız bina mahalleri, prototip sırasıyla (tabloda sira yok); adı o dilde boş mahal girmez', async () => {
    const v = await calistir('tr', yukleyiciler())
    expect(v?.sekmeler.map((s) => s.kod)).toEqual(['konut', 'ofis-ticari', 'spor-spa'])
    // Sekme bağlantısı mahal SAYFASIDIR (prototip `href: m.adres[dkM]`, URN-262 AN-26): rota tablosundan.
    expect(v?.sekmeler[0]).toEqual({ kod: 'konut', ad: 'TR konut', href: '/tr/uygulama-alanlari/konut-havalandirmasi' })
    expect(Object.keys(v?.mahaller ?? {}).sort()).toEqual(['banyo-tuvalet', 'konut', 'mutfak', 'ofis-ticari', 'spor-spa'])
  })

  it('BINA_SIRASI ve GENEL_MEKANLAR prototipteki listelerdir (AnaSayfa.dc.html:221, tab sırası)', () => {
    expect(BINA_SIRASI).toEqual(['konut', 'ofis-ticari', 'endustriyel-tesis', 'magaza-avm', 'spor-spa'])
    expect(GENEL_MEKANLAR).toEqual(['banyo-tuvalet', 'mutfak', 'kapali-havuz-spa', 'laboratuvar', 'bina-girisi', 'siginak'])
  })

  it('bina çipleri: mekanlar dizisinin sırası, tabloda olmayan mekan düşer; Genel çipleri sabit listenin var olanları', async () => {
    const v = await calistir('tr', yukleyiciler())
    const cipler = [
      { kod: 'banyo-tuvalet', ad: 'TR banyo-tuvalet', href: '/tr/uygulama-alanlari/banyo-havalandirmasi' },
      { kod: 'mutfak', ad: 'TR mutfak', href: '/tr/uygulama-alanlari/mutfak-havalandirmasi' },
    ]
    expect(v?.mahaller['konut']?.mekanlar).toEqual(cipler)
    expect(v?.sikMekanlar).toEqual(cipler)
  })

  it('kapak: başlık yoksa ad; alt yoksa hikâye metni (prototip `secM.alt || secM.hikaye.metin`); o dilde yoksa boş (ödünç yok)', async () => {
    const tr = await calistir('tr', yukleyiciler())
    expect(tr?.mahaller['konut']).toMatchObject({ tip: 'bina', ad: 'TR konut', baslik: 'Konutta doğru model', alt: 'Alt TR' })
    expect(tr?.mahaller['banyo-tuvalet']).toMatchObject({ tip: 'mekan', baslik: 'TR banyo-tuvalet', alt: 'Banyo hikâyesi' })
    const en = await calistir('en', yukleyiciler())
    expect(en?.mahaller['konut']).toMatchObject({ ad: 'EN konut', baslik: 'EN konut', alt: '' })
    expect(en?.mahaller['banyo-tuvalet']?.alt).toBe('')
    // adı yalnız EN'de dolu mahal EN'de vardır, TR'de yoktur
    expect(en?.mahaller['adsiz']?.ad).toBe('No TR')
    expect(tr?.mahaller['adsiz']).toBeUndefined()
  })

  it('şeritler: parça sırasıyla, kimlik `as-m-<alan>-<bölüm>`; kartlar sku haritasında BİR kez (mahaller arası yinelenmez), şerit yalnız sku listesi taşır', async () => {
    const v = await calistir('tr', yukleyiciler())
    const seritler = v?.mahaller['konut']?.seritler ?? []
    expect(seritler.map((s) => s.id)).toEqual(['as-m-konut-banyo', 'as-m-konut-kanal'])
    expect(seritler.map((s) => s.ad)).toEqual(['Banyo ve tuvalet', 'Mutfak ve kanal'])
    expect(seritler[0]?.skular).toHaveLength(6)
    // banyo-tuvalet mekânı aynı bölümü kullanır; kartlar aynı sku'lar (harita tek)
    const mekan = v?.mahaller['banyo-tuvalet']?.seritler[0]
    expect(mekan?.skular.length).toBeGreaterThan(0)
    for (const sku of [...seritler.flatMap((s) => s.skular), ...(mekan?.skular ?? [])]) expect(v?.kartlar[sku], sku).toBeDefined()
    const tumSkular = new Set((Object.values(v?.mahaller ?? {})).flatMap((m) => m.seritler.flatMap((s) => s.skular)))
    expect(Object.keys(v?.kartlar ?? {}).sort()).toEqual([...tumSkular].sort())
  })

  it('kart: ürün adı, marka, seri adı ve model fotoğrafı; fiyat alanı yok', async () => {
    const v = await calistir('tr', yukleyiciler())
    const sku = v?.mahaller['konut']?.seritler[0]?.skular[0] ?? ''
    const kart = v?.kartlar[sku]
    expect(kart?.urun).toMatchObject({ marka: 'Vortice', seri: expect.stringContaining('Seri b'), gorseller: [expect.stringContaining('https://medya.venthub.com.tr/')] })
    expect(JSON.stringify(kart)).not.toMatch(/fiyat|price/i)
  })

  it('her model fotoğrafı BİR kez okunur (aynı model iki mahalde çıksa da)', async () => {
    const y = yukleyiciler()
    await calistir('tr', y)
    const cagrilar = vi.mocked(y.modelGorselleri).mock.calls.map((c) => c[0])
    expect(new Set(cagrilar).size).toBe(cagrilar.length)
    expect(cagrilar.length).toBeGreaterThan(0)
  })

  it('model okuması yalnız mahallerde kullanılan serileri kapsar (katalogun tamamı değil)', async () => {
    const y = yukleyiciler({ yayindakiSeriler: async () => [...SERILER, aile('yetim', 'k-banyo')] })
    await calistir('tr', y)
    const okunan = vi.mocked(y.aileModelleri).mock.calls.map((c) => c[0])
    expect(okunan).not.toContain('a-yetim')
    expect(okunan.sort()).toEqual(['a-b1', 'a-b2', 'a-c1', 'a-c2'])
  })

  it('kapak görseli (prototip mUrun): serilerin ilk fotoğraflı modelinin fotoğrafı; fotoğraflı model ya da galeri yoksa alan yok', async () => {
    const hepsi = new Set(['b1', 'b2', 'c1', 'c2'].flatMap((s) => modeller(s, 3).map((m) => m.id)))
    const v = await calistir('tr', yukleyiciler(), hepsi)
    const ilk = v?.kartlar[v.mahaller['konut']?.seritler[0]?.skular[0] ?? '']
    expect(v?.mahaller['konut']?.gorsel).toBe(ilk?.urun.gorseller?.[0])
    const fotosuz = await calistir('tr', yukleyiciler())
    expect(fotosuz?.mahaller['konut']).not.toHaveProperty('gorsel')
    const bos = await calistir('tr', yukleyiciler({ modelGorselleri: async () => [] }), hepsi)
    expect(bos?.mahaller['konut']).not.toHaveProperty('gorsel')
  })

  it('veri yoksa null (Genel düzeni bozulmaz, sekme çizilmez): mahal tablosu boş, bina yok ya da adı olmayan', async () => {
    expect(await calistir('tr', yukleyiciler({ mahalListesi: async () => [] }))).toBeNull()
    expect(await calistir('tr', yukleyiciler({ mahalListesi: async () => [mahal('mutfak', 'mekan')] }))).toBeNull()
    expect(await calistir('tr', yukleyiciler({ mahalListesi: async () => [mahal('konut', 'bina', { ad_tr: '' })] }))).toBeNull()
  })

  it('bölümü olmayan mahal sekmede kalır, şeridi boş dizidir (boş kutu çizimi istemcide yok)', async () => {
    const v = await calistir('tr', yukleyiciler({ mahalParcalari: async () => [] }))
    expect(v?.sekmeler.map((s) => s.kod)).toEqual(['konut', 'ofis-ticari', 'spor-spa'])
    expect(v?.mahaller['konut']?.seritler).toEqual([])
    expect(v?.mahaller['konut']).not.toHaveProperty('gorsel')
  })

  it('okuma hatası yutulmaz: yükleyici düşerse mahalVerisi aynı hatayla reddeder (ISR son iyi sayfayı korur)', async () => {
    await expect(calistir('tr', yukleyiciler({ uygulamaBolumleri: async () => { throw new Error('bölüm okunamadı') } }))).rejects.toThrow('bölüm okunamadı')
  })
})

describe('mahalVerisi özellik satırları (URN-245)', () => {
  it('mahal şeridinin kartı da serinin kategorisinin sütunlarını taşır', async () => {
    const aileModelleri = async (id: string) => modeller(id.replace(/^a-/, ''), 3).map((m) => ({ ...m, teknik: { max_delivery_m3h: 100, rated_power_w: 80 } }))
    const v = await calistir('tr', yukleyiciler({ aileModelleri }))
    expect(v?.kartlar['B1-1']?.urun.degerler).toEqual([{ k: 'debi', v: '100', birim: 'm³/h' }])
  })
})
