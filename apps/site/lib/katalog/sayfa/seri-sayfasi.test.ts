import { describe, expect, it, vi } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogAileTam, KatalogMarka, KatalogMarkaSerisi, KatalogModelOzet, KatalogUstAile } from '@/lib/services/katalog/tipler'
import type { AileIcerik } from './aile-icerik'
import { modelKartFotosu } from './model-fotosu'
import { seriModelSirala, seriOlcuAraligi, seriOzeti, seriSayfasi, seriSesGruplari, seriSesModelleri, seriSuzgecleri, kategoriYolu, SERI_BELIRTILMEMIS, type SeriYukleyicileri } from './seri-sayfasi'

/**
 * Seri sayfası içeriği (TSR-150 SR): sahte olan yalnız DB satırları; adres çözümü (rota tablosu), ad biçimi ve sayım GERÇEKTİR. Beklenen
 * değerler bilerek düz yazıdır (bağımsız kaynak: şartname ölçümleri, SR-24..27, SR-39..50).
 */

const ETIKET = { cap: 'Kanal çapı (mm)', koruma: 'Koruma sınıfı', hiz: (n: number) => `${n}. hız` }

// Tek seri okumasının satırı (ağır alanlı, `aile()`); liste yükleyicilerine de girer, bu yüzden liste satırının `kisa_ad_kayit` alanını da taşır (ALT-460).
const AILE: KatalogAileTam & Pick<KatalogAile, 'kisa_ad_kayit'> = {
  id: 'a-lq', marka_id: 'm-v', kategori_id: 'k-kanal', ust_aile_id: 'u-lineo', kod: 'vortice-lineo-quiet', seri_kodu: 'LINEO',
  ad_tr: 'Vortice Lineo Quiet Sessiz Kanal Fanları', ad_en: 'Vortice Lineo Quiet Inline Duct Fans', kisa_ad_tr: null, kisa_ad_en: null, olcu_cizimi: null, seri_kaydi: null, kisa_ad_kayit: null,
  slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari', slug_en: 'vortice-lineo-quiet-inline-duct-fans',
  aciklama_tr: 'Ses emici kaplaması dış gövdeye tam entegre edilmiş fan.', aciklama_en: 'Ultra-quiet mixed-flow fan.', kapak_gorsel_yol: 'https://medya.venthub.com.tr/urun/kapak.webp', sira: 1,
}
const ES: KatalogAile = { ...AILE, id: 'a-es', kod: 'vortice-lineo-es', ad_tr: 'Vortice Lineo ES', ad_en: 'Vortice Lineo ES', slug_tr: 'vortice-lineo-es-kanal-tipi-fanlar', slug_en: 'vortice-lineo-es-in-duct-fans', kapak_gorsel_yol: null }
const LINEO: KatalogAile = { ...AILE, id: 'a-l', kod: 'vortice-lineo', ad_tr: 'Vortice Lineo', ad_en: 'Vortice Lineo', slug_tr: 'vortice-lineo-kanal-fanlari', slug_en: 'vortice-lineo-in-duct-fans', kapak_gorsel_yol: null }
const SAYIMSIZ: KatalogAile = { ...AILE, id: 'a-yok', kod: 'yok', ad_tr: 'Sayımsız Seri', ad_en: 'Uncounted', slug_tr: 'sayimsiz-seri', slug_en: 'uncounted' }

const MARKA: KatalogMarka = {
  id: 'm-v', kod: 'vortice', slug: 'vortice', ad: 'Vortice', grup: null, merkez: null, mensei_tr: null, mensei_en: null, kurulus_yili: null,
  yetkili_distributor: true, web_url: null, logo_yol: 'https://medya.venthub.com.tr/marka/vortice.svg', foto_yollari: [], sira: 1,
}
const UST: KatalogUstAile = { id: 'u-lineo', marka_id: 'm-v', kod: 'lineo', ad: 'Lineo', slug_tr: 'vortice-lineo-serisi', slug_en: 'vortice-lineo-range', sira: 1 }

const AGAC: KategoriDugumu[] = [
  {
    id: 'k-ticari', ust_id: null, kademe: 1, kod: 'ticari', baslik: false, slug_tr: 'ticari-ve-endustriyel-fanlar', slug_en: 'commercial-and-industrial-fans', ad_tr: 'Ticari ve Endüstriyel Fanlar',
    ad_en: 'Commercial and Industrial Fans', kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 1,
    cocuklar: [
      {
        id: 'k-kanal', ust_id: 'k-ticari', kademe: 2, kod: 'duct-fans', baslik: false, slug_tr: 'kanal-tipi-fanlar', slug_en: 'duct-type-fans', ad_tr: 'Kanal Tipi Fanlar', ad_en: 'In-Duct Fans',
        kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: [], sira: 1, cocuklar: [],
      },
    ],
  },
]

const TEKNIK_100 = { diameter_mm: 100, ip_rating: 'IPX4', max_delivery_m3h: 260, max_static_pressure_pa: 147.1, noise_level_db_a: 26.1 }
function model(sku: string, ad: string, teknik: KatalogModelOzet['teknik'], slug = 'vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h', adEn: string | null = ad): KatalogModelOzet {
  return {
    id: `id-${sku}`, aile_id: 'a-lq', sku, model_kodu: sku.replace('VRT-', ''), ad_tr: ad, ad_en: adEn, kisa_aciklama_tr: null, kisa_aciklama_en: null,
    slug_tr: slug, slug_en: 'vortice-lineo-100-quiet-inline-duct-fan-147pa-260m3h', teknik, teklif_modu: true,
  }
}
const MODELLER: KatalogModelOzet[] = [
  model('VRT-17194', 'LINEO 200 T QUIET', { max_delivery_m3h: 1160, max_static_pressure_pa: 284.4, noise_level_db_a: 48 }),
  model('VRT-17160', 'Lineo 100 Quiet', TEKNIK_100),
  model('VRT-17166', 'Lineo 315 Quiet', { diameter_mm: 315, ip_rating: 'IPX4', max_delivery_m3h: 2890, max_static_pressure_pa: 525.7, noise_level_db_a: 45.4 }),
  model('VRT-17161', 'Lineo 125 Quiet', { diameter_mm: 125, ip_rating: 'IPX4', max_delivery_m3h: 320, max_static_pressure_pa: 137.3, noise_level_db_a: 25 }, 'vortice-lineo-125', null),
]

const SERILER: KatalogMarkaSerisi[] = [
  { ...AILE, model_sayisi: 12 },
  { ...ES, model_sayisi: 5 },
  { ...LINEO, model_sayisi: 8 },
]

function yukleyiciler(over: Partial<SeriYukleyicileri> = {}): SeriYukleyicileri {
  return {
    aile: () => Promise.resolve(AILE),
    aileModelleri: () => Promise.resolve(MODELLER),
    kategoriAgaci: () => Promise.resolve(AGAC),
    markalar: () => Promise.resolve([MARKA]),
    seriler: () => Promise.resolve(SERILER),
    ustAileSerileri: () => Promise.resolve([AILE, ES, LINEO, SAYIMSIZ]),
    ustAile: () => Promise.resolve(UST),
    fotografliModeller: () => Promise.resolve([]),
    seriGorselYollari: () => Promise.resolve([{ model_id: 'id-VRT-17160', yol: 'https://medya.venthub.com.tr/urun/VRT-17160.webp' }]),
    modelGorselleri: () => Promise.resolve([]),
    seriSesKademeleri: () => Promise.resolve([]),
    seriEgriKademeleri: () => Promise.resolve([]),
    ...over,
  }
}
const ADRES = '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari'

describe('seriSayfasi', () => {
  it('modeller debi artan sıralanır (eşitlikte SKU); ad biçimi uygulanır; başlık sayısı liste uzunluğudur', async () => {
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(v?.modeller.map((m) => m.sku)).toEqual(['VRT-17160', 'VRT-17161', 'VRT-17194', 'VRT-17166'])
    expect(v?.modeller.map((m) => m.ad)).toEqual(['Lineo 100 Quiet', 'Lineo 125 Quiet', 'LINEO 200 T QUIET', 'Lineo 315 Quiet']) // URN-377 A1: satır adı HAM (prototip Aile.dc.html:118 `ad: u[0]`)
    expect(v?.modelSayisi).toBe(4)
  })

  it('URN-286 SR-45: sira olan modeller sıra artan önce gelir, sırasızlar debi sırasıyla sonda; sıra okuması boşsa görünüm debi sırasında kalır', async () => {
    const sirali = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aileModelSiralari: async () => [['id-VRT-17166', 1], ['id-VRT-17160', 2]] }), ETIKET)
    expect(sirali?.modeller.map((m) => m.sku)).toEqual(['VRT-17166', 'VRT-17160', 'VRT-17161', 'VRT-17194'])
    const siralisiz = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aileModelSiralari: async () => [] }), ETIKET)
    expect(siralisiz?.modeller.map((m) => m.sku)).toEqual(['VRT-17160', 'VRT-17161', 'VRT-17194', 'VRT-17166'])
  })

  it('kapak sayaçları model teknik alanlarından: en düşük ses, çap aralığı, en yüksek debi ve basınç (SR-24..27)', async () => {
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(v?.ozet).toEqual({ ses: '25,0', cap: 'Ø100–315', debi: '2.890', basinc: '526' })
    const en = await seriSayfasi(AILE.slug_en ?? '', '/en/products/vortice-lineo-quiet-inline-duct-fans', 'en', yukleyiciler(), ETIKET)
    // EN: 125 Quiet'in İngilizce adı yok, listeye girmez; sayaç kalan 3 modelden hesaplanır (başlık sayısı ile aynı küme).
    expect(en?.ozet).toEqual({ ses: '26.1', cap: 'Ø100–315', debi: '2,890', basinc: '526' })
  })

  it('URN-396 (2): EN model satırında debi ve basınç yanında ABD birimi parantezli; TR satırında ek birim yok', async () => {
    const en = await seriSayfasi(AILE.slug_en ?? '', '/en/products/vortice-lineo-quiet-inline-duct-fans', 'en', yukleyiciler(), ETIKET)
    const satirEn = en?.modeller.find((m) => m.sku === 'VRT-17160')
    const ekler = satirEn?.degerler.map((d) => d.ek).filter((e) => e !== undefined)
    expect(ekler).toEqual(['(153 CFM)', '(0.59 in. wg)'])
    const tr = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(tr?.modeller.flatMap((m) => m.degerler).every((d) => d.ek === undefined)).toBe(true)
  })

  it('hiçbir modelde teknik değer yoksa sayaç null (uydurma 0 yok)', () => {
    expect(seriOzeti([{ olcu: { debi: null, basinc: null, ses: null, cap: null } }], 'tr')).toEqual({ ses: null, cap: null, debi: null, basinc: null })
    expect(seriOzeti([], 'tr')).toEqual({ ses: null, cap: null, debi: null, basinc: null })
    expect(seriOzeti([{ olcu: { debi: 100, basinc: null, ses: null, cap: 125 } }], 'tr').cap).toBe('Ø125')
  })

  it('süzgeç: çap seçenekleri sıralı ve sayılı; çapı olmayan model "—" seçeneğine düşer; tek seçenekli grup çizilmez', async () => {
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    const cap = v?.suzgecler.find((g) => g.id === 'cap')
    expect(cap?.baslik).toBe('Kanal çapı (mm)')
    expect(cap?.secenekler.map((o) => [o.deger, o.n])).toEqual([[100, 1], [125, 1], [315, 1], [SERI_BELIRTILMEMIS, 1]])
    // Koruma: tek değer (IPX4) var; tek seçenekli grup çizilmez.
    expect(v?.suzgecler.find((g) => g.id === 'koruma')).toBeUndefined()
    const ikili = seriSuzgecleri([{ suz: { koruma: 'IPX4' } }, { suz: { koruma: 'IPX5' } }, { suz: {} }], ETIKET)
    expect(ikili.find((g) => g.id === 'koruma')?.secenekler.map((o) => [o.deger, o.n])).toEqual([['IPX4', 1], ['IPX5', 1], [SERI_BELIRTILMEMIS, 1]])
    expect(seriSuzgecleri([{ suz: { cap: 100 } }, { suz: { cap: 100 } }], ETIKET)).toEqual([])
  })

  it('teklif listesi için iki dilin adı ve adresi taşınır; adı bu dilde boş model listeye girmez', async () => {
    const tr = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    const ilk = tr?.modeller.find((m) => m.sku === 'VRT-17160')
    expect(ilk?.adlar).toEqual({ tr: 'Vortice Lineo 100 Quiet', en: 'Vortice Lineo 100 Quiet' })
    expect(ilk?.adresler.tr).toBe('/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160')
    expect(ilk?.href).toBe(ilk?.adresler.tr)
    const en = await seriSayfasi(AILE.slug_en ?? '', '/en/products/vortice-lineo-quiet-inline-duct-fans', 'en', yukleyiciler(), ETIKET)
    expect(en?.modeller.map((m) => m.sku)).not.toContain('VRT-17161')
    expect(en?.modelSayisi).toBe(3)
  })

  it('kırıntı: kategori zinciri bağlantılı, üst aile adı okunduysa eklenir; okunmadıysa yok ve kardeş seriler çizilmez', async () => {
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(v?.kategoriler.map((k) => k.ad)).toEqual(['Ticari ve Endüstriyel Fanlar', 'Kanal Tipi Fanlar'])
    expect(v?.kategoriler[1]?.href).toBe('/tr/urunler/kanal-tipi-fanlar')
    expect(v?.ustAile).toEqual({ ad: 'Lineo', href: '/tr/urunler/vortice-lineo-serisi' })
    expect(v?.ailedekiler.map((s) => s.slug)).toEqual(['vortice-lineo-es-kanal-tipi-fanlar', 'vortice-lineo-kanal-fanlari'])
    const yok = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ ustAile: () => Promise.resolve(null) }), ETIKET)
    expect(yok?.ustAile).toBeNull()
    expect(yok?.ailedekiler).toEqual([])
  })

  it('üst aile satırı okunamadıysa (null) kardeş seri okuması ATILMAZ; kimliksiz seride üst aile ve kardeş okuması hiç atılmaz (URN-260)', async () => {
    const cagri: string[] = []
    const izli = (over: Partial<SeriYukleyicileri>): SeriYukleyicileri =>
      yukleyiciler({
        ustAile: (id) => (cagri.push(`ustAile:${id}`), Promise.resolve(null)),
        ustAileSerileri: (id) => (cagri.push(`ustAileSerileri:${id}`), Promise.resolve([AILE, ES])),
        ...over,
      })
    await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', izli({}), ETIKET)
    expect(cagri).toEqual([`ustAile:${AILE.ust_aile_id}`])
    cagri.length = 0
    await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', izli({ ustAile: (id) => (cagri.push(`ustAile:${id}`), Promise.resolve(UST)) }), ETIKET)
    expect(cagri).toEqual([`ustAile:${AILE.ust_aile_id}`, `ustAileSerileri:${AILE.ust_aile_id}`])
    cagri.length = 0
    await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', izli({ aile: () => Promise.resolve({ ...AILE, ust_aile_id: null }) }), ETIKET)
    expect(cagri).toEqual([])
  })

  it('URN-347 (SR kapak alt başlığı): iddia üst ailenin icerik.iddia {tr, en} metninden, dile göre; boş, boşluk, içerik null ya da üst aile içeriği yok: alan YOK (yer tutucu çizilmez)', async () => {
    const icerik = (iddia: { tr: string; en: string } | null): AileIcerik => ({ iddia, kaynak: null, ozet: {}, sss: [], sesNot: null, katalogModu: null })
    const al = async (dil: 'tr' | 'en', y: SeriYukleyicileri) => (await seriSayfasi(dil === 'tr' ? (AILE.slug_tr ?? '') : (AILE.slug_en ?? ''), ADRES, dil, y, ETIKET))?.iddia
    const dolu = yukleyiciler({ ustAileIcerik: () => Promise.resolve(icerik({ tr: 'Sessiz çalışan, karma akışlı kanal fanı', en: 'Quiet, mixed-flow duct fan' })) })
    expect(await al('tr', dolu)).toBe('Sessiz çalışan, karma akışlı kanal fanı')
    expect(await al('en', dolu)).toBe('Quiet, mixed-flow duct fan')
    expect(await al('tr', yukleyiciler({ ustAileIcerik: () => Promise.resolve(icerik({ tr: '  ', en: '' })) }))).toBeUndefined()
    expect(await al('tr', yukleyiciler({ ustAileIcerik: () => Promise.resolve(icerik(null)) }))).toBeUndefined()
    expect(await al('tr', yukleyiciler({ ustAileIcerik: () => Promise.resolve(null) }))).toBeUndefined()
    expect(await al('tr', yukleyiciler())).toBeUndefined()
  })

  it('SR-21: alt başlık önce seri_kaydi.altBaslik {tr, en}; yoksa üst aile iddiası; ikisi de yoksa alan YOK', async () => {
    const al = async (dil: 'tr' | 'en', seriKaydi: KatalogAileTam['seri_kaydi'], y: SeriYukleyicileri) => (await seriSayfasi(dil === 'tr' ? (AILE.slug_tr ?? '') : (AILE.slug_en ?? ''), ADRES, dil, { ...y, aile: () => Promise.resolve({ ...AILE, seri_kaydi: seriKaydi }) }, ETIKET))?.iddia
    const kayit = { altBaslik: { tr: 'Seri alt başlığı', en: 'Series subtitle' } }
    const ust = yukleyiciler({ ustAileIcerik: () => Promise.resolve({ iddia: { tr: 'Üst aile iddiası', en: 'Parent claim' }, kaynak: null, ozet: {}, sss: [], sesNot: null, katalogModu: null }) })
    expect(await al('tr', kayit, ust)).toBe('Seri alt başlığı')
    expect(await al('en', kayit, ust)).toBe('Series subtitle')
    expect(await al('tr', null, ust)).toBe('Üst aile iddiası')
    expect(await al('tr', null, yukleyiciler())).toBeUndefined()
  })

  it('URN-324 (KV, Aile.dc.html 113): katalogSayfasiVar üst ailenin kataloğu varken true (seri eşlemesi olmasa da: Lineo ES); katalogSayfalari yalnız eşleme varken; kaynak yok ya da içerik null: false', async () => {
    const icerik = (sayfa: Record<string, [number, number | null]> | null): AileIcerik => ({
      iddia: null, kaynak: null, ozet: {}, sss: [], sesNot: null,
      katalogModu: sayfa === null ? null : { katalog: 'lineo', baslik: { tr: 'Katalog', en: 'Catalogue' }, toplam: 17, sayfa, giris: null, tabloBaslik: null, tabloMetin: null, sutunlar: null, egriBaslik: null, egriMetin: null },
    })
    const oku = async (y: SeriYukleyicileri) => (await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', y, ETIKET))?.katalogSayfasiVar
    expect(await oku(yukleyiciler({ ustAileIcerik: () => Promise.resolve(icerik({ 'vortice-lineo-quiet': [3, 6] })) }))).toBe(true)
    // Eşlemesi olmayan seri (Lineo ES): düğme yine var, sayfa aralığı yok (ilk sayfa açılır, çip yok).
    const eslemesiz = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ ustAileIcerik: () => Promise.resolve(icerik({ 'vortice-lineo-es': [7, 9] })) }), ETIKET)
    expect(eslemesiz?.katalogSayfasiVar).toBe(true)
    expect(eslemesiz?.katalogSayfalari).toBeUndefined()
    const eslemeli = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ ustAileIcerik: () => Promise.resolve(icerik({ 'vortice-lineo-quiet': [3, 6] })) }), ETIKET)
    expect(eslemeli?.katalogSayfalari).toEqual({ tablo: 3, egri: 6, sonraki: null })
    // Tek elemanlı eşleme (prototip 46/61 seri: [tablo]): çipler düşmez, eğri sayfası görüntüleyicide aranır; sonraki seri başlangıcı bloğu sınırlar.
    const tek = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ ustAileIcerik: () => Promise.resolve(icerik({ 'vortice-lineo-quiet': [3, null], 'vortice-lineo-es': [9, null], 'baska': [1, null] })) }), ETIKET)
    expect(tek?.katalogSayfalari).toEqual({ tablo: 3, egri: null, sonraki: 9 })
    expect(await oku(yukleyiciler({ ustAileIcerik: () => Promise.resolve(icerik(null)) }))).toBe(false)
    expect(await oku(yukleyiciler({ ustAileIcerik: () => Promise.resolve(null) }))).toBe(false)
    expect(await oku(yukleyiciler())).toBe(false)
    // Üst ailesi olmayan seride içerik okuması atılmaz.
    const cagri: string[] = []
    const y = yukleyiciler({ aile: () => Promise.resolve({ ...AILE, ust_aile_id: null }), ustAileIcerik: (id) => (cagri.push(id), Promise.resolve(icerik({ 'vortice-lineo-quiet': [3, 6] }))) })
    expect(await oku(y)).toBe(false)
    expect(cagri).toEqual([])
    // Eski beklenti (kod yok → false) kalktı: kod olmayan seride de aile kataloğu varsa düğme çizilir.
  })

  it('URN-354: üst ailesi olmayan tek seride katalog modu seri_kaydi.katalogModu\'ndan okunur (aynı biçim); bozuk ya da yoksa düğme yok; üst aile içeriği varsa o kazanır', async () => {
    const mod = { katalog: 'ariett', baslik: { tr: 'Ariett · katalog', en: 'Ariett · catalogue' }, toplam: 9, sayfa: { [AILE.kod ?? 'x']: [58, 60] } }
    const tek = (seriKaydi: KatalogAileTam['seri_kaydi']) => ({ aile: () => Promise.resolve({ ...AILE, ust_aile_id: null, seri_kaydi: seriKaydi }) })
    const oku = (seriKaydi: KatalogAileTam['seri_kaydi'], ek: Partial<SeriYukleyicileri> = {}) => seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ ...tek(seriKaydi), ...ek }), ETIKET)
    const var1 = await oku({ katalogModu: mod })
    expect(var1?.katalogSayfasiVar).toBe(true)
    expect(var1?.katalogSayfalari).toEqual({ tablo: 58, egri: 60, sonraki: null })
    expect(var1?.katalogBasligi).toBe('Ariett · katalog')
    expect((await oku({ katalogModu: { baslik: { tr: 'x', en: '' }, toplam: 9 } }))?.katalogSayfasiVar).toBe(false)
    expect((await oku({ katalogModu: 'bozuk' }))?.katalogSayfasiVar).toBe(false)
    expect((await oku(null))?.katalogSayfasiVar).toBe(false)
  })

  it('URN-354: katalog adı yoksa yalnız üst aile kodu lineo iken lineo; başka üst ailede ya da tek seride düğme yok; yazılı ad kazanır', async () => {
    const icerik = (katalog?: string): AileIcerik => ({
      iddia: null, kaynak: null, ozet: {}, sss: [], sesNot: null,
      katalogModu: { katalog: katalog ?? null, baslik: { tr: 'K', en: 'C' }, toplam: 9, sayfa: {}, giris: null, tabloBaslik: null, tabloMetin: null, sutunlar: null, egriBaslik: null, egriMetin: null },
    })
    const oku = (ek: Partial<SeriYukleyicileri>) => seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(ek), ETIKET)
    const lineoda = await oku({ ustAileIcerik: () => Promise.resolve(icerik()) })
    expect(lineoda?.katalogSayfasiVar).toBe(true)
    expect(lineoda?.katalogDosyasi).toBe('lineo')
    const baskaUst = await oku({ ustAile: () => Promise.resolve({ ...UST, kod: 'ca-md' }), ustAileIcerik: () => Promise.resolve(icerik()) })
    expect(baskaUst?.katalogSayfasiVar).toBe(false)
    expect(baskaUst?.katalogDosyasi).toBeUndefined()
    const adli = await oku({ ustAile: () => Promise.resolve({ ...UST, kod: 'ca-md' }), ustAileIcerik: () => Promise.resolve(icerik('ca-md')) })
    expect(adli?.katalogDosyasi).toBe('ca-md')
    const tekAdsiz = await oku({ aile: () => Promise.resolve({ ...AILE, ust_aile_id: null, seri_kaydi: { katalogModu: { baslik: { tr: 'K', en: 'C' }, toplam: 9 } } }) })
    expect(tekAdsiz?.katalogSayfasiVar).toBe(false)
    const tekAdli = await oku({ aile: () => Promise.resolve({ ...AILE, ust_aile_id: null, seri_kaydi: { katalogModu: { katalog: 'ariett', baslik: { tr: 'K', en: 'C' }, toplam: 9 } } }) })
    expect(tekAdli?.katalogDosyasi).toBe('ariett')
  })

  it('URN-346: ölçü tablosu yalnız yayındaki modellerin sütununu çizer (taslak SKU düşer, kalanın değeri kaymaz); hiç sütun kalmazsa ve çizim yoksa bölüm null', async () => {
    const ham = { harf: ['A', 'B'], olcu: { 'VRT-16034': { A: 1, B: 2 }, 'VRT-17160': { A: 156, B: 160 }, 'VRT-17161': { A: 170, B: 175 } }, cizim: [] }
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, olcu_cizimi: ham }) }), ETIKET)
    expect(v?.olcu?.modeller.map((m) => [m.kod, m.degerler])).toEqual([['VRT-17160', { A: 156, B: 160 }], ['VRT-17161', { A: 170, B: 175 }]])
    const yalnizTaslak = { harf: ['A'], olcu: { 'VRT-16034': { A: 1 }, 'VRT-16044': { A: 2 } }, cizim: [] }
    const bos = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, olcu_cizimi: yalnizTaslak }) }), ETIKET)
    expect(bos?.olcu).toBeNull()
    const cizimli = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, olcu_cizimi: { ...yalnizTaslak, cizim: [{ gorsel: 'https://medya.example/olcu/a.png', modeller: [] }] } }) }), ETIKET)
    expect(cizimli?.olcu?.modeller).toEqual([])
    expect(cizimli?.olcu?.harf).toEqual([])
    expect(cizimli?.olcu?.cizimler).toHaveLength(1)
  })

  it('URN-346: serinin dışındaki ama başka seride YAYINDA olan kardeş model sütunu kalır; taslak düşer; sorgu yalnız seri dışı SKU\'larla, tek istek', async () => {
    const ham = { harf: ['A'], olcu: { 'VRT-16034': { A: 1 }, 'VRT-17160': { A: 156 }, 'VRT-65155': { A: 300 } }, cizim: [] }
    const yayindakiSkular = vi.fn(async (skular: readonly string[]) => skular.filter((s) => s === 'VRT-65155'))
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, olcu_cizimi: ham }), yayindakiSkular }), ETIKET)
    expect(v?.olcu?.modeller.map((m) => m.kod)).toEqual(['VRT-17160', 'VRT-65155'])
    expect(yayindakiSkular).toHaveBeenCalledTimes(1)
    expect(yayindakiSkular).toHaveBeenCalledWith(['VRT-16034', 'VRT-65155'])
    const sadece = { harf: ['A'], olcu: { 'VRT-17160': { A: 156 } }, cizim: [] }
    const yok = vi.fn(async () => [] as string[])
    await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, olcu_cizimi: sadece }), yayindakiSkular: yok }), ETIKET)
    expect(yok).not.toHaveBeenCalled()
  })

  it('OPS 24 Aralık: başka seride duran kardeş modelin ölçü sütunu kodla değil ADIYLA yazılır (Air Door VRT-65155..65158); ad yoksa kod kalır', async () => {
    const ham = { harf: ['A'], olcu: { 'VRT-65155': { A: 950 }, 'VRT-65156': { A: 950 } }, cizim: [] }
    const yayindakiModelAdlari = vi.fn(async () => [
      { sku: 'VRT-65155', ad_tr: 'Air Door H AD 900 M', ad_en: 'Vortice Air Door H AD 900 M' },
      { sku: 'VRT-65156', ad_tr: null, ad_en: null },
    ])
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, olcu_cizimi: ham }), yayindakiModelAdlari }), ETIKET)
    expect(yayindakiModelAdlari).toHaveBeenCalledTimes(1)
    expect(v?.olcuAdlari).toEqual({ 'VRT-65155': 'Air Door H AD 900 M' })
    expect(v?.olcu?.modeller.map((m) => m.kod)).toEqual(['VRT-65155', 'VRT-65156'])
    const en = await seriSayfasi(AILE.slug_en ?? '', ADRES, 'en', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, olcu_cizimi: ham }), yayindakiModelAdlari }), ETIKET)
    expect(en?.olcuAdlari['VRT-65155']).toBe('Vortice Air Door H AD 900 M')
  })

  it('URN-377 A1: ölçü sütun adı HAM adla yazılır (prototip adı olduğu gibi basar; adBicim uygulanmaz)', async () => {
    const ham = { harf: ['A'], olcu: { 'VRT-65155': { A: 950 } }, cizim: [] }
    const yayindakiModelAdlari = async () => [{ sku: 'VRT-65155', ad_tr: 'LINEO 160 QUIET', ad_en: 'LINEO 160 QUIET' }]
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, olcu_cizimi: ham }), yayindakiModelAdlari }), ETIKET)
    expect(v?.olcuAdlari).toEqual({ 'VRT-65155': 'LINEO 160 QUIET' })
  })

  it('olcu_cizimi alanı ayrıştırılır; boş ya da bozuk alan olcu: null verir', async () => {
    const ham = { harf: ['A'], olcu: { 'VRT-17160': { A: 156 } }, cizim: [{ gorsel: 'https://medya.example/olcu/a.png', modeller: [] }] }
    const dolu = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, olcu_cizimi: ham }) }), ETIKET)
    expect(dolu?.olcu?.modeller.map((m) => m.kod)).toEqual(['VRT-17160'])
    expect(dolu?.olcu?.cizimler).toHaveLength(1)
    const bos = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(bos?.olcu).toBeNull()
    const bozuk = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, olcu_cizimi: 'x' }) }), ETIKET)
    expect(bozuk?.olcu).toBeNull()
  })

  it('hangisi: başka serinin koduyla işaretli kart bu serinin sayfasında yok (prototip: ortak kayıttan yalnız bu serinin sürümleri)', async () => {
    const ham = { hangisi: [{ ad: { tr: 'Bu seri', en: 'This' }, ne: { tr: 'a', en: 'a' } }, { ad: { tr: 'Öteki seri', en: 'Other' }, ne: { tr: 'b', en: 'b' }, seri: 'baska-seri-kodu' }, { ad: { tr: 'Aynı seri', en: 'Same' }, ne: { tr: 'c', en: 'c' }, seri: AILE.kod }] }
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, seri_kaydi: ham }) }), ETIKET)
    expect(v?.kayit?.hangisi.map((h) => h.ad)).toEqual(['Bu seri', 'Aynı seri'])
  })

  it('seri_kaydi ayrıştırılır; boş alan kayit: null verir', async () => {
    const ham = { bloklar: [{ baslik: { tr: 'Ses', en: 'Sound' }, ogeler: [{ b: { tr: 'a', en: 'a' }, t: { tr: 'b', en: 'b' } }] }] }
    const dolu = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, seri_kaydi: ham }) }), ETIKET)
    expect(dolu?.kayit?.bloklar.map((b) => b.baslik)).toEqual(['Ses'])
    const bos = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(bos?.kayit).toBeNull()
  })

  it('SR-101 (geçici sabit eşleme): Quadro Evo sayfasında kasa serisinin ürünleri markasız adla, bağlantıyla gelir; eşleme yoksa boş', async () => {
    const quadro = { ...AILE, kod: 'vortice-vort-quadro-evo' }
    const kasa = { ...ES, id: 'a-kasa', kod: 'avens-qe-b-kasa', ad_tr: 'Avens QE B Kasa Serisi', ad_en: 'Avens QE B Housing Series', marka_id: 'm-v' }
    const kasaModelleri = [model('VRT-17160', 'Vortice Lineo 100 Quiet', {})]
    const y = yukleyiciler({
      aile: () => Promise.resolve(quadro),
      seriler: () => Promise.resolve([...SERILER, { ...kasa, model_sayisi: 1 }]),
      aileModelleri: (id) => Promise.resolve(id === 'a-kasa' ? kasaModelleri : MODELLER),
    })
    const v = await seriSayfasi(quadro.slug_tr ?? '', ADRES, 'tr', y, ETIKET)
    expect(v?.kasalar).toHaveLength(1)
    expect(v?.kasalar[0]).toMatchObject({ id: 'kasalar', baslik: 'Kasalar ve Valf Grupları', alt: 'Avens QE B Kasa Serisi' })
    expect(v?.kasalar[0]?.urunler.map((u) => [u.slug, u.ad])).toEqual([['VRT-17160', 'Lineo 100 Quiet']])
    expect(v?.kasalar[0]?.urunler[0]?.href).toContain('17160')
    const diger = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(diger?.kasalar).toEqual([])
  })

  it('tür: kendisi hariç öteki seriler katalog (aile) sırasında, model sayısına göre dizilmez (SR-92); seri sayısı türdeki yayındaki seri sayısı', async () => {
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(v?.tur?.ad).toBe('Kanal Tipi Fanlar')
    expect(v?.tur?.href).toBe('/tr/urunler/kanal-tipi-fanlar')
    expect(v?.tur?.seriSayisi).toBe(3)
    expect(v?.tur?.otekiler.map((s) => [s.slug, s.modelSayisi])).toEqual([['vortice-lineo-es-kanal-tipi-fanlar', 5], ['vortice-lineo-kanal-fanlari', 8]])
  })

  it('marka logosu ve kapak fotoğrafı; SKU adlı seri fotoğrafı modelin satır görseli olur, yoksa seri kapağı ("Seri görseli")', async () => {
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(v?.marka).toEqual({ ad: 'Vortice', logo: 'https://medya.venthub.com.tr/marka/vortice.svg' })
    expect(v?.kapakFoto).toBe('https://medya.venthub.com.tr/urun/kapak.webp')
    const a = v?.modeller.find((m) => m.sku === 'VRT-17160')
    expect(a?.gorseller).toEqual(['https://medya.venthub.com.tr/urun/VRT-17160.webp'])
    expect(a?.seriGorseli).toBeUndefined()
    const b = v?.modeller.find((m) => m.sku === 'VRT-17166')
    expect(b?.gorseller).toEqual(['https://medya.venthub.com.tr/urun/kapak.webp'])
    expect(b?.seriGorseli).toBe(true)
  })

  it('kısa ad (SR-14/20/32/83): kisa_ad_tr okunur; yoksa ya da addan farksızsa alan yok', async () => {
    const kisa = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, kisa_ad_tr: 'Lineo Quiet', kisa_ad_en: 'Lineo Quiet' }) }), ETIKET)
    expect(kisa?.kisaAd).toBe('Lineo Quiet')
    expect(kisa?.ad).toBe(AILE.ad_tr)
    const yok = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(yok?.kisaAd).toBeUndefined()
    const ayni = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, kisa_ad_tr: AILE.ad_tr }) }), ETIKET)
    expect(ayni?.kisaAd).toBeUndefined()
  })

  it('kısa ad yedeği (URN-245): kisa_ad_* boşken seri_kaydi.kisaAd okunur; kolon doluysa kolon kazanır', async () => {
    const kayitta = { ...AILE, seri_kaydi: { kisaAd: { tr: 'Lineo Quiet', en: 'Lineo Quiet EN' } } }
    const yedek = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve(kayitta) }), ETIKET)
    expect(yedek?.kisaAd).toBe('Lineo Quiet')
    const kolon = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...kayitta, kisa_ad_tr: 'Quiet' }) }), ETIKET)
    expect(kolon?.kisaAd).toBe('Quiet')
  })

  it('kapak fotoğrafı yedeği (SR-31): serinin kapağı yoksa ilk modelin fotoğrafı (modelin kendisi, serinin yedeği değil); kapak varsa o', async () => {
    const kapaksiz = yukleyiciler({
      aile: () => Promise.resolve({ ...AILE, kapak_gorsel_yol: null }),
      seriGorselYollari: () => Promise.resolve([{ model_id: 'id-VRT-17166', yol: 'https://medya.venthub.com.tr/urun/VRT-17166.webp' }]),
    })
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', kapaksiz, ETIKET)
    // Sıra 17160 (fotosuz), 17161 (fotosuz), 17194 (fotosuz), 17166 (SKU adlı foto): kapak 17166'nın fotoğrafı.
    expect(v?.kapakFoto).toBe('https://medya.venthub.com.tr/urun/VRT-17166.webp')
    const hicYok = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, kapak_gorsel_yol: null }), seriGorselYollari: () => Promise.resolve([]) }), ETIKET)
    expect(hicYok?.kapakFoto).toBeUndefined()
  })

  it('model satırı altı (SR-39…50): kod (kayıttaki model kodu, yoksa SKU) ve motor tipi; motor kayıtta yoksa alan yok', async () => {
    const m = [model('VRT-1', 'A', { max_delivery_m3h: 100, motor_type: 'EC' }), { ...model('VRT-2', 'B', { max_delivery_m3h: 200 }), model_kodu: null }]
    const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aileModelleri: () => Promise.resolve(m) }), ETIKET)
    const bul = (sku: string) => v?.modeller.find((x) => x.sku === sku)
    expect(bul('VRT-1')?.kod).toBe('1')
    expect(bul('VRT-1')?.motor).toBe('EC')
    expect(bul('VRT-2')?.kod).toBe('VRT-2')
    expect(bul('VRT-2')?.motor).toBeUndefined()
  })

  it('seri yoksa ya da adı bu dilde boşsa null; marka satırı yoksa marka alanı yazılmaz; okuma hatası yutulmaz', async () => {
    expect(await seriSayfasi('x', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve(null) }), ETIKET)).toBeNull()
    expect(await seriSayfasi('x', ADRES, 'en', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, ad_en: '  ' }) }), ETIKET)).toBeNull()
    const v = await seriSayfasi('x', ADRES, 'tr', yukleyiciler({ markalar: () => Promise.resolve([]) }), ETIKET)
    expect(v?.marka).toBeUndefined()
    await expect(seriSayfasi('x', ADRES, 'tr', yukleyiciler({ aileModelleri: () => Promise.reject(new Error('modeller koptu')) }), ETIKET)).rejects.toThrow('modeller koptu')
  })

  it('kategorisi ağaçta olmayan seri (kırık veri) çökmez: kırıntı ve tür yok, model listesi yine var', async () => {
    const v = await seriSayfasi('x', ADRES, 'tr', yukleyiciler({ aile: () => Promise.resolve({ ...AILE, kategori_id: 'k-yok' }) }), ETIKET)
    expect(v?.kategoriler).toEqual([])
    expect(v?.tur).toBeNull()
    expect(v?.modelSayisi).toBe(4)
  })

  it('3 hızlı ses tablosu (URN-260): kademe verisi yoksa yer tutucu (ses boş, tablo yok); veri gelince kendiliğinden dolar', async () => {
    const bos = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(bos?.ses).toEqual([])
    expect(bos?.sesTablosuVar).toBe(false)
    const kademe = (model: string, no: number, db: number | null, mesafe: number | null = null) => ({ model_id: model, kademe_no: no, etiket_tr: null, etiket_en: null, ses_lp_dba: db, ses_lp_mesafe_m: mesafe })
    const dolu = await seriSayfasi(
      AILE.slug_tr ?? '',
      ADRES,
      'tr',
      yukleyiciler({ seriSesKademeleri: () => Promise.resolve([kademe('id-VRT-17161', 3, 34.7), kademe('id-VRT-17161', 1, 21.7), kademe('id-VRT-17161', 2, 26.6), kademe('id-VRT-17160', 1, 22.8), kademe('id-VRT-17160', 2, null)]) }),
      ETIKET,
    )
    // Satır sırası model sırasıdır (debi artan: 260 m³/h, 320 m³/h); kademe sırası kademe numarasıdır; boş (null) kademe satıra girmez.
    expect(dolu?.ses.map((m) => m.sku)).toEqual(['VRT-17160', 'VRT-17161'])
    expect(dolu?.ses[1]?.hizlar).toEqual([{ ad: '1. hız', db: 21.7, mesafe: null }, { ad: '2. hız', db: 26.6, mesafe: null }, { ad: '3. hız', db: 34.7, mesafe: null }])
    expect(dolu?.ses[0]?.hizlar).toEqual([{ ad: '1. hız', db: 22.8, mesafe: null }])
    expect(dolu?.sesTablosuVar).toBe(true)
    // Yalnız tek hız değeri olan seride tablo çizilmez (DS de kendini çizmez): yer tutucu kalır.
    const tek = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ seriSesKademeleri: () => Promise.resolve([kademe('id-VRT-17160', 1, 22.8)]) }), ETIKET)
    expect(tek?.ses).toHaveLength(1)
    expect(tek?.sesTablosuVar).toBe(false)
  })

  it('kademe okuması hatası sayfaya fırlatılır (sessiz boş ses tablosu yok)', async () => {
    await expect(seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ seriSesKademeleri: () => Promise.reject(new Error('kademe koptu')) }), ETIKET)).rejects.toThrow('kademe koptu')
  })

  it('seri başına EN ÇOK BİR kademe okuması: model sayısından bağımsız, tek çağrıda tüm model kimlikleri ve sayfanın dili (URN-260)', async () => {
    const cagrilar: Array<{ idler: readonly string[]; dil: string }> = []
    const v = await seriSayfasi(
      AILE.slug_tr ?? '',
      ADRES,
      'tr',
      yukleyiciler({
        seriSesKademeleri: (idler, dil) => {
          cagrilar.push({ idler, dil })
          return Promise.resolve([])
        },
      }),
      ETIKET,
    )
    expect(v?.modelSayisi).toBeGreaterThan(1)
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]?.dil).toBe('tr')
    expect(new Set(cagrilar[0]?.idler).size).toBe(cagrilar[0]?.idler.length)
    expect(cagrilar[0]?.idler.length).toBeGreaterThanOrEqual(v?.modelSayisi ?? 0)
  })

  describe('Fan performansı (URN-278, SR-65..70): varsayılan model ve model başına eğri', () => {
    const egriKademe = (model: string, no: number, pq: Array<[number, number]> | null, etiket: string | null = null) => ({ model_id: model, kademe_no: no, etiket_tr: etiket, etiket_en: etiket, egri_pq: pq })
    const EGRI_A: Array<[number, number]> = [[0, 300], [500, 150], [1160, 0]]
    const EGRI_B: Array<[number, number]> = [[0, 80], [200, 40], [320, 0]]

    it('hiçbir modelde eğri yoksa bölüm verisi null (yer tutucu) ve her modelin eğrisi boş', async () => {
      const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
      expect(v?.egri).toBeNull()
      expect(v?.modeller.every((m) => m.egri.length === 0)).toBe(true)
    })

    it('varsayılan model (girdi yokken) = eğrili modellerin sonuncusu (SR-65, URN-372/A2); etiketi modelin adı, kademe adı kayıttan ya da "n. hız"', async () => {
      // Sıra: 17160 (260), 17161 (320), 17194 (1160), 17166 (2890). 17160 ve 17166'nın eğrisi yok; eğrililer 17161 (azami 320) ve 17194 (azami 1160).
      const v = await seriSayfasi(
        AILE.slug_tr ?? '',
        ADRES,
        'tr',
        yukleyiciler({ seriEgriKademeleri: () => Promise.resolve([egriKademe('id-VRT-17194', 1, EGRI_A), egriKademe('id-VRT-17161', 2, EGRI_B), egriKademe('id-VRT-17161', 1, EGRI_B, 'Düşük')]) }),
        ETIKET,
      )
      expect(v?.egri?.sku).toBe('VRT-17194')
      expect(v?.egri?.kademeler).toEqual([{ ad: '1. hız', pq: EGRI_A }])
    })

    it('URN-372/A2: varsayılan model eğrili modellerin SONUNCUSU: azami debisi daha düşük olsa da sıradaki son eğrili seçilir (Aile.dc.html:124)', async () => {
      const v = await seriSayfasi(
        AILE.slug_tr ?? '',
        ADRES,
        'tr',
        yukleyiciler({ seriEgriKademeleri: () => Promise.resolve([egriKademe('id-VRT-17194', 1, EGRI_A), egriKademe('id-VRT-17166', 1, EGRI_B)]) }),
        ETIKET,
      )
      expect(v?.egri?.sku).toBe('VRT-17166')
    })

    it('tek eğrili modelde: etiketi modelin adı, kademe sırası kademe numarası, adı kayıttaki etiket ya da "2. hız"; çap modelden', async () => {
      const v = await seriSayfasi(
        AILE.slug_tr ?? '',
        ADRES,
        'tr',
        yukleyiciler({ seriEgriKademeleri: () => Promise.resolve([egriKademe('id-VRT-17161', 2, EGRI_B), egriKademe('id-VRT-17161', 1, EGRI_B, 'Düşük')]) }),
        ETIKET,
      )
      expect(v?.egri?.sku).toBe('VRT-17161')
      expect(v?.egri?.ad).toBe('Lineo 125 Quiet')
      expect(v?.egri?.kademeler).toEqual([{ ad: '1. hız', pq: EGRI_B }, { ad: '2. hız', pq: EGRI_B }]) // URN-377 A2: kademe adı sıradan (prototip Aile.dc.html:114 ds.n-hiz), veri etiketi (Düşük) değil
      expect(v?.egri?.cap).toBe(125)
    })

    it('model başına eğri: yalnız eğrisi olan modelde dolu; geçersiz eğri (tek nokta) eğri sayılmaz; model sırası listedeki sıradır', async () => {
      const v = await seriSayfasi(
        AILE.slug_tr ?? '',
        ADRES,
        'tr',
        yukleyiciler({ seriEgriKademeleri: () => Promise.resolve([egriKademe('id-VRT-17194', 1, EGRI_A), egriKademe('id-VRT-17160', 1, [[0, 5]])]) }),
        ETIKET,
      )
      const egriOf = (sku: string) => v?.modeller.find((m) => m.sku === sku)?.egri
      expect(egriOf('VRT-17194')).toEqual([{ ad: '1. hız', pq: EGRI_A }])
      expect(egriOf('VRT-17160')).toEqual([])
      expect(egriOf('VRT-17166')).toEqual([])
      // Geçersiz eğrili 17160 varsayılan olamaz; ilk geçerli eğrili 17194.
      expect(v?.egri?.sku).toBe('VRT-17194')
    })

    it('kademe satırı yoksa modelin teknik.pq_curve eğrisi tek kademe olur (ürün sayfasıyla aynı kural)', async () => {
      const kendi = [model('VRT-1', 'Tek Eğri', { max_delivery_m3h: 100, pq_curve: EGRI_B })]
      const v = await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ aileModelleri: () => Promise.resolve(kendi) }), ETIKET)
      expect(v?.egri?.kademeler).toEqual([{ ad: '1. hız', pq: EGRI_B }])
      expect(v?.modeller[0]?.egri).toEqual([{ ad: '1. hız', pq: EGRI_B }])
    })

    it('eğri okuması seri başına TEK çağrı: tüm model kimlikleri ve sayfanın dili; hatası sayfaya fırlatılır', async () => {
      const cagrilar: Array<{ idler: readonly string[]; dil: string }> = []
      const v = await seriSayfasi(
        AILE.slug_tr ?? '',
        ADRES,
        'tr',
        yukleyiciler({
          seriEgriKademeleri: (idler, dil) => {
            cagrilar.push({ idler, dil })
            return Promise.resolve([])
          },
        }),
        ETIKET,
      )
      expect(cagrilar).toHaveLength(1)
      expect(cagrilar[0]?.dil).toBe('tr')
      expect(cagrilar[0]?.idler.length).toBe(v?.modelSayisi)
      await expect(seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ seriEgriKademeleri: () => Promise.reject(new Error('egri koptu')) }), ETIKET)).rejects.toThrow('egri koptu')
    })

    it('yükleyici satırları değiştirilmez', async () => {
      const satirlar = [egriKademe('id-VRT-17194', 2, EGRI_A), egriKademe('id-VRT-17194', 1, EGRI_B)]
      const once = JSON.stringify(satirlar)
      await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler({ seriEgriKademeleri: () => Promise.resolve(satirlar) }), ETIKET)
      expect(JSON.stringify(satirlar)).toBe(once)
    })
  })

  it('yükleyici çıktısı değiştirilmez (girdi değişmezliği)', async () => {
    const once = JSON.stringify([AILE, MODELLER, AGAC, SERILER])
    await seriSayfasi(AILE.slug_tr ?? '', ADRES, 'tr', yukleyiciler(), ETIKET)
    expect(JSON.stringify([AILE, MODELLER, AGAC, SERILER])).toBe(once)
  })
})

describe('saf yardımcılar', () => {
  it('seriModelSirala: debi artan, boş debi sonda, eşitlikte SKU', () => {
    const girdi = [
      { sku: 'B', debi: 100 },
      { sku: 'Z', debi: null },
      { sku: 'A', debi: 100 },
      { sku: 'C', debi: 50 },
    ]
    expect(seriModelSirala(girdi).map((m) => m.sku)).toEqual(['C', 'A', 'B', 'Z'])
    expect(girdi.map((m) => m.sku)).toEqual(['B', 'Z', 'A', 'C'])
  })

  it('seriModelSirala (URN-286 SR-45): sira olan modeller önce ve sıra artan; sırasızlar sonda ve debi sırasında; sıra yokken görünüm aynı', () => {
    const girdi = [
      { sku: 'B', debi: 100 },
      { sku: 'Z', debi: null },
      { sku: 'A', debi: 100 },
      { sku: 'C', debi: 50 },
      { sku: 'D', debi: 900 },
    ]
    const sira = new Map([
      ['D', 1],
      ['B', 2],
    ])
    expect(seriModelSirala(girdi, sira).map((m) => m.sku)).toEqual(['D', 'B', 'C', 'A', 'Z'])
    expect(seriModelSirala(girdi, new Map()).map((m) => m.sku)).toEqual(seriModelSirala(girdi).map((m) => m.sku))
    // Aynı sıra değeri: kararlı (debi, sonra SKU).
    expect(seriModelSirala(girdi, new Map([['B', 1], ['A', 1]])).map((m) => m.sku)).toEqual(['A', 'B', 'C', 'D', 'Z'])
  })

  it('kategoriYolu: kökten hedefe; hedef yoksa ya da kimlik boşsa boş', () => {
    expect(kategoriYolu(AGAC, 'k-kanal').map((d) => d.id)).toEqual(['k-ticari', 'k-kanal'])
    expect(kategoriYolu(AGAC, 'yok')).toEqual([])
    expect(kategoriYolu(AGAC, null)).toEqual([])
    expect(kategoriYolu(AGAC, undefined)).toEqual([])
  })

  it('modelKartFotosu (seri satırı, SR-39; kural model-fotosu.ts): modelin kendi fotoğrafı > SKU adlı seri fotoğrafı > serinin başka fotoğrafı > kapak > boş', () => {
    const kendi = { foto_turu: 'model', yol: 'https://m/kendi.webp' }
    expect(modelKartFotosu('S-1', [kendi], ['https://m/s-1.webp'], 'https://m/kapak.webp')).toEqual({ gorseller: ['https://m/kendi.webp'], seriGorseli: false })
    expect(modelKartFotosu('S-1', [], ['https://m/baska.webp', 'https://m/S-1.webp?v=2'], null)).toEqual({ gorseller: ['https://m/S-1.webp?v=2'], seriGorseli: false })
    expect(modelKartFotosu('S-1', [], ['https://m/baska.webp'], 'https://m/kapak.webp')).toEqual({ gorseller: ['https://m/baska.webp'], seriGorseli: true })
    expect(modelKartFotosu('S-1', [], [], 'https://m/kapak.webp')).toEqual({ gorseller: ['https://m/kapak.webp'], seriGorseli: true })
    expect(modelKartFotosu('S-1', [], [], '  ')).toEqual({ gorseller: [], seriGorseli: false })
  })
})

/**
 * Seri ses tablosu ve ölçüm mesafesi (URN-341): mesafe kademe satırından okunur ve her mesafe AYRI tablodur (2 m ile 3 m aynı ölçekte, aynı sırada ve
 * aynı "en sessizi" cümlesinde kıyaslanmaz). Dört senaryo: 2 m, 3 m, mesafe boş, karışık.
 */
describe('seri ses tablosu: ölçüm mesafesi (URN-341)', () => {
  const model = (sku: string) => ({ sku, ad: sku, href: `/tr/urunler/${sku}`, gorseller: [] })
  const kademe = (no: number, db: number | null, mesafe: number | null) => ({ kademe_no: no, etiket_tr: null, etiket_en: null, ses_lp_dba: db, ses_lp_mesafe_m: mesafe })
  const hiz = (n: number) => `${n}. hız`
  const kur = (kademeler: ReturnType<typeof kademe>[], sku = 'A') => seriSesModelleri([{ model: model(sku), kademeler }], 'tr', hiz)

  it('mesafe kademe satırından okunur (2 m, 3 m); boş ya da geçersiz mesafe bilinmiyor (null) sayılır', () => {
    expect(kur([kademe(1, 22.2, 2), kademe(2, 32.2, 2)])[0]?.hizlar).toEqual([{ ad: '1. hız', db: 22.2, mesafe: 2 }, { ad: '2. hız', db: 32.2, mesafe: 2 }])
    expect(kur([kademe(1, 22.2, 3), kademe(2, 32.2, 3)])[0]?.hizlar.map((h) => h.mesafe)).toEqual([3, 3])
    expect(kur([kademe(1, 22.2, null), kademe(2, 32.2, 0)])[0]?.hizlar.map((h) => h.mesafe)).toEqual([null, null])
  })

  it('URN-391: DB kademe etiketi Min/Orta/Maks ise kademe sırası ("1", "2", "3") yazılır (prototip sesKademe: h boşsa String(i + 1), katalog.js:218); öteki etiketler ve karışık dizi aynen kalır', () => {
    const etiketli = (no: number, db: number, tr: string | null) => ({ kademe_no: no, etiket_tr: tr, etiket_en: tr, ses_lp_dba: db, ses_lp_mesafe_m: 3 })
    expect(seriSesModelleri([{ model: model('Q'), kademeler: [etiketli(1, 20, 'Min'), etiketli(2, 25, 'Orta'), etiketli(3, 30, 'Maks')] }], 'tr', hiz)[0]?.hizlar.map((h) => h.ad)).toEqual(['1', '2', '3'])
    expect(seriSesModelleri([{ model: model('E'), kademeler: [etiketli(1, 20, '4 V'), etiketli(2, 25, '6 V')] }], 'tr', hiz)[0]?.hizlar.map((h) => h.ad)).toEqual(['4 V', '6 V'])
    expect(seriSesModelleri([{ model: model('L'), kademeler: [etiketli(1, 20, 'en düşük hız'), etiketli(2, 25, 'en yüksek hız')] }], 'tr', hiz)[0]?.hizlar.map((h) => h.ad)).toEqual(['en düşük hız', 'en yüksek hız'])
    expect(seriSesModelleri([{ model: model('K'), kademeler: [etiketli(1, 20, 'Min'), etiketli(2, 25, '6 V')] }], 'tr', hiz)[0]?.hizlar.map((h) => h.ad)).toEqual(['Min', '6 V'])
    // tek kademeli model: yalnız "Maks" varsa "1" diye yazılmaz (en az iki kademe şart)
    expect(seriSesModelleri([{ model: model('T'), kademeler: [etiketli(1, 30, 'Maks')] }], 'tr', hiz)[0]?.hizlar.map((h) => h.ad)).toEqual(['Maks'])
  })

  it('tek mesafe → tek grup; mesafe boş → tek grup (mesafe null); tablo çizilmeyecek grup (hiçbir modelde ≥2 hız yok) düşer', () => {
    expect(seriSesGruplari(kur([kademe(1, 22.2, 2), kademe(2, 32.2, 2)])).map((g) => g.mesafe)).toEqual([2])
    expect(seriSesGruplari(kur([kademe(1, 22.2, 3), kademe(2, 32.2, 3)])).map((g) => g.mesafe)).toEqual([3])
    expect(seriSesGruplari(kur([kademe(1, 22.2, null), kademe(2, 32.2, null)])).map((g) => g.mesafe)).toEqual([null])
    expect(seriSesGruplari(kur([kademe(1, 22.2, 2)]))).toEqual([])
  })

  it('2 m ve 3 m modeller AYRI tablolara düşer (küçükten büyüğe, bilinmeyen sonda); hiçbir grupta iki mesafe birleşmez', () => {
    const ses = [
      ...kur([kademe(1, 30, 3), kademe(2, 40, 3)], 'UC'),
      ...kur([kademe(1, 22.2, 2), kademe(2, 32.2, 2)], 'IKI'),
      ...kur([kademe(1, 28, null), kademe(2, 35, null)], 'BOS'),
    ]
    const gruplar = seriSesGruplari(ses)
    expect(gruplar.map((g) => [g.mesafe, g.modeller.map((m) => m.sku)])).toEqual([[2, ['IKI']], [3, ['UC']], [null, ['BOS']]])
    for (const g of gruplar) expect(new Set(g.modeller.flatMap((m) => m.hizlar.map((h) => h.mesafe)))).toEqual(new Set([g.mesafe]))
  })

  it('karışık: bir modelin kademeleri iki mesafedeyse her grupta YALNIZ o mesafenin kademeleriyle görünür (girdi değişmez)', () => {
    const ses = kur([kademe(1, 22.2, 2), kademe(2, 26, 2), kademe(3, 35, 3), kademe(4, 38, 3)])
    const once = JSON.stringify(ses)
    const gruplar = seriSesGruplari(ses)
    expect(gruplar.map((g) => [g.mesafe, g.modeller[0]?.hizlar.map((h) => h.db)])).toEqual([[2, [22.2, 26]], [3, [35, 38]]])
    expect(JSON.stringify(ses)).toBe(once)
    // Bir mesafede tek kademe kalan model, o mesafede ≥2 hızlı başka model yoksa tablo çizmez.
    expect(seriSesGruplari(kur([kademe(1, 22.2, 2), kademe(2, 26, 2), kademe(3, 35, 3)])).map((g) => g.mesafe)).toEqual([2])
  })
})

/**
 * URN-377 KTL-314: "Aynı çap" ses bölümü EMİŞ Lp değerini gösterir (prototip Aile.dc.html:185). Okuma kuralı: `ses_lp.emis` sayıysa o, değilse `ses_lp_dba`.
 * Beklenen sayılar canlı Quiet ES / Lineo AC örneklerinden düz yazıdır (bağımsız kaynak: KTL-314 kararı).
 */
describe('seri ses tablosu: emiş değeri (URN-377 KTL-314)', () => {
  const model = (sku: string) => ({ sku, ad: sku, href: `/tr/urunler/${sku}`, gorseller: [] })
  const kademe = (no: number, dba: number | null, lp: unknown): Parameters<typeof seriSesModelleri>[0][number]['kademeler'][number] =>
    ({ kademe_no: no, etiket_tr: null, etiket_en: null, ses_lp_dba: dba, ses_lp_mesafe_m: 3, ses_lp: lp as never })
  const kur = (kademeler: ReturnType<typeof kademe>[]) => seriSesModelleri([{ model: model('A'), kademeler }], 'tr', (n) => `${n}. hız`)

  it('Quiet ES: ses_lp.emis 38,1 görünür, max değeri olan ses_lp_dba 40,7 DEĞİL', () => {
    expect(kur([kademe(1, 40.7, { emis: 38.1, ufleme: 40.7 })])[0]?.hizlar.map((h) => h.db)).toEqual([38.1])
  })

  it('Lineo AC: ses_lp boş (null) ya da emiş yok / sayı değil → ses_lp_dba', () => {
    expect(kur([kademe(1, 31.2, null)])[0]?.hizlar.map((h) => h.db)).toEqual([31.2])
    expect(kur([kademe(1, 31.2, { oda: 30 })])[0]?.hizlar.map((h) => h.db)).toEqual([31.2])
    expect(kur([kademe(1, 31.2, { emis: '38' })])[0]?.hizlar.map((h) => h.db)).toEqual([31.2])
    expect(kur([kademe(1, 31.2, [38])])[0]?.hizlar.map((h) => h.db)).toEqual([31.2])
  })

  it('ses_lp_dba boş kademe, emişi olsa da satıra girmez (sorgu da bu satırı getirmez; mevcut kural)', () => {
    expect(kur([kademe(1, null, { emis: 38.1 })])).toEqual([])
  })
})

describe('seriOlcuAraligi (URN-410)', () => {
  const m = (debi: number | null, ses: number | null, cap: number | null) => ({ olcu: { debi, ses, cap } })
  it('her ölçünün tüm modeller üzerindeki alt-üst değeri; hiçbir modelde değeri olmayan ölçü null', () => {
    expect(seriOlcuAraligi([m(200, 37.9, 100), m(2740, 62.2, 315), m(800, null, 150)])).toEqual({ cap: { alt: 100, ust: 315 }, debi: { alt: 200, ust: 2740 }, ses: { alt: 37.9, ust: 62.2 } })
    expect(seriOlcuAraligi([m(null, null, null)])).toEqual({ cap: null, debi: null, ses: null })
    expect(seriOlcuAraligi([])).toEqual({ cap: null, debi: null, ses: null })
  })
})
