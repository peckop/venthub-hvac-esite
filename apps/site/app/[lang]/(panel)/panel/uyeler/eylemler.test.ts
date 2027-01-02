// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Site kullanıcıları sunucu eylemi: kapı ilk iş, rol kararı belirteçten, kiracı kimliği imzada yok. Ağ yok: kapı ve Supabase sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))

import { kaydetRol } from './eylemler'

const HEDEF = '33333333-3333-4333-8333-333333333333'
const sira: string[] = []

function kur(rol: string | null, rpcYaniti: { data: unknown; error: { code: string; message: string } | null } = { data: true, error: null }) {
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

describe('kaydetRol', () => {
  it('panelKapisi İLK iş: kapı 404 fırlatırsa Supabase istemcisi bile kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(kaydetRol(HEDEF, 'admin')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('imza yalnız (hedef, rol): kiracı kimliği ya da yetki bilgisi istemciden alınmaz', () => {
    expect(kaydetRol.length).toBe(2)
  })

  it('firma sahibi: kapı, sonra RPC; sonuç sabit şekil', async () => {
    const rpc = kur('super_admin')
    expect(await kaydetRol(HEDEF, 'sales')).toEqual({ ok: true })
    expect(sira).toEqual(['kapi', 'rpc:set_user_admin_role'])
    expect(rpc).toHaveBeenCalledWith('set_user_admin_role', { user_id: HEDEF, new_role: 'sales' })
  })

  it.each([['admin'], ['moderator'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s: yetkisiz ve RPC HİÇ çağrılmaz (düğme gizli olsa da sunucu denetler)', async (rol) => {
    const rpc = kur(rol)
    expect(await kaydetRol(HEDEF, 'super_admin')).toEqual({ ok: false, hata: { kod: 'yetkisiz' } })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('son firma sahibi düşürülemez: kod gider, ham ileti gitmez', async () => {
    kur('super_admin', { data: null, error: { code: 'P0001', message: 'son super_admin dusurulemez (en az bir super_admin kalmali)' } })
    const sonuc = await kaydetRol(HEDEF, 'admin')
    expect(sonuc).toEqual({ ok: false, hata: { kod: 'son-sahip' } })
    expect(JSON.stringify(sonuc)).not.toContain('dusurulemez')
  })

  it('geçersiz girdi RPC çağrılmadan reddedilir', async () => {
    const rpc = kur('super_admin')
    expect(await kaydetRol('abc', 'admin')).toMatchObject({ ok: false, hata: { kod: 'dogrulama' } })
    expect(await kaydetRol(HEDEF, 'root')).toMatchObject({ ok: false, hata: { kod: 'dogrulama' } })
    expect(rpc).not.toHaveBeenCalled()
  })
})
