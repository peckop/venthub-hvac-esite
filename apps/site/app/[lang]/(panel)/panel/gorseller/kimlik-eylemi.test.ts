// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** URN-435: Görseller "hepsini seç" kimlik eylemi. Ağ yok: kapı, Supabase ve okuma katmanı sahte; kiracı yalnız belirteçten gelir. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
const oku = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/gorseller/okuma', () => ({ gorselKimlikleriOku: oku }))

import { gorselKimlikleriniOku } from './kimlik-eylemi'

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

describe('gorselKimlikleriniOku', () => {
  it('panelKapisi İLK iş: kapı reddederse istemci kurulmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(gorselKimlikleriniOku('')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(oku).not.toHaveBeenCalled()
  })

  it('kiracı belirteçten, süzgeç adres durumundan (istemci kiracı veremez)', async () => {
    oku.mockResolvedValue({ ok: true, kimlikler: ['g1', 'g2'] })
    expect(await gorselKimlikleriniOku('lk-s-alt=eksik&lk-q=sku&tenant_id=baska')).toEqual({ ok: true, kimlikler: ['g1', 'g2'] })
    const [, kiraci, durum] = oku.mock.calls[0] ?? []
    expect(kiraci).toBe(KIRACI)
    expect(durum).toMatchObject({ arama: 'sku', suzgec: { alt: 'eksik' } })
    expect(JSON.stringify(durum)).not.toContain('baska')
  })

  it('belirteçte kiracı yoksa okumaya null gider; okuma fırlatırsa sabit okunamadi', async () => {
    belirtec(null)
    oku.mockResolvedValue({ ok: false, hata: 'yetkisiz' })
    expect(await gorselKimlikleriniOku('')).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(oku.mock.calls[0]?.[1]).toBeNull()
    oku.mockRejectedValue(new Error('gizli'))
    expect(await gorselKimlikleriniOku('')).toEqual({ ok: false, hata: 'okunamadi' })
  })
})
