// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** URN-435: Ürün ilişkileri "hepsini seç" kimlik eylemi. Ağ yok: kapı, Supabase ve okuma katmanı sahte; kiracı yalnız belirteçten gelir. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
const oku = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/urun-iliskileri/okuma', () => ({ iliskiKimlikleriOku: oku }))

import { iliskiKimlikleriniOku } from './kimlik-eylemi'

const KIRACI = '11111111-1111-4111-8111-111111111111'

function belirtec(kiraci: string | null): void {
  fabrika.mockResolvedValue({
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
      getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
    },
  })
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockResolvedValue(undefined)
  fabrika.mockReset()
  oku.mockReset()
  belirtec(KIRACI)
})

describe('iliskiKimlikleriniOku', () => {
  it('panelKapisi İLK iş: kapı reddederse istemci kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(iliskiKimlikleriniOku('', 'tr')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(oku).not.toHaveBeenCalled()
  })

  it('kiracı belirteçten, süzgeç adres durumundan; tür adı sözlükten dile göre (geçersiz dil varsayılana düşer)', async () => {
    oku.mockResolvedValue({ ok: true, kimlikler: ['x'] })
    expect(await iliskiKimlikleriniOku('lk-q=fan&lk-s-iliski=yedek&kiraci=baska', 'en')).toEqual({ ok: true, kimlikler: ['x'] })
    const [, kiraci, durum, turAdi] = oku.mock.calls[0] ?? []
    expect(kiraci).toBe(KIRACI)
    expect(durum).toMatchObject({ arama: 'fan', suzgec: { iliski: 'yedek' } })
    expect(typeof turAdi).toBe('function')
    expect(turAdi('yedek')).not.toBe('')
    await iliskiKimlikleriniOku('', 'xx')
    expect(oku).toHaveBeenCalledTimes(2)
  })

  it('belirteçte kiracı yoksa okumaya null gider; okuma fırlatırsa sabit okunamadi', async () => {
    belirtec(null)
    oku.mockResolvedValue({ ok: false, hata: 'yetkisiz' })
    expect(await iliskiKimlikleriniOku('', 'tr')).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(oku.mock.calls[0]?.[1]).toBeNull()
    oku.mockRejectedValue(new Error('gizli'))
    expect(await iliskiKimlikleriniOku('', 'tr')).toEqual({ ok: false, hata: 'okunamadi' })
  })
})
