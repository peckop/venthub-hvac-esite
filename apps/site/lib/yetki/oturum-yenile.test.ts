// @vitest-environment node
import { createClient } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { oranDeposuKur } from './oran-siniri'
import { cerezdekiOturum } from './oturum-cerezi'
import {
  AUTH_TOKEN_SAATLIK_SINIR,
  oturumuYenile,
  oturumYenilemeDurumunuSifirla,
  ucustakiYenilemeSayisi,
  YENILEME_GENEL_SINIRI,
  YENILEME_SINIRI,
  type YenilemeSonucu,
} from './oturum-yenile'
import { ANAHTAR, ANON_ANAHTAR, hataYaniti, jwt, oturumCerezleri, SUPABASE_URL, yenilemeYaniti } from './test-destegi/oturum'

// Gerçek saat: SDK kalan ömrü kendi `Date.now()`'ına göre hesaplar; sahte tarih SDK'yı "belirteç taze" sanırtır.
const SIMDI = Math.floor(Date.now() / 1000)

// Uyarı günlükleri (sınır, zaman aşımı) test çıktısını doldurmasın; çağrıldıkları ayrıca ölçülür.
vi.mock('@/lib/tazeleme/gunluk', () => ({ gunluk: vi.fn() }))
const taban = { supabaseUrl: SUPABASE_URL, anahtar: ANON_ANAHTAR, simdiSn: () => Math.floor(Date.now() / 1000), sinirla: () => ({ izin: true, kalan: 9, retryAfterSn: 0 }) }

function baslik(ip = '203.0.113.7'): Headers {
  return new Headers({ 'x-real-ip': ip })
}

function sahteFetch(...yanitlar: Array<Response | Error | 'asili'>) {
  const cagrilar: string[] = []
  const f = vi.fn(async (girdi: RequestInfo | URL) => {
    cagrilar.push(String(girdi))
    const sira = cagrilar.length - 1
    const yanit = yanitlar[Math.min(sira, yanitlar.length - 1)]
    if (yanit === 'asili') return new Promise<Response>(() => undefined)
    if (yanit instanceof Error) throw yanit
    return (yanit as Response).clone()
  }) as unknown as typeof globalThis.fetch & { mock: { calls: unknown[][] } }
  return { f, cagrilar }
}

function degeri(sonuc: YenilemeSonucu) {
  return sonuc.yazilacaklar
}

beforeEach(() => oturumYenilemeDurumunuSifirla())

describe('oturumuYenile · ağ çağrısı yapılmayan durumlar', () => {
  it('çerez yok: hiçbir şey, Auth çağrısı yok', async () => {
    const { f } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const s = await oturumuYenile({ cerezler: [], basliklar: baslik() }, { ...taban, fetch: f })
    expect(s.tur).toBe('gerekmedi')
    expect(f).not.toHaveBeenCalled()
  })

  it('belirteç taze (eşik ve üstü): çağrı yok', async () => {
    const { f } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const s = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI + 150 }), basliklar: baslik() }, { ...taban, fetch: f })
    expect(s.tur).toBe('gerekmedi')
    expect(f).not.toHaveBeenCalled()
  })

  it('Supabase adresi yok ya da ortam geçersiz: anonim devam, çağrı yok', async () => {
    const { f } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const girdi = { cerezler: oturumCerezleri({ exp: SIMDI + 10 }), basliklar: baslik() }
    expect((await oturumuYenile(girdi, { ...taban, supabaseUrl: undefined, fetch: f })).tur).toBe('gerekmedi')
    const s = await oturumuYenile(girdi, { ...taban, anahtar: '', fetch: f })
    expect(s).toMatchObject({ tur: 'atlandi', neden: 'ortam' })
    expect(f).not.toHaveBeenCalled()
  })
})

describe('oturumuYenile · başarılı yenileme', () => {
  it('eşik ile SDK payı arasında (100 sn kalan): refreshSession TEK çağrı, yeni oturum çerezi', async () => {
    const { f, cagrilar } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const s = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI + 100 }), basliklar: baslik() }, { ...taban, fetch: f })
    expect(s.tur).toBe('yenilendi')
    expect(cagrilar).toHaveLength(1)
    expect(cagrilar[0]).toContain('grant_type=refresh_token')
    const yeni = cerezdekiOturum(degeri(s).map((c) => ({ name: c.name, value: c.value })), ANAHTAR)
    expect(yeni?.yenilemeBelirteci).toBe('yenileme-2')
    expect(degeri(s)[0]?.options).toMatchObject({ path: '/', sameSite: 'lax', maxAge: 400 * 24 * 60 * 60 })
  })

  it('SDK payı içinde (30 sn kalan): getSession TEK çağrı yapar (çift yenileme yok)', async () => {
    const { f, cagrilar } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const s = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI + 30 }), basliklar: baslik() }, { ...taban, fetch: f })
    expect(s.tur).toBe('yenilendi')
    expect(cagrilar).toHaveLength(1)
  })

  it('süresi çoktan dolmuş belirteç (1 saat önce): yine tek çağrı ve yeni oturum', async () => {
    const { f, cagrilar } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const s = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI - 3600 }), basliklar: baslik() }, { ...taban, fetch: f })
    expect(s.tur).toBe('yenilendi')
    expect(cagrilar).toHaveLength(1)
  })

  it('çok parçalı eski çerez: yeni çerez yazılır, artan eski parça silinir', async () => {
    const { f } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const s = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI + 100, parcali: true }), basliklar: baslik() }, { ...taban, fetch: f })
    expect(s.tur).toBe('yenilendi')
    const adlar = degeri(s).map((c) => c.name)
    expect(adlar).toContain(ANAHTAR)
    const silinen = degeri(s).find((c) => c.name === `${ANAHTAR}.1`)
    expect(silinen).toMatchObject({ value: '', options: { maxAge: 0 } })
  })

  it('SDK eşiği ÖLÇÜSÜ: payın (90 sn) dışındaki belirteci SDK kendisi yenilemez, payın içindekini yeniler (eşik 120 > pay)', async () => {
    for (const [kalan, beklenen] of [[100, 0], [80, 1]] as const) {
      const { f } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
      const gercekSimdi = Math.floor(Date.now() / 1000)
      const istemci = createClient(SUPABASE_URL, ANON_ANAHTAR, {
        global: { fetch: f },
        auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storage: { getItem: () => JSON.stringify({ access_token: jwt(gercekSimdi + kalan), refresh_token: 'r', expires_at: gercekSimdi + kalan, expires_in: 3600, token_type: 'bearer', user: { id: 'k' } }), setItem: () => undefined, removeItem: () => undefined } },
      })
      await istemci.auth.getSession()
      expect(f, `${kalan} sn kalan`).toHaveBeenCalledTimes(beklenen)
    }
  })
})

describe('oturumuYenile · hata yolları: çerez yalnız kesin retlerde silinir', () => {
  // Süresi dolmuş belirteç: SDK, yenileme hatasını ancak oturum gerçekten bitmişse yüzeye çıkarır (kalan ömür varken hatayı gizleyip eski oturumu verir).
  const girdi = () => ({ cerezler: oturumCerezleri({ exp: SIMDI - 5 }), basliklar: baslik() })

  it.each(['refresh_token_not_found', 'refresh_token_already_used', 'session_not_found'])('%s: oturum çerezleri silinir', async (kod) => {
    const { f } = sahteFetch(hataYaniti(400, kod))
    const s = await oturumuYenile(girdi(), { ...taban, fetch: f })
    expect(s.tur).toBe('temizlendi')
    expect(degeri(s)).toEqual([{ name: ANAHTAR, value: '', options: expect.objectContaining({ maxAge: 0, path: '/' }) }])
  })

  it.each([
    ['429 hız sınırı', hataYaniti(429, 'over_request_rate_limit')],
    ['500 sunucu hatası', hataYaniti(500, 'unexpected_failure')],
    ['503 kullanılamıyor', hataYaniti(503, 'unexpected_failure')],
  ])('%s: çerez SİLİNMEZ, hiçbir çerez yazılmaz, anonim devam', async (_ad, yanit) => {
    const { f } = sahteFetch(yanit)
    // SDK 5xx'te yeniden dener; kısa üst süre yalnız testi hızlandırır (sonuç "atlandı" olur, neden değişebilir).
    const s = await oturumuYenile(girdi(), { ...taban, fetch: f, zamanAsimiMs: 150 })
    expect(s.tur).toBe('atlandi')
    expect(s.yazilacaklar).toEqual([])
  })

  it('429: sebep "geçici hata" olarak günlüğe yazılır (kesin ret sınıfında değil)', async () => {
    const { f } = sahteFetch(hataYaniti(429, 'over_request_rate_limit'))
    const s = await oturumuYenile(girdi(), { ...taban, fetch: f })
    expect(s).toMatchObject({ tur: 'atlandi', neden: 'gecici-hata' })
  })

  it('atlanan yenileme SEBEP ve SÜRE ile günlüğe yazılır; belirteç ve kişisel veri yazılmaz (ALT-292)', async () => {
    const { gunluk } = await import('@/lib/tazeleme/gunluk')
    vi.mocked(gunluk).mockClear()
    const { f } = sahteFetch('asili')
    await oturumuYenile(girdi(), { ...taban, fetch: f, zamanAsimiMs: 20 })
    const satir = vi.mocked(gunluk).mock.calls.find((c) => c[1] === 'oturum-yenile-atlandi')
    expect(satir?.[0]).toBe('uyari')
    expect(satir?.[2]).toMatchObject({ neden: 'zaman-asimi', sureMs: expect.any(Number) })
    expect(Object.keys(satir?.[2] ?? {}).sort()).toEqual(['neden', 'sdkPayinda', 'sureMs'])
  })

  it('ağ hatası (fetch fırlatır): çerez silinmez', async () => {
    const { f } = sahteFetch(new TypeError('ağ yok'))
    const s = await oturumuYenile(girdi(), { ...taban, fetch: f, zamanAsimiMs: 150 })
    expect(s).toMatchObject({ tur: 'atlandi', yazilacaklar: [] })
  })

  it('zaman aşımı: çerez silinmez, geç gelen yanıt hiçbir şey yazmaz', async () => {
    const { f } = sahteFetch('asili')
    const s = await oturumuYenile(girdi(), { ...taban, fetch: f, zamanAsimiMs: 20 })
    expect(s).toMatchObject({ tur: 'atlandi', neden: 'zaman-asimi', yazilacaklar: [] })
  })
})

describe('oturumuYenile · oran sınırı (plan E1) ve eşzamanlılık', () => {
  it('sınır aşılırsa Auth çağrısı yapılmaz, çerez kalır', async () => {
    const { f } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const s = await oturumuYenile(
      { cerezler: oturumCerezleri({ exp: SIMDI + 10 }), basliklar: baslik() },
      { ...taban, fetch: f, sinirla: () => ({ izin: false, kalan: 0, retryAfterSn: 7 }) },
    )
    expect(s).toMatchObject({ tur: 'atlandi', neden: 'oran-siniri', yazilacaklar: [] })
    expect(f).not.toHaveBeenCalled()
  })

  it('yenilenemeyen ve SDK payı içindeki oturum: çerez aşağı akışa giden İSTEKTEN düşürülür (SDK sınırsız yenilemeyi kendi denemesin)', async () => {
    const { f } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const sinirda = { ...taban, fetch: f, sinirla: () => ({ izin: false, kalan: 0, retryAfterSn: 7 }) }
    const icinde = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI + 30, parcali: true }), basliklar: baslik() }, sinirda)
    expect(icinde).toMatchObject({ tur: 'atlandi', neden: 'oran-siniri', yazilacaklar: [], istektenDusur: [`${ANAHTAR}.0`, `${ANAHTAR}.1`] })
    // JWT exp ileride ama expires_at geçmişte: SDK yenilerdi; yine düşürülür.
    const celisen = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI + 3600, sdkExp: SIMDI - 5 }), basliklar: baslik() }, sinirda)
    expect(celisen).toMatchObject({ tur: 'atlandi', neden: 'oran-siniri', istektenDusur: [ANAHTAR] })
    // SDK payının DIŞINDA (100 sn kalan): SDK yenilemeyi kendisi başlatmaz, çerez olduğu gibi geçer.
    const disinda = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI + 100 }), basliklar: baslik() }, sinirda)
    expect(disinda).toMatchObject({ tur: 'atlandi', neden: 'oran-siniri' })
    expect(disinda).not.toHaveProperty('istektenDusur')
    expect(f).not.toHaveBeenCalled()
  })

  it('sahte süresi geçmiş çerezle 200 istek: gerçek sınırlayıcıyla Auth çağrısı en çok azami kadar', async () => {
    const depo = oranDeposuKur(1000)
    const sinirla = (basliklar: Headers) => depo.sinirla(YENILEME_SINIRI, basliklar)
    const { f } = sahteFetch(hataYaniti(400, 'refresh_token_not_found'))
    let sinirdan = 0
    for (let i = 0; i < 200; i++) {
      const s = await oturumuYenile(
        { cerezler: oturumCerezleri({ exp: SIMDI - 1000, yenileme: `sahte-${i}` }), basliklar: baslik('198.51.100.9') },
        { ...taban, fetch: f, sinirla },
      )
      if (s.tur === 'atlandi' && s.neden === 'oran-siniri') sinirdan++
    }
    expect(f).toHaveBeenCalledTimes(YENILEME_SINIRI.azami)
    expect(sinirdan).toBe(200 - YENILEME_SINIRI.azami)
  })

  it('başka IP kendi kovasını kullanır (bir IP diğerini engellemez)', async () => {
    const depo = oranDeposuKur(1000)
    const sinirla = (basliklar: Headers) => depo.sinirla(YENILEME_SINIRI, basliklar)
    const { f } = sahteFetch(hataYaniti(400, 'refresh_token_not_found'))
    for (let i = 0; i < YENILEME_SINIRI.azami + 5; i++) {
      await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI - 1, yenileme: `a-${i}` }), basliklar: baslik('198.51.100.9') }, { ...taban, fetch: f, sinirla })
    }
    const s = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI - 1, yenileme: 'b-1' }), basliklar: baslik('198.51.100.10') }, { ...taban, fetch: f, sinirla })
    expect(s.tur).toBe('temizlendi')
  })

  it('aynı yenileme belirteciyle eşzamanlı istekler TEK Auth çağrısını paylaşır, ikisi de yeni çerez alır', async () => {
    const { f } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const g = { cerezler: oturumCerezleri({ exp: SIMDI + 10 }), basliklar: baslik() }
    const [a, b] = await Promise.all([oturumuYenile(g, { ...taban, fetch: f }), oturumuYenile(g, { ...taban, fetch: f })])
    expect(f).toHaveBeenCalledTimes(1)
    expect([a.tur, b.tur]).toEqual(['yenilendi', 'yenilendi'])
    expect(ucustakiYenilemeSayisi()).toBe(0)
  })
})

describe('oturumuYenile · güvenlik incelemesi düzeltmeleri (E-2, Ö-1, Ö-2, Düşük 2)', () => {
  it('E-2: sınırlar Auth /token saatlik kovasının küçük payıdır (IP ≤ site geneli; toplam kovanın yarısını aşmaz)', () => {
    const saatlik = (s: { pencereMs: number; azami: number }) => s.azami * (3_600_000 / s.pencereMs)
    expect(saatlik(YENILEME_SINIRI)).toBeLessThanOrEqual(saatlik(YENILEME_GENEL_SINIRI))
    expect(saatlik(YENILEME_GENEL_SINIRI)).toBeLessThanOrEqual(AUTH_TOKEN_SAATLIK_SINIR / 2)
    expect(saatlik(YENILEME_SINIRI)).toBeLessThanOrEqual(AUTH_TOKEN_SAATLIK_SINIR / 20)
  })

  it('E-2: çok sayıda FARKLI IP bile site geneli tavanı aşamaz (varsayılan sınırlayıcı)', async () => {
    const { f } = sahteFetch(hataYaniti(400, 'refresh_token_not_found'))
    const gercekSinirlayici = { supabaseUrl: taban.supabaseUrl, anahtar: taban.anahtar, simdiSn: taban.simdiSn }
    for (let i = 0; i < YENILEME_GENEL_SINIRI.azami + 50; i++) {
      await oturumuYenile(
        { cerezler: oturumCerezleri({ exp: SIMDI - 1, yenileme: `genel-${i}` }), basliklar: baslik(`203.0.113.${(i % 250) + 1}`) },
        { ...gercekSinirlayici, fetch: f },
      )
    }
    expect(f).toHaveBeenCalledTimes(YENILEME_GENEL_SINIRI.azami)
  })

  it('Ö-1: zaman aşımında istek GERÇEKTEN iptal edilir ve SDK yeniden deneme yapmaz (tek ağ isteği)', async () => {
    let sinyal: AbortSignal | undefined
    const f = vi.fn(
      (_g: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_coz, red) => {
          sinyal = init?.signal ?? undefined
          init?.signal?.addEventListener('abort', () => red(new DOMException('iptal', 'AbortError')))
        }),
    ) as unknown as typeof globalThis.fetch
    const s = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI - 5 }), basliklar: baslik() }, { ...taban, fetch: f, zamanAsimiMs: 80 })
    expect(s).toMatchObject({ tur: 'atlandi', yazilacaklar: [] })
    await new Promise((coz) => setTimeout(coz, 400))
    expect(f).toHaveBeenCalledTimes(1)
    expect(sinyal?.aborted, 'bekleyen Auth isteği AbortSignal ile iptal edildi').toBe(true)
  })

  it('D-2: Auth hızlı 5xx dönse de bir hak TEK ağ isteğidir (SDK yeniden denemesi ağa çıkmaz)', async () => {
    const { f } = sahteFetch(hataYaniti(503, 'unexpected_failure'))
    const s = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI - 5 }), basliklar: baslik() }, { ...taban, fetch: f })
    expect(s.tur).toBe('atlandi')
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('D-1: Auth 200 + boş gövde dönerse (AuthSessionMissingError) geçerli çerez SİLİNMEZ', async () => {
    const { f } = sahteFetch(Response.json({}, { status: 200 }))
    const s = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI - 5 }), basliklar: baslik() }, { ...taban, fetch: f })
    expect(s.tur).not.toBe('temizlendi')
    expect(s.yazilacaklar).toEqual([])
  })

  it("Ö-2: başarılı yenilemeden hemen sonra eski çerezle gelen ikinci istek Auth'a gitmeden yeni çerezi alır", async () => {
    const { f } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const g = { cerezler: oturumCerezleri({ exp: SIMDI + 10 }), basliklar: baslik() }
    const ilk = await oturumuYenile(g, { ...taban, fetch: f })
    const ikinci = await oturumuYenile(g, { ...taban, fetch: f })
    expect([ilk.tur, ikinci.tur]).toEqual(['yenilendi', 'yenilendi'])
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('Düşük 2: expires_at alanı olmayan bozuk çerez "yenilendi" sayılmaz, silme yazılmaz', async () => {
    const { f } = sahteFetch(yenilemeYaniti(SIMDI + 3600))
    const s = await oturumuYenile({ cerezler: oturumCerezleri({ exp: SIMDI - 50, sdkExp: 'yok' }), basliklar: baslik() }, { ...taban, fetch: f })
    expect(s).toMatchObject({ tur: 'gerekmedi', yazilacaklar: [] })
  })
})
