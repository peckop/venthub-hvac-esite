// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** URN-435: Ürünler ve Seriler "hepsini seç" kimlik eylemleri. Ağ yok: kapı, Supabase ve okuma katmanı sahte; kiracı yalnız belirteçten gelir. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
const urunOku = vi.hoisted(() => vi.fn())
const seriOku = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/urunler/okuma', () => ({ urunKimlikleriOku: urunOku }))
vi.mock('@/lib/panel/urunler/seri-okuma', () => ({ seriKimlikleriOku: seriOku }))

import { seriKimlikleriniOku, urunKimlikleriniOku } from './kimlik-eylemi'

const KIRACI = '11111111-1111-4111-8111-111111111111'
const sira: string[] = []

function belirtec(kiraci: string | null): void {
  fabrika.mockImplementation(async () => {
    sira.push('istemci')
    return {
      auth: {
        getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }),
        getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
      },
    }
  })
}

beforeEach(() => {
  kapi.mockReset()
  kapi.mockImplementation(async () => {
    sira.push('kapi')
  })
  fabrika.mockReset()
  urunOku.mockReset()
  seriOku.mockReset()
  sira.length = 0
  belirtec(KIRACI)
})

describe('urunKimlikleriniOku', () => {
  it('panelKapisi İLK iş: kapı 404 fırlatırsa istemci bile kurulmaz, okuma çağrılmaz', async () => {
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(urunKimlikleriniOku('')).rejects.toThrow('NEXT_NOT_FOUND')
    expect(fabrika).not.toHaveBeenCalled()
    expect(urunOku).not.toHaveBeenCalled()
  })

  it('kiracı YALNIZ belirteçten gelir; sorgu beyaz listeden geçer (bilinmeyen parametre RPC parametresine girmez)', async () => {
    urunOku.mockResolvedValue({ ok: true, kimlikler: ['a', 'b'] })
    const sonuc = await urunKimlikleriniOku('lk-q=fan&lk-s-durum=taslak&p_tenant=baska-kiraci&p_boyut=1')
    expect(sonuc).toEqual({ ok: true, kimlikler: ['a', 'b'] })
    expect(sira.slice(0, 2)).toEqual(['kapi', 'istemci'])
    const [, kiraci, p] = urunOku.mock.calls[0] ?? []
    expect(kiraci).toBe(KIRACI)
    expect(p).toMatchObject({ p_ara: 'fan', p_durum: 'taslak' })
    expect(JSON.stringify(p)).not.toContain('baska-kiraci')
  })

  it('belirteçte kiracı yoksa okumaya null gider (okuma yetkisiz verir)', async () => {
    belirtec(null)
    urunOku.mockResolvedValue({ ok: false, hata: 'yetkisiz' })
    expect(await urunKimlikleriniOku('')).toEqual({ ok: false, hata: 'yetkisiz' })
    expect(urunOku.mock.calls[0]?.[1]).toBeNull()
  })

  it('okuma ya da istemci fırlatırsa sabit okunamadi döner (ham hata sızmaz)', async () => {
    urunOku.mockRejectedValue(new Error('gizli ayrıntı'))
    expect(await urunKimlikleriniOku('')).toEqual({ ok: false, hata: 'okunamadi' })
    fabrika.mockRejectedValue(new Error('gizli ayrıntı'))
    expect(await urunKimlikleriniOku('')).toEqual({ ok: false, hata: 'okunamadi' })
  })
})

describe('seriKimlikleriniOku', () => {
  it('kapı ilk; kiracı belirteçten; dil doğrulanır (geçersiz dil varsayılana düşer), sorgu beyaz listeden geçer', async () => {
    seriOku.mockResolvedValue({ ok: true, kimlikler: ['s1'] })
    expect(await seriKimlikleriniOku('seviye=seri&lk-s-durum=arsiv&lk-q=jet', 'en')).toEqual({ ok: true, kimlikler: ['s1'] })
    expect(sira.slice(0, 2)).toEqual(['kapi', 'istemci'])
    expect(seriOku.mock.calls[0]?.[1]).toBe(KIRACI)
    expect(seriOku.mock.calls[0]?.[2]).toMatchObject({ ara: 'jet', durum: 'arsiv', dil: 'en' })
    await seriKimlikleriniOku('', 'xx')
    expect(seriOku.mock.calls[1]?.[2]).toMatchObject({ dil: 'tr' })
  })

  it('kapı reddederse hiçbir şey çalışmaz; okuma fırlatırsa sabit okunamadi', async () => {
    seriOku.mockRejectedValue(new Error('x'))
    expect(await seriKimlikleriniOku('', 'tr')).toEqual({ ok: false, hata: 'okunamadi' })
    kapi.mockRejectedValue(new Error('NEXT_NOT_FOUND'))
    await expect(seriKimlikleriniOku('', 'tr')).rejects.toThrow('NEXT_NOT_FOUND')
  })
})
