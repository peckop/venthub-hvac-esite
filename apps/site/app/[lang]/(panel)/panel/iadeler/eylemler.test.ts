// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** İade geçiş eylemi: kapı ilk iş, rol kararı belirteçten, yetkisiz oturumda RPC çağrı sayısı 0. Ağ yok: kapı ve Supabase sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))

import { gecIade } from './eylemler'

const ID = '55555555-5555-4555-8555-555555555555'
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

describe('gecIade', () => {
  it('panelKapisi İLK iş: kapı 404 fırlatırsa istemci kurulmaz; imzada kiracı ve rol yok', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(gecIade(ID, 'approved', 'neden yazıldı', DAMGA)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(gecIade.length).toBe(4)
  })

  it('yönetici: kapı, sonra iade_gecis; bağımsız değişkenler adlıdır', async () => {
    const rpc = kur('admin')
    expect(await gecIade(ID, 'in_transit', 'Kargoya verildi', DAMGA)).toEqual({ ok: true, guncelleme: YENI })
    expect(sira).toEqual(['kapi', 'rpc:iade_gecis'])
    expect(rpc).toHaveBeenCalledWith('iade_gecis', { p_id: ID, p_hedef: 'in_transit', p_neden: 'Kargoya verildi', p_beklenen_guncelleme: DAMGA })
  })

  it.each([['moderator'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s: yetkisiz ve RPC çağrı sayısı 0', async (rol) => {
    const rpc = kur(rol)
    expect(await gecIade(ID, 'approved', 'neden yazıldı', DAMGA)).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('received -> refunded (para iadesi) panelden KAPALI: RPC çağrılmaz', async () => {
    const rpc = kur('super_admin')
    expect(await gecIade(ID, 'refunded', 'Para iade edildi', DAMGA)).toMatchObject({ ok: false, hata: { kod: 'dogrulama' } })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('yasak geçiş (P0422) gecis koduyla döner', async () => {
    kur('admin', { data: null, error: { code: 'P0422', message: 'iade gecisi yasak: received -> approved' } })
    expect(await gecIade(ID, 'approved', 'Yanlış tıklama', DAMGA)).toEqual({ ok: false, hata: { kod: 'gecis' } })
  })
})
