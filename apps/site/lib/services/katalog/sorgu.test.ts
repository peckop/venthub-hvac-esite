// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { KatalogOkumaHatasi, type KatalogHataKaynagi } from './hata'
import {
  EN_COK_YENIDEN_DENEME,
  RASTGELE_PAY_ORANI,
  YAYINDA,
  YENIDEN_DENEME_BEKLEMELERI_MS,
  YARIM_ISLEM_KODU,
  dayanikliOku,
  gecicidirMi,
  listeOku,
  rastgelePayliBekleme,
  listeSonucu,
  secim,
  slugKolonu,
  tekilOku,
  tekilSonucu,
  type Bekle,
} from './sorgu'
import { VITRIN_SECIMLERI } from './tipler'

describe('secim', () => {
  it('kolonları virgülle, boşluksuz birleştirir', () => {
    expect(secim(['id', 'ad_tr', 'slug_en'] as const)).toBe('id,ad_tr,slug_en')
    expect(secim(['id'] as const)).toBe('id')
  })

  it('her vitrin seçimi yıldızsız ve boşluksuz dizgi üretir ve kolonlara geri bölünür', () => {
    for (const [ad, vitrin] of Object.entries(VITRIN_SECIMLERI)) {
      const dizgi: string = secim(vitrin.kolonlar)
      expect(dizgi, `${ad} yıldız içeriyor`).not.toContain('*')
      expect(dizgi, `${ad} boşluk içeriyor`).not.toMatch(/\s/)
      expect(dizgi.split(','), `${ad} geri bölünemedi`).toEqual([...vitrin.kolonlar])
    }
  })
})

describe('slugKolonu', () => {
  it('dile göre slug kolonunu seçer', () => {
    expect(slugKolonu('tr')).toBe('slug_tr')
    expect(slugKolonu('en')).toBe('slug_en')
  })
})

describe('YAYINDA', () => {
  it('yayın durumunun tek adıdır', () => {
    expect(YAYINDA).toBe('yayinda')
  })
})

describe('listeSonucu', () => {
  it('satırları aynen döndürür', () => {
    expect(listeSonucu('katalog_marka', { data: [{ id: 'a' }, { id: 'b' }], error: null })).toEqual([{ id: 'a' }, { id: 'b' }])
  })

  it('veri boşsa ya da null ise boş dizi verir (hata değildir)', () => {
    expect(listeSonucu('katalog_marka', { data: [], error: null })).toEqual([])
    expect(listeSonucu('katalog_marka', { data: null, error: null })).toEqual([])
  })

  it('hata yutulmaz: tabloyu, kodu ve iletiyi taşıyan tipli hata fırlatır', () => {
    const sonuc = () => listeSonucu('katalog_marka', { data: null, error: { message: 'bağlantı koptu', code: '08006' } })
    expect(sonuc).toThrow(KatalogOkumaHatasi)
    try {
      sonuc()
      expect.unreachable('hata fırlatılmalıydı')
    } catch (hata) {
      expect(hata).toBeInstanceOf(KatalogOkumaHatasi)
      if (!(hata instanceof KatalogOkumaHatasi)) return
      expect(hata.name).toBe('KatalogOkumaHatasi')
      expect(hata.tablo).toBe('katalog_marka')
      expect(hata.kod).toBe('08006')
      expect(hata.message).toContain('katalog_marka')
      expect(hata.message).toContain('bağlantı koptu')
    }
  })

  it('kodsuz hatada kod undefined kalır', () => {
    try {
      listeSonucu('katalog_marka', { data: null, error: { message: 'x' } })
      expect.unreachable('hata fırlatılmalıydı')
    } catch (hata) {
      expect(hata).toBeInstanceOf(KatalogOkumaHatasi)
      expect(hata instanceof KatalogOkumaHatasi ? hata.kod : 'yanlış').toBeUndefined()
    }
  })
})

describe('tekilSonucu', () => {
  it('satırı ya da null verir', () => {
    expect(tekilSonucu('katalog_kategori', { data: { id: 'a' }, error: null })).toEqual({ id: 'a' })
    expect(tekilSonucu('katalog_kategori', { data: null, error: null })).toBeNull()
  })

  it('hata yutulmaz', () => {
    expect(() => tekilSonucu('katalog_kategori', { data: null, error: { message: 'çok satır', code: 'PGRST116' } })).toThrow(
      KatalogOkumaHatasi,
    )
  })
})

// ---- URN-199: sınırlı yeniden deneme ---------------------------------------------------------------------------------------------

type SatirListesi = Array<{ id: string }>

interface Yanit<D = SatirListesi> {
  data: D | null
  error: KatalogHataKaynagi | null
}

const ZAMAN_ASIMI: KatalogHataKaynagi = { message: 'canceling statement due to statement timeout', code: '57014' }
const YETKI_YOK: KatalogHataKaynagi = { message: 'permission denied for table katalog_marka', code: '42501' }
// supabase-js'in ağ hatası için GERÇEKTE döndürdüğü şekil (yerel sunucuda ölçüldü): kod boş, ileti hep aynı (neden `details`te, bu katman
// onu okumaz). Bu hata KÜTÜPHANENİN kendi yeniden denemesindedir; bu katmanda tekrarlanmaz.
const AG_HATASI: KatalogHataKaynagi = { message: 'TypeError: fetch failed', code: '' }
// PostgREST bağlantı kodları (HTTP 503): kütüphane 503'ü kendisi dener, bu katmanda tekrarlanmaz.
const PGRST_BAGLANTI_KODLARI = ['PGRST000', 'PGRST001', 'PGRST002'] as const
const BASARI: Yanit = { data: [{ id: 'a' }], error: null }
const hatali = (error: KatalogHataKaynagi): Yanit<never> => ({ data: null, error })

/**
 * Sorgu kurucusunun taklidi: supabase-js gibi her await'te YENİ istek atar (ölçüldü) ve sıradaki yanıtı verir; yanıtlar bitince sonuncuyu
 * tekrarlar. `istek()` kaç kez çalıştırıldığını söyler.
 */
function sayanSorgu<D = SatirListesi>(yanitlar: readonly Yanit<D>[]) {
  let istek = 0
  const sorgu: PromiseLike<Yanit<D>> = {
    then<A = Yanit<D>, B = never>(
      onFulfilled?: ((deger: Yanit<D>) => A | PromiseLike<A>) | null,
      onRejected?: ((neden: unknown) => B | PromiseLike<B>) | null,
    ): PromiseLike<A | B> {
      istek += 1
      const yanit = yanitlar[Math.min(istek, yanitlar.length) - 1]
      if (yanit === undefined) throw new Error('sayanSorgu: yanıt tanımlı değil')
      return Promise.resolve(yanit).then(onFulfilled, onRejected)
    },
  }
  return { sorgu, istek: () => istek }
}

/** Gerçekten beklemez; istenen süreleri kaydeder. */
function kayitliBekle() {
  const beklemeler: number[] = []
  const bekle: Bekle = (ms) => {
    beklemeler.push(ms)
    return Promise.resolve()
  }
  return { bekle, beklemeler }
}

describe('gecicidirMi: bu katmanda YALNIZ 57014 yeniden denenir (OPS kararı; kütüphane ağ ve 503\'ü kendisi dener)', () => {
  it('yarım işlemde kalmış havuz bağlantısı (25P02) geçicidir (ALT-381)', () => {
    expect(YARIM_ISLEM_KODU).toBe('25P02')
    expect(gecicidirMi({ message: 'current transaction is aborted, commands ignored until end of transaction block', code: '25P02' })).toBe(true)
  })

  it('statement timeout (57014) geçicidir', () => {
    expect(gecicidirMi(ZAMAN_ASIMI)).toBe(true)
    expect(gecicidirMi({ message: 'iptal edildi', code: '57014' })).toBe(true)
  })

  it.each([
    ['PGRST000 (veritabanına bağlanılamadı, HTTP 503): kütüphane dener', { message: 'Database client error. Retrying the connection.', code: 'PGRST000' }],
    ['PGRST001 (veritabanına bağlanılamadı, HTTP 503): kütüphane dener', { message: 'Could not connect with the database.', code: 'PGRST001' }],
    ['PGRST002 (şema önbelleği yüklenemedi, HTTP 503): kütüphane dener', { message: 'Could not query the database for the schema cache. Retrying.', code: 'PGRST002' }],
    ['ağ hatası (TypeError: fetch failed, kod boş): kütüphane dener', AG_HATASI],
    ['ağ hatası, kod tanımsız, neden iletinin içinde (ECONNRESET)', { message: 'request to https://x failed, reason: read ECONNRESET' }],
    ['ağ hatası, neden iletide küçük harfle (econnreset)', { message: 'socket hang up (econnreset)', code: '' }],
    ['yetki yok (42501)', YETKI_YOK],
    ['tekil sorguda birden çok satır (PGRST116)', { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' }],
    ['havuz bağlantı zaman aşımı (PGRST003)', { message: 'Timed out acquiring connection from the connection pool.', code: 'PGRST003' }],
    ['bağlantı hatası SQLSTATE 08006', { message: 'connection failure', code: '08006' }],
    ['benzersizlik ihlali (23505)', { message: 'duplicate key value', code: '23505' }],
    ['kolon yok (42703)', { message: 'column does not exist', code: '42703' }],
    ['gövdesi JSON olmayan 502 (kod yok)', { message: '<html>Bad gateway</html>' }],
    ['gövdesi JSON olmayan 504 (kod yok)', { message: '<html>Gateway Time-out</html>' }],
    ['boş ileti', { message: '' }],
  ] satisfies Array<[string, KatalogHataKaynagi]>)('geçici SAYILMAZ: %s', (_ad, hata) => {
    expect(gecicidirMi(hata)).toBe(false)
  })
})

describe('rastgelePayliBekleme (ALT-381)', () => {
  it('taban süre korunur: rastgele 0 iken tam taban, 1 iken taban + oran', () => {
    expect(rastgelePayliBekleme(250, () => 0)).toBe(250)
    expect(rastgelePayliBekleme(750, () => 1)).toBe(750 + Math.round(750 * RASTGELE_PAY_ORANI))
  })

  it('hiçbir rastgele değerde tabandan az ve tavandan çok olmaz', () => {
    for (const r of [0, 0.1, 0.5, 0.999]) {
      const sonuc = rastgelePayliBekleme(250, () => r)
      expect(sonuc).toBeGreaterThanOrEqual(250)
      expect(sonuc).toBeLessThanOrEqual(250 + Math.round(250 * RASTGELE_PAY_ORANI))
    }
  })
})

describe('yeniden deneme sabitleri', () => {
  it('en çok iki yeniden deneme (toplam üç çağrı), bekleme 250 ms sonra 750 ms ve artan', () => {
    expect(YENIDEN_DENEME_BEKLEMELERI_MS).toEqual([250, 750])
    expect(EN_COK_YENIDEN_DENEME).toBe(2)
    const [ilk, ikinci] = YENIDEN_DENEME_BEKLEMELERI_MS
    expect(ilk).toBeLessThan(ikinci)
  })
})

describe('dayanikliOku', () => {
  it('25P02 (yarım işlemde kalmış havuz bağlantısı) bir kez gelirse ikinci denemede başarı döner: çağrı sayısı 2, tek bekleme (250 ms)', async () => {
    const { sorgu, istek } = sayanSorgu([hatali({ message: 'current transaction is aborted, commands ignored until end of transaction block', code: '25P02' }), BASARI])
    const { bekle, beklemeler } = kayitliBekle()
    expect(await dayanikliOku(sorgu, bekle)).toBe(BASARI)
    expect(istek()).toBe(2)
    expect(beklemeler).toEqual([250])
  })

  it('57014 bir kez gelirse ikinci denemede başarı döner: çağrı sayısı 2, tek bekleme (250 ms)', async () => {
    const { sorgu, istek } = sayanSorgu([hatali(ZAMAN_ASIMI), BASARI])
    const { bekle, beklemeler } = kayitliBekle()
    expect(await dayanikliOku(sorgu, bekle)).toBe(BASARI)
    expect(istek()).toBe(2)
    expect(beklemeler).toEqual([250])
  })

  it('57014 üç kez gelirse denemeler tükenir: son hatalı yanıt döner, çağrı sayısı 3, beklemeler 250 ve 750', async () => {
    const son = hatali(ZAMAN_ASIMI)
    const { sorgu, istek } = sayanSorgu([hatali(ZAMAN_ASIMI), hatali(ZAMAN_ASIMI), son])
    const { bekle, beklemeler } = kayitliBekle()
    expect(await dayanikliOku(sorgu, bekle)).toBe(son)
    expect(istek()).toBe(3)
    expect(beklemeler).toEqual([250, 750])
  })

  it('kalıcı 57014 dördüncü çağrıyı yapmaz', async () => {
    const { sorgu, istek } = sayanSorgu([hatali(ZAMAN_ASIMI)])
    await dayanikliOku(sorgu, kayitliBekle().bekle)
    expect(istek()).toBe(1 + EN_COK_YENIDEN_DENEME)
  })

  it('geçici sayılmayan hata (42501) ilk denemede döner: çağrı sayısı 1, bekleme yok', async () => {
    const { sorgu, istek } = sayanSorgu([hatali(YETKI_YOK), BASARI])
    const { bekle, beklemeler } = kayitliBekle()
    expect((await dayanikliOku(sorgu, bekle)).error).toEqual(YETKI_YOK)
    expect(istek()).toBe(1)
    expect(beklemeler).toEqual([])
  })

  // OPS kararı: ağ hatası ve 503 (PGRST000/001/002) kütüphanenin kendi yeniden denemesindedir; bu katman onları İKİNCİ KAT olarak
  // tekrarlamaz (kesintide yalnız bekleme eklerdi). Kütüphanenin onları denediği `yeniden-deneme.test.ts` kontratında kilitlidir.
  it('ağ hatası bu katmanda yeniden denenmez: çağrı sayısı 1, bekleme yok (sonraki başarı hiç görülmez)', async () => {
    const hata = hatali(AG_HATASI)
    const { sorgu, istek } = sayanSorgu([hata, BASARI])
    const { bekle, beklemeler } = kayitliBekle()
    expect(await dayanikliOku(sorgu, bekle)).toBe(hata)
    expect(istek()).toBe(1)
    expect(beklemeler).toEqual([])
  })

  it.each(PGRST_BAGLANTI_KODLARI)('PostgREST bağlantı kodu %s (503) bu katmanda yeniden denenmez: çağrı sayısı 1, bekleme yok', async (kod) => {
    const hata = hatali({ message: 'bağlantı', code: kod })
    const { sorgu, istek } = sayanSorgu([hata, BASARI])
    const { bekle, beklemeler } = kayitliBekle()
    expect(await dayanikliOku(sorgu, bekle)).toBe(hata)
    expect(istek()).toBe(1)
    expect(beklemeler).toEqual([])
  })

  it('beklemeler ARTAR: ikinci bekleme birinciden büyüktür', async () => {
    const { sorgu } = sayanSorgu([hatali(ZAMAN_ASIMI), hatali(ZAMAN_ASIMI), BASARI])
    const { bekle, beklemeler } = kayitliBekle()
    await dayanikliOku(sorgu, bekle)
    expect(beklemeler).toHaveLength(2)
    const [birinci, ikinci] = beklemeler
    expect(birinci).toBeLessThan(ikinci ?? 0)
  })

  it('ilk denemede başarı: tek çağrı, bekleme yok', async () => {
    const { sorgu, istek } = sayanSorgu([BASARI])
    const { bekle, beklemeler } = kayitliBekle()
    expect(await dayanikliOku(sorgu, bekle)).toBe(BASARI)
    expect(istek()).toBe(1)
    expect(beklemeler).toEqual([])
  })

  it('geçici hatadan sonra KALICI hata gelirse orada durur (üçüncü çağrı yok)', async () => {
    const kalici = hatali(YETKI_YOK)
    const { sorgu, istek } = sayanSorgu([hatali(ZAMAN_ASIMI), kalici, BASARI])
    expect(await dayanikliOku(sorgu, kayitliBekle().bekle)).toBe(kalici)
    expect(istek()).toBe(2)
  })

  it('beklenmedik istisna (sorgu reddedilir) yeniden denenmez ve yükselir', async () => {
    let istek = 0
    const sorgu: PromiseLike<Yanit> = {
      then<A = Yanit, B = never>(
        _onFulfilled?: ((deger: Yanit) => A | PromiseLike<A>) | null,
        onRejected?: ((neden: unknown) => B | PromiseLike<B>) | null,
      ): PromiseLike<A | B> {
        istek += 1
        return Promise.reject(new Error('beklenmedik')).then(undefined, onRejected)
      },
    }
    await expect(dayanikliOku(sorgu, kayitliBekle().bekle)).rejects.toThrow('beklenmedik')
    expect(istek).toBe(1)
  })
})

describe('listeOku ve tekilOku: yeniden dene, sonra KatalogOkumaHatasi', () => {
  it('57014 üç kez gelirse KatalogOkumaHatasi fırlatır (tablo ve kod ile); çağrı sayısı 3', async () => {
    const { sorgu, istek } = sayanSorgu([hatali(ZAMAN_ASIMI)])
    const hata = await listeOku('katalog_marka', sorgu, kayitliBekle().bekle).then(() => null, (h: unknown) => h)
    expect(hata).toBeInstanceOf(KatalogOkumaHatasi)
    expect(hata).toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_marka', kod: '57014' })
    expect(istek()).toBe(3)
  })

  it('başka kod (42501) ilk denemede KatalogOkumaHatasi fırlatır; ikinci çağrı yapılmaz', async () => {
    const { sorgu, istek } = sayanSorgu([hatali(YETKI_YOK), BASARI])
    const { bekle, beklemeler } = kayitliBekle()
    await expect(tekilOku('katalog_marka', sorgu, bekle)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_marka', kod: '42501' })
    expect(istek()).toBe(1)
    expect(beklemeler).toEqual([])
  })

  it('57014 bir kez gelirse satırlar döner (liste) ve satır döner (tekil)', async () => {
    const liste = sayanSorgu([hatali(ZAMAN_ASIMI), { data: [{ id: 'a' }, { id: 'b' }], error: null }])
    expect(await listeOku('katalog_marka', liste.sorgu, kayitliBekle().bekle)).toEqual([{ id: 'a' }, { id: 'b' }])
    expect(liste.istek()).toBe(2)
    const tekil = sayanSorgu<{ id: string }>([hatali(ZAMAN_ASIMI), { data: { id: 'a' }, error: null }])
    expect(await tekilOku('katalog_marka', tekil.sorgu, kayitliBekle().bekle)).toEqual({ id: 'a' })
    expect(tekil.istek()).toBe(2)
  })

  it('veri yoksa hata değildir: liste boş dizi, tekil null; yeniden deneme yok', async () => {
    const liste = sayanSorgu([{ data: null, error: null }])
    expect(await listeOku('katalog_marka', liste.sorgu, kayitliBekle().bekle)).toEqual([])
    expect(liste.istek()).toBe(1)
    const tekil = sayanSorgu<{ id: string }>([{ data: null, error: null }])
    expect(await tekilOku('katalog_marka', tekil.sorgu, kayitliBekle().bekle)).toBeNull()
    expect(tekil.istek()).toBe(1)
  })
})
