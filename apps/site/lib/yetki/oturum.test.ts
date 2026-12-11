import { describe, expect, it, vi } from 'vitest'
import { panelKarari } from './kapi'
import { dogrulanmisKimlik, type KimlikIstemcisi } from './oturum'

/**
 * Supabase çağrısı sarmalayıcısı (ALT-261 Dalga 0 parça G). İstemci sahte ve YALNIZ `getUser` + `getClaims`
 * taşır: kod `getSession` çağırırsa `TypeError` ile kırmızı olur ("getSession değil" kuralının ölçümü).
 * Belirteç yükünün şekli `custom_access_token_hook` ile aynıdır (migration 20260602080000: `app_metadata.user_role`).
 */
const KIMLIK = '11111111-1111-4111-8111-111111111111'

interface Senaryo {
  user?: { id: string } | null
  userHata?: unknown
  userAtar?: unknown
  claims?: unknown
  claimsHata?: unknown
  claimsAtar?: unknown
}

function sahteIstemci(s: Senaryo) {
  const getUser = vi.fn(async () => {
    if (s.userAtar !== undefined) throw s.userAtar
    return { data: { user: s.user === undefined ? { id: KIMLIK } : s.user }, error: s.userHata ?? null }
  })
  const getClaims = vi.fn(async () => {
    if (s.claimsAtar !== undefined) throw s.claimsAtar
    const claims = s.claims === undefined ? { sub: KIMLIK, app_metadata: { user_role: 'admin' } } : s.claims
    return { data: s.claimsHata ? null : { claims }, error: s.claimsHata ?? null }
  })
  const istemci: KimlikIstemcisi = { auth: { getUser, getClaims } }
  return { istemci, getUser, getClaims }
}

describe('dogrulanmisKimlik / panelKarari', () => {
  it('doğrulanmış kullanıcı + belirteçte app_metadata admin → geç', async () => {
    const { istemci } = sahteIstemci({})
    expect(await panelKarari(istemci)).toBe('gec')
  })

  it('belirteçte app_metadata super_admin → geç', async () => {
    const { istemci } = sahteIstemci({ claims: { sub: KIMLIK, app_metadata: { user_role: 'super_admin' } } })
    expect(await panelKarari(istemci)).toBe('gec')
  })

  it('oturum yok (getUser kullanıcı vermez) → reddet ve belirteç sorgusuna hiç gitmez', async () => {
    const { istemci, getClaims } = sahteIstemci({ user: null })
    expect(await panelKarari(istemci)).toBe('reddet')
    expect(getClaims).not.toHaveBeenCalled()
  })

  it('getUser hata döner (süresi dolmuş / iptal edilmiş oturum) → reddet, belirteçte admin yazsa bile', async () => {
    const { istemci, getClaims } = sahteIstemci({ user: null, userHata: { name: 'AuthSessionMissingError' } })
    expect(await panelKarari(istemci)).toBe('reddet')
    expect(getClaims).not.toHaveBeenCalled()
  })

  it('getUser hem kullanıcı hem hata döndürürse hata kazanır → reddet', async () => {
    const { istemci } = sahteIstemci({ userHata: { message: 'x' } })
    expect(await panelKarari(istemci)).toBe('reddet')
  })

  it('getUser fırlatırsa (ağ kopması) → reddet', async () => {
    const { istemci } = sahteIstemci({ userAtar: new Error('fetch failed') })
    expect(await panelKarari(istemci)).toBe('reddet')
  })

  it('getClaims hata döner ya da fırlatırsa → reddet', async () => {
    expect(await panelKarari(sahteIstemci({ claimsHata: { message: 'jwt' } }).istemci)).toBe('reddet')
    expect(await panelKarari(sahteIstemci({ claimsAtar: new Error('jwks') }).istemci)).toBe('reddet')
  })

  it('belirteç boş ya da nesne değil → reddet', async () => {
    for (const claims of [null, 'admin', 42, []]) {
      expect(await panelKarari(sahteIstemci({ claims }).istemci)).toBe('reddet')
    }
  })

  it('belirteç başka kullanıcıya ait (sub eşleşmiyor) → reddet', async () => {
    const { istemci } = sahteIstemci({
      claims: { sub: '22222222-2222-4222-8222-222222222222', app_metadata: { user_role: 'admin' } },
    })
    expect(await panelKarari(istemci)).toBe('reddet')
  })

  it('belirteçte sub yok → reddet', async () => {
    const { istemci } = sahteIstemci({ claims: { app_metadata: { user_role: 'admin' } } })
    expect(await panelKarari(istemci)).toBe('reddet')
  })

  it('kullanıcı kimliği boş metin → reddet', async () => {
    const { istemci } = sahteIstemci({ user: { id: '' }, claims: { sub: '', app_metadata: { user_role: 'admin' } } })
    expect(await panelKarari(istemci)).toBe('reddet')
  })

  it('belirteçte yalnız user_metadata admin, app_metadata yok → reddet', async () => {
    const { istemci } = sahteIstemci({ claims: { sub: KIMLIK, user_metadata: { role: 'admin', user_role: 'admin' } } })
    expect(await panelKarari(istemci)).toBe('reddet')
  })

  it('belirteçte app_metadata user_role "user" ama kullanıcı user_metadata admin diyor → reddet', async () => {
    const { istemci } = sahteIstemci({
      claims: { sub: KIMLIK, app_metadata: { user_role: 'user' }, user_metadata: { role: 'admin' } },
    })
    expect(await panelKarari(istemci)).toBe('reddet')
  })

  it('belirteçte user_role yalnız üst düzeyde (app_metadata içinde değil) → reddet', async () => {
    const { istemci } = sahteIstemci({ claims: { sub: KIMLIK, user_role: 'admin' } })
    expect(await panelKarari(istemci)).toBe('reddet')
  })

  it('panele girmeyen roller (moderator, warehouse, sales, viewer, user, bilinmeyen) → reddet', async () => {
    for (const rol of ['moderator', 'warehouse', 'sales', 'viewer', 'user', 'root', 'Admin']) {
      const { istemci } = sahteIstemci({ claims: { sub: KIMLIK, app_metadata: { user_role: rol } } })
      expect(await panelKarari(istemci)).toBe('reddet')
    }
  })

  it('dogrulanmisKimlik: sub ve app_metadata belirteçten gelir', async () => {
    const { istemci, getUser, getClaims } = sahteIstemci({})
    expect(await dogrulanmisKimlik(istemci)).toEqual({ id: KIMLIK, app_metadata: { user_role: 'admin' } })
    expect(getUser).toHaveBeenCalledTimes(1)
    expect(getClaims).toHaveBeenCalledTimes(1)
  })
})
