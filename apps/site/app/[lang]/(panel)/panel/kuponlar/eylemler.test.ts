// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Kupon sunucu eylemleri: kapı ilk iş, rol kararı belirteçten, yetkisiz oturumda RPC çağrı sayısı 0. Ağ yok: kapı ve Supabase sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))

import { durdurKupon, guncelleKupon, olusturKupon } from './eylemler'

const ID = '66666666-6666-4666-8666-666666666666'
const DAMGA = '2026-12-25T10:00:00.123456+00:00'
const YENI = '2026-12-25T10:05:00.654321+00:00'
const FORM = { kod: 'yaz10', tur: 'percentage', deger: '10', baslangic: '', bitis: '', sinir: '', enaz: '' }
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

describe('kupon eylemleri', () => {
  it('panelKapisi İLK iş: kapı 404 fırlatırsa istemci kurulmaz (üç eylem)', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(olusturKupon(FORM, 'neden yazıldı')).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(durdurKupon(ID, false, 'neden yazıldı', DAMGA)).rejects.toThrow('NEXT_NOT_FOUND')
    await expect(guncelleKupon(ID, { bitis: '2026-12-31' }, 'neden yazıldı', DAMGA)).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('imzalarda kiracı kimliği ya da rol yok', () => {
    expect([olusturKupon.length, durdurKupon.length, guncelleKupon.length]).toEqual([2, 4, 4])
  })

  it('yönetici: kapı, sonra RPC; sonuç sabit şekil', async () => {
    const rpc = kur('admin')
    expect(await olusturKupon(FORM, 'Yaz kampanyası')).toEqual({ ok: true, guncelleme: YENI })
    expect(await durdurKupon(ID, false, 'Kampanya bitti', DAMGA)).toEqual({ ok: true, guncelleme: YENI })
    expect(await guncelleKupon(ID, { sinir: '50' }, 'Sınır düştü', DAMGA)).toEqual({ ok: true, guncelleme: YENI })
    expect(sira).toEqual(['kapi', 'rpc:kupon_olustur', 'kapi', 'rpc:kupon_durdur', 'kapi', 'rpc:kupon_guncelle'])
    expect(rpc).toHaveBeenCalledTimes(3)
  })

  it.each([['moderator'], ['sales'], ['viewer'], ['user'], [null]] as const)('oturum rolü %s: yetkisiz ve RPC çağrı sayısı 0', async (rol) => {
    const rpc = kur(rol)
    const yetkisiz = { ok: false, hata: { kod: 'yetkisiz' } }
    expect(await olusturKupon(FORM, 'neden yazıldı')).toEqual(yetkisiz)
    expect(await durdurKupon(ID, true, 'neden yazıldı', DAMGA)).toEqual(yetkisiz)
    expect(await guncelleKupon(ID, { sinir: '5' }, 'neden yazıldı', DAMGA)).toEqual(yetkisiz)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('istemci rpc taşımıyorsa kayıt yapılamadı, çökme yok', async () => {
    fabrika.mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }), getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: { user_role: 'admin' } } }, error: null }) } })
    expect(await olusturKupon(FORM, 'neden yazıldı')).toEqual({ ok: false, hata: { kod: 'kayit-yapilamadi' } })
  })

  it('bayat kayıt (P0409) eski koduyla döner, ham ileti gitmez', async () => {
    kur('admin', { data: null, error: { code: 'P0409', message: 'kupon başka biri tarafından değiştirildi' } })
    const s = await durdurKupon(ID, false, 'Kampanya bitti', DAMGA)
    expect(s).toEqual({ ok: false, hata: { kod: 'eski' } })
    expect(JSON.stringify(s)).not.toContain('başka biri')
  })
})
