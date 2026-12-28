import { describe, expect, it } from 'vitest'

import type { KimlikIstemcisi } from '@/lib/yetki/oturum'

import { panelDepoKapsami } from './depo-kapsami-sunucu'

/**
 * Depo kapsamı sunucu kurucusu (ALT-478, TSR-299). Kimlikler SAHTE UUID'lerdir. Kaynak tek doğrulama: `getUser` + imzalı belirteç `sub` eşleşmesi;
 * kiracı yalnız belirteçteki `app_metadata.tenant_id`.
 */
const U1 = '11111111-1111-4111-8111-111111111111'
const U2 = '22222222-2222-4222-8222-222222222222'
const K1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const K2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

function istemci(o: { kullanici?: string | null; sub?: string; app?: unknown; hata?: boolean; eposta?: string }): KimlikIstemcisi {
  return {
    auth: {
      getUser: async () => ({
        data: { user: o.kullanici === null ? null : ({ id: o.kullanici ?? U1, email: o.eposta } as { id: string }) },
        error: o.hata === true ? new Error('x') : null,
      }),
      getClaims: async () => ({ data: { claims: { sub: o.sub ?? o.kullanici ?? U1, app_metadata: o.app } }, error: null }),
    },
  }
}

describe('panelDepoKapsami', () => {
  it('oturum ve kiracı varken kapsam `kiraci.kullanici` olur', async () => {
    expect(await panelDepoKapsami(istemci({ app: { tenant_id: K1 } }))).toBe(`${K1}.${U1}`)
  })

  it('farklı kullanıcı farklı anahtar, farklı kiracı farklı anahtar verir', async () => {
    const a = await panelDepoKapsami(istemci({ kullanici: U1, app: { tenant_id: K1 } }))
    const b = await panelDepoKapsami(istemci({ kullanici: U2, app: { tenant_id: K1 } }))
    const c = await panelDepoKapsami(istemci({ kullanici: U1, app: { tenant_id: K2 } }))
    expect(new Set([a, b, c]).size).toBe(3)
  })

  it('oturum yoksa null (kimlik uydurulmaz)', async () => {
    expect(await panelDepoKapsami(istemci({ kullanici: null, app: { tenant_id: K1 } }))).toBeNull()
  })

  it('getUser hata verirse null', async () => {
    expect(await panelDepoKapsami(istemci({ hata: true, app: { tenant_id: K1 } }))).toBeNull()
  })

  it('belirteç sub ile kullanıcı kimliği eşleşmezse null', async () => {
    expect(await panelDepoKapsami(istemci({ sub: U2, app: { tenant_id: K1 } }))).toBeNull()
  })

  it('kiracı belirteçte yoksa, UUID değilse ya da metin değilse null (kayıt kimliği listesi yazılmaz)', async () => {
    expect(await panelDepoKapsami(istemci({ app: {} }))).toBeNull()
    expect(await panelDepoKapsami(istemci({ app: undefined }))).toBeNull()
    expect(await panelDepoKapsami(istemci({ app: { tenant_id: 'kiraci-1' } }))).toBeNull()
    expect(await panelDepoKapsami(istemci({ app: { tenant_id: 42 } }))).toBeNull()
  })

  it('kiracı kullanıcının yazabildiği meta alanından okunmaz (belirteçte yalnız user_metadata varsa null)', async () => {
    const claims = { sub: U1, user_metadata: { tenant_id: K1 } }
    const i: KimlikIstemcisi = { auth: { getUser: async () => ({ data: { user: { id: U1 } }, error: null }), getClaims: async () => ({ data: { claims }, error: null }) } }
    expect(await panelDepoKapsami(i)).toBeNull()
  })

  it('getClaims fırlatırsa null; e-posta kapsama girmez', async () => {
    const f: KimlikIstemcisi = { auth: { getUser: async () => ({ data: { user: { id: U1 } }, error: null }), getClaims: async () => { throw new Error('ağ') } } }
    expect(await panelDepoKapsami(f)).toBeNull()
    const kapsam = await panelDepoKapsami(istemci({ app: { tenant_id: K1 }, eposta: 'kisi@ornek.test' }))
    expect(kapsam).toBe(`${K1}.${U1}`)
    expect(kapsam).not.toMatch(/@|ornek/)
  })
})
