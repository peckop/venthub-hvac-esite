import { describe, expect, it } from 'vitest'

import { cagiranBilgisi } from './kimlik'

/** Çağıran bilgisi: rol, kiracı ve kendi kimliği YALNIZ doğrulanmış belirteçten. */
const BEN = '11111111-1111-4111-8111-111111111111'
const KIRACI = '0c7f3a52-8d1e-4b6a-9e47-2f5b1c9d8a30'

function istemci(kullanici: { id: string } | null, talepler: unknown) {
  return {
    auth: {
      getUser: async () => ({ data: { user: kullanici }, error: null }),
      getClaims: async () => ({ data: { claims: talepler }, error: null }),
    },
  }
}

describe('cagiranBilgisi', () => {
  it('belirteçten rol, kiracı ve kimlik gelir', async () => {
    const k = await cagiranBilgisi(istemci({ id: BEN }, { sub: BEN, app_metadata: { user_role: 'super_admin', tenant_id: KIRACI } }))
    expect(k).toEqual({ oturumRolu: 'super_admin', kiraciId: KIRACI, benimId: BEN })
  })

  it('kullanıcının yazabildiği meta alanı rol ve kiracı vermez', async () => {
    const k = await cagiranBilgisi(istemci({ id: BEN }, { sub: BEN, app_metadata: {}, user_metadata: { user_role: 'super_admin', tenant_id: KIRACI } }))
    expect(k).toEqual({ oturumRolu: null, kiraciId: null, benimId: BEN })
  })

  it('oturum yoksa ya da belirteç kimliği uyuşmazsa üçü de null', async () => {
    expect(await cagiranBilgisi(istemci(null, {}))).toEqual({ oturumRolu: null, kiraciId: null, benimId: null })
    expect(await cagiranBilgisi(istemci({ id: BEN }, { sub: 'baskasi', app_metadata: { user_role: 'super_admin' } }))).toEqual({ oturumRolu: null, kiraciId: null, benimId: null })
  })
})
