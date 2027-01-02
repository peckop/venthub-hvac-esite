// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KatalogAile, KatalogKategoriSss, KatalogMarka, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import prototipSira from '../prototip-sira.json'
import prototipKartSirasi from './tur-sayfasi-prototip-kart-sirasi.json'
import { aralikYazisi, farkTablosu, markaAdi, seriKonumAdi, suzgecGruplari, turKartlari, turModeli, turOzeti, turSeriGruplari, turSerileri, turSirala, turSss, type TurModeli, type TurUstAilesi } from './tur-sayfasi'
import { modelKartFotosu } from './model-fotosu'
import { BELIRTILMEMIS, SUZGEC, tekSeri, turSuz } from './tur-sayfasi-suz'

/**
 * Ürün türü sayfası saf kuralları (TR-47…TR-93). Beklenen değerler bağımsız kaynaktan (elle hesap, şartname sayıları): bileşen çıktısı
 * tekrar hesaplanmaz. Adresler GERÇEK rota tablosundan (`avens-5a-hiz-anahtari-p-ave-01801`).
 */

function aile(o: Partial<KatalogAile>): KatalogAile {
  return {
    id: 'a', marka_id: 'm', kategori_id: 'k', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null, sira: 0, ...o,
  } as KatalogAile
}

function model(o: Partial<KatalogModelOzet>): KatalogModelOzet {
  return {
    id: 'mid', aile_id: 'a', sku: 'AVE-01801', model_kodu: null, ad_tr: 'Model', ad_en: 'Model EN', kisa_aciklama_tr: null,
    kisa_aciklama_en: null, slug_tr: 'avens-5a-hiz-anahtari', slug_en: 'avens-5a-hiz-anahtari', teknik: {}, teklif_modu: true, ...o,
  } as KatalogModelOzet
}

const SUTUNLAR = ['debi', 'basinc', 'ses'] as const
const SERI = { slug: 'punto', ad: 'Punto' }
const FOTO = { gorseller: [], seriGorseli: false }

function satir(o: { sku: string; teknik?: KatalogModelOzet['teknik']; seri?: { slug: string; ad: string } }): TurModeli {
  const sonuc = turModeli(model({ sku: o.sku, id: o.sku, teknik: o.teknik ?? {} }), o.seri ?? SERI, SUTUNLAR, 'tr', 'Vortice', FOTO)
  if (sonuc === null) throw new Error('model satırı kurulamadı')
  return sonuc
}

describe('modelKartFotosu (TR-78, TR-91)', () => {
  it('modelin kendi fotoğrafı önce gelir ve "Seri görseli" değildir', () => {
    expect(modelKartFotosu('VRT-1', [{ foto_turu: 'model', yol: ' https://x/a.webp ' }], ['https://x/VRT-1.webp'], 'https://x/kapak.webp')).toEqual({ gorseller: ['https://x/a.webp'], seriGorseli: false })
  })
  it('SKU adlı seri fotoğrafı modelin fotoğrafı sayılır (aktarım kuralı), uzantı ve harf boyu önemsiz', () => {
    expect(modelKartFotosu('VRT-30134', [], ['https://x/baska.webp', 'https://x/vrt-30134.WEBP'], null)).toEqual({ gorseller: ['https://x/vrt-30134.WEBP'], seriGorseli: false })
  })
  it('SKU adı eşleşmeyen seri fotoğrafı ya da kapak "Seri görseli" olarak yazılır', () => {
    expect(modelKartFotosu('VRT-1', [], ['https://x/baska.webp'], null)).toEqual({ gorseller: ['https://x/baska.webp'], seriGorseli: true })
    expect(modelKartFotosu('VRT-1', [{ foto_turu: 'seri', yol: 'https://x/s.webp' }], [], 'https://x/kapak.webp')).toEqual({ gorseller: ['https://x/kapak.webp'], seriGorseli: true })
  })
  it('hiç fotoğraf yoksa boş (kart boş fotoğraf alanı çizer)', () => {
    expect(modelKartFotosu('VRT-1', [{ foto_turu: 'model', yol: '  ' }], [], '  ')).toEqual({ gorseller: [], seriGorseli: false })
  })
})

describe('turModeli', () => {
  it('URN-426 (3): model kodu boşken satırın kodu stok kodudur (prototip katalog.js modeller: kod = sku)', () => {
    expect(satir({ sku: 'VRT-11966' }).kod).toBe('VRT-11966')
  })
  it('sütunlar sırasıyla değer taşır, değeri olmayan sütun boş kalır, süzgeç değerleri teknikten okunur', () => {
    const m = satir({ sku: 'AVE-01801', teknik: { max_delivery_m3h: 70, noise_level_db_a: 40, motor_type: 'AC', diameter_mm: 100, ip_rating: 'IP45' } })
    expect(m.degerler).toEqual([{ v: '70', birim: 'm³/h' }, { v: null }, { v: '40', birim: 'dB(A)' }])
    expect(m.suz).toEqual({ seri: 'punto', marka: 'Vortice', motor: 'AC', cap: 100, koruma: 'IP45' })
    expect(m.motor).toBe('AC')
    expect(m.href).toBe('/tr/urunler/avens-5a-hiz-anahtari-p-ave-01801')
    expect(m.olcu).toEqual({ debi: 70, basinc: null, ses: 40, cap: 100 })
  })
  it('teknik alanı olmayan modelin süzgeç değeri yoktur (Belirtilmemiş seçeneğine düşer)', () => {
    const m = satir({ sku: 'AVE-01801' })
    expect(m.suz).toEqual({ seri: 'punto', marka: 'Vortice' })
    expect(turSuz([m], { motor: [BELIRTILMEMIS] })).toHaveLength(1)
    expect(turSuz([m], { motor: ['AC'] })).toHaveLength(0)
  })
  it('bu dilde adı boş model girmez (başka dilden ödünç yok)', () => {
    expect(turModeli(model({ ad_en: '  ' }), SERI, SUTUNLAR, 'en', undefined, FOTO)).toBeNull()
  })

  it('seri satırı yalnız kısa seri adı (URN-426: URN-403 tür eki geri alındı); marka ayrı alanda olduğundan seri adında yok, ad başındaki marka atılır', () => {
    const m = turModeli(model({}), { slug: 'punto', ad: 'Punto Filo' }, SUTUNLAR, 'tr', 'Vortice', FOTO)
    expect(m?.seri).toBe('Punto Filo')
    expect(m?.marka).toBe('Vortice')
    expect(turModeli(model({}), { slug: 'punto', ad: 'Vortice Punto Filo' }, SUTUNLAR, 'tr', 'Vortice', FOTO)?.seri).toBe('Punto Filo')
  })
})

describe('turSirala', () => {
  const dolu = (sku: string, seriSlug: string, n: number): TurModeli => ({ ...satir({ sku }), seriSlug, degerler: [0, 1, 2].map((i) => ({ v: i < n ? '1' : null })) })

  it('prototip sırası (TSR-292, URN-417): değeri çok olan önce, eşitte serinin prototip (mekân) sırası, seri içinde girdi sırası (SKU değil, debi sıralama anahtarı değil)', () => {
    // Seri kodları verilmediğinde seriler ilk görüldükleri sırada kalır; seri içi sıra girdinindir (A-2, A-1: SKU artan DEĞİL).
    const a2 = { ...dolu('A-2', 'a', 3), debi: 900 }
    const a1 = { ...dolu('A-1', 'a', 3), debi: 500 }
    const b1 = { ...dolu('B-1', 'b', 3), debi: 10 }
    const eksik = { ...dolu('A-0', 'a', 1), debi: 1 }
    expect(turSirala([eksik, a2, b1, a1]).map((m) => m.sku)).toEqual(['A-2', 'A-1', 'B-1', 'A-0'])
  })

  it('URN-417: seri kodu verilince seri sırası prototipin mekân sırasıdır (okuma sırasının tersi olsa da); SKU eşitlik bozmaz', () => {
    const press = [dolu('P-2', 'press', 2), dolu('P-1', 'press', 2)]
    const punto = [dolu('U-2', 'punto', 2), dolu('U-1', 'punto', 2)]
    const kodlar = new Map([['press', 'vortice-vort-press'], ['punto', 'vortice-punto-evo']])
    expect(turSirala([...press, ...punto], kodlar).map((m) => m.sku)).toEqual(['U-2', 'U-1', 'P-2', 'P-1'])
  })

  it('girdiyi değiştirmez', () => {
    const girdi = [dolu('B', 'b', 1), dolu('A', 'a', 2)]
    const once = JSON.stringify(girdi)
    turSirala(girdi)
    expect(JSON.stringify(girdi)).toBe(once)
  })
})

describe('turSuz: Liste ve Kart AYNI kümeyi görür (bulgu 1: kart Motor/Kanal çapı/Koruma süzmüyordu)', () => {
  const AC = satir({ sku: 'AC1', teknik: { motor_type: 'AC', diameter_mm: 100, ip_rating: 'IP45' } })
  const EC = satir({ sku: 'EC1', teknik: { motor_type: 'EC', diameter_mm: 120, ip_rating: 'IP20' } })
  const BOS = satir({ sku: 'X' })
  const hepsi = [AC, EC, BOS]
  it('boş seçim süzmez', () => {
    expect(turSuz(hepsi, {})).toHaveLength(3)
    expect(turSuz(hepsi, { motor: [] })).toHaveLength(3)
  })
  it('motor, çap ve koruma ayrı ayrı süzer', () => {
    expect(turSuz(hepsi, { motor: ['EC'] }).map((m) => m.sku)).toEqual(['EC1'])
    expect(turSuz(hepsi, { cap: [100] }).map((m) => m.sku)).toEqual(['AC1'])
    expect(turSuz(hepsi, { koruma: ['IP20'] }).map((m) => m.sku)).toEqual(['EC1'])
  })
  it('gruplar arası VE, grup içi VEYA', () => {
    expect(turSuz(hepsi, { motor: ['AC', 'EC'] })).toHaveLength(2)
    expect(turSuz(hepsi, { motor: ['AC', 'EC'], cap: [120] }).map((m) => m.sku)).toEqual(['EC1'])
    expect(turSuz(hepsi, { motor: ['AC'], cap: [120] })).toHaveLength(0)
  })
  it('girdi değişmez', () => {
    const once = JSON.stringify(hepsi)
    turSuz(hepsi, { motor: ['AC'] })
    expect(JSON.stringify(hepsi)).toBe(once)
  })
  it('tekSeri yalnız tam bir seri seçiliyken seri verir', () => {
    expect(tekSeri({ [SUZGEC.seri]: ['punto'] })).toBe('punto')
    expect(tekSeri({ [SUZGEC.seri]: ['punto', 'vario'] })).toBeNull()
    expect(tekSeri({})).toBeNull()
  })
})

describe('suzgecGruplari (prototip turSuzgec)', () => {
  const ET = { seri: 'Ürün', marka: 'Marka', motor: 'Motor', cap: 'Kanal çapı (mm)', koruma: 'Koruma sınıfı', belirtilmemis: 'Belirtilmedi' }
  const seriler = [{ slug: 'punto', ad: 'Vortice Punto' }, { slug: 'vario', ad: 'Vortice Vario' }]
  const m = [
    satir({ sku: '1', teknik: { motor_type: 'AC', diameter_mm: 100 } }),
    satir({ sku: '2', teknik: { motor_type: 'AC', diameter_mm: 100 } }),
    satir({ sku: '3', teknik: { motor_type: 'EC', diameter_mm: 120, ip_rating: 'IP45' }, seri: { slug: 'vario', ad: 'Vario' } }),
    satir({ sku: '4', seri: { slug: 'vario', ad: 'Vario' } }),
  ]
  const gruplar = suzgecGruplari(m, seriler, ET)
  const grup = (id: string) => gruplar.find((g) => g.id === id)

  it('seçeneği 2den az olan grup çizilmez (tek marka, tek koruma değeri)', () => {
    expect(grup('marka')).toBeUndefined()
    expect(grup('koruma')).toBeUndefined()
  })
  it('seri grubu tam adı ve sayıyı taşır', () => {
    expect(grup('seri')?.secenekler).toEqual([{ deger: 'punto', ad: 'Vortice Punto', n: 2 }, { deger: 'vario', ad: 'Vortice Vario', n: 2 }])
  })
  it('seri çipleri süzgeç değerine (adres parçası) göre alfabetik, model sayısına ya da giriş sırasına göre değil (prototip KT.secenek; URN-410)', () => {
    // Giriş sırası ve model sayısı ters: "vario" 3 modelli ve önde; prototip sırası "punto", "vario".
    const sirasiz = [{ slug: 'vario', ad: 'Vortice Vario' }, { slug: 'punto', ad: 'Vortice Punto' }, { slug: 'ariett', ad: 'Vortice Ariett' }]
    const mm = [
      satir({ sku: '1', seri: { slug: 'vario', ad: 'Vario' } }),
      satir({ sku: '2', seri: { slug: 'vario', ad: 'Vario' } }),
      satir({ sku: '3', seri: { slug: 'vario', ad: 'Vario' } }),
      satir({ sku: '4', seri: { slug: 'punto', ad: 'Punto' } }),
      satir({ sku: '5', seri: { slug: 'ariett', ad: 'Ariett' } }),
    ]
    const g = suzgecGruplari(mm, sirasiz, ET).find((x) => x.id === 'seri')
    expect(g?.secenekler.map((o) => o.deger)).toEqual(['ariett', 'punto', 'vario'])
    expect(g?.secenekler.map((o) => o.n)).toEqual([1, 1, 3])
  })
  it('motor: değeri olmayan model "Belirtilmedi" seçeneğine düşer ve sayılar toplamı tutar', () => {
    const motor = grup('motor')
    expect(motor?.secenekler).toEqual([{ deger: 'AC', ad: 'AC', n: 2 }, { deger: 'EC', ad: 'EC', n: 1 }, { deger: BELIRTILMEMIS, ad: 'Belirtilmedi', n: 1 }])
    expect(motor?.secenekler.reduce((t, o) => t + o.n, 0)).toBe(m.length)
  })
  it('çap sayıdır, değere göre sıralıdır, Belirtilmedi seçeneği yoktur', () => {
    expect(grup('cap')?.secenekler).toEqual([{ deger: 100, ad: '100', n: 2 }, { deger: 120, ad: '120', n: 1 }])
  })
})

/** Üst aile bilgisi olmadan her seri kendi grubudur. */
const tekTek = (seriler: ReturnType<typeof turSerileri>) => turSeriGruplari(seriler, new Map(), new Map(), 'tr')

describe('aralikYazisi ve fark tablosu (TR-60…TR-68)', () => {
  it('tek değer, aralık ve boş', () => {
    expect(aralikYazisi([42], 'tr')).toBe('42')
    expect(aralikYazisi([65, 335, 100], 'tr')).toBe('65–335')
    expect(aralikYazisi([220, 1750], 'tr')).toBe('220–1.750')
    expect(aralikYazisi([220, 1750], 'en')).toBe('220–1,750')
    expect(aralikYazisi([86.3], 'tr')).toBe('86,3')
    expect(aralikYazisi([], 'tr')).toBe('–')
  })
  const modeller = [
    satir({ sku: '1', teknik: { max_delivery_m3h: 65, max_static_pressure_pa: 21, diameter_mm: 90 } }),
    satir({ sku: '2', teknik: { max_delivery_m3h: 335, max_static_pressure_pa: 69, diameter_mm: 150 } }),
    satir({ sku: '3', seri: { slug: 'vario', ad: 'Vario' } }),
  ]
  const seriler = turSerileri(
    [aile({ id: 'a1', slug_tr: 'vortice-punto-banyo-fanlari', ad_tr: 'Vortice Punto' }), aile({ id: 'a2', slug_tr: 'vortice-ariett-banyo-fanlari', ad_tr: 'Vortice Ariett' })],
    new Map([['a1', 2], ['a2', 1]]),
    'tr',
  )
  it('seri kartları çoktan aza sıralanır', () => {
    expect(seriler.map((s) => [s.ad, s.modelSayisi])).toEqual([['Vortice Punto', 2], ['Vortice Ariett', 1]])
  })
  it('değeri olmayan hücre "–", model sayısı seri kartıyla aynı', () => {
    const f = farkTablosu(tekTek(seriler), modeller.map((m, i) => ({ ...m, seriSlug: i < 2 ? seriler[0]?.slug ?? '' : seriler[1]?.slug ?? '' })), 'tr')
    expect(f?.satirlar.find((s) => s.tur === 'model')?.degerler).toEqual(['2', '1'])
    expect(f?.satirlar.find((s) => s.tur === 'debi')?.degerler).toEqual(['65–335', '–'])
    expect(f?.satirlar.find((s) => s.tur === 'basinc')?.degerler).toEqual(['21–69', '–'])
    expect(f?.satirlar.find((s) => s.tur === 'cap')?.degerler).toEqual(['90–150', '–'])
  })
  it('tek seri varsa tablo yok', () => {
    expect(farkTablosu(tekTek(seriler.slice(0, 1)), [], 'tr')).toBeNull()
  })
})

describe('turSeriGruplari ve fark tablosu "Ürünler" satırı (TR-52/53, TR-63)', () => {
  // Şartname ölçümü (banyo fanları): Punto 111 model, 8 ürün; Vort Quadro 11 + Vort Quadro I 9 = 20 model, 2 ürün; Vort Quadro Evo 23 tek seri.
  const A = (id: string, slug: string, ad: string, ust: string | null) => aile({ id, slug_tr: slug, ad_tr: ad, ust_aile_id: ust })
  const aileler = [
    A('p1', 'vortice-punto', 'Vortice Punto', 'u-punto'),
    A('p2', 'vortice-punto-filo', 'Vortice Punto Filo', 'u-punto'),
    A('e1', 'vortice-vort-quadro-evo', 'Vortice VORT Quadro Evo', null),
    A('q1', 'vortice-vort-quadro', 'Vortice Vort Quadro', 'u-quadro'),
    A('q2', 'vortice-vort-quadro-i', 'Vortice Vort Quadro I', 'u-quadro'),
    A('t1', 'vortice-tek-seri', 'Vortice Tek', 'u-tek'),
  ]
  const sayilar = new Map([['p1', 47], ['p2', 21], ['e1', 23], ['q1', 11], ['q2', 9], ['t1', 5]])
  const seriler = turSerileri(aileler, sayilar, 'tr')
  const ustAileOf = new Map([['vortice-punto', 'u-punto'], ['vortice-punto-filo', 'u-punto'], ['vortice-vort-quadro', 'u-quadro'], ['vortice-vort-quadro-i', 'u-quadro'], ['vortice-tek-seri', 'u-tek']])
  const ust = (ad: string, slug: string): TurUstAilesi => ({ ad, marka: 'Vortice', slug_tr: slug, slug_en: null })
  const ustAileler = new Map([['u-punto', ust('Punto', 'vortice-punto-serisi')], ['u-quadro', ust('Vort Quadro', 'vortice-vort-quadro-serisi')]])

  it('aynı üst ailenin ikiden çok serisi tek karttır: marka + üst aile adı, model toplamı, ürün sayısı, üst aile sayfası; tek serililer kendi kartı', () => {
    const g = turSeriGruplari(seriler, ustAileOf, ustAileler, 'tr')
    expect(g.map((x) => [x.ad, x.kisaAd, x.modelSayisi, x.seriSayisi])).toEqual([
      ['Vortice Punto', 'Punto', 68, 2],
      ['Vortice VORT Quadro Evo', 'Vortice VORT Quadro Evo', 23, 1],
      ['Vortice Vort Quadro', 'Vort Quadro', 20, 2],
      ['Vortice Tek', 'Vortice Tek', 5, 1],
    ])
    expect(g[0]?.href).toBe('/tr/urunler/vortice-punto-serisi')
    expect(g[2]?.href).toBe('/tr/urunler/vortice-vort-quadro-serisi')
    // Üst ailesiz seri kendi kartıdır: bağlantı seri sayfası (şartname TR-51 adresi).
    expect(g[1]?.href).toBe('/tr/urunler/vortice-vort-quadro-evo')
    expect(g[0]?.seriSluglari).toEqual(['vortice-punto', 'vortice-punto-filo'])
    // Toplam model sayısı gruplamayla değişmez.
    expect(g.reduce((t, x) => t + x.modelSayisi, 0)).toBe(seriler.reduce((t, x) => t + x.modelSayisi, 0))
  })

  it('üst aile satırı okunamadıysa ya da adı boşsa seriler tek tek kalır (uydurma toplu kart yok)', () => {
    expect(turSeriGruplari(seriler, ustAileOf, new Map(), 'tr')).toHaveLength(seriler.length)
    expect(turSeriGruplari(seriler, ustAileOf, new Map([['u-punto', ust('  ', 'vortice-punto-serisi')]]), 'tr').filter((x) => x.seriSayisi > 1)).toHaveLength(0)
  })

  it('üst aile adı markayla başlıyorsa marka iki kez yazılmaz; marka yoksa yalnız üst aile adı', () => {
    const g = turSeriGruplari(seriler, ustAileOf, new Map([['u-punto', ust('Vortice Punto', 'vortice-punto-serisi')]]), 'tr')
    expect(g[0]?.ad).toBe('Vortice Punto')
    const markasiz = turSeriGruplari(seriler, ustAileOf, new Map([['u-punto', { ad: 'Punto', slug_tr: 'vortice-punto-serisi', slug_en: null }]]), 'tr')
    expect(markasiz[0]?.ad).toBe('Punto')
  })

  it('üst aile sayfası adresi rota tablosunda yoksa kart bağlantısız kalır', () => {
    const g = turSeriGruplari(seriler, ustAileOf, new Map([['u-punto', ust('Punto', 'tabloda-olmayan')]]), 'tr')
    expect(g[0]?.href).toBeUndefined()
  })

  it('fark tablosu sütunu gruptur; ilk satır "Ürünler" = sütundaki seri sayısı, ikinci satır model toplamı', () => {
    const g = turSeriGruplari(seriler, ustAileOf, ustAileler, 'tr')
    const modeller = [satir({ sku: '1', seri: { slug: 'vortice-punto', ad: 'x' }, teknik: { max_delivery_m3h: 65 } }), satir({ sku: '2', seri: { slug: 'vortice-punto-filo', ad: 'x' }, teknik: { max_delivery_m3h: 335 } })]
    const f = farkTablosu(g, modeller, 'tr')
    expect(f?.satirlar.map((s) => s.tur)).toEqual(['seri', 'model', 'debi', 'basinc', 'ses', 'cap'])
    expect(f?.satirlar[0]?.degerler).toEqual(['2', '1', '2', '1'])
    expect(f?.satirlar[1]?.degerler).toEqual(['68', '23', '20', '5'])
    expect(f?.satirlar.find((s) => s.tur === 'debi')?.degerler).toEqual(['65–335', '–', '–', '–'])
    expect(f?.kolonlar.map((k) => k.kisa)).toEqual(['Punto', 'Vortice VORT Quadro Evo', 'Vort Quadro', 'Vortice Tek'])
    expect(f?.kolonlar[0]?.href).toBe('/tr/urunler/vortice-punto-serisi')
  })

  it('girdi değişmez', () => {
    const once = JSON.stringify([seriler, [...ustAileOf], [...ustAileler]])
    turSeriGruplari(seriler, ustAileOf, ustAileler, 'tr')
    expect(JSON.stringify([seriler, [...ustAileOf], [...ustAileler]])).toBe(once)
  })
})

describe('turSerileri: eşit model sayısında prototip sırası', () => {
  it('sayı eşitse prototip-sira.json sırası, listede olmayan seri sonda ada göre', () => {
    const [k1, k2] = [prototipSira.mekanSeriSirasi[3] ?? '', prototipSira.mekanSeriSirasi[1] ?? '']
    const sira = turSerileri(
      [aile({ id: 'z', kod: 'zzz-yok', ad_tr: 'Zeta' }), aile({ id: 'a', kod: k1, ad_tr: 'Üçüncü' }), aile({ id: 'b', kod: 'aaa-yok', ad_tr: 'Alfa' }), aile({ id: 'c', kod: k2, ad_tr: 'İkinci' })],
      new Map([['z', 5], ['a', 5], ['b', 5], ['c', 5]]),
      'tr',
    )
    expect(sira.map((x) => x.ad)).toEqual(['İkinci', 'Üçüncü', 'Alfa', 'Zeta'])
  })
})

describe('turSerileri: kasa serisi kart değildir', () => {
  it('prototip kart:false: kasa serisi kartlarda yoktur, öteki seri kalır', () => {
    const s = turSerileri([aile({ id: 'a1', kod: 'vortice-vort-quadro-evo', ad_tr: 'Quadro Evo' }), aile({ id: 'a2', kod: 'avens-qe-b-kasa', ad_tr: 'QE-B Kasa' })], new Map([['a1', 12], ['a2', 10]]), 'tr')
    expect(s.map((x) => x.ad)).toEqual(['Quadro Evo'])
  })
})

describe('turSerileri: modeli olmayan seri girmez', () => {
  it('sayısı 0 ya da yok olan seri kartı yoktur', () => {
    const s = turSerileri([aile({ id: 'a1', ad_tr: 'Dolu' }), aile({ id: 'a2', ad_tr: 'Boş' }), aile({ id: 'a3', ad_tr: 'Sayımsız' })], new Map([['a1', 3], ['a2', 0]]), 'tr')
    expect(s.map((x) => x.ad)).toEqual(['Dolu'])
  })
})

describe('turOzeti ve turSss', () => {
  it('kapak özeti aralıkları ve motor tiplerini verir; değeri olmayan hücre null', () => {
    const o = turOzeti([satir({ sku: '1', teknik: { max_delivery_m3h: 42, motor_type: 'EC', diameter_mm: 80 } }), satir({ sku: '2', teknik: { max_delivery_m3h: 1750, motor_type: 'AC', diameter_mm: 150 } })], 'tr')
    expect(o).toEqual({ cap: 'Ø80–150', debi: '42–1.750', basinc: null, motor: 'AC · EC' })
  })
  it('SSS: sıraya göre, bu dilde soru ve cevabı dolu olanlar', () => {
    const s = (sira: number, o: Partial<KatalogKategoriSss>): KatalogKategoriSss => ({ id: String(sira), kategori_id: 'k', sira, soru_tr: 'S', soru_en: 'Q', cevap_tr: 'C', cevap_en: 'A', ...o })
    expect(turSss([s(2, { soru_tr: 'İkinci' }), s(1, { soru_tr: 'Birinci' }), s(3, { cevap_tr: ' ' })], 'tr').map((x) => x.soru)).toEqual(['Birinci', 'İkinci'])
    expect(turSss([s(1, { soru_en: '' })], 'en')).toEqual([])
  })
})

describe('tür sayfası kart sırası: model sayısı birincil, tur_sira ikincil (URN-339, KTL-225; prototip UrunTuru.dc.html:139-142)', () => {
  const T = (id: string, slug: string, ad: string, turSira: number, o: Partial<KatalogAile> = {}) => Object.assign(aile({ id, slug_tr: slug, ad_tr: ad, ...o }), { tur_sira: turSira })
  const ust = (ad: string, slug: string): TurUstAilesi => ({ ad, marka: 'Vortice', slug_tr: slug, slug_en: null })

  it('hücreli aspiratörler: model sayısı fazla olan AVenS (50, 40) QBK grubunun (2 + 1 = 3) önündedir, tur_sira küçük olsa da', () => {
    const aileler = [T('a1', 'avens-1', 'AVenS 1', 30), T('a2', 'avens-2', 'AVenS 2', 40), T('q1', 'qbk-1', 'QBK 1', 10, { ust_aile_id: 'u-qbk' }), T('q2', 'qbk-2', 'QBK 2', 20, { ust_aile_id: 'u-qbk' })]
    const sayilar = new Map([['a1', 50], ['a2', 40], ['q1', 2], ['q2', 1]])
    const seriler = turSerileri(aileler, sayilar, 'tr')
    const g = turSeriGruplari(seriler, new Map([['qbk-1', 'u-qbk'], ['qbk-2', 'u-qbk']]), new Map([['u-qbk', ust('QBK', 'qbk-serisi')]]), 'tr')
    expect(g.map((x) => x.kisaAd)).toEqual(['AVenS 1', 'AVenS 2', 'QBK'])
  })

  it('radyal fanlar: üst aile kartının değeri üyelerinin TOPLAMIdır (CMS 9 + 8 = 17 > C-E 1), tek üyesi büyük serinin önüne geçebilir', () => {
    const aileler = [T('c1', 'cms-1', 'CMS 1', 90, { ust_aile_id: 'u-cms' }), T('c2', 'cms-2', 'CMS 2', 95, { ust_aile_id: 'u-cms' }), T('e1', 'c-e', 'C-E', 80), T('d', 'dd', 'DD', 70)]
    const seriler = turSerileri(aileler, new Map([['c1', 9], ['c2', 8], ['e1', 1], ['d', 12]]), 'tr')
    const g = turSeriGruplari(seriler, new Map([['cms-1', 'u-cms'], ['cms-2', 'u-cms']]), new Map([['u-cms', ust('CMS', 'cms-serisi')]]), 'tr')
    // Tek tek bakınca DD (12) CMS 1'in (9) önündedir; toplu kartta CMS 17 ile en başa çıkar: sıra tek serilere değil kartlara göre.
    expect(seriler.map((s) => s.ad)[0]).toBe('DD')
    expect(g.map((x) => [x.kisaAd, x.modelSayisi])).toEqual([['CMS', 17], ['DD', 12], ['C-E', 1]])
  })

  it('model sayısı eşitse tur_sira belirler (küçük önce); üst aile kartı en küçük üyesinin tur_sira değerini taşır', () => {
    const aileler = [T('y', 'y', 'Y', 40), T('t1', 't-1', 'T 1', 10, { ust_aile_id: 'u-t' }), T('x', 'x', 'X', 20), T('t2', 't-2', 'T 2', 30, { ust_aile_id: 'u-t' })]
    const seriler = turSerileri(aileler, new Map([['t1', 1], ['x', 2], ['t2', 1], ['y', 2]]), 'tr')
    const g = turSeriGruplari(seriler, new Map([['t-1', 'u-t'], ['t-2', 'u-t']]), new Map([['u-t', ust('T', 't-serisi')]]), 'tr')
    // T = 1 + 1 = 2 model (tur_sira 10), X = 2 (20), Y = 2 (40): sayı eşit, sıra tur_sira.
    expect(g.map((x) => x.kisaAd)).toEqual(['T', 'X', 'Y'])
  })

  it('eşit sayıda tur_sira 0 (sırasız) olan, sıra verilmişin sonuna gelir; sayı farklıysa tur_sira bakılmaz', () => {
    const esit = turSerileri([T('s0', 's0', 'Sıfır', 0), T('s5', 's5', 'Beş', 5)], new Map([['s0', 3], ['s5', 3]]), 'tr')
    expect(esit.map((s) => s.ad)).toEqual(['Beş', 'Sıfır'])
    const farkli = turSerileri([T('s0', 's0', 'Sıfır', 0), T('s5', 's5', 'Beş', 5)], new Map([['s0', 9], ['s5', 1]]), 'tr')
    expect(farkli.map((s) => s.ad)).toEqual(['Sıfır', 'Beş'])
    const hepsiSifir = turSerileri([T('a', 'a', 'Az', 0), T('b', 'b', 'Çok', 0)], new Map([['a', 1], ['b', 7]]), 'tr')
    expect(hepsiSifir.map((s) => s.ad)).toEqual(['Çok', 'Az'])
  })

  it('girdi sırası sonucu etkilemez (karışık giriş, aynı çıkış)', () => {
    const aileler = [T('a', 'a', 'A', 3), T('b', 'b', 'B', 1), T('c', 'c', 'C', 2), T('d', 'd', 'D', 4)]
    const sayilar = new Map([['a', 5], ['b', 5], ['c', 9], ['d', 1]])
    const ileri = turSerileri(aileler, sayilar, 'tr').map((s) => s.ad)
    const geri = turSerileri([...aileler].reverse(), sayilar, 'tr').map((s) => s.ad)
    expect(ileri).toEqual(['C', 'B', 'A', 'D'])
    expect(geri).toEqual(ileri)
  })

  /**
   * 26 türün prototip kart sıraları (`tur-sayfasi-prototip-kart-sirasi.json`, 23 Aralık 2026 ölçümü; her kart 'ad:model sayısı'). Beklenen sıra
   * prototipin ekranından, girdi karışık sırada verilir; eşit sayılı kartlarda sırayı `tur_sira` (prototipteki sıra) belirler; `tur_sira` sayıyla ters yönde verilir ki eski kural (tur_sira birincil) kırmızı versin. Canlı sayı
   * prototipten farklıysa canlı sayı esastır; bu ölçümde sayılar tutuyordu (sitedeki iki fark veridir: bathroom-toilet-fans'ta AVenS QE-B Kasa
   * 10 model ve spare-parts-sensors'ta SEAT ATEX PTC sensörünün sitede 0 model olması).
   */
  describe('26 tür prototip kart sırasıyla aynıdır', () => {
    const kart = (s: string): { ad: string; n: number } => {
      const i = s.lastIndexOf(':')
      return { ad: s.slice(0, i), n: Number(s.slice(i + 1)) }
    }
    const turlar = Object.entries(prototipKartSirasi.turlar)

    it('26 tür okunur', () => {
      expect(turlar).toHaveLength(26)
    })

    it.each(turlar)('%s', (_kod, kartlar) => {
      const beklenen = kartlar.map(kart)
      const karisik = beklenen.map((k, i) => ({ k, i })).reverse()
      // tur_sira bilerek sayıyla ters yönde (çok modelli kart büyük tur_sira alır): eşit sayıda prototip sırası, farklı sayıda sayı kazanır.
      const aileler = karisik.map(({ k, i }) => T(`id${i}`, `slug-${i}`, k.ad, k.n * 100 + i + 1))
      const sayilar = new Map(karisik.map(({ k, i }) => [`id${i}`, k.n] as const))
      const seriler = turSerileri(aileler, sayilar, 'tr')
      expect(seriler.map((s) => `${s.ad}:${s.modelSayisi}`)).toEqual(kartlar)
      expect(turSeriGruplari(seriler, new Map(), new Map(), 'tr').map((g) => `${g.ad}:${g.modelSayisi}`)).toEqual(kartlar)
    })
  })

  it('aile kartı içindeki üye sırası serinin kendi sira değeridir', () => {
    const aileler = [T('u1', 'u-1', 'U 1', 10, { ust_aile_id: 'u-u', sira: 2 }), T('u2', 'u-2', 'U 2', 20, { ust_aile_id: 'u-u', sira: 1 })]
    const seriler = turSerileri(aileler, new Map([['u1', 1], ['u2', 1]]), 'tr')
    const g = turSeriGruplari(seriler, new Map([['u-1', 'u-u'], ['u-2', 'u-u']]), new Map([['u-u', ust('U', 'u-serisi')]]), 'tr')
    expect(g[0]?.seriSluglari).toEqual(['u-2', 'u-1'])
  })
})

describe('turKartlari: iki genişlik tek işlev (URN-410; prototip UrunTuru.dc.html:125-128 telefon, :138-143 masaüstü)', () => {
  const T = (id: string, slug: string, ad: string, turSira: number, o: Partial<KatalogAile> = {}) => Object.assign(aile({ id, slug_tr: slug, ad_tr: ad, ...o }), { tur_sira: turSira })
  const MARKALAR = [{ id: 'm', ad: 'Vortice' } as KatalogMarka]

  it('telefon: sıra tur_sira (veri sırası), model sayısı değil; masaüstü model sayısı çoktan aza', () => {
    // Banyo türü (Punto Evo / Flexo): 4 model ama tur_sira 160; Punto 111 model tur_sira 90, Ariett 5 model tur_sira 10.
    const aileler = [T('a', 'ariett', 'Ariett', 10), T('p', 'punto', 'Punto', 90), T('f', 'flexo', 'Punto Evo / Flexo', 160)]
    const sayilar = new Map([['a', 5], ['p', 111], ['f', 4]])
    const seriler = turSerileri(aileler, sayilar, 'tr', MARKALAR)
    const veri = { seriler, seriGruplari: turSeriGruplari(seriler, new Map(), new Map(), 'tr') }
    expect(turKartlari(veri, true).map((k) => k.anahtar)).toEqual(['ariett', 'punto', 'flexo'])
    expect(turKartlari(veri, false).map((k) => k.anahtar)).toEqual(['punto', 'ariett', 'flexo'])
  })

  it('telefon: tur_sira 0 (sırasız) sonda, eşitlikte okuma sırası; girdi dizisi değişmez', () => {
    const aileler = [T('s', 'sirasiz', 'Sırasız', 0), T('b', 'bes', 'Beş', 5), T('u', 'uc', 'Üç', 3)]
    const seriler = turSerileri(aileler, new Map([['s', 9], ['b', 9], ['u', 1]]), 'tr', MARKALAR)
    const once = JSON.stringify(seriler)
    expect(turKartlari({ seriler, seriGruplari: [] }, true).map((k) => k.anahtar)).toEqual(['uc', 'bes', 'sirasiz'])
    expect(JSON.stringify(seriler)).toBe(once)
  })

  it('telefon: her seri ayrı kart (üst aile toplulaşmaz), model sayısı ve adres/fotoğraf serinin kendisi', () => {
    const aileler = [T('p1', 'p-1', 'P 1', 1, { ust_aile_id: 'u', kapak_gorsel_yol: 'https://x/p1.webp' }), T('p2', 'p-2', 'P 2', 2, { ust_aile_id: 'u' })]
    const seriler = turSerileri(aileler, new Map([['p1', 3], ['p2', 2]]), 'tr', MARKALAR)
    const grup = turSeriGruplari(seriler, new Map([['p-1', 'u'], ['p-2', 'u']]), new Map([['u', { ad: 'P', marka: 'Vortice', slug_tr: 'p-serisi', slug_en: null }]]), 'tr')
    expect(grup).toHaveLength(1)
    const telefon = turKartlari({ seriler, seriGruplari: grup }, true)
    expect(telefon.map((k) => [k.anahtar, k.modelSayisi, k.seriSayisi, k.seriSluglari])).toEqual([['p-1', 3, 1, ['p-1']], ['p-2', 2, 1, ['p-2']]])
    expect(telefon[0]?.foto).toBe('https://x/p1.webp')
    expect(turKartlari({ seriler, seriGruplari: grup }, false)).toHaveLength(1)
  })

  it('telefon kart adı: marka + KISA ad, sona tür adı eklenmez; ad markayla başlıyorsa marka tekrarlanmaz; kısa ad yoksa tam ad', () => {
    const aileler = [
      T('f', 'flexo', 'Punto Evo / Flexo Banyo Fanları', 160, { kisa_ad_tr: 'Punto Evo / Flexo' }),
      T('q', 'quadro', 'Vortice VORT Quadro Evo', 20, { kisa_ad_tr: 'Vortice VORT Quadro Evo' }),
      T('v', 'vario', 'Vario', 30),
    ]
    const seriler = turSerileri(aileler, new Map([['f', 4], ['q', 23], ['v', 16]]), 'tr', MARKALAR)
    const adlar = new Map(turKartlari({ seriler, seriGruplari: [] }, true).map((k) => [k.anahtar, k.ad] as const))
    expect(adlar.get('flexo')).toBe('Vortice Punto Evo / Flexo')
    expect(adlar.get('quadro')).toBe('Vortice VORT Quadro Evo')
    expect(adlar.get('vario')).toBe('Vortice Vario')
    // Marka okunamadıysa ad aynen kalır (uydurma ön ek yok).
    expect(seriKonumAdi('Punto Evo / Flexo', undefined)).toBe('Punto Evo / Flexo')
    expect(seriKonumAdi('Vorticel EHP', 'Vortice')).toBe('Vortice Vorticel EHP')
    expect(seriKonumAdi('Vortice Punto', 'Vortice')).toBe('Vortice Punto')
  })
})

describe('markaAdi (KTL-391: markasız seri)', () => {
  const MARKALAR = [{ id: 'm1', ad: ' Vortice ' }, { id: 'm2', ad: '  ' }] as KatalogMarka[]

  it('marka kimliği boşsa ad yoktur (uydurma yok); kırpılmış ad, boş ad ve bilinmeyen kimlik yine undefined/ad', () => {
    expect(markaAdi(MARKALAR, null)).toBeUndefined()
    expect(markaAdi(MARKALAR, 'm1')).toBe('Vortice')
    expect(markaAdi(MARKALAR, 'm2')).toBeUndefined()
    expect(markaAdi(MARKALAR, 'yok')).toBeUndefined()
  })
})
