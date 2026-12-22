import { describe, expect, it, vi } from 'vitest'
import { hamTohum } from '@/lib/rota/ham-tohum'
import type { KategoriDugumu, KatalogMarka, KatalogMarkaSerisi } from '@/lib/services/katalog'
import {
  KAPAK_DAL_SAYISI,
  grupMarkalari,
  KUNYE_ACIK,
  kunyeSatirlari,
  markaKartlari,
  markaListesiIcerigi,
  markaRobots,
  markaSayfasi,
  markaSayfasiIcerigi,
  markaTuruMu,
  markalarKokuMu,
  type MarkaYukleyicileri,
} from './marka'

/**
 * URN-202: marka listesi ve marka sayfasının saf içerik kuralları. Marka slug'ları ve bölüm adları GERÇEK rota tablosundandır
 * (`rotaAdresi`); sahte olan yalnız DB satırlarıdır. Beklenen adresler bilerek düz yazıdır (bağımsız kaynak).
 */

function marka(ozellik: Partial<KatalogMarka>): KatalogMarka {
  return {
    id: 'm-vortice',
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
    logo_yol: null,
    foto_yollari: [],
    sira: 1,
    ...ozellik,
  }
}

function seri(ozellik: Partial<KatalogMarkaSerisi>): KatalogMarkaSerisi {
  return {
    id: 'a-1',
    marka_id: 'm-vortice',
    kategori_id: 'k-1',
    ust_aile_id: null, olcu_cizimi: null, seri_kaydi: null,
    kod: 'kod',
    seri_kodu: null,
    ad_tr: 'Seri',
    ad_en: 'Series',
    kisa_ad_tr: null,
    kisa_ad_en: null,
    slug_tr: 'tabloda-olmayan-seri',
    slug_en: 'not-in-table-series',
    aciklama_tr: null,
    aciklama_en: null,
    kapak_gorsel_yol: null,
    sira: 1,
    model_sayisi: 3,
    ...ozellik,
  }
}

/** Tohumdaki ilk seri adresinin son parçası (rota tablosunda VAR olan slug; bağlantı kuralı gerçek tabloyla ölçülür). */
function tohumSerisi(dil: 'tr' | 'en'): { slug: string; adres: string } {
  const uc = Object.values(hamTohum().aile)[0]
  const adres = uc?.[dil]
  if (adres === null || adres === undefined) throw new Error('tohumda seri adresi yok')
  return { slug: adres.split('/').at(-1) ?? '', adres }
}

describe('markalarKokuMu', () => {
  it.each([
    ['tr', 'markalar', true],
    ['en', 'brands', true],
    ['tr', 'brands', false],
    ['en', 'markalar', false],
    ['tr', 'urunler', false],
    ['tr', 'Markalar', false],
    ['tr', 'markalar/', false],
    ['tr', '__proto__', false],
  ] as const)('%s + %s -> %s', (dil, bolum, beklenen) => {
    expect(markalarKokuMu(dil, bolum)).toBe(beklenen)
  })
})

describe('markaTuruMu', () => {
  it('yalnız marka türü', () => {
    expect(markaTuruMu('marka')).toBe(true)
    expect(markaTuruMu('aile')).toBe(false)
    expect(markaTuruMu('kategori')).toBe(false)
  })
})

describe('markaKartlari: yayındaki tüm markalar (ürünsüz marka görselsiz ve çipsiz)', () => {
  const VORTICE = marka({})
  const SEAT = marka({ id: 'm-seat', kod: 'seat', slug: 'seat', ad: 'SEAT', sira: 2, logo_yol: 'https://medya.venthub.com.tr/seat.png' })
  const FLEXIVA = marka({ id: 'm-flexiva', kod: 'flexiva', slug: 'flexiva', ad: 'Flexiva', sira: 7 })

  it('markalar okuma sırasıyla; ürünsüz marka (Flexiva) görselsiz ve çipsiz kartla listelenir (prototip)', () => {
    const gorselli = (id: string, markaId: string, yol: string) => seri({ id, marka_id: markaId, kapak_gorsel_yol: yol })
    const seriler = [
      gorselli('a-1', 'm-vortice', 'https://medya.venthub.com.tr/a.webp'),
      gorselli('a-2', 'm-seat', 'https://medya.venthub.com.tr/b.webp'),
      gorselli('a-3', 'm-vortice', 'https://medya.venthub.com.tr/c.webp'),
    ]
    const kartlar = markaKartlari([VORTICE, SEAT, FLEXIVA], seriler, 'tr')
    expect(kartlar.map((k) => [k.slug, k.ad, k.gorseller.length, k.kategoriler.length])).toEqual([
      ['vortice', 'Vortice', 2, 0],
      ['seat', 'SEAT', 1, 0],
      ['flexiva', 'Flexiva', 0, 0],
    ])
    expect(kartlar[0]?.gorseller.map((g) => g.src)).toEqual(['https://medya.venthub.com.tr/a.webp', 'https://medya.venthub.com.tr/c.webp'])
  })

  it('kartta en çok modeli olan üç seri: model sayısı azalan, eşitte okuma sırası; kapağı olmayan seri atlanır (MK-9)', () => {
    const yol = (ad: string) => 'https://medya.venthub.com.tr/' + ad + '.webp'
    const seriler = [
      seri({ id: 'a-1', kapak_gorsel_yol: yol('1'), model_sayisi: 9 }),
      seri({ id: 'a-2', kapak_gorsel_yol: null, model_sayisi: 50 }),
      seri({ id: 'a-3', kapak_gorsel_yol: yol('3'), model_sayisi: 3 }),
      seri({ id: 'a-4', kapak_gorsel_yol: yol('4'), model_sayisi: 12 }),
      seri({ id: 'a-5', kapak_gorsel_yol: yol('5'), model_sayisi: 3 }),
    ]
    const [kart] = markaKartlari([VORTICE], seriler, 'tr')
    expect(kart?.gorseller.map((g) => g.src)).toEqual([yol('4'), yol('1'), yol('3')])
    expect(kart?.gorseller.every((g) => g.ad === 'Seri')).toBe(true)
  })

  it('kategori çipleri: markanın serisi olan ürün grupları, ağaç sırasıyla; başka markanın grubu girmez; ürünsüz markada yok', () => {
    const tur = (seriler: { marka: string }[]) => ({ slug: 't', ad: 'Tür', modelSayisi: 1, seriler: seriler.map((s) => ({ slug: 's', ad: 'S', modelSayisi: 1, marka: s.marka })) })
    const gruplar = [
      { slug: 'konut', ad: 'Konut Havalandırma Ürünleri', href: '/tr/urunler/konut', modelSayisi: 2, turler: [tur([{ marka: 'Vortice' }])] },
      { slug: 'ticari', ad: 'Ticari ve Endüstriyel Fanlar', modelSayisi: 2, turler: [tur([{ marka: 'SEAT' }]), tur([{ marka: 'Vortice' }])] },
      { slug: 'nem', ad: 'Nem Alma Cihazları', modelSayisi: 1, turler: [tur([{ marka: 'Danfoss' }])] },
    ]
    const kartlar = markaKartlari([VORTICE, FLEXIVA], [seri({ marka_id: 'm-vortice' })], 'tr', gruplar)
    expect(kartlar[0]?.kategoriler).toEqual([{ ad: 'Konut Havalandırma Ürünleri', href: '/tr/urunler/konut?marka=Vortice#k-modeller' }, { ad: 'Ticari ve Endüstriyel Fanlar' }])
    expect(kartlar[1]?.kategoriler).toEqual([])
  })

  it('bağlantı rota tablosundan, iki dilde; logo yalnız https', () => {
    const seriler = [seri({ marka_id: 'm-vortice' }), seri({ id: 'a-2', marka_id: 'm-seat' })]
    const tr = markaKartlari([VORTICE, SEAT], seriler, 'tr')
    expect(tr.map((k) => k.href)).toEqual(['/tr/markalar/vortice', '/tr/markalar/seat'])
    expect(markaKartlari([VORTICE, SEAT], seriler, 'en').map((k) => k.href)).toEqual(['/en/brands/vortice', '/en/brands/seat'])
    expect(tr[0]).not.toHaveProperty('logo')
    expect(tr[1]?.logo).toBe('https://medya.venthub.com.tr/seat.png')
    const http = marka({ logo_yol: 'http://medya.venthub.com.tr/a.png' })
    expect(markaKartlari([http], [seri({})], 'tr')[0]).not.toHaveProperty('logo')
  })

  it('rota tablosunda olmayan marka listelenir ama bağlantısızdır (olmayan sayfaya bağlantı verilmez)', () => {
    const bilinmeyen = marka({ id: 'm-x', slug: 'tabloda-olmayan-marka', ad: 'X' })
    const [kart] = markaKartlari([bilinmeyen], [seri({ marka_id: 'm-x' })], 'tr')
    expect(kart).toBeDefined()
    expect(kart).not.toHaveProperty('href')
  })

  it('adı boş marka girmez; başka markanın serisi sayılmaz; bu dilde adı boş seri serisi sayılmaz', () => {
    const adsiz = marka({ id: 'm-adsiz', ad: '   ' })
    const seriler = [
      seri({ marka_id: 'm-adsiz' }),
      seri({ id: 'a-en-yok', marka_id: 'm-vortice', ad_en: null }),
      seri({ id: 'a-bos', marka_id: 'm-vortice', ad_en: '  ' }),
    ]
    expect(markaKartlari([adsiz], seriler, 'tr')).toEqual([])
    // Vortice'nin iki serisinin İngilizce adı yok: EN'de ürünsüz sayılır (ödünç ad yok; kart listelenir ama görselsiz), TR'de iki seri okunur.
    expect(markaKartlari([VORTICE], seriler, 'en').map((k) => [k.slug, k.gorseller.length, k.kategoriler.length])).toEqual([['vortice', 0, 0]])
  })

  it('veri boşken boş liste (hata değil); girdi değişmez', () => {
    expect(markaKartlari([], [], 'tr')).toEqual([])
    expect(markaKartlari([VORTICE], [], 'tr').map((k) => [k.slug, k.gorseller.length])).toEqual([['vortice', 0]])
    const markalar = [VORTICE]
    const seriler = [seri({})]
    const once = JSON.stringify([markalar, seriler])
    markaKartlari(markalar, seriler, 'en')
    expect(JSON.stringify([markalar, seriler])).toBe(once)
  })
})

describe('markaSayfasi: kapak ve seriler', () => {
  const TAM = marka({
    mensei_tr: 'İtalya',
    mensei_en: 'Italy',
    kurulus_yili: 1954,
    merkez: 'Milano',
    grup: 'Vortice Grup',
    web_url: 'https://www.vortice.example/',
    logo_yol: 'https://medya.venthub.com.tr/vortice.png',
  })

  it('künye KAPALI: doğrulanmamış beyan sayfaya yazılmaz (KUNYE_ACIK=false)', () => {
    expect(KUNYE_ACIK).toBe(false)
    expect(markaSayfasi(TAM, [seri({})], 'tr').kunye).toEqual([])
    expect(markaSayfasi(TAM, [seri({})], 'en').kunye).toEqual([])
  })

  it('künye mantığı (açıkken): dolu alanlar sırasıyla (menşei, kuruluş, merkez, grup); menşei dile göre', () => {
    const tr = kunyeSatirlari(TAM, 'tr', true)
    expect(tr).toEqual([
      { alan: 'mensei', deger: 'İtalya' },
      { alan: 'kurulus', deger: '1954' },
      { alan: 'merkez', deger: 'Milano' },
      { alan: 'grup', deger: 'Vortice Grup' },
    ])
    expect(kunyeSatirlari(TAM, 'en', true)[0]).toEqual({ alan: 'mensei', deger: 'Italy' })
  })

  it('boş değer satır üretmez: İngilizce menşei yoksa EN künyesinde menşei yok (TR değeri ödünç alınmaz); boş marka künyesiz', () => {
    const enYok = marka({ mensei_tr: 'İtalya', mensei_en: null })
    expect(kunyeSatirlari(enYok, 'en', true)).toEqual([])
    expect(kunyeSatirlari(enYok, 'tr', true)).toEqual([{ alan: 'mensei', deger: 'İtalya' }])
    expect(kunyeSatirlari(marka({ merkez: '  ', grup: '', kurulus_yili: 0 }), 'tr', true)).toEqual([])
  })

  it('resmî site yalnız http ve https; logo yalnız https', () => {
    expect(markaSayfasi(TAM, [], 'tr').web).toBe('https://www.vortice.example/')
    expect(markaSayfasi(marka({ web_url: 'javascript:alert(1)' }), [], 'tr')).not.toHaveProperty('web')
    expect(markaSayfasi(marka({ web_url: '//baska.example' }), [], 'tr')).not.toHaveProperty('web')
    expect(markaSayfasi(marka({ web_url: '  ' }), [], 'tr')).not.toHaveProperty('web')
    expect(markaSayfasi(TAM, [], 'tr').logo).toBe('https://medya.venthub.com.tr/vortice.png')
    expect(markaSayfasi(marka({ logo_yol: 'data:image/png;base64,AA' }), [], 'tr')).not.toHaveProperty('logo')
  })

  it('seriler yalnız bu markanındır, okuma sırasıyla; urunVar seri varlığına bağlıdır', () => {
    const seriler = [seri({ id: 'a-1', ad_tr: 'Bir' }), seri({ id: 'a-2', marka_id: 'm-seat', ad_tr: 'Başka' }), seri({ id: 'a-3', ad_tr: 'İki' })]
    const sayfa = markaSayfasi(TAM, seriler, 'tr')
    expect(sayfa.seriler.map((s) => s.ad)).toEqual(['Bir', 'İki'])
    expect(sayfa.urunVar).toBe(true)
    const urunsuz = markaSayfasi(TAM, [seri({ marka_id: 'm-seat' })], 'tr')
    expect(urunsuz).toMatchObject({ seriler: [], dallar: [], urunVar: false })
  })

  it('seri bağlantısı rota tablosundan: tohumdaki seri bağlantılı, olmayan bağlantısız (elle adres yok)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const bilinen = tohumSerisi(dil)
      const sayfa = markaSayfasi(
        TAM,
        [seri({ id: 'a-1', slug_tr: tohumSerisi('tr').slug, slug_en: tohumSerisi('en').slug }), seri({ id: 'a-2' })],
        dil,
      )
      expect(sayfa.seriler[0]?.href).toBe(bilinen.adres)
      expect(sayfa.seriler[1]).not.toHaveProperty('href')
    }
  })

  it('kapak dalları: en çok 8 seri, kısa ad varsa o; kapak fotoğrafı ve bağlantı yalnız varsa', () => {
    const kapak = 'https://medya.venthub.com.tr/seri.webp'
    const cok = Array.from({ length: 12 }, (_, i) => seri({ id: `a-${i}`, ad_tr: `Seri ${i}`, slug_tr: `seri-${i}` }))
    const dallar = markaSayfasi(TAM, cok, 'tr').dallar
    expect(dallar).toHaveLength(KAPAK_DAL_SAYISI)
    expect(KAPAK_DAL_SAYISI).toBe(8)
    const [dal] = markaSayfasi(TAM, [seri({ ad_tr: 'Uzun ad', kisa_ad_tr: 'Kısa', kapak_gorsel_yol: kapak })], 'tr').dallar
    expect(dal).toMatchObject({ ad: 'Kısa', foto: kapak })
    expect(dal).not.toHaveProperty('href')
    const bilinen = markaSayfasi(TAM, [seri({ slug_tr: tohumSerisi('tr').slug })], 'tr').dallar[0]
    expect(bilinen?.href).toBe(tohumSerisi('tr').adres)
  })

  it('ad kırpılır; girdi değişmez', () => {
    const seriler = [seri({})]
    const once = JSON.stringify(seriler)
    expect(markaSayfasi(marka({ ad: '  Vortice  ' }), seriler, 'tr').ad).toBe('Vortice')
    expect(JSON.stringify(seriler)).toBe(once)
  })
})

describe('markaRobots: ürünsüz marka noindex', () => {
  it('ürünü olan markada robots yazılmaz (varsayılan: dizinlenir)', () => {
    expect(markaRobots(true)).toBeUndefined()
  })

  it('ürünsüz markada index:false ve follow:true', () => {
    expect(markaRobots(false)).toEqual({ index: false, follow: true })
  })
})

describe('yükleyiciye bağlı içerik: sonuç, boş, olmayan marka, hata', () => {
  const VORTICE = marka({})
  function yukleyiciler(ozel: Partial<MarkaYukleyicileri> = {}): MarkaYukleyicileri {
    return {
      markalar: vi.fn(async () => [VORTICE]),
      marka: vi.fn(async (slug: string) => (slug === 'vortice' ? VORTICE : null)),
      seriler: vi.fn(async () => [seri({})]),
      ...ozel,
    }
  }

  it('liste: marka ve seri okumaları birlikte, kartlar kurulur', async () => {
    const y = yukleyiciler()
    expect((await markaListesiIcerigi('tr', y)).map((k) => k.slug)).toEqual(['vortice'])
    expect(y.markalar).toHaveBeenCalledTimes(1)
    expect(y.seriler).toHaveBeenCalledTimes(1)
  })

  it('liste: katalog boşsa boş liste (hata değil)', async () => {
    expect(await markaListesiIcerigi('tr', yukleyiciler({ markalar: async () => [], seriler: async () => [] }))).toEqual([])
  })

  it('sayfa: marka bulunursa içerik; bulunamazsa null (404 kararı çağıranda)', async () => {
    const y = yukleyiciler()
    expect((await markaSayfasiIcerigi('vortice', 'tr', y))?.urunVar).toBe(true)
    expect(await markaSayfasiIcerigi('yok', 'tr', y)).toBeNull()
    expect(y.marka).toHaveBeenLastCalledWith('yok')
  })

  it('sayfa: markası var, serisi yok -> urunVar false', async () => {
    expect((await markaSayfasiIcerigi('vortice', 'tr', yukleyiciler({ seriler: async () => [] })))?.urunVar).toBe(false)
  })

  it('okuma hataları yutulmaz: boş listeye ya da 404\'e çevrilmez', async () => {
    await expect(markaListesiIcerigi('tr', yukleyiciler({ markalar: async () => Promise.reject(new Error('marka koptu')) }))).rejects.toThrow('marka koptu')
    await expect(markaListesiIcerigi('tr', yukleyiciler({ seriler: async () => Promise.reject(new Error('seri koptu')) }))).rejects.toThrow('seri koptu')
    await expect(markaSayfasiIcerigi('vortice', 'tr', yukleyiciler({ seriler: async () => Promise.reject(new Error('seri koptu')) }))).rejects.toThrow('seri koptu')
    await expect(markaSayfasiIcerigi('vortice', 'tr', yukleyiciler({ marka: async () => Promise.reject(new Error('marka koptu')) }))).rejects.toThrow('marka koptu')
  })
})

function dugum(o: Partial<KategoriDugumu>): KategoriDugumu {
  return {
    id: 'k', ust_id: null, kademe: 1, kod: 'kod', baslik: false, slug_tr: null, slug_en: null, ad_tr: 'Ad', ad_en: 'Name',
    kisa_ad_tr: null, kisa_ad_en: null, ikon: null, gorsel_yol: null, aciklama_tr: null, aciklama_en: null, kart_kolonlari: null,
    sira: 0, cocuklar: [], ...o,
  } as KategoriDugumu
}

/**
 * MK-10 kök nedeni: "grup-tur" kökleri (Duman Egzoz, Nem Alma, Korozyona Dayanıklı Fanlar) çocuksuzdur; seri doğrudan kök düğüme bağlıdır.
 * Çip eşlemesi yalnız çocuk düğüme bakıyordu, bu yüzden bu gruplar çipsiz kaldı (Vortice 4/6, SEAT 0/2). Eşleme kökün kendisine ve altındaki her düğüme bakar.
 */
describe('grupMarkalari: grup-tur kökü ve derin düğüm (MK-10)', () => {
  const VORTICE = marka({})
  const SEAT = marka({ id: 'm-seat', kod: 'seat', slug: 'seat', ad: 'SEAT', sira: 2 })
  const agac = [
    dugum({ id: 'g-konut', kod: 'konut', slug_tr: 'konut', ad_tr: 'Konut', cocuklar: [dugum({ id: 't-banyo', kod: 'banyo', ust_id: 'g-konut', kademe: 2, slug_tr: 'banyo', ad_tr: 'Banyo' })] }),
    dugum({ id: 'g-duman', kod: 'smoke', slug_tr: 'duman-egzoz-fanlari', ad_tr: 'Duman Egzoz Fanları' }),
    dugum({ id: 'g-kontrol', kod: 'kontrol', slug_tr: 'aksesuarlar', ad_tr: 'Aksesuarlar', cocuklar: [
      dugum({ id: 't-mekanik', kod: 'mek', ust_id: 'g-kontrol', kademe: 2, slug_tr: 'mekanik', ad_tr: 'Mekanik', cocuklar: [dugum({ id: 'd-derin', kod: 'derin', ust_id: 't-mekanik', kademe: 3, ad_tr: 'Derin' })] }),
    ] }),
  ]
  const seriler = [
    seri({ id: 'a-1', marka_id: 'm-vortice', kategori_id: 't-banyo' }),
    seri({ id: 'a-2', marka_id: 'm-vortice', kategori_id: 'g-duman' }),
    seri({ id: 'a-3', marka_id: 'm-seat', kategori_id: 'g-kontrol' }),
    seri({ id: 'a-4', marka_id: 'm-seat', kategori_id: 'd-derin' }),
  ]

  it('seri kök düğüme, çocuğa ya da daha derine bağlı olsa da grubun markası sayılır (anahtar: grup adresi parçası)', () => {
    const e = grupMarkalari(agac, seriler, [VORTICE, SEAT], 'tr')
    expect([...(e.get('konut') ?? [])]).toEqual(['Vortice'])
    expect([...(e.get('duman-egzoz-fanlari') ?? [])]).toEqual(['Vortice'])
    expect([...(e.get('aksesuarlar') ?? [])]).toEqual(['SEAT'])
  })

  it('modeli olmayan seri, adı bu dilde boş seri ve markası okunamayan seri markayı eklemez', () => {
    const e = grupMarkalari(
      agac,
      [seri({ id: 'b-1', marka_id: 'm-vortice', kategori_id: 'g-duman', model_sayisi: 0 }), seri({ id: 'b-2', marka_id: 'm-seat', kategori_id: 'g-duman', ad_tr: ' ' }), seri({ id: 'b-3', marka_id: 'm-yok', kategori_id: 'g-duman' })],
      [VORTICE, SEAT],
      'tr',
    )
    expect(e.get('duman-egzoz-fanlari')?.size ?? 0).toBe(0)
  })

  it('markaKartlari: eşleme verilince çocuksuz grup-tur kökü de çip olur, ağaç sırasıyla; başka markanın grubu girmez', () => {
    const gruplar = [
      { slug: 'konut', ad: 'Konut', modelSayisi: 1, turler: [{ slug: 'banyo', ad: 'Banyo', modelSayisi: 1, seriler: [] }] },
      { slug: 'duman-egzoz-fanlari', ad: 'Duman Egzoz Fanları', href: '/tr/urunler/duman-egzoz-fanlari', modelSayisi: 1, turler: [] },
      { slug: 'aksesuarlar', ad: 'Aksesuarlar', modelSayisi: 1, turler: [] },
    ]
    const e = grupMarkalari(agac, seriler, [VORTICE, SEAT], 'tr')
    const kartlar = markaKartlari([VORTICE, SEAT], seriler, 'tr', gruplar, e)
    expect(kartlar[0]?.kategoriler.map((k) => k.ad)).toEqual(['Konut', 'Duman Egzoz Fanları'])
    expect(kartlar[0]?.kategoriler[1]?.href).toBe('/tr/urunler/duman-egzoz-fanlari?marka=Vortice#k-modeller')
    expect(kartlar[1]?.kategoriler.map((k) => k.ad)).toEqual(['Aksesuarlar'])
  })

  it('girdi değişmez', () => {
    const once = JSON.stringify([agac, seriler])
    grupMarkalari(agac, seriler, [VORTICE, SEAT], 'tr')
    expect(JSON.stringify([agac, seriler])).toBe(once)
  })
})
