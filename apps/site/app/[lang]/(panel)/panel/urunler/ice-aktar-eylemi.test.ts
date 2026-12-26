// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** URN-409: içe aktarma yazma eylemi. Ağ yok, canlı veritabanı yok: kapı ve Supabase sahte. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))

import { iceAktarYaz } from './ice-aktar-eylemi'

const OTURUM_KIRACISI = '11111111-1111-4111-8111-111111111111'
const SERI = '22222222-2222-4222-8222-222222222222'
const sira: string[] = []

function kur(kiraci: string | null) {
  const rpc = vi.fn(async (ad: string, arg: Record<string, unknown>) => {
    sira.push(ad)
    void arg
    return { data: { id: '33333333-3333-4333-8333-333333333333', sku: 'FAN-1', updated_at: '2026-12-26T10:00:00+00:00', islem: 'ekle' }, error: null }
  })
  fabrika.mockResolvedValue({
    rpc,
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
      getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
    },
  })
  return rpc
}

const satir = { tur: 'yeni', satirNo: 2, kod: 'FAN-1', ad: 'Fan 1', seriId: SERI }

beforeEach(() => {
  kapi.mockReset()
  kapi.mockImplementation(async () => {
    sira.push('kapi')
  })
  fabrika.mockReset()
  sira.length = 0
})

describe('iceAktarYaz', () => {
  it('panelKapisi İLK iş: kapı 404 fırlatırsa Supabase istemcisi bile kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(iceAktarYaz([satir])).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('geçersiz girdi: yazma RPC çağrılmaz, istemci kurulmaz, sabit şekil döner', async () => {
    expect(await iceAktarYaz([{ ...satir, kaynak: 'unopim' }])).toEqual({ ok: false, hata: 'girdi' })
    expect(await iceAktarYaz('x')).toEqual({ ok: false, hata: 'girdi' })
    expect(fabrika).not.toHaveBeenCalled()
  })

  it('belirteçte kiracı yok: yetkisiz, RPC çağrılmaz', async () => {
    const rpc = kur(null)
    expect(await iceAktarYaz([satir])).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('kiracı OTURUM belirtecinden gelir (imzada yok); yazma sonrası rapor sabit şekil, sızıntı yok', async () => {
    const rpc = kur(OTURUM_KIRACISI)
    const sonuc = await iceAktarYaz([satir, { ...satir, satirNo: 3, kod: 'FAN-2', tenantId: 'baska' }])
    expect(sonuc).toEqual({ ok: false, hata: 'girdi' })
    const tamam = await iceAktarYaz([satir])
    expect(tamam).toEqual({ ok: true, rapor: { eklenen: 1, guncellenen: 0, degismeyen: 0, hatalar: [], atlananTeknik: 0, yazilanSatirlar: [2] } })
    expect(sira[0]).toBe('kapi')
    expect(rpc).toHaveBeenCalledWith('katalog_urun_ekle', expect.objectContaining({ p_tenant_id: OTURUM_KIRACISI }))
    expect(JSON.stringify(tamam)).not.toContain(OTURUM_KIRACISI)
  })
})
