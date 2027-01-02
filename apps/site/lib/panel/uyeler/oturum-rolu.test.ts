import { describe, expect, it } from 'vitest'

import { oturumRolu } from './oturum-rolu'

/** Oturum rolü yalnız doğrulanmış belirteçteki `app_metadata.user_role`'dür (kural 12). Ağ yok: kimlik istemcisi sahte. */
function istemci(opts: { user?: boolean; sub?: string; claims?: unknown }) {
  return {
    auth: {
      getUser: async () => ({ data: { user: opts.user === false ? null : { id: 'u1' } }, error: null }),
      getClaims: async () => ({ data: { claims: opts.claims ?? { sub: opts.sub ?? 'u1' } }, error: null }),
    },
  }
}

describe('oturumRolu', () => {
  it('belirteçteki app_metadata.user_role okunur', async () => {
    expect(await oturumRolu(istemci({ claims: { sub: 'u1', app_metadata: { user_role: 'super_admin' } } }))).toBe('super_admin')
    expect(await oturumRolu(istemci({ claims: { sub: 'u1', app_metadata: { user_role: 'admin' } } }))).toBe('admin')
  })

  it('kullanıcının yazabildiği meta alanı ve user_profiles rolü yok sayılır', async () => {
    expect(await oturumRolu(istemci({ claims: { sub: 'u1', user_metadata: { user_role: 'super_admin' }, role: 'super_admin' } }))).toBeNull()
  })

  it('oturum yok, kimlik uyuşmuyor ya da rol sözlükte yok: null', async () => {
    expect(await oturumRolu(istemci({ user: false }))).toBeNull()
    expect(await oturumRolu(istemci({ claims: { sub: 'baska', app_metadata: { user_role: 'super_admin' } } }))).toBeNull()
    expect(await oturumRolu(istemci({ claims: { sub: 'u1', app_metadata: { user_role: 'root' } } }))).toBeNull()
  })
})
