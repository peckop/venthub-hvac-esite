// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Sipariş geçiş eylemi: kapı ilk iş, rol kararı belirteçten, yetkisiz oturumda RPC çağrı sayısı 0. Ağ yok: kapı ve Supabase sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))

import { gecSiparis } from './eylemler'

const ID = '44444444-4444-4444-8444-444444444444'
const DAMGA = '2026-12-25T10:00:00.5+00:00'
const YENI = '2026-12-25T10:05:00.1+00:00'
const sira: string[] = []

function kur(rol: string | null, rpcYaniti: { data: unknown; error: { code: string; message: string } | null } = { data: { updated_at: YENI }, error: null }) {
  const rpc = vi.fn(async (ad: string, arg: Record<string, unknown>) => {
    sira.push(`rpc:${ad}`)
    void arg
    return rpcYaniti
  })
  fabrika.mockResolvedValue({
    rpc,
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
      getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: rol === null ? {} : { user_role: rol } } }, error: null }),
    },
  })
  return rpc
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockImplementation(async () => {
    sira.push('kapi')
  })
  fabrika.mockReset()
  sira.length = 0
})

describe('gecSiparis', () => {
  it('panelKapisi İLK iş: kapı 404 fırlatırsa istemci kurulmaz; imzada kiracı ve rol yok', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(gecSiparis(ID, 'processing', 'neden yazıldı', DAMGA)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(gecSiparis.length).toBe(4)
  })

  it.each([
    ['processing', 'siparis_hazirlaniyor'],
    ['delivered', 'siparis_teslim_edildi'],
    ['cancelled', 'siparis_iptal_odenmemis'],
  ])('yönetici %s: kapı, sonra %s', async (hedef, ad) => {
    kur('admin')
    expect(await gecSiparis(ID, hedef, 'Ödeme doğrulandı', DAMGA)).toEqual({ ok: true, guncelleme: YENI })
    expect(sira).toEqual(['kapi', `rpc:${ad}`])
  })

  it.each([['moderator'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s: yetkisiz ve RPC çağrı sayısı 0', async (rol) => {
    const rpc = kur(rol)
    expect(await gecSiparis(ID, 'processing', 'neden yazıldı', DAMGA)).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('kapalı hedef (shipped, confirmed) RPC çağrılmadan reddedilir', async () => {
    const rpc = kur('super_admin')
    for (const hedef of ['shipped', 'confirmed']) expect(await gecSiparis(ID, hedef, 'neden yazıldı', DAMGA)).toMatchObject({ ok: false, hata: { kod: 'dogrulama' } })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('yasak geçiş (P0422) gecis koduyla döner, ham ileti gitmez', async () => {
    kur('admin', { data: null, error: { code: 'P0422', message: 'siparis odenmemis olarak iptal edilemez' } })
    const s = await gecSiparis(ID, 'cancelled', 'Müşteri vazgeçti', DAMGA)
    expect(s).toEqual({ ok: false, hata: { kod: 'gecis' } })
    expect(JSON.stringify(s)).not.toContain('iptal edilemez')
  })
})
