// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { KategoriDugumu } from '@/lib/services/katalog'
import type { KatalogAile, KatalogModelOzet } from '@/lib/services/katalog/tipler'
import { aileKisaAdi, altKategoriler, dilAdi, kategoriKartlari, kokGruplari, modelBaglantilari, modelSayisiHaritasi, seriKartlari, urunlerAdresi, urunlerKokuMu } from './icerik'

/** URN-189 kök + D1 + D2: liste içeriği. Adresler GERÇEK rota tablosundan (tohum) doğrulanır; sahte tablo yok. */

function kategori(o: Partial<KategoriDugumu>): KategoriDugumu {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: null,
    sira: 0, cocuklar: [], ...o,
  } as KategoriDugumu
}

function aile(o: Partial<KatalogAile>): KatalogAile {
  return {
    id: 'a', marka_id: 'm', kategori_id: 'k', ust_aile_id: null, kod: 'kod', seri_kodu: null, ad_tr: 'Seri', ad_en: 'Series',
    kisa_ad_tr: null, kisa_ad_en: null, slug_tr: null, slug_en: null, aciklama_tr: null, aciklama_en: null, kapak_gorsel_yol: null,
    sira: 0, ...o,
  } as KatalogAile
}

function model(o: Partial<KatalogModelOzet>): KatalogModelOzet {
  return {
    id: 'm', aile_id: 'a', sku: 'AVE-01801', model_kodu: null, ad_tr: 'Model', ad_en: 'Model', kisa_aciklama_tr: null,
    kisa_aciklama_en: null, slug_tr: null, slug_en: null, teknik: {}, teklif_modu: false, ...o,
  } as KatalogModelOzet
}

describe('urunlerKokuMu', () => {
  it('yalnız dilin kendi bölüm adı geçer', () => {
    expect(urunlerKokuMu('tr', 'urunler')).toBe(true)
    expect(urunlerKokuMu('en', 'products')).toBe(true)
    expect(urunlerKokuMu('tr', 'products')).toBe(false)
    expect(urunlerKokuMu('en', 'urunler')).toBe(false)
    expect(urunlerKokuMu('tr', 'markalar')).toBe(false)
    expect(urunlerKokuMu('tr', 'Urunler')).toBe(false)
  })
})

describe('dilAdi', () => {
  it('o dilin kolonu kırpılır; boşsa null, ödünç yok', () => {
    expect(dilAdi(' Fan ', 'Fan EN', 'tr')).toBe('Fan')
    expect(dilAdi('Fan', null, 'en')).toBeNull()
    expect(dilAdi('Fan', '   ', 'en')).toBeNull()
  })
})

describe('urunlerAdresi', () => {
  it('tabloda olan kategori, seri ve model adresi verilir', () => {
    expect(urunlerAdresi('tr', 'banyo-fanlari', ['kategori'])).toBe('/tr/urunler/banyo-fanlari')
    expect(urunlerAdresi('en', 'residential-ventilation-products', ['kategori'])).toBe('/en/products/residential-ventilation-products')
    expect(urunlerAdresi('tr', 'avens-5a-hiz-anahtari-p-ave-01801', ['urun'])).toBe('/tr/urunler/avens-5a-hiz-anahtari-p-ave-01801')
  })

  it('tabloda olmayan, yanlış dilde ya da beklenmeyen türde adres verilmez', () => {
    expect(urunlerAdresi('tr', 'olmayan-kategori-xyz', ['kategori'])).toBeUndefined()
    expect(urunlerAdresi('tr', 'residential-ventilation-products', ['kategori'])).toBeUndefined()
    expect(urunlerAdresi('tr', 'banyo-fanlari', ['aile'])).toBeUndefined()
    expect(urunlerAdresi('tr', '', ['kategori'])).toBeUndefined()
    expect(urunlerAdresi('tr', null, ['kategori'])).toBeUndefined()
  })
})

describe('kategoriKartlari', () => {
  const agac = [
    kategori({
      id: 'k-konut', kod: 'konut', ad_tr: 'Konut', ad_en: 'Residential', slug_tr: 'konut-havalandirma-urunleri', slug_en: 'residential-ventilation-products',
      cocuklar: [
        kategori({ id: 'k-banyo', ust_id: 'k-konut', kademe: 2, ad_tr: 'Banyo Fanları', ad_en: 'Bathroom Fans', slug_tr: 'banyo-fanlari', slug_en: 'yok-en-xyz' }),
        kategori({ id: 'k-bos', ust_id: 'k-konut', kademe: 2, ad_tr: '  ', ad_en: '', slug_tr: 'bos' }),
      ],
    }),
    kategori({ id: 'k-adsiz', ad_tr: '', ad_en: 'Only EN', slug_tr: 'x' }),
    kategori({ id: 'k-tablosuz', kod: 'tablosuz', ad_tr: 'Tablosuz', slug_tr: 'olmayan-kategori-xyz' }),
  ]

  it('adı olan kökler sırasıyla gelir; bağlantı yalnız tabloda çözülen adrese', () => {
    const kartlar = kategoriKartlari(agac, 'tr')
    expect(kartlar.map((k) => k.ad)).toEqual(['Konut', 'Tablosuz'])
    expect(kartlar[0]).toMatchObject({ href: '/tr/urunler/konut-havalandirma-urunleri' })
    expect(kartlar[1]?.href).toBeUndefined()
  })

  it('alt kategoriler: adı boş olan girmez, bağlantı tabloya göre', () => {
    const [konut] = kategoriKartlari(agac, 'tr')
    expect(konut?.altlar).toEqual([{ ad: 'Banyo Fanları', href: '/tr/urunler/banyo-fanlari' }])
    const [konutEn] = kategoriKartlari(agac, 'en')
    expect(konutEn?.altlar).toEqual([{ ad: 'Bathroom Fans' }])
  })

  it('model sayısı: kendi + adı dolu altların toplamı; adı boş alt toplama girmez; sayım yoksa 0; harita verilmezse alan yok', () => {
    // URN-189 canlı hata (16 Ara): kartlar "0 model" yazıyordu, menü 204 gösteriyordu. Tanım menüyle aynı.
    const sayilar = modelSayisiHaritasi([
      { kategori_id: 'k-konut', model_sayisi: 3, kapak_gorsel_yol: null },
      { kategori_id: 'k-banyo', model_sayisi: 40, kapak_gorsel_yol: null },
      { kategori_id: 'k-bos', model_sayisi: 500, kapak_gorsel_yol: null },
      // Menüyle aynı kural: aynı kimliğin ikinci satırı yok sayılır (toplanmaz), negatif 0'dır.
      { kategori_id: 'k-banyo', model_sayisi: 2, kapak_gorsel_yol: null },
      { kategori_id: 'k-tablosuz', model_sayisi: -7, kapak_gorsel_yol: null },
    ])
    const [konut, tablosuz] = kategoriKartlari(agac, 'tr', sayilar)
    expect(konut?.modelSayisi).toBe(43)
    expect(tablosuz?.modelSayisi).toBe(0)
    expect(kategoriKartlari(agac, 'tr')[0]).not.toHaveProperty('modelSayisi')
  })

  it('model sayısı üç kademede de toplanır (torun dahil); adı boş ara dalın torunu da düşer', () => {
    const uc = [
      kategori({
        id: 'a', kod: 'a', ad_tr: 'A', slug_tr: 'konut-havalandirma-urunleri',
        cocuklar: [
          kategori({ id: 'b', ust_id: 'a', kademe: 2, ad_tr: 'B', slug_tr: 'b', cocuklar: [kategori({ id: 'c', ust_id: 'b', kademe: 3, ad_tr: 'C', slug_tr: 'c' })] }),
          kategori({ id: 'd', ust_id: 'a', kademe: 2, ad_tr: '', slug_tr: 'd', cocuklar: [kategori({ id: 'e', ust_id: 'd', kademe: 3, ad_tr: 'E', slug_tr: 'e' })] }),
        ],
      }),
    ]
    const sayilar = modelSayisiHaritasi(
      [['a', 1], ['b', 10], ['c', 100], ['d', 1000], ['e', 10000]].map(([kategori_id, model_sayisi]) => ({
        kategori_id: String(kategori_id),
        model_sayisi: Number(model_sayisi),
        kapak_gorsel_yol: null,
      })),
    )
    expect(kategoriKartlari(uc, 'tr', sayilar)[0]?.modelSayisi).toBe(111)
  })
})

describe('altKategoriler', () => {
  it('kökte ve derinde bulur; yoksa boş', () => {
    const cocuk = kategori({ id: 'k-2' })
    const agac = [kategori({ id: 'k-1', cocuklar: [cocuk] })]
    expect(altKategoriler(agac, 'k-1')).toEqual([cocuk])
    expect(altKategoriler(agac, 'k-2')).toEqual([])
    expect(altKategoriler(agac, 'yok')).toEqual([])
  })
})

describe('seriKartlari', () => {
  it('seri bağlantısı yalnız seri türüne çözülürse; kısa ad addan farklıysa taşınır; adsız seri girmez', () => {
    const kartlar = seriKartlari(
      [
        aile({ id: 'a-1', ad_tr: 'Lineo Quiet', kisa_ad_tr: 'LQ', slug_tr: 'vortice-lineo-quiet-sessiz-kanal-fanlari' }),
        aile({ id: 'a-2', ad_tr: 'Kategori Adı', kisa_ad_tr: 'Kategori Adı', slug_tr: 'banyo-fanlari' }),
        aile({ id: 'a-3', ad_tr: ' ' }),
      ],
      'tr',
    )
    expect(kartlar).toEqual([
      { slug: 'vortice-lineo-quiet-sessiz-kanal-fanlari', ad: 'Lineo Quiet', kisaAd: 'LQ', href: '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari' },
      { slug: 'banyo-fanlari', ad: 'Kategori Adı' },
    ])
  })
})

describe('kart görseli (foto)', () => {
  const URL = 'https://medya.venthub.com.tr/urun/14e6b9ad349e0ba3.webp'

  it('kategori kartı gorsel_yol taşır; boş ya da yalnız boşluksa foto alanı hiç yazılmaz', () => {
    const [dolu, bos, bosluk] = kategoriKartlari(
      [
        kategori({ id: '1', kod: 'a', ad_tr: 'A', gorsel_yol: URL }),
        kategori({ id: '2', kod: 'b', ad_tr: 'B', gorsel_yol: null }),
        kategori({ id: '3', kod: 'c', ad_tr: 'C', gorsel_yol: '   ' }),
      ],
      'tr',
    )
    expect(dolu?.foto).toBe(URL)
    expect(bos).not.toHaveProperty('foto')
    expect(bosluk).not.toHaveProperty('foto')
  })

  it('seri kartı kapak_gorsel_yol taşır; boşsa foto alanı yazılmaz; görsel dilden bağımsız', () => {
    const [dolu, bos] = seriKartlari(
      [aile({ id: '1', kod: 'a', kapak_gorsel_yol: ` ${URL} ` }), aile({ id: '2', kod: 'b', kapak_gorsel_yol: '' })],
      'en',
    )
    expect(dolu?.foto).toBe(URL)
    expect(bos).not.toHaveProperty('foto')
  })

  it('Ürünler kökü grup kartı: kendi fotoğrafı yoksa ilk türün, o da yoksa ilk serinin kapağı gelir; kendisi varsa o kalır', () => {
    const ILK = 'https://medya.venthub.com.tr/urun/aaaaaaaaaaaaaaaa.webp'
    const SERI = 'https://medya.venthub.com.tr/urun/bbbbbbbbbbbbbbbb.webp'
    const agac = [
      kategori({ id: 'g1', kod: 'g1', ad_tr: 'Grup 1', cocuklar: [kategori({ id: 't1', kod: 't1', ad_tr: 'Tür 1', gorsel_yol: ILK })] }),
      kategori({ id: 'g2', kod: 'g2', ad_tr: 'Grup 2', cocuklar: [kategori({ id: 't2', kod: 't2', ad_tr: 'Tür 2' })] }),
      kategori({ id: 'g3', kod: 'g3', ad_tr: 'Grup 3', gorsel_yol: URL, cocuklar: [kategori({ id: 't3', kod: 't3', ad_tr: 'Tür 3', gorsel_yol: ILK })] }),
      kategori({ id: 'g4', kod: 'g4', ad_tr: 'Grup 4', cocuklar: [kategori({ id: 't4', kod: 't4', ad_tr: 'Tür 4' })] }),
    ]
    const seriler = [aile({ id: 'a2', kod: 'a2', kategori_id: 't2', kapak_gorsel_yol: SERI, model_sayisi: 2 } as Partial<KatalogAile>)] as never
    const [g1, g2, g3, g4] = kokGruplari(agac, 'tr', new Map(), seriler, [])
    expect(g1?.foto).toBe(ILK)
    expect(g1?.kod).toBe('g1') // URN-410: marka kartı çip simgesi kök kategori kodundan seçilir
    expect(g2?.foto).toBe(SERI)
    expect(g3?.foto).toBe(URL)
    expect(g4).not.toHaveProperty('foto')
  })

  it('URN-406 yan ağaç: seriler tur_sira sırasında (0 sonda), kasa serisi (QE-B Kasa) yok, görünen ad kısa ad; girdi değişmez', () => {
    const agac = [kategori({ id: 'g', kod: 'g', ad_tr: 'Grup', cocuklar: [kategori({ id: 't', kod: 't', ad_tr: 'Banyo Fanları' })] })]
    const s = (kod: string, ek: Record<string, unknown>) => aile({ id: kod, kod, kategori_id: 't', model_sayisi: 2, ...ek } as Partial<KatalogAile>)
    const seriler = [
      s('vortice-notus', { ad_tr: 'Notus Serisi', tur_sira: 190 }),
      s('avens-qe-b-kasa', { ad_tr: 'AVenS QE-B Kasa Serisi', kisa_ad_tr: 'QE-B Kasa', tur_sira: 180, marka_id: 'avens' }),
      s('vortice-punto', { ad_tr: 'Punto Serisi', tur_sira: 90 }),
      s('vortice-sirasiz', { ad_tr: 'Sırasız', tur_sira: 0 }),
      s('vortice-ariett', { ad_tr: 'Ariett Banyo Fanları', kisa_ad_tr: 'Ariett', tur_sira: 10 }),
      s('vortice-flexo', { ad_tr: 'Punto Evo / Flexo Banyo Fanları', kisa_ad_tr: 'Punto Evo / Flexo', tur_sira: 160 }),
    ] as never
    const once = JSON.stringify(seriler)
    const [g] = kokGruplari(agac, 'tr', new Map(), seriler, [])
    const adlar = g?.turler[0]?.seriler.map((x) => x.ad)
    // Seri adı eşlemesi (URN-363 ayrımı): `vortice-punto` ve `vortice-notus` eşlemede olduğundan prototip yazımıyla ("Punto", "Notus"); eşlemede olmayanlar veri adıyla kalır.
    expect(adlar).toEqual(['Ariett', 'Punto', 'Punto Evo / Flexo', 'Notus', 'Sırasız'])
    expect(JSON.stringify(seriler)).toBe(once)
  })

  it('KTL-391: markasız seri (marka_id boş) ağaçta düşmez, marka başlığı almaz; markalı kardeşi markasını korur', () => {
    const agac = [kategori({ id: 'g', kod: 'g', ad_tr: 'Grup', cocuklar: [kategori({ id: 't', kod: 't', ad_tr: 'Banyo Fanları' })] })]
    const s = (kod: string, ek: Record<string, unknown>) => aile({ id: kod, kod, kategori_id: 't', model_sayisi: 2, ad_tr: kod, ...ek } as Partial<KatalogAile>)
    const girdi = [s('markali-seri', { marka_id: 'm1' }), s('markasiz-seri', { marka_id: null })] as never
    const markalar = [{ id: 'm1', ad: ' Vortice ' }] as never
    const [g] = kokGruplari(agac, 'tr', new Map(), girdi, markalar)
    const seriler = g?.turler[0]?.seriler ?? []
    expect(seriler.map((x) => [x.ad, x.marka])).toEqual([['markali-seri', 'Vortice'], ['markasiz-seri', undefined]])
    expect(seriler[1]).not.toHaveProperty('marka')
  })

  it('türsüz grup (Jet Fanlar): serileri doğrudan köke bağlıysa tek tür satırı kökün kendisidir, kapak ilk serinin kapağıdır', () => {
    const SERI = 'https://medya.venthub.com.tr/urun/cccccccccccccccc.webp'
    const agac = [kategori({ id: 'jet', kod: 'jet', ad_tr: 'Jet Fanlar' }), kategori({ id: 'bos', kod: 'bos', ad_tr: 'Boş Grup' })]
    const seriler = [
      aile({ id: 'j1', kod: 'j1', kategori_id: 'jet', kapak_gorsel_yol: SERI, model_sayisi: 3 } as Partial<KatalogAile>),
      aile({ id: 'j2', kod: 'j2', kategori_id: 'jet', model_sayisi: 0 } as Partial<KatalogAile>),
    ] as never
    const [jet, bos] = kokGruplari(agac, 'tr', new Map(), seriler, [])
    expect(jet?.foto).toBe(SERI)
    expect(jet?.turler).toHaveLength(1)
    expect(jet?.turler[0]?.ad).toBe('Jet Fanlar')
    expect(jet?.turler[0]?.seriler).toHaveLength(1)
    expect(jet?.turler[0]?.foto).toBe(SERI)
    expect(bos?.turler).toEqual([])
    expect(bos).not.toHaveProperty('foto')
  })
})

describe('modelBaglantilari', () => {
  it('model adresi <slug>-p-<sku küçük>; tabloda yoksa bağlantısız; adsız model girmez', () => {
    const liste = modelBaglantilari(
      [
        model({ sku: 'AVE-01801', ad_tr: '5 A Hız Anahtarı', slug_tr: 'avens-5a-hiz-anahtari', ad_en: 'Speed', slug_en: 'avens-5a-speed-controller' }),
        model({ sku: 'XXX-1', ad_tr: 'Tablosuz', slug_tr: 'olmayan' }),
        model({ sku: 'XXX-2', ad_tr: '', slug_tr: 'a' }),
        model({ sku: 'XXX-3', ad_tr: 'Slugsuz', slug_tr: '  ' }),
      ],
      'tr',
    )
    expect(liste).toEqual([
      { sku: 'AVE-01801', ad: '5 A Hız Anahtarı', href: '/tr/urunler/avens-5a-hiz-anahtari-p-ave-01801' },
      { sku: 'XXX-1', ad: 'Tablosuz' },
      { sku: 'XXX-3', ad: 'Slugsuz' },
    ])
    expect(modelBaglantilari([model({ ad_en: 'Speed', slug_en: 'avens-5a-speed-controller' })], 'en')[0]?.href).toBe(
      '/en/products/avens-5a-speed-controller-p-ave-01801',
    )
  })
})

describe('aileKisaAdi (ALT-460: liste satırı ham seri_kaydi taşımaz, yedek kisa_ad_kayit)', () => {
  const ad = (o: Partial<Pick<KatalogAile, 'kisa_ad_tr' | 'kisa_ad_en' | 'kisa_ad_kayit'>>) => ({ kisa_ad_tr: null, kisa_ad_en: null, kisa_ad_kayit: null, ...o })

  it('kolon kısa adı önce gelir (kırpılır); boşsa kisa_ad_kayit ({ tr, en }, kırpılır); hiçbiri yoksa null', () => {
    expect(aileKisaAdi(ad({ kisa_ad_tr: ' Lineo ', kisa_ad_kayit: { tr: 'Yedek', en: 'Backup' } }), 'tr')).toBe('Lineo')
    expect(aileKisaAdi(ad({ kisa_ad_kayit: { tr: ' Lineo Quiet ', en: 'Lineo Quiet EN' } }), 'tr')).toBe('Lineo Quiet')
    expect(aileKisaAdi(ad({ kisa_ad_kayit: { tr: 'Lineo Quiet', en: 'Lineo Quiet EN' } }), 'en')).toBe('Lineo Quiet EN')
    expect(aileKisaAdi(ad({ kisa_ad_tr: '  ', kisa_ad_kayit: { tr: 'Yedek', en: '' } }), 'tr')).toBe('Yedek')
    expect(aileKisaAdi(ad({ kisa_ad_kayit: { tr: 'Yedek', en: '' } }), 'en')).toBeNull()
    expect(aileKisaAdi(ad({}), 'tr')).toBeNull()
  })

  it('bozuk yedek (nesne olmayan, dil alanı metin olmayan) çökmez, null verir', () => {
    for (const bozuk of ['x', 7, [], { tr: 5 }, true]) expect(aileKisaAdi(ad({ kisa_ad_kayit: bozuk }), 'tr')).toBeNull()
  })
})
