// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { cerezKavanozu, gotrueHatasi, istemciKur, KOK, oturumYaniti, sahteAgKur, TEST_ISARET_ANAHTARI } from '@/lib/yetki/test-destegi/auth-uclari'

const kavanozlar = vi.hoisted(() => ({ liste: [] as { name: string; value: string }[] }))
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => kavanozlar.liste }) }))
vi.mock('@/lib/tazeleme/gunluk', () => ({ gunluk: vi.fn() }))

import { gunluk } from '@/lib/tazeleme/gunluk'
import { yenilemeSinirla } from '@/lib/yetki/oturum-yenile'

import { GET, CALLBACK_GENEL_SINIRI, CALLBACK_SINIRI } from './route'

/** Gerçek SDK: tarayıcıda başlatılan akışın doğrulayıcı çerezi isteğe taşınır; route'un yanıtı gerçek Set-Cookie başlıklarıyla ölçülür. */
async function akis(tur: 'kurtarma' | 'google') {
  const kavanoz = cerezKavanozu()
  const istemci = istemciKur(kavanoz)
  sahteAgKur(() => Response.json({}))
  if (tur === 'kurtarma') await istemci.auth.resetPasswordForEmail('ci@example.test', { redirectTo: `${KOK}/auth/callback` })
  else await istemci.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${KOK}/auth/callback`, skipBrowserRedirect: true } })
  kavanozlar.liste = kavanoz.liste
}

const istek = (sorgu: string, ip = '203.0.113.9') => new Request(`https://0.0.0.0:3000/auth/callback?${sorgu}`, { headers: { 'x-real-ip': ip } })

beforeEach(() => {
  kavanozlar.liste = []
  vi.mocked(gunluk).mockClear()
  vi.stubEnv('AUTH_ISARET_ANAHTARI', TEST_ISARET_ANAHTARI)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('GET /auth/callback', () => {
  it('kurtarma başarısı: 303, göreli Location (iç adres sızmaz), no-store, no-referrer; oturum çerezi + HttpOnly işaret çerezi', async () => {
    await akis('kurtarma')
    sahteAgKur(() => oturumYaniti())
    const yanit = await GET(istek('code=k&dil=en', '203.0.113.10'))
    expect(yanit.status).toBe(303)
    expect(yanit.headers.get('location')).toBe('/en/auth/reset-password')
    expect(yanit.headers.get('cache-control')).toBe('private, no-store')
    expect(yanit.headers.get('referrer-policy')).toBe('no-referrer')
    const cerezler = yanit.headers.getSetCookie()
    expect(cerezler.some((c) => c.startsWith('sb-abcdefgh-auth-token'))).toBe(true)
    const isaret = cerezler.find((c) => c.startsWith('vh-kurtarma='))
    expect(isaret).toBeDefined()
    expect(isaret?.toLowerCase()).toMatch(/httponly/)
    expect(isaret?.toLowerCase()).toMatch(/samesite=lax/)
    expect(isaret?.toLowerCase()).toMatch(/max-age=600/)
    expect(isaret?.toLowerCase()).toMatch(/path=\//)
  })

  it('Secure bayrağı derlenmiş (production) ortamda zorunludur', async () => {
    vi.resetModules()
    vi.stubEnv('NODE_ENV', 'production')
    const { GET: GETUretim } = await import('./route')
    await akis('kurtarma')
    sahteAgKur(() => oturumYaniti())
    const yanit = await GETUretim(istek('code=k', '203.0.113.11'))
    expect(yanit.headers.getSetCookie().find((c) => c.startsWith('vh-kurtarma='))?.toLowerCase()).toMatch(/secure/)
  })

  it('anahtar yokken işaret çerezi yazılmaz (oturum kurulur, hedef şifre-yenile)', async () => {
    vi.stubEnv('AUTH_ISARET_ANAHTARI', '')
    await akis('kurtarma')
    sahteAgKur(() => oturumYaniti())
    const yanit = await GET(istek('code=k', '203.0.113.12'))
    expect(yanit.headers.get('location')).toBe('/tr/auth/reset-password')
    expect(yanit.headers.getSetCookie().some((c) => c.startsWith('vh-kurtarma='))).toBe(false)
  })

  it('geçersiz kod: girişe ?hata=bag; oturum ve işaret çerezi YOK; no-store', async () => {
    await akis('kurtarma')
    sahteAgKur(() => gotrueHatasi(400, 'flow_state_expired'))
    const yanit = await GET(istek('code=eski', '203.0.113.13'))
    expect(yanit.status).toBe(303)
    expect(yanit.headers.get('location')).toBe('/tr/auth/login?hata=bag')
    expect(yanit.headers.get('cache-control')).toBe('private, no-store')
    const adlar = yanit.headers.getSetCookie().map((c) => c.split('=')[0])
    expect(adlar.some((a) => a === 'vh-kurtarma' || (a?.startsWith('sb-abcdefgh-auth-token') && !a.includes('code-verifier')))).toBe(false)
  })

  it('açık yönlendirme: next dış adres olsa da Location göreli ve site içidir', async () => {
    await akis('google')
    sahteAgKur(() => oturumYaniti())
    const yanit = await GET(istek(`code=k&next=${encodeURIComponent('https://kotu.example/')}`, '203.0.113.14'))
    expect(yanit.headers.get('location')).toBe('/tr/hesap')
  })

  it('oran sınırı aşılınca GoTrue çağrılmaz ve sonuç geçersiz bağlantıyla aynıdır', async () => {
    await akis('google')
    const ag = sahteAgKur(() => oturumYaniti())
    const ip = '203.0.113.15'
    for (let i = 0; i < CALLBACK_SINIRI.azami; i++) await GET(istek('code=k', ip))
    const oncekiCagri = ag.cagrilar.length
    const yanit = await GET(istek('code=k', ip))
    expect(yanit.headers.get('location')).toBe('/tr/auth/login?hata=bag')
    expect(ag.cagrilar.length).toBe(oncekiCagri)
  })

  it('boş/bozuk istek (kod yok, error var, doğrulayıcı çerezi yok) site geneli kotayı TÜKETMEZ ve GoTrue\'ya gitmez', async () => {
    await akis('google')
    const ag = sahteAgKur(() => oturumYaniti())
    for (let i = 0; i < CALLBACK_GENEL_SINIRI.azami + 20; i++) {
      await GET(istek('', `192.0.2.${i % 250}`))
      await GET(istek('error=access_denied&code=k', `192.0.2.${i % 250}`))
    }
    expect(ag.cagrilar.length).toBe(0)
    // Kota yakılmadı: gerçek bir değişim hâlâ GoTrue'ya gider.
    await GET(istek('code=k', '203.0.113.60'))
    expect(ag.cagrilar.length).toBeGreaterThan(0)
  })

  it('kod değişimleri site geneli tavana bağlıdır (oturum yenileme kovasından AYRI): tavan dolunca yeni IP de GoTrue\'ya gitmez', async () => {
    await akis('google')
    const ag = sahteAgKur(() => oturumYaniti())
    let engellenen = -1
    for (let i = 0; i < CALLBACK_GENEL_SINIRI.azami + 5; i++) {
      const once = ag.cagrilar.length
      await GET(istek('code=k', `198.51.100.${i % 250}`))
      if (ag.cagrilar.length === once) {
        engellenen = i
        break
      }
    }
    // Her IP yalnız 1 deneme yaptı (IP kotası dolmadı): engel yalnız site geneli tavandan gelebilir.
    expect(engellenen).toBeGreaterThan(0)
    expect(engellenen).toBeLessThanOrEqual(CALLBACK_GENEL_SINIRI.azami)
    // Yenileme kovası etkilenmedi.
    expect(yenilemeSinirla(new Headers({ 'x-real-ip': '203.0.113.61' })).izin).toBe(true)
    // Tavan dolunca günlükte uyarı olur (ek bağlam yok: adres, kod ve IP yazılmaz).
    expect(vi.mocked(gunluk).mock.calls).toContainEqual(['uyari', 'auth-callback-genel-tavan-doldu'])
  })

  it('ortam eksikse (Supabase adresi yok) hata döner, ayrıntı sızmaz', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '')
    const yanit = await GET(istek('code=k', '203.0.113.16'))
    expect(yanit.headers.get('location')).toBe('/tr/auth/login?hata=bag')
  })
})
