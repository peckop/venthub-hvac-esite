// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

import { oturumCerezleri, jwt } from '../yetki/test-destegi/oturum'
import { yenilemeyiEngelleyenFetch } from './yenileme-engeli'

/**
 * Güvenlik incelemesi E-1 (ALT-371 aşama 1): sunucu istemcisi (Server Component, sunucu eylemi) oturum yenilemeyi ASLA ağa
 * çıkarmaz; yenilemenin tek sahibi proxy'dir. Aksi halde sahte çerezle her sayfa isteği sınırsız Auth `/token` çağrısı olurdu.
 */
const { cerezDeposu } = vi.hoisted(() => ({ cerezDeposu: { getAll: vi.fn(() => [] as Array<{ name: string; value: string }>), set: vi.fn() } }))
vi.mock('next/headers', () => ({ cookies: async () => cerezDeposu }))

const URL_ADRESI = 'https://abcdefgh.supabase.co'
const SIMDI = Math.floor(Date.now() / 1000)

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('yenilemeyiEngelleyenFetch', () => {
  it('refresh_token isteğini ağa çıkarmadan yeniden denenmeyen 429 sınıfı yanıtla düşürür', async () => {
    const temel = vi.fn(async () => new Response('{}'))
    const f = yenilemeyiEngelleyenFetch(temel as unknown as typeof globalThis.fetch)
    for (const girdi of [`${URL_ADRESI}/auth/v1/token?grant_type=refresh_token`, new URL(`${URL_ADRESI}/auth/v1/token?grant_type=refresh_token`)]) {
      const y = await f(girdi, { method: 'POST' })
      expect(y.status).toBe(429)
    }
    expect(temel).not.toHaveBeenCalled()
  })

  it('başka istekler (kullanıcı doğrulama, parola/pkce değişimi) olduğu gibi geçer', async () => {
    const temel = vi.fn(async () => new Response('{}'))
    const f = yenilemeyiEngelleyenFetch(temel as unknown as typeof globalThis.fetch)
    await f(`${URL_ADRESI}/auth/v1/user`)
    await f(`${URL_ADRESI}/auth/v1/token?grant_type=password`, { method: 'POST' })
    await f(`${URL_ADRESI}/auth/v1/token?grant_type=pkce`, { method: 'POST' })
    expect(temel).toHaveBeenCalledTimes(3)
  })
})

describe('supabaseSunucuIstemcisi · SDK kendi başına yenileme yapamaz (E-1 kırılma girdileri)', () => {
  async function istemciVeCagrilar(cerezler: Array<{ name: string; value: string }>) {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_ADRESI)
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'ci-sahte-anon-anahtar')
    cerezDeposu.getAll.mockReturnValue(cerezler)
    const ag = vi.fn(async () => Response.json({}, { status: 401 }))
    vi.stubGlobal('fetch', ag)
    const { supabaseSunucuIstemcisi } = await import('./sunucu')
    const istemci = await supabaseSunucuIstemcisi()
    await istemci.auth.getUser()
    await istemci.auth.getUser()
    return ag.mock.calls.map((c) => String((c as unknown[])[0]))
  }

  const yenilemeCagrilari = (adresler: string[]) => adresler.filter((a) => a.includes('grant_type=refresh_token'))

  it('1) JWT exp ileride, expires_at geçmişte (proxy "taze" der): /token çağrısı 0', async () => {
    const adresler = await istemciVeCagrilar(oturumCerezleri({ exp: SIMDI + 3600, sdkExp: 1 }))
    expect(yenilemeCagrilari(adresler)).toEqual([])
  })

  it('2) süresi dolmuş oturum çerezi: /token çağrısı 0', async () => {
    const adresler = await istemciVeCagrilar(oturumCerezleri({ exp: SIMDI - 3600 }))
    expect(yenilemeCagrilari(adresler)).toEqual([])
  })

  it('3) boş ana çerez + .0 parçasında oturum (çözücü farkı): /token çağrısı 0', async () => {
    const tam = oturumCerezleri({ exp: SIMDI - 3600 })[0]
    const cerezler = [
      { name: 'sb-abcdefgh-auth-token', value: '' },
      { name: 'sb-abcdefgh-auth-token.0', value: tam?.value ?? '' },
    ]
    const adresler = await istemciVeCagrilar(cerezler)
    expect(yenilemeCagrilari(adresler)).toEqual([])
  })

  it('sağlam oturum: kullanıcı doğrulama çağrısı (/user) hâlâ ağa çıkar (engel yalnız yenilemeyi kapsar)', async () => {
    const adresler = await istemciVeCagrilar(oturumCerezleri({ exp: SIMDI + 3600 }))
    expect(adresler.some((a) => a.includes('/auth/v1/user'))).toBe(true)
    expect(jwt(1)).toBeTruthy()
  })
})
