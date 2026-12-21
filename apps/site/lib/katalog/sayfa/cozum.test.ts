import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hamTohum } from '@/lib/rota/ham-tohum'
import { sayfaCoz, type AdliSatir, type MarkaSatiri, type SayfaYukleyicileri, type UstAileSatiri, type UygulamaSatiri } from './cozum'

/**
 * URN-189 D0: adres -> sayfa kararı. Rota tablosu GERÇEKTİR (tohum); yükleyiciler sahtedir ve çağrıları sayılır.
 * Beklenen adresler (kategori, seri, model, uygulama, sığınak, üst aile) ham tohumdan bağımsız okunup sabit tutulur
 * (`tohumAdresi` testi bu sabitlerin tohumda olduğunu ayrıca doğrular).
 *
 * URN-190: üst aile (`aileSayfa`) artık çizilir. Üst ailenin adı TEK kolondur (`katalog_ust_aile.ad`: hat adı, ör. Lineo);
 * dile göre çevrilen `ad_tr`/`ad_en` yoktur, bu yüzden iki dilde de aynı ad gelir.
 */
const ADRES = {
  kategori: { tr: '/tr/urunler/konut-havalandirma-urunleri', en: '/en/products/residential-ventilation-products' },
  aile: {
    tr: '/tr/urunler/vortice-lineo-quiet-sessiz-kanal-fanlari',
    en: '/en/products/vortice-lineo-quiet-inline-duct-fans',
  },
  model: {
    tr: '/tr/urunler/vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160',
    en: '/en/products/vortice-lineo-100-quiet-inline-duct-fan-147pa-260m3h-p-vrt-17160',
  },
  uygulama: { tr: '/tr/uygulama-alanlari/banyo-havalandirmasi', en: '/en/applications/bathroom-ventilation' },
  siginak: { tr: '/tr/uygulama-alanlari/siginak-havalandirmasi', en: '/en/applications/shelter-room-ventilation' },
  ustAile: { tr: '/tr/urunler/vortice-lineo-serisi', en: '/en/products/vortice-lineo-range' },
  // URN-202: marka adı dil bağımsızdır (slug iki dilde aynı); yalnız bölüm adı dile göre değişir.
  marka: { tr: '/tr/markalar/vortice', en: '/en/brands/vortice' },
} as const

/** `/tr/urunler/x` -> ['tr', 'urunler', 'x'] */
function parcala(adres: string): [dil: 'tr' | 'en', bolum: string, slug: string] {
  const [, dil, bolum, slug] = adres.split('/')
  if ((dil !== 'tr' && dil !== 'en') || bolum === undefined || slug === undefined) throw new Error(`test adresi bozuk: ${adres}`)
  return [dil, bolum, slug]
}

const kategoriYukle = vi.fn<SayfaYukleyicileri['kategori']>()
const aileYukle = vi.fn<SayfaYukleyicileri['aile']>()
const ustAileYukle = vi.fn<SayfaYukleyicileri['ustAile']>()
const modelYukle = vi.fn<SayfaYukleyicileri['model']>()
const uygulamalarYukle = vi.fn<SayfaYukleyicileri['uygulamalar']>()
const markaYukle = vi.fn<SayfaYukleyicileri['marka']>()
const YUKLEYICILER: SayfaYukleyicileri = {
  kategori: kategoriYukle,
  aile: aileYukle,
  ustAile: ustAileYukle,
  model: modelYukle,
  uygulamalar: uygulamalarYukle,
  marka: markaYukle,
}

const cagrilar = (): number =>
  kategoriYukle.mock.calls.length +
  aileYukle.mock.calls.length +
  ustAileYukle.mock.calls.length +
  modelYukle.mock.calls.length +
  uygulamalarYukle.mock.calls.length +
  markaYukle.mock.calls.length

const satir = (ad_tr: string, ad_en: string | null): AdliSatir => ({ ad_tr, ad_en })
const ustAileSatiri = (ad: string): UstAileSatiri => ({ ad })
const markaSatiri = (ad: string): MarkaSatiri => ({ ad })
const alan = (ad_tr: string, ad_en: string | null, adres_tr: string | null, adres_en: string | null): UygulamaSatiri => ({
  ad_tr,
  ad_en,
  adres_tr,
  adres_en,
})

beforeEach(() => {
  vi.resetAllMocks()
  kategoriYukle.mockResolvedValue(satir('Konut Havalandırma Ürünleri', 'Residential Ventilation Products'))
  aileYukle.mockResolvedValue(satir('Lineo Quiet', 'Lineo Quiet EN'))
  ustAileYukle.mockResolvedValue(ustAileSatiri('Lineo'))
  markaYukle.mockResolvedValue(markaSatiri('Vortice'))
  modelYukle.mockResolvedValue(satir('Lineo 100 Quiet', 'Lineo 100 Quiet EN'))
  uygulamalarYukle.mockResolvedValue([
    alan('Banyo ve tuvalet', 'Bathroom and toilet', ADRES.uygulama.tr, ADRES.uygulama.en),
    alan('Konut', 'Residential', '/tr/uygulama-alanlari/konut-havalandirmasi', '/en/applications/residential-ventilation'),
  ])
})

describe('sayfaCoz: altı tür, iki dil', () => {
  it.each([
    // URN-202: marka adı tek kolondur, iki dilde de aynı çıkar (çeviri kolonu yoktur).
    ['marka', 'tr', 'Vortice'],
    ['marka', 'en', 'Vortice'],
    ['kategori', 'tr', 'Konut Havalandırma Ürünleri'],
    ['kategori', 'en', 'Residential Ventilation Products'],
    ['aile', 'tr', 'Lineo Quiet'],
    ['aile', 'en', 'Lineo Quiet EN'],
    // Üst aile: tek `ad` kolonu iki dilde de aynı hat adını verir (çeviri kolonu yoktur, ödünç alma değildir).
    ['ustAile', 'tr', 'Lineo'],
    ['ustAile', 'en', 'Lineo'],
    ['model', 'tr', 'Lineo 100 Quiet'],
    ['model', 'en', 'Lineo 100 Quiet EN'],
    ['uygulama', 'tr', 'Banyo ve tuvalet'],
    ['uygulama', 'en', 'Bathroom and toilet'],
  ] as const)('%s (%s): kayıt DB\'de varsa o dilin adıyla çözülür', async (anahtar, dil, ad) => {
    const [, bolum, slug] = parcala(ADRES[anahtar][dil])
    const sonuc = await sayfaCoz(dil, bolum, slug, YUKLEYICILER)
    const beklenenTur = { kategori: 'kategori', aile: 'aile', ustAile: 'aileSayfa', model: 'urun', uygulama: 'uygulama', marka: 'marka' }[anahtar]
    expect(sonuc).toMatchObject({ durum: 'var', tur: beklenenTur, ad, adres: ADRES[anahtar][dil], dil })
    if (sonuc.durum !== 'var') throw new Error('beklenmeyen durum')
    // Diğer dilin adresi alternates için taşınır (iki dil de sayfa çiziyorsa ikisi de dolu).
    expect(sonuc.adresler).toEqual({ tr: ADRES[anahtar].tr, en: ADRES[anahtar].en })
  })

  it('yükleyici doğru argümanlarla çağrılır: kategori, seri ve üst aile slug+dil, model adresin TAM son parçası, uygulama tüm liste', async () => {
    await sayfaCoz('en', 'products', 'residential-ventilation-products', YUKLEYICILER)
    expect(kategoriYukle).toHaveBeenCalledExactlyOnceWith('residential-ventilation-products', 'en')

    await sayfaCoz('tr', 'urunler', 'vortice-lineo-quiet-sessiz-kanal-fanlari', YUKLEYICILER)
    expect(aileYukle).toHaveBeenCalledExactlyOnceWith('vortice-lineo-quiet-sessiz-kanal-fanlari', 'tr')

    await sayfaCoz('en', 'products', 'vortice-lineo-range', YUKLEYICILER)
    expect(ustAileYukle).toHaveBeenCalledExactlyOnceWith('vortice-lineo-range', 'en')

    await sayfaCoz('tr', 'urunler', 'vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160', YUKLEYICILER)
    expect(modelYukle).toHaveBeenCalledExactlyOnceWith('vortice-lineo-100-quiet-kanal-tipi-fan-147pa-260m3h-p-vrt-17160', 'tr')

    await sayfaCoz('en', 'brands', 'vortice', YUKLEYICILER)
    expect(markaYukle).toHaveBeenCalledExactlyOnceWith('vortice')

    await sayfaCoz('tr', 'uygulama-alanlari', 'banyo-havalandirmasi', YUKLEYICILER)
    expect(uygulamalarYukle).toHaveBeenCalledTimes(1)
    // Her tür yalnız kendi yükleyicisini çağırır (kategori slug'ı seri tablosunda aranmaz).
    expect(kategoriYukle).toHaveBeenCalledTimes(1)
    expect(aileYukle).toHaveBeenCalledTimes(1)
    expect(modelYukle).toHaveBeenCalledTimes(1)
  })
})

describe('sayfaCoz: tohumdaki 17 üst aile adresi (iki dilde 34) kayıt döndürür', () => {
  it('her adres, kayıt DB\'de varsa aileSayfa türüyle çözülür; yükleyiciye (slug, dil) gider ve iki dilin adresi taşınır', async () => {
    const ham = hamTohum().aileSayfa
    expect(Object.keys(ham)).toHaveLength(17)
    ustAileYukle.mockImplementation((slug) => Promise.resolve(ustAileSatiri(`ad:${slug}`)))
    let kayitli = 0
    for (const uc of Object.values(ham)) {
      for (const dil of ['tr', 'en'] as const) {
        const adres = uc[dil]
        if (adres === null) throw new Error(`tohumda ${dil} adresi yok`)
        const [, bolum, slug] = parcala(adres)
        const sonuc = await sayfaCoz(dil, bolum, slug, YUKLEYICILER)
        expect(sonuc, adres).toEqual({
          durum: 'var',
          tur: 'aileSayfa',
          dil,
          ad: `ad:${slug}`,
          adres,
          adresler: { tr: uc.tr, en: uc.en },
        })
        expect(ustAileYukle).toHaveBeenLastCalledWith(slug, dil)
        kayitli += 1
      }
    }
    expect(kayitli).toBe(34)
    expect(ustAileYukle).toHaveBeenCalledTimes(34)
    // Üst aile adresi başka yükleyiciyi ÇAĞIRMAZ (seri ya da kategori tablosunda aranmaz).
    expect(kategoriYukle).not.toHaveBeenCalled()
    expect(aileYukle).not.toHaveBeenCalled()
  })
})

describe('sayfaCoz: bulunamayan adres yükleyiciye hiç gitmez', () => {
  it.each([
    ['en', 'urunler', 'konut-havalandirma-urunleri', 'bölüm adı dil ile eşleşmiyor (en + urunler)'],
    ['tr', 'products', 'residential-ventilation-products', 'bölüm adı dil ile eşleşmiyor (tr + products)'],
    ['tr', 'bilgi-merkezi', 'vortice', 'başka rotanın bölümü'],
    ['en', 'markalar', 'vortice', 'marka bölümü yanlış dilde (en + markalar)'],
    ['tr', 'brands', 'vortice', 'marka bölümü yanlış dilde (tr + brands)'],
    ['tr', 'markalar', 'tabloda-olmayan-marka', 'marka rota tablosunda yok (DB okunmaz)'],
    ['tr', 'markalar', 'VORTICE', 'büyük harf kanonik değil'],
    ['tr', 'urunler', 'vortice', 'marka slug\'ı ürünler bölümünde'],
    ['tr', 'markalar', 'konut-havalandirma-urunleri', 'kategori slug\'ı marka bölümünde'],
    ['tr', 'urunler', 'tabloda-olmayan-bir-adres', 'tabloda yok'],
    ['tr', 'urunler', 'KONUT-HAVALANDIRMA-URUNLERI', 'büyük harf kanonik değil'],
    ['tr', 'urunler', 'konut-havalandirma-urunleri?x=1', 'sorgu parçası slug içine sızmış (adresCoz sorguyu atar; tam eşitlik şart)'],
    ['tr', 'urunler', 'konut-havalandirma-urunleri#a', 'parça (#) slug içine sızmış'],
    ['tr', 'urunler', '', 'boş slug'],
    ['tr', 'urunler', 'a/b', 'slug içinde yol ayırıcı'],
    ['en', 'products', 'konut-havalandirma-urunleri', 'slug başka dilin adresi (tr slug en bölümünde)'],
    ['tr', 'uygulama-alanlari', 'konut-havalandirma-urunleri', 'ürün slug\'ı uygulama bölümünde'],
    ['tr', 'urunler', 'banyo-havalandirmasi', 'uygulama slug\'ı ürün bölümünde'],
  ] as const)('%s/%s/%s -> yok (%s)', async (dil, bolum, slug, neden) => {
    expect(await sayfaCoz(dil, bolum, slug, YUKLEYICILER), neden).toEqual({ durum: 'yok' })
    expect(cagrilar(), neden).toBe(0)
  })

  it('üst aile slug\'ı yanlış bölümde ya da yanlış dilde elenir; üst aile yükleyicisine gidilmez', async () => {
    // tr slug'ı en bölümünde, en slug'ı tr bölümünde, uygulama bölümünde: tabloda bu adres yok.
    expect(await sayfaCoz('en', 'products', 'vortice-lineo-serisi', YUKLEYICILER)).toEqual({ durum: 'yok' })
    expect(await sayfaCoz('tr', 'urunler', 'vortice-lineo-range', YUKLEYICILER)).toEqual({ durum: 'yok' })
    expect(await sayfaCoz('tr', 'uygulama-alanlari', 'vortice-lineo-serisi', YUKLEYICILER)).toEqual({ durum: 'yok' })
    expect(ustAileYukle).not.toHaveBeenCalled()
    expect(cagrilar()).toBe(0)
  })
})

describe('sayfaCoz: DB\'de olmayan kayıt', () => {
  it('kategori, seri, üst aile ve model yükleyicisi null verirse yok', async () => {
    kategoriYukle.mockResolvedValue(null)
    aileYukle.mockResolvedValue(null)
    ustAileYukle.mockResolvedValue(null)
    modelYukle.mockResolvedValue(null)
    for (const anahtar of ['kategori', 'aile', 'ustAile', 'model'] as const) {
      const [, bolum, slug] = parcala(ADRES[anahtar].tr)
      expect(await sayfaCoz('tr', bolum, slug, YUKLEYICILER)).toEqual({ durum: 'yok' })
    }
  })

  it('marka yükleyicisi null verirse (yayında değil ya da DB\'de yok) yok; adı boşsa (boş, yalnız boşluk) yok; dolu ad kırpılır ve iki dilde aynıdır', async () => {
    for (const dil of ['tr', 'en'] as const) {
      const [, bolum, slug] = parcala(ADRES.marka[dil])
      markaYukle.mockResolvedValue(null)
      expect(await sayfaCoz(dil, bolum, slug, YUKLEYICILER), `${dil}: null`).toEqual({ durum: 'yok' })
      for (const bos of ['', '   ']) {
        markaYukle.mockResolvedValue(markaSatiri(bos))
        expect(await sayfaCoz(dil, bolum, slug, YUKLEYICILER), `${dil}: "${bos}"`).toEqual({ durum: 'yok' })
      }
      markaYukle.mockResolvedValue(markaSatiri('  Vortice  '))
      expect(await sayfaCoz(dil, bolum, slug, YUKLEYICILER)).toMatchObject({ durum: 'var', tur: 'marka', ad: 'Vortice' })
    }
  })

  it('uygulama listesi boşsa ya da bu adres listede yoksa yok; adres eşlemesi o dilin kolonuyla yapılır', async () => {
    const [, bolum, slug] = parcala(ADRES.uygulama.en)
    uygulamalarYukle.mockResolvedValue([])
    expect(await sayfaCoz('en', bolum, slug, YUKLEYICILER)).toEqual({ durum: 'yok' })

    // Satır var ama adresi başka (kod aynı olsa da adres uymazsa sayfa başka adreste servis edilmez).
    uygulamalarYukle.mockResolvedValue([alan('Banyo', 'Bathroom', '/tr/uygulama-alanlari/baska', '/en/applications/baska')])
    expect(await sayfaCoz('en', bolum, slug, YUKLEYICILER)).toEqual({ durum: 'yok' })

    // TR adresi doğru ama EN kolonu boş: EN sayfası yok (TR kolonu EN adresine eşlenmez).
    uygulamalarYukle.mockResolvedValue([alan('Banyo', 'Bathroom', ADRES.uygulama.tr, null)])
    expect(await sayfaCoz('en', bolum, slug, YUKLEYICILER)).toEqual({ durum: 'yok' })
    expect(await sayfaCoz('tr', 'uygulama-alanlari', 'banyo-havalandirmasi', YUKLEYICILER)).toMatchObject({ durum: 'var' })
  })

  it('o dilin adı boşsa (null, boş, yalnız boşluk) sayfa yok: ad başka dilden ödünç alınmaz', async () => {
    const [, bolum, slug] = parcala(ADRES.kategori.en)
    for (const bos of [null, '', '   ']) {
      kategoriYukle.mockResolvedValue(satir('Konut Havalandırma Ürünleri', bos))
      expect(await sayfaCoz('en', bolum, slug, YUKLEYICILER)).toEqual({ durum: 'yok' })
    }
    kategoriYukle.mockResolvedValue(satir('   ', 'Residential Ventilation Products'))
    const [, trBolum, trSlug] = parcala(ADRES.kategori.tr)
    expect(await sayfaCoz('tr', trBolum, trSlug, YUKLEYICILER)).toEqual({ durum: 'yok' })
  })

  it('üst ailenin adı boşsa (boş, yalnız boşluk) sayfa yok; dolu ad iki dilde aynen gelir', async () => {
    for (const dil of ['tr', 'en'] as const) {
      const [, bolum, slug] = parcala(ADRES.ustAile[dil])
      for (const bos of ['', '   ']) {
        ustAileYukle.mockResolvedValue(ustAileSatiri(bos))
        expect(await sayfaCoz(dil, bolum, slug, YUKLEYICILER), `${dil}: "${bos}"`).toEqual({ durum: 'yok' })
      }
      ustAileYukle.mockResolvedValue(ustAileSatiri('  Vort Quadro  '))
      expect(await sayfaCoz(dil, bolum, slug, YUKLEYICILER)).toMatchObject({ durum: 'var', tur: 'aileSayfa', ad: 'Vort Quadro' })
    }
  })

  it('ad kırpılır (başta ve sonda boşluk başlığa girmez)', async () => {
    kategoriYukle.mockResolvedValue(satir('  Fanlar  ', null))
    const [, bolum, slug] = parcala(ADRES.kategori.tr)
    expect(await sayfaCoz('tr', bolum, slug, YUKLEYICILER)).toMatchObject({ durum: 'var', ad: 'Fanlar' })
  })
})

describe('sayfaCoz: yönlenen kayıt (sığınak mekânı)', () => {
  it.each(['tr', 'en'] as const)('%s: sığınak adresi sayfa çizmez, bağlı ürün grubunun kendi dilindeki adresine yönlenir', async (dil) => {
    const ham = hamTohum()
    const [, bolum, slug] = parcala(ADRES.siginak[dil])
    const sonuc = await sayfaCoz(dil, bolum, slug, YUKLEYICILER)
    // Hedef ham tohumdan okunur: uygulama.mekan.siginak.hedef kategorinin anahtarıdır.
    const hedefKimligi = ham.uygulama.mekan.siginak?.hedef
    expect(hedefKimligi).toBeTruthy()
    const hedefAdresi = ham.kategori[hedefKimligi ?? '']?.[dil]
    expect(hedefAdresi).toBeTruthy()
    expect(sonuc).toEqual({ durum: 'yonlen', adres: hedefAdresi })
    // Yönlenen adres için DB'ye gidilmez.
    expect(cagrilar()).toBe(0)
  })
})

describe('sayfaCoz: hata yolu', () => {
  it('yükleyici hatası yutulmaz: aynen yükselir (boş sayfaya ya da 404\'e çevrilmez)', async () => {
    const [, bolum, slug] = parcala(ADRES.kategori.tr)
    kategoriYukle.mockRejectedValue(new Error('Supabase ortam değişkeni eksik: NEXT_PUBLIC_SUPABASE_URL'))
    await expect(sayfaCoz('tr', bolum, slug, YUKLEYICILER)).rejects.toThrow('NEXT_PUBLIC_SUPABASE_URL')

    uygulamalarYukle.mockRejectedValue(new Error('koptu'))
    const [, ub, us] = parcala(ADRES.uygulama.tr)
    await expect(sayfaCoz('tr', ub, us, YUKLEYICILER)).rejects.toThrow('koptu')

    ustAileYukle.mockRejectedValue(new Error('katalog_ust_aile: izin yok'))
    for (const dil of ['tr', 'en'] as const) {
      const [, bolum, slug] = parcala(ADRES.ustAile[dil])
      await expect(sayfaCoz(dil, bolum, slug, YUKLEYICILER)).rejects.toThrow('katalog_ust_aile: izin yok')
    }

    markaYukle.mockRejectedValue(new Error('katalog_marka: izin yok'))
    for (const dil of ['tr', 'en'] as const) {
      const [, bolum, slug] = parcala(ADRES.marka[dil])
      await expect(sayfaCoz(dil, bolum, slug, YUKLEYICILER)).rejects.toThrow('katalog_marka: izin yok')
    }
  })
})

describe('test sabitleri tohumla tutarlı', () => {
  it('tohumAdresi: bu dosyadaki sabit adreslerin hepsi ham tohumda vardır', () => {
    const ham = hamTohum()
    const tumu = new Set<string>()
    for (const kayitlar of [ham.kategori, ham.aileSayfa, ham.aile, ham.model, ham.uygulama.mekan, ham.uygulama.bina, ham.marka]) {
      for (const uc of Object.values(kayitlar)) for (const a of [uc.tr, uc.en]) if (a !== null) tumu.add(a)
    }
    for (const cift of Object.values(ADRES)) {
      expect(tumu.has(cift.tr), cift.tr).toBe(true)
      expect(tumu.has(cift.en), cift.en).toBe(true)
    }
  })
})
