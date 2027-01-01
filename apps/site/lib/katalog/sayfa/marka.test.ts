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

// KTL-391: markasız seride `marka_id` boştur; veri tipi yenilenene dek fikstür boş kimliği de kabul eder.
function seri(ozellik: Partial<Omit<KatalogMarkaSerisi, 'marka_id'>> & { marka_id?: string | null }): KatalogMarkaSerisi {
  return {
    id: 'a-1',
    marka_id: 'm-vortice',
    kategori_id: 'k-1',
    ust_aile_id: null, kisa_ad_kayit: null,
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
  } as KatalogMarkaSerisi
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

  it('kategori çipi grubun kök kategori kodunu taşır (simge seçimi, URN-410); kodu olmayan grupta alan yazılmaz', () => {
    const tur = { slug: 't', ad: 'Tür', modelSayisi: 1, seriler: [{ slug: 's', ad: 'S', modelSayisi: 1, marka: 'Vortice' }] }
    const gruplar = [
      { slug: 'konut-havalandirma-urunleri', kod: 'konut', ad: 'Konut', modelSayisi: 1, turler: [tur] },
      { slug: 'isi-geri-kazanim', kod: 'igk', ad: 'Isı Geri Kazanım', modelSayisi: 1, turler: [tur] },
      { slug: 'kodsuz', ad: 'Kodsuz', modelSayisi: 1, turler: [tur] },
    ]
    const [kart] = markaKartlari([VORTICE], [seri({ marka_id: 'm-vortice' })], 'tr', gruplar)
    expect(kart?.kategoriler).toEqual([{ ad: 'Konut', kod: 'konut' }, { ad: 'Isı Geri Kazanım', kod: 'igk' }, { ad: 'Kodsuz' }])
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

  it('künye AÇIK (OPS 22 Aralık): değerler doğrulanmış kayıttan gelir, her satır kaynak taşır; katalog satırındaki değer künyeye kaynak olmaz', () => {
    expect(KUNYE_ACIK).toBe(true)
    // TAM satırında merkez 'Milano' ve grup 'Vortice Grup' yazılı; sayfa bunları değil KTL-204'ün doğruladığı değeri yazar.
    const tr = markaSayfasi(TAM, [seri({})], 'tr').kunye
    expect(tr).toEqual([
      { alan: 'mensei', deger: 'İtalya', kaynak: 'https://www.vortice.com/en/company' },
      { alan: 'kurulus', deger: '1954', kaynak: 'https://www.vortice.com/en/the_history' },
      { alan: 'merkez', deger: 'Tribiano, Milano', kaynak: 'https://www.vortice.com/en/company' },
      { alan: 'grup', deger: 'Vortice Group', kaynak: 'https://www.casals.com/en/news/casals-ventilacion-joins-vortice-group/' },
    ])
    expect(markaSayfasi(TAM, [seri({})], 'en').kunye.map((s) => [s.alan, s.deger])).toEqual([
      ['mensei', 'Italy'],
      ['kurulus', '1954'],
      ['merkez', 'Tribiano, Milan'],
      ['grup', 'Vortice Group'],
    ])
    for (const satir of tr) expect(satir.kaynak).toMatch(/^https:\/\//)
  })

  it('doğrulanmamış değer yazılmaz: SEAT kuruluş 1968 katalogda olsa da çıkmaz; Nicotra menşei "Almanya ve İtalya", merkez Waldenburg yok; AVenS yalnız kuruluş', () => {
    const seat = marka({ slug: 'seat', ad: 'SEAT', mensei_tr: 'Fransa', kurulus_yili: 1968, merkez: 'Verniolle' })
    expect(kunyeSatirlari(seat, 'tr').map((s) => [s.alan, s.deger])).toEqual([['mensei', 'Fransa'], ['merkez', 'Verniolle']])
    const nicotra = marka({ slug: 'nicotra-gebhardt', merkez: 'Waldenburg', mensei_tr: 'Almanya' })
    const n = kunyeSatirlari(nicotra, 'tr')
    expect(n.find((s) => s.alan === 'mensei')?.deger).toBe('Almanya ve İtalya')
    expect(n.some((s) => s.alan === 'merkez')).toBe(false)
    expect(kunyeSatirlari(marka({ slug: 'avens' }), 'tr').map((s) => [s.alan, s.deger])).toEqual([['kurulus', '2017']])
    expect(kunyeSatirlari(marka({ slug: 'flexiva' }), 'tr')).toEqual([])
  })

  it('kaydı olmayan marka ve kapalı bayrak künyesizdir (boş kutu çizilmez)', () => {
    expect(kunyeSatirlari(marka({ slug: 'kayitsiz-marka', mensei_tr: 'İtalya', kurulus_yili: 1954 }), 'tr')).toEqual([])
    expect(kunyeSatirlari(TAM, 'tr', false)).toEqual([])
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

  it('KTL-391: markasız seri (marka_id boş) hiçbir marka sayfasında ya da kartında yer almaz; markalı seri ve sayfa etkilenmez', () => {
    const seriler = [seri({ id: 'a-1', ad_tr: 'Bir' }), seri({ id: 'a-yalin', marka_id: null, ad_tr: 'Markasız' })]
    const sayfa = markaSayfasi(TAM, seriler, 'tr')
    expect(sayfa.seriler.map((s) => s.ad)).toEqual(['Bir'])
    const [kart] = markaKartlari([TAM], seriler, 'tr', [])
    expect(kart?.urunVar).toBe(true)
    expect(markaKartlari([TAM], [seri({ marka_id: null })], 'tr', [])[0]?.urunVar).toBe(false)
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

  it('KTL-391: markasız seri (marka_id boş) hiçbir grubun marka kümesine girmez ve okumayı düşürmez', () => {
    const e = grupMarkalari(agac, [...seriler, seri({ id: 'a-yalin', marka_id: null, kategori_id: 'g-duman' })], [VORTICE, SEAT], 'tr')
    expect([...(e.get('duman-egzoz-fanlari') ?? [])]).toEqual(['Vortice'])
    expect([...(e.get('konut') ?? [])]).toEqual(['Vortice'])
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

/**
 * URN-202 MRK-12, 36..50: ürün grubuna göre gruplama ve kapak dalları. Grup sırası ağaç sırasıdır; grup içinde model sayısı azalan (eşitte okuma sırası);
 * kapak dalı grup sayısı 3 ve üzeriyse grup, değilse seridir. Sayılar fikstürdeki `model_sayisi`ndan gelir (koda sabit sayı yazılmaz).
 */
describe('markaSayfasi: ürün grubuna göre seriler ve kapak dalları (MRK-12, 36..50)', () => {
  const VORTICE = marka({})
  const kok = (id: string, kod: string, ad: string, sira: number, cocuklar: KategoriDugumu[] = []) =>
    dugum({ id, kod, slug_tr: `${kod}-tr`, slug_en: `${kod}-en`, ad_tr: ad, ad_en: `${ad} EN`, sira, cocuklar })
  const agac4 = [
    kok('g-konut', 'konut', 'Konut', 1, [dugum({ id: 't-banyo', kod: 'banyo', ust_id: 'g-konut', kademe: 2, ad_tr: 'Banyo' })]),
    kok('g-ticari', 'ticari', 'Ticari', 2),
    kok('g-jet', 'jet', 'Jet Fanlar', 3),
    kok('g-bos', 'bos', '', 4),
  ].map((d) => (d.id === 'g-bos' ? { ...d, ad_tr: null, ad_en: null } : d)) as KategoriDugumu[]
  const FOTO = 'https://medya.venthub.com.tr/a.webp'
  const seriler = [
    seri({ id: 'a-1', kategori_id: 't-banyo', ad_tr: 'Az Modelli', ad_en: 'Few', slug_tr: 'az', slug_en: 'few', model_sayisi: 2 }),
    seri({ id: 'a-2', kategori_id: 'g-konut', ad_tr: 'Çok Modelli', ad_en: 'Many', slug_tr: 'cok', slug_en: 'many', model_sayisi: 9, kapak_gorsel_yol: FOTO }),
    seri({ id: 'a-3', kategori_id: 'g-ticari', ad_tr: 'Ticari Seri', ad_en: 'Commercial', slug_tr: 'ticari-seri', slug_en: 'commercial', model_sayisi: 5 }),
    seri({ id: 'a-4', kategori_id: 'g-jet', ad_tr: 'Jet Seri', ad_en: 'Jet', slug_tr: 'jet-seri', slug_en: 'jet', model_sayisi: 1 }),
    seri({ id: 'a-5', kategori_id: 'g-bos', ad_tr: 'Başlıksız Grup Serisi', ad_en: 'Orphan', slug_tr: 'bosgrup', slug_en: 'orphan', model_sayisi: 3 }),
    seri({ id: 'a-6', kategori_id: 'k-yok', ad_tr: 'Ağaçta Yok', ad_en: 'Not in tree', slug_tr: 'agacta-yok', slug_en: 'not-in-tree', model_sayisi: 4 }),
    seri({ id: 'a-7', marka_id: 'm-seat', kategori_id: 'g-konut', ad_tr: 'Başka Marka', model_sayisi: 99 }),
  ]

  it('gruplar ağaç sırasıyla, grup içinde model sayısı azalan; grup kimliği mrk-g-<kök adresi>; grubun fotoğrafı fotoğraflı ilk serisinin', () => {
    const sayfa = markaSayfasi(VORTICE, seriler, 'tr', agac4)
    expect(sayfa.gruplar.map((g) => [g.id, g.ad, g.seriler.map((s) => s.ad)])).toEqual([
      ['mrk-g-konut-tr', 'Konut', ['Çok Modelli', 'Az Modelli']],
      ['mrk-g-ticari-tr', 'Ticari', ['Ticari Seri']],
      ['mrk-g-jet-tr', 'Jet Fanlar', ['Jet Seri']],
    ])
    expect(sayfa.gruplar[0]?.foto).toBe(FOTO)
    expect(sayfa.gruplar[1]).not.toHaveProperty('foto')
    expect(markaSayfasi(VORTICE, seriler, 'en', agac4).gruplar[0]).toMatchObject({ id: 'mrk-g-konut-en', ad: 'Konut EN' })
  })

  it('URN-417: eşit model sayılı üç seri prototipin sırasında (Punto Evo, Vario, Press), okuma sırası tersi olsa da; kapak dalları aynı kuralda', () => {
    const e = (id: string, kod: string, ad: string) => seri({ id, kod, kategori_id: 'g-konut', ad_tr: ad, ad_en: ad, slug_tr: id, slug_en: id, model_sayisi: 10 })
    const esit = [e('s-press', 'vortice-vort-press', 'Press'), e('s-vario', 'vortice-vario', 'Vario'), e('s-punto', 'vortice-punto-evo', 'Punto Evo')]
    const sayfa = markaSayfasi(VORTICE, esit, 'tr', agac4)
    expect(sayfa.gruplar[0]?.seriler.map((s) => s.ad)).toEqual(['Punto Evo', 'Vario', 'Press'])
    // Dal adı seri kısa adıdır ve eşlemeden gelir (URN-363 ayrımı): `vortice-vort-press` prototipte "Vort Press"; gruptaki kart adı (`s.ad`) uzun ad kolonudur, değişmedi.
    expect(sayfa.dallar.map((d) => d.ad)).toEqual(['Punto Evo', 'Vario', 'Vort Press'])
  })

  it('URN-417: marka sayfası GENEL sırayı kullanır: AVenS BVU-LS hız anahtarlarından, Vortice Punto Evo Flexo Punto Four\'dan önce (MEKAN sırasında tersi)', () => {
    const e = (id: string, kod: string, ad: string) => seri({ id, kod, kategori_id: 'g-konut', ad_tr: ad, ad_en: ad, slug_tr: id, slug_en: id, model_sayisi: 4 })
    const avens = markaSayfasi(VORTICE, [e('s-hiz', 'avens-hiz-anahtarlari', 'Hız Anahtarları'), e('s-bvu', 'avens-bvu-ls', 'BVU-LS')], 'tr', agac4)
    expect(avens.gruplar[0]?.seriler.map((s) => s.ad)).toEqual(['BVU-LS', 'Hız Anahtarları'])
    const vortice = markaSayfasi(VORTICE, [e('s-four', 'vortice-punto-four', 'Punto Four'), e('s-flexo', 'vortice-punto-evo-flexo', 'Punto Evo Flexo')], 'tr', agac4)
    expect(vortice.gruplar[0]?.seriler.map((s) => s.ad)).toEqual(['Punto Evo Flexo', 'Punto Four'])
    expect(vortice.dallar.map((d) => d.ad)).toEqual(['Punto Evo Flexo', 'Punto Four'])
  })

  it('kart model sayısı serinin yayındaki model sayısıdır (koda sabit değil); başka markanın serisi girmez', () => {
    const sayfa = markaSayfasi(VORTICE, seriler, 'tr', agac4)
    expect(sayfa.gruplar[0]?.seriler.map((s) => s.modelSayisi)).toEqual([9, 2])
    expect(sayfa.gruplar.flatMap((g) => g.seriler).some((s) => s.ad === 'Başka Marka')).toBe(false)
    const degisen = markaSayfasi(VORTICE, seriler.map((s) => (s.id === 'a-3' ? { ...s, model_sayisi: 17 } : s)), 'tr', agac4)
    expect(degisen.gruplar[1]?.seriler[0]?.modelSayisi).toBe(17)
  })

  it('adı bu dilde boş kök grup başlık olamaz ve ağaçta olmayan kategori: seri kaybolmaz, grupsuz ızgarada kalır (okuma sırası)', () => {
    const sayfa = markaSayfasi(VORTICE, seriler, 'tr', agac4)
    expect(sayfa.grupsuz.map((s) => s.ad)).toEqual(['Başlıksız Grup Serisi', 'Ağaçta Yok'])
    const toplam = sayfa.gruplar.reduce((n, g) => n + g.seriler.length, 0) + sayfa.grupsuz.length
    expect(toplam).toBe(sayfa.seriler.length)
  })

  it('kapak dalı: en az 3 grup varsa her grup bir dal (bağlantı sayfa içi: href yok, kimlik mrk-g-…), fotoğraf grubun serisinin', () => {
    const dallar = markaSayfasi(VORTICE, seriler, 'tr', agac4).dallar
    expect(dallar.map((d) => [d.id, d.ad])).toEqual([['mrk-g-konut-tr', 'Konut'], ['mrk-g-ticari-tr', 'Ticari'], ['mrk-g-jet-tr', 'Jet Fanlar']])
    expect(dallar[0]).toMatchObject({ foto: FOTO })
    for (const d of dallar) expect(d).not.toHaveProperty('href')
  })

  it('kapak dalı: grup en çok 9 dal olur; 3 gruptan azsa ilk 8 seri dalıdır', () => {
    const onKok = Array.from({ length: 11 }, (_, i) => kok(`g-${i}`, `kok${i}`, `Grup ${i}`, i))
    const onbirSeri = onKok.map((k, i) => seri({ id: `s-${i}`, kategori_id: k.id, ad_tr: `Seri ${i}`, slug_tr: `seri-${i}`, model_sayisi: 1 }))
    expect(markaSayfasi(VORTICE, onbirSeri, 'tr', onKok).dallar).toHaveLength(9)
    const ikiKok = onKok.slice(0, 2)
    const cokSeri = Array.from({ length: 12 }, (_, i) => seri({ id: `x-${i}`, kategori_id: i % 2 === 0 ? 'g-0' : 'g-1', ad_tr: `X ${i}`, slug_tr: `x-${i}`, model_sayisi: 1 }))
    const iki = markaSayfasi(VORTICE, cokSeri, 'tr', ikiKok)
    expect(iki.gruplar).toHaveLength(2)
    expect(iki.dallar).toHaveLength(8)
    expect(iki.dallar.every((d) => d.id.startsWith('x-'))).toBe(true)
  })

  it('ağaç verilmezse gruplanmaz: gruplar boş, tüm seriler başlıksız ızgarada kalır, seri dalları çizilir', () => {
    const sayfa = markaSayfasi(VORTICE, seriler, 'tr')
    expect(sayfa.gruplar).toEqual([])
    expect(sayfa.grupsuz).toHaveLength(sayfa.seriler.length)
    expect(sayfa.seriler.map((s) => s.ad)).toContain('Çok Modelli')
    expect(sayfa.dallar[0]?.id).toBe('cok')
  })

  it('girdi değişmez', () => {
    const once = JSON.stringify([seriler, agac4])
    markaSayfasi(VORTICE, seriler, 'tr', agac4)
    expect(JSON.stringify([seriler, agac4])).toBe(once)
  })

  it('yükleyici: ağaç okuması birlikte beklenir; verilmezse gruplanmaz; ağaç hatası yutulmaz', async () => {
    const y: MarkaYukleyicileri = { markalar: async () => [VORTICE], marka: async () => VORTICE, seriler: async () => seriler }
    expect((await markaSayfasiIcerigi('vortice', 'tr', y, async () => agac4))?.gruplar).toHaveLength(3)
    expect((await markaSayfasiIcerigi('vortice', 'tr', y))?.gruplar).toEqual([])
    await expect(markaSayfasiIcerigi('vortice', 'tr', y, async () => Promise.reject(new Error('ağaç koptu')))).rejects.toThrow('ağaç koptu')
  })
})

/** Tanıtım verisi sayfaya nasıl girer (MRK-6, 22..35): kapak cümlesi ilk paragraf, "Kimdir?" kalanı; veri yoksa bölüm yok. */
describe('markaSayfasi: tanıtım (kapak cümlesi ve "Kimdir?")', () => {
  it('kapak cümlesi tanıtımın ilk paragrafı; hikaye kalan paragraflar ve kilometre taşları, hepsi kaynaklı', () => {
    const sayfa = markaSayfasi(marka({}), [seri({})], 'tr')
    expect(sayfa.cumle).toBe("Vortice, 1954'te Milano'da Attilio Pagani tarafından kuruldu. Şirkete adını veren ilk ürün, mutfak davlumbazları için geliştirilen bir aspiratördü.")
    expect(sayfa.hikaye?.baslik).toBe('Vortice hakkında')
    expect(sayfa.hikaye?.paragraf).toHaveLength(1)
    expect(sayfa.hikaye?.kilometre.map((k) => k.y)).toEqual(['1954', '1972', '1974', '1977', '2019'])
    for (const oge of [...(sayfa.hikaye?.paragraf ?? []), ...(sayfa.hikaye?.kilometre ?? [])]) expect(oge.k.length).toBeGreaterThan(0)
  })

  it('İngilizce kendi metnini kullanır; TR metni ödünç alınmaz', () => {
    const sayfa = markaSayfasi(marka({}), [seri({})], 'en')
    expect(sayfa.hikaye?.baslik).toBe('About Vortice')
    expect(sayfa.cumle).toMatch(/^Vortice was founded in Milan in 1954/)
  })

  it('SEAT: kilometre yok, yalnız paragraf; tanıtım kaydı olmayan marka bölümsüz ve cümlesiz', () => {
    const seat = markaSayfasi(marka({ slug: 'seat', ad: 'SEAT' }), [], 'tr')
    expect(seat.hikaye?.kilometre).toEqual([])
    expect(seat.hikaye?.paragraf).toHaveLength(1)
    const yok = markaSayfasi(marka({ slug: 'kayitsiz-marka' }), [], 'tr')
    expect(yok).not.toHaveProperty('hikaye')
    expect(yok).not.toHaveProperty('cumle')
  })
})
