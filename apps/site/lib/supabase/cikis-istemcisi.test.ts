import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { cikisYap } from '@/lib/yetki/cikis'

import { cikisIcinYenile, supabaseCikisIstemcisi } from './cikis-istemcisi'

/**
 * Gerçek SDK + sahte `fetch`: `cikis.test.ts` istemciyi taklit eder, bu dosya auth-js'in GERÇEK hata nesnesini ölçer
 * (OPS incelemesi: `session_not_found` kodsuz `AuthSessionMissingError`a çevrilir; kod arayan dal hiç çalışmıyordu).
 */
const KOK = 'https://yeni.venthub.com.tr'
const ADRES = `${KOK}/auth/signout`
const ADLAR = ['sb-abc-auth-token']

function sahteAuth(yanit: () => Response): ReturnType<typeof vi.fn> {
  const f = vi.fn(async () => yanit())
  vi.stubGlobal('fetch', f)
  return f
}

const cagri = (kapsam: string | null) =>
  cikisYap({
    basliklar: new Headers({ origin: KOK, 'sec-fetch-site': 'same-origin' }),
    istekAdresi: ADRES,
    kapsam,
    dil: null,
    oturumCerezAdlari: ADLAR,
    erisimBelirteci: 'jwt-1',
    istemci: supabaseCikisIstemcisi(),
    siteKoku: KOK,
  })

describe('çıkış: gerçek SDK istemcisi', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abc.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-anahtar')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  const bulunamadi = () => Response.json({ code: 403, error_code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' }, { status: 403 })

  it('local + 403 session_not_found: çıkış başarılı sayılır', async () => {
    sahteAuth(bulunamadi)
    expect(await cagri(null)).toMatchObject({ tur: 'cikildi', kapsam: 'local', sunucuIptali: true })
  })

  it('global + 403 session_not_found: diğer cihazlar çıkarılmadı, yeniden giriş gerekir', async () => {
    sahteAuth(bulunamadi)
    expect(await cagri('global')).toEqual({ tur: 'yeniden-giris-gerekli', dil: 'tr', silinecek: ADLAR })
  })

  it('204 yanıtı: iptal başarılı; istek kullanıcının belirteciyle ve istenen kapsamla gider', async () => {
    const f = sahteAuth(() => new Response(null, { status: 204 }))
    expect(await cagri('global')).toMatchObject({ tur: 'cikildi', kapsam: 'global', sunucuIptali: true })
    const [adres, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(String(adres)).toContain('/logout?scope=global')
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer jwt-1')
  })

  it('401 (belirteç geçersiz): global iptal edilemedi; yerel çıkış yine tamamlanır', async () => {
    sahteAuth(() => Response.json({ code: 401, msg: 'invalid JWT' }, { status: 401 }))
    expect(await cagri('global')).toEqual({ tur: 'iptal-edilemedi', dil: 'tr' })
    expect(await cagri(null)).toMatchObject({ tur: 'cikildi', silinecek: ADLAR, sunucuIptali: false })
  })

  it('istek AbortSignal taşır (zaman aşımı gerçekten iptal eder)', async () => {
    const f = sahteAuth(() => new Response(null, { status: 204 }))
    await cagri(null)
    const [, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })
})

describe('cikisIcinYenile: gerçek SDK, TEK ağ çağrısı', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://abc.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-anahtar')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('başarı: yeni erişim belirteci döner, tek /token çağrısı yenileme belirteciyle gider', async () => {
    const f = sahteAuth(() =>
      Response.json({ access_token: 'jwt-yeni', refresh_token: 'r-yeni', token_type: 'bearer', expires_in: 3600, expires_at: 9_999_999_999, user: { id: 'u1', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } }),
    )
    expect(await cikisIcinYenile('r-1')).toBe('jwt-yeni')
    expect(f).toHaveBeenCalledTimes(1)
    const [adres, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(String(adres)).toContain('grant_type=refresh_token')
    expect(String(init.body)).toContain('r-1')
  })

  it('503 (ve ağ hatası): SDK yeniden denemez, ağ çağrısı sayısı 1, sonuç null, süre kısa', async () => {
    for (const yanit of [() => new Response('x', { status: 503 }), () => { throw new TypeError('fetch failed') }]) {
      const f = sahteAuth(yanit)
      const t0 = Date.now()
      expect(await cikisIcinYenile('r-1')).toBeNull()
      expect(f).toHaveBeenCalledTimes(1)
      expect(Date.now() - t0).toBeLessThan(5_000)
    }
  })

  it('kesin ret (400/401): null döner', async () => {
    sahteAuth(() => Response.json({ code: 400, error_code: 'refresh_token_not_found', msg: 'x' }, { status: 400 }))
    expect(await cikisIcinYenile('r-1')).toBeNull()
  })
})
