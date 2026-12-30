// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** URN-435: Görseller "hepsini seç" kimlik eylemi. Ağ yok: kapı, Supabase ve okuma katmanı sahte; kiracı yalnız belirteçten gelir. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
const oku = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/gorseller/okuma', () => ({ gorselKimlikleriOku: oku }))

import { pahaliEylemSiniri } from '@/lib/panel/liste/pahali-eylem-siniri'

import { gorselKimlikleriniOku } from './kimlik-eylemi'

const KIRACI = '11111111-1111-4111-8111-111111111111'

function belirtec(kiraci: string | null, kullanici = 'u1'): void {
  fabrika.mockResolvedValue({
    auth: {
      getUser: async () => ({ data: { user: { id: kullanici } }, error: null }),
      getClaims: async () => ({ data: { claims: { sub: kullanici, app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
    },
  })
}

beforeEach(() => {
  pahaliEylemSiniri.sifirla()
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

  it('belirteçte kiracı yoksa okuma HİÇ çağrılmaz (okunamadi); okuma fırlatırsa sabit okunamadi', async () => {
    belirtec(null)
    oku.mockResolvedValue({ ok: false, hata: 'yetkisiz' })
    expect(await gorselKimlikleriniOku('')).toEqual({ ok: false, hata: 'okunamadi' })
    expect(oku).not.toHaveBeenCalled()
    belirtec(KIRACI)
    oku.mockRejectedValue(new Error('gizli'))
    expect(await gorselKimlikleriniOku('')).toEqual({ ok: false, hata: 'okunamadi' })
  })

  it('URN-437: 11. istek cok-istek (okuma yok, kimlik sızmaz); başka kullanıcı etkilenmez', async () => {
    oku.mockResolvedValue({ ok: true, kimlikler: ['g'] })
    for (let i = 0; i < 10; i++) expect(await gorselKimlikleriniOku('')).toEqual({ ok: true, kimlikler: ['g'] })
    const sonuc = await gorselKimlikleriniOku('')
    expect(sonuc).toEqual({ ok: false, hata: 'cok-istek' })
    expect(JSON.stringify(sonuc)).not.toContain(KIRACI)
    expect(oku).toHaveBeenCalledTimes(10)
    belirtec(KIRACI, 'u2')
    expect(await gorselKimlikleriniOku('')).toEqual({ ok: true, kimlikler: ['g'] })
  })

  it('URN-437: paralel ikinci istek reddedilir; ilk hata verse de kilit açılır', async () => {
    let patla: (e: Error) => void = () => undefined
    oku.mockImplementationOnce(() => new Promise((_res, rej) => { patla = rej }))
    const ilk = gorselKimlikleriniOku('')
    await vi.waitFor(() => expect(oku).toHaveBeenCalledTimes(1))
    expect(await gorselKimlikleriniOku('')).toEqual({ ok: false, hata: 'cok-istek' })
    expect(oku).toHaveBeenCalledTimes(1)
    patla(new Error('gizli'))
    expect(await ilk).toEqual({ ok: false, hata: 'okunamadi' })
    oku.mockResolvedValue({ ok: true, kimlikler: ['g'] })
    expect(await gorselKimlikleriniOku('')).toEqual({ ok: true, kimlikler: ['g'] })
  })
})
