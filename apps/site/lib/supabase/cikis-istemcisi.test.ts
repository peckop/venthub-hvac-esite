import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { cikisYap } from '@/lib/yetki/cikis'

import { supabaseCikisIstemcisi } from './cikis-istemcisi'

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
