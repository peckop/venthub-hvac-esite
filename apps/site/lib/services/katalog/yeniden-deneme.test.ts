// @vitest-environment node
import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KatalogOkumaHatasi } from './hata'
import { markaGetir, markaListesi } from './marka'
import { modelGetir } from './model'
import { ozellikSozlugu } from './ozellik'
import { dayanikliOku, EN_COK_YENIDEN_DENEME, YENIDEN_DENEME_BEKLEMELERI_MS } from './sorgu'
import { sahteVeritabani, type SatirVerisi } from './test-destek'

/**
 * Derleme okumasında sınırlı yeniden deneme (URN-199), SERVİS düzeyinde: kapı servis fonksiyonudur (`markaListesi`, `modelGetir`...),
 * sahte veritabanı onun altındadır. Olay: 14 Aralık 14:02-14:04 UTC prod migration penceresinde TEK sorgu 57014 (statement timeout)
 * verdi ve bütün derleme düştü; sorgu normalde ortalama 0,3 ms'dir. Beklemeler sahte zamanlayıcıyla geçer, test gerçekten beklemez.
 * Sınıflandırma tablosu ve bekleme enjeksiyonu `sorgu.test.ts`tedir; burada davranış servis uçundan sınanır.
 */
const MARKA: SatirVerisi = { id: 'm-vortice', tenant_id: 'kiraci-1', kod: 'vortice', slug: 'vortice', ad: 'Vortice', sira: 1, durum: 'yayinda' }
const ZAMAN_ASIMI = { message: 'canceling statement due to statement timeout', code: '57014' }
// supabase-js'in ağ hatası için GERÇEKTE döndürdüğü şekil (yerel sunucuda ölçüldü, postgrest-js 2.120.0): kod boş, ileti sabit.
const AG_KOPTU = { message: 'TypeError: fetch failed', code: '' }
const PGRST002 = { message: 'Could not query the database for the schema cache. Retrying.', code: 'PGRST002' }

beforeEach(() => {
  vi.useFakeTimers()
  // Rastgele bekleme payı (ALT-381) bu dosyada sıfırlanır: beklemeler tam 250 ve 750 ms olarak ölçülür; pay sorgu.test.ts'te sınanır.
  vi.spyOn(Math, 'random').mockReturnValue(0)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

/**
 * Sahte zamanlayıcıyı ilerletip işi sonuçlandırır. İş de zamanlayıcı da `Promise.all` içinde başından beri izlenir: iş zaman
 * ilerlerken reddedilirse "işlenmemiş ret" olmaz, ret çağırana (`rejects`) gider.
 */
async function zamanla<T>(is: Promise<T>): Promise<T> {
  const [sonuc] = await Promise.all([is, vi.advanceTimersByTimeAsync(10_000)])
  return sonuc
}

describe('servis: geçici hatada yeniden deneme', () => {
  it('57014 bir kez gelirse ikinci denemede sonuç döner; toplam iki istek atılır', async () => {
    const { istemci, istekler } = sahteVeritabani({
      tablolar: { katalog_marka: [MARKA] },
      gecicihatalar: { katalog_marka: [ZAMAN_ASIMI] },
    })
    const sonuc = await zamanla(markaListesi(istemci))
    expect(sonuc.map((m) => m.kod)).toEqual(['vortice'])
    expect(istekler).toEqual(['katalog_marka', 'katalog_marka'])
  })

  it('57014 üç kez gelirse (denemeler tükenir) son hata KatalogOkumaHatasi olarak yükselir; toplam üç istek', async () => {
    const { istemci, istekler } = sahteVeritabani({
      tablolar: { katalog_marka: [MARKA] },
      gecicihatalar: { katalog_marka: [ZAMAN_ASIMI, ZAMAN_ASIMI, ZAMAN_ASIMI] },
    })
    const hata = await zamanla(markaListesi(istemci).then(() => null, (h: unknown) => h))
    expect(hata).toBeInstanceOf(KatalogOkumaHatasi)
    expect(hata).toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_marka', kod: '57014' })
    expect(istekler).toHaveLength(1 + EN_COK_YENIDEN_DENEME)
    expect(istekler).toHaveLength(3)
  })

  it('kalıcı 57014 (her çalıştırmada) de üçüncü denemede KatalogOkumaHatasi verir; sonsuz döngü yoktur', async () => {
    const { istemci, istekler } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_marka: ZAMAN_ASIMI } })
    await expect(zamanla(markaListesi(istemci))).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_marka', kod: '57014' })
    expect(istekler).toHaveLength(3)
  })

  // OPS kararı (URN-199): ağ hatası ve 503 (PGRST000/001/002) kütüphanenin kendi yeniden denemesindedir; bu katmanda İKİNCİ KAT yoktur.
  // `istekler` bu katmanın attığı sorgu sayısıdır (sahte veritabanı kütüphanenin kendi denemelerini taklit ETMEZ); kütüphanenin onları
  // gerçekten denediği aşağıdaki kontrat bölümünde GERÇEK supabase-js ile kilitlidir.
  it('ağ hatası bu katmanda yeniden denenmez: KatalogOkumaHatasi ilk denemede yükselir, tek istek', async () => {
    const { istemci, istekler } = sahteVeritabani({
      tablolar: { katalog_marka: [MARKA] },
      gecicihatalar: { katalog_marka: [AG_KOPTU] },
    })
    // Zamanlayıcı İLERLETİLMEZ: yeniden deneme olsaydı bekleme yüzünden söz bu satırda asılı kalırdı.
    await expect(markaListesi(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_marka', kod: '' })
    expect(istekler).toHaveLength(1)
  })

  it.each(['PGRST000', 'PGRST001', 'PGRST002'])('PostgREST bağlantı kodu %s (503) bu katmanda yeniden denenmez: tek istek', async (kod) => {
    const { istemci, istekler } = sahteVeritabani({
      tablolar: { katalog_marka: [MARKA] },
      gecicihatalar: { katalog_marka: [{ ...PGRST002, code: kod }] },
    })
    await expect(markaListesi(istemci)).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_marka', kod })
    expect(istekler).toHaveLength(1)
  })

  it('geçici sayılmayan hata (42501 yetki yok) İLK denemede yükselir; ikinci istek atılmaz ve beklenmez', async () => {
    const { istemci, istekler } = sahteVeritabani({ tablolar: {}, hatalar: { katalog_marka: { message: 'izin yok', code: '42501' } } })
    // Zamanlayıcı İLERLETİLMEZ: yeniden deneme olsaydı bekleme yüzünden söz bu satırda asılı kalırdı.
    await expect(markaGetir(istemci, 'vortice')).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_marka', kod: '42501' })
    expect(istekler).toHaveLength(1)
  })

  it('tekil okumada PGRST116 (birden çok satır) kalıcı hatadır: tek istek', async () => {
    const { istemci, istekler } = sahteVeritabani({
      tablolar: { katalog_model: [] },
      hatalar: { katalog_model: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } },
    })
    await expect(modelGetir(istemci, 'VRT-1')).rejects.toMatchObject({ name: 'KatalogOkumaHatasi', tablo: 'katalog_model', kod: 'PGRST116' })
    expect(istekler).toHaveLength(1)
  })

  it('hata sonrası boş sonuç hata değildir: boş katalog ilk denemede boş dizi verir (yeniden deneme yok)', async () => {
    const { istemci, istekler } = sahteVeritabani({ tablolar: {} })
    expect(await markaListesi(istemci)).toEqual([])
    expect(istekler).toHaveLength(1)
  })

  it('beklemeler artar ve gerçek zamanlayıcıdan geçer: ikinci istek 250 ms, üçüncüsü ondan 750 ms sonra', async () => {
    const [ilk, ikinci] = YENIDEN_DENEME_BEKLEMELERI_MS
    expect(ilk).toBe(250)
    expect(ikinci).toBe(750)
    const { istemci, istekler } = sahteVeritabani({
      tablolar: { katalog_marka: [MARKA] },
      gecicihatalar: { katalog_marka: [ZAMAN_ASIMI, ZAMAN_ASIMI] },
    })
    const is = markaListesi(istemci)
    await vi.advanceTimersByTimeAsync(0)
    expect(istekler).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(249)
    expect(istekler).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(istekler).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(749)
    expect(istekler).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(istekler).toHaveLength(3)
    expect((await is).map((m) => m.kod)).toEqual(['vortice'])
  })

  it('paralel özellik sözlüğünde yalnız geçici hata veren sorgu kendini tekrarlar; diğerleri bir kez çalışır', async () => {
    const { istemci, istekler } = sahteVeritabani({
      tablolar: { katalog_ozellik_grup: [], katalog_ozellik: [], katalog_ozellik_deger: [] },
      gecicihatalar: { katalog_ozellik: [ZAMAN_ASIMI] },
    })
    const sozluk = await zamanla(ozellikSozlugu(istemci))
    expect(sozluk).toEqual({ gruplar: [], ozellikler: [], degerler: [] })
    expect([...istekler].sort()).toEqual(['katalog_ozellik', 'katalog_ozellik', 'katalog_ozellik_deger', 'katalog_ozellik_grup'])
  })
})

/**
 * KONTRAT: yeniden deneme, sorgu kurucusunu doğrudan yeniden await eder; bu, supabase-js'in her await'te yeni HTTP isteği atmasına
 * dayanır (postgrest-js 2.120.0 `PostgrestBuilder.then`: her çağrıda yeni `fetch`, sonuç saklanmaz; yerelde ölçüldü). Burada GERÇEK
 * supabase-js ve sahte `fetch` ile kilitlenir: kütüphane bir gün sonucu önbelleğe alırsa ya da `then` tek seferlik olursa, yeniden
 * deneme sessizce aynı hatayı tekrar okur ve bu test kırmızı verir.
 */
describe('kontrat: gerçek supabase-js sorgu kurucusu her await’te yeni istek atar', () => {
  // Gerçek kütüphane akış okur (`Response.text`); sahte zamanlayıcı yalnız servis testleri içindir.
  beforeEach(() => {
    vi.useRealTimers()
  })

  /** Sahte fetch'in sıradaki adımı: yanıt üretir ya da (Error ise) ağ hatasıyla reddeder; adımlar bitince sonuncuyu tekrarlar. */
  function istemciKur(yanitlar: ReadonlyArray<() => Response | Error>) {
    let sira = 0
    const istekler: string[] = []
    const sinyaller: Array<AbortSignal | null | undefined> = []
    const sahteFetch = (girdi: string | URL | Request, init?: RequestInit): Promise<Response> => {
      istekler.push(String(girdi instanceof Request ? girdi.url : girdi))
      sinyaller.push(init?.signal)
      const yanit = yanitlar[Math.min(sira, yanitlar.length - 1)]
      sira += 1
      if (yanit === undefined) throw new Error('sahte fetch: yanıt tanımlı değil')
      const sonuc = yanit()
      return sonuc instanceof Error ? Promise.reject(sonuc) : Promise.resolve(sonuc)
    }
    const istemci = createClient('http://localhost:54321', 'anon-test-anahtari', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: sahteFetch },
    })
    return { istemci, istekler, sinyaller }
  }

  const zamanAsimiYaniti = () =>
    new Response(JSON.stringify({ code: '57014', message: 'canceling statement due to statement timeout', details: null, hint: null }), {
      status: 500,
      headers: { 'content-type': 'application/json' },
    })
  const basariYaniti = () => new Response(JSON.stringify([{ id: 'm-1' }]), { status: 200, headers: { 'content-type': 'application/json' } })

  it('aynı kurucu iki kez await edilince iki HTTP isteği gider ve ikinci yanıt ilkini ezmez', async () => {
    const { istemci, istekler } = istemciKur([zamanAsimiYaniti, basariYaniti])
    const sorgu = istemci.from('katalog_marka').select('id')
    const birinci = await sorgu
    const ikinci = await sorgu
    expect(istekler).toHaveLength(2)
    expect(birinci.error?.code).toBe('57014')
    expect(ikinci.error).toBeNull()
    expect(ikinci.data).toEqual([{ id: 'm-1' }])
  })

  it('dayanikliOku gerçek kurucuyla 57014 sonrası başarıya ulaşır (iki istek); bekleme enjekte edildiği için beklenmez', async () => {
    const { istemci, istekler } = istemciKur([zamanAsimiYaniti, basariYaniti])
    const beklemeler: number[] = []
    const yanit = await dayanikliOku(istemci.from('katalog_marka').select('id'), (ms) => {
      beklemeler.push(ms)
      return Promise.resolve()
    })
    expect(yanit.error).toBeNull()
    expect(yanit.data).toEqual([{ id: 'm-1' }])
    expect(istekler).toHaveLength(2)
    expect(beklemeler).toEqual([250])
  })

  // Next 16 render içinde global fetch'i `createDedupeFetch` ile sarar: aynı istekte aynı GET'e (sinyalsiz) ilk yanıtın klonunu
  // döndürür, durum koduna bakmaz. Sinyalsiz yeniden deneme bu yüzden render içinde ilk 57014'ün kopyasını alırdı (URN-199 doğrulayıcı
  // ölçümü: Next createDedupeFetch + Flight render simülasyonu; sinyal verilince iki gerçek istek). Kapı: her HTTP isteği sinyal taşır
  // ve bizim her denememiz TAZE sinyal kullanır; kütüphanenin kendi denemeleri de sinyalli gider.
  it('her deneme taze bir sinyalle gider: Next istek tekilleştirmesi yeniden denemeyi ilk hatanın kopyasıyla karşılayamaz', async () => {
    const { istemci, istekler, sinyaller } = istemciKur([zamanAsimiYaniti, zamanAsimiYaniti, basariYaniti])
    const yanit = await dayanikliOku(istemci.from('katalog_model').select('id').eq('sku', 'x').maybeSingle(), () => Promise.resolve())
    expect(yanit.error).toBeNull()
    expect(istekler).toHaveLength(3)
    expect(sinyaller.every((s) => s instanceof AbortSignal && !s.aborted)).toBe(true)
    expect(new Set(sinyaller).size).toBe(3)
  })

  it('kütüphanenin kendi yeniden denemesi de sinyalli gider (503 bir kez, sonra başarı)', async () => {
    const hizmetYok = () =>
      new Response(JSON.stringify({ code: 'PGRST002', message: 'Could not query the database for the schema cache', details: null, hint: null }), {
        status: 503,
        headers: { 'content-type': 'application/json', 'retry-after': '0' },
      })
    const { istemci, istekler, sinyaller } = istemciKur([hizmetYok, basariYaniti])
    const yanit = await dayanikliOku(istemci.from('katalog_marka').select('id'), () => Promise.resolve())
    expect(yanit.error).toBeNull()
    expect(istekler).toHaveLength(2)
    expect(sinyaller.every((s) => s instanceof AbortSignal)).toBe(true)
  })

  it('kalıcı 57014 gerçek kurucuyla üç istekte biter ve son yanıt hata olarak döner', async () => {
    const { istemci, istekler } = istemciKur([zamanAsimiYaniti])
    const yanit = await dayanikliOku(istemci.from('katalog_marka').select('id'), () => Promise.resolve())
    expect(yanit.error?.code).toBe('57014')
    expect(istekler).toHaveLength(3)
  })

  /**
   * KÜTÜPHANENİN KENDİ YENİDEN DENEMESİ (OPS kararı: bu katman yalnız 57014 dener, ağ hatası ve 503 kütüphanede kalır). postgrest-js
   * 2.120.0 `fetchWithRetry`: GET'te fetch reddi ve HTTP 503/520, 1, 2, 4 sn arayla 3 kez yeniden denenir (503'te `Retry-After`'a uyar);
   * 57014 (HTTP 500) DENENMEZ. Burada gerçek supabase-js ve sahte fetch ile kilitlenir: kütüphane bu davranışı bırakırsa (ya da
   * sürüm yükseltmesiyle değiştirirse) bu bölüm kırmızı verir ve "yalnız 57014" kararı yeniden düşünülür. `kutuphaneIstegi` kütüphanenin
   * attığı HTTP istek sayısıdır; `bizAwait` bu katmanın sorguyu kaç kez beklediğidir (deneme sayacımız: hep 1).
   */
  function sayanSorgu<T>(sorgu: PromiseLike<T>) {
    let awaitSayisi = 0
    const sarili: PromiseLike<T> = {
      then<A = T, B = never>(
        onFulfilled?: ((deger: T) => A | PromiseLike<A>) | null,
        onRejected?: ((neden: unknown) => B | PromiseLike<B>) | null,
      ): PromiseLike<A | B> {
        awaitSayisi += 1
        return sorgu.then(onFulfilled, onRejected)
      },
    }
    return { sarili, bizAwait: () => awaitSayisi }
  }

  const baglantiYaniti503 = () =>
    new Response(JSON.stringify({ code: 'PGRST002', message: 'Could not query the database for the schema cache. Retrying.', details: null, hint: null }), {
      status: 503,
      // `Retry-After: 0` kütüphanenin beklemesini 0 yapar (başlık yoksa 1, 2, 4 sn).
      headers: { 'content-type': 'application/json', 'retry-after': '0' },
    })
  const agKoptu = () => new TypeError('fetch failed', { cause: Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }) })

  it('503 (PGRST002): kütüphane KENDİSİ dener (kalıcı 503 = 4 HTTP isteği), bu katman tek await yapar ve beklemez', async () => {
    const { istemci, istekler } = istemciKur([baglantiYaniti503])
    const { sarili, bizAwait } = sayanSorgu(istemci.from('katalog_marka').select('id'))
    const beklemeler: number[] = []
    const yanit = await dayanikliOku(sarili, (ms) => {
      beklemeler.push(ms)
      return Promise.resolve()
    })
    expect(yanit.error?.code).toBe('PGRST002')
    expect(istekler).toHaveLength(4)
    expect(bizAwait()).toBe(1)
    expect(beklemeler).toEqual([])
  })

  it('503 bir kez gelirse kütüphane ikinci HTTP isteğiyle başarıyı yakalar; bu katman yine tek await', async () => {
    const { istemci, istekler } = istemciKur([baglantiYaniti503, basariYaniti])
    const { sarili, bizAwait } = sayanSorgu(istemci.from('katalog_marka').select('id'))
    const yanit = await dayanikliOku(sarili, () => Promise.resolve())
    expect(yanit.error).toBeNull()
    expect(yanit.data).toEqual([{ id: 'm-1' }])
    expect(istekler).toHaveLength(2)
    expect(bizAwait()).toBe(1)
  })

  it('ağ hatası (fetch reddi): kütüphane KENDİSİ dener (kalıcı hata = 4 HTTP isteği), bu katman tek await yapar ve beklemez', async () => {
    vi.useFakeTimers() // kütüphanenin kendi beklemesi 1 + 2 + 4 sn: sahte zamanlayıcıyla geçer
    const { istemci, istekler } = istemciKur([agKoptu])
    const { sarili, bizAwait } = sayanSorgu(istemci.from('katalog_marka').select('id'))
    const beklemeler: number[] = []
    const [yanit] = await Promise.all([
      dayanikliOku(sarili, (ms) => {
        beklemeler.push(ms)
        return Promise.resolve()
      }),
      vi.advanceTimersByTimeAsync(10_000),
    ])
    expect(yanit.error).toMatchObject({ code: '', message: 'TypeError: fetch failed' })
    expect(istekler).toHaveLength(4)
    expect(bizAwait()).toBe(1)
    expect(beklemeler).toEqual([])
  })

  it('ağ hatası bir kez gelirse kütüphane ikinci HTTP isteğiyle başarıyı yakalar; bu katman yine tek await', async () => {
    vi.useFakeTimers()
    const { istemci, istekler } = istemciKur([agKoptu, basariYaniti])
    const { sarili, bizAwait } = sayanSorgu(istemci.from('katalog_marka').select('id'))
    const [yanit] = await Promise.all([dayanikliOku(sarili, () => Promise.resolve()), vi.advanceTimersByTimeAsync(10_000)])
    expect(yanit.error).toBeNull()
    expect(yanit.data).toEqual([{ id: 'm-1' }])
    expect(istekler).toHaveLength(2)
    expect(bizAwait()).toBe(1)
  })

  it('57014 (HTTP 500) kütüphanede DENENMEZ: bu katman yalnız onun için vardır (kalıcı 57014 = 3 bizim await, 3 HTTP isteği)', async () => {
    const { istemci, istekler } = istemciKur([zamanAsimiYaniti])
    const { sarili, bizAwait } = sayanSorgu(istemci.from('katalog_marka').select('id'))
    await dayanikliOku(sarili, () => Promise.resolve())
    // Kütüphane kendi başına olsaydı 1 istek olurdu; 3'e çıkaran bu katmandır (her await bir istek, kütüphane içinde ek deneme yok).
    expect(bizAwait()).toBe(3)
    expect(istekler).toHaveLength(3)
  })
})
