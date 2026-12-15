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
// supabase-js'in ağ hatası için GERÇEKTE döndürdüğü şekil (yerel sunucuda ölçüldü, postgrest-js 2.120.0): kod boş, ileti sabit,
// neden `details` içinde.
const AG_KOPTU = { message: 'TypeError: fetch failed', code: '', details: 'TypeError: fetch failed\n\nCaused by: Error: read ECONNRESET (ECONNRESET)' }

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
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

  it('geçici bağlantı hatası (ağ koptu) bir kez gelirse ikinci denemede sonuç döner', async () => {
    const { istemci, istekler } = sahteVeritabani({
      tablolar: { katalog_marka: [MARKA] },
      gecicihatalar: { katalog_marka: [AG_KOPTU] },
    })
    const sonuc = await zamanla(markaListesi(istemci))
    expect(sonuc.map((m) => m.kod)).toEqual(['vortice'])
    expect(istekler).toHaveLength(2)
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

  function istemciKur(yanitlar: ReadonlyArray<() => Response>) {
    let sira = 0
    const istekler: string[] = []
    const sahteFetch = (girdi: string | URL | Request): Promise<Response> => {
      istekler.push(String(girdi instanceof Request ? girdi.url : girdi))
      const yanit = yanitlar[Math.min(sira, yanitlar.length - 1)]
      sira += 1
      if (yanit === undefined) throw new Error('sahte fetch: yanıt tanımlı değil')
      return Promise.resolve(yanit())
    }
    const istemci = createClient('http://localhost:54321', 'anon-test-anahtari', {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: sahteFetch },
    })
    return { istemci, istekler }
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

  it('kalıcı 57014 gerçek kurucuyla üç istekte biter ve son yanıt hata olarak döner', async () => {
    const { istemci, istekler } = istemciKur([zamanAsimiYaniti])
    const yanit = await dayanikliOku(istemci.from('katalog_marka').select('id'), () => Promise.resolve())
    expect(yanit.error?.code).toBe('57014')
    expect(istekler).toHaveLength(3)
  })
})
