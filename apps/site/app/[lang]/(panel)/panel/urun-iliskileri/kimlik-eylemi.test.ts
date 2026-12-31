// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** URN-435: Ürün ilişkileri "hepsini seç" kimlik eylemi. Ağ yok: kapı, Supabase ve okuma katmanı sahte; kiracı yalnız belirteçten gelir. */
const kapi = vi.hoisted(() => vi.fn<() => Promise<void>>())
const fabrika = vi.hoisted(() => vi.fn())
const oku = vi.hoisted(() => vi.fn())
vi.mock('@/lib/yetki', () => ({ panelKapisi: kapi }))
vi.mock('@/lib/supabase/sunucu', () => ({ supabaseSunucuIstemcisi: fabrika }))
vi.mock('@/lib/panel/urun-iliskileri/okuma', () => ({ iliskiKimlikleriOku: oku }))

import { pahaliEylemSiniri } from '@/lib/panel/liste/pahali-eylem-siniri'

import { iliskiKimlikleriniOku } from './kimlik-eylemi'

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

  it('belirteçte kiracı yoksa okuma HİÇ çağrılmaz (okunamadi); okuma fırlatırsa sabit okunamadi', async () => {
    belirtec(null)
    oku.mockResolvedValue({ ok: false, hata: 'yetkisiz' })
    expect(await iliskiKimlikleriniOku('', 'tr')).toEqual({ ok: false, hata: 'okunamadi' })
    expect(oku).not.toHaveBeenCalled()
    belirtec(KIRACI)
    oku.mockRejectedValue(new Error('gizli'))
    expect(await iliskiKimlikleriniOku('', 'tr')).toEqual({ ok: false, hata: 'okunamadi' })
  })

  it('URN-437: 11. istek cok-istek (okuma yok, kimlik sızmaz); başka kullanıcı etkilenmez', async () => {
    oku.mockResolvedValue({ ok: true, kimlikler: ['i'] })
    for (let i = 0; i < 10; i++) expect(await iliskiKimlikleriniOku('', 'tr')).toEqual({ ok: true, kimlikler: ['i'] })
    const sonuc = await iliskiKimlikleriniOku('', 'tr')
    expect(sonuc).toEqual({ ok: false, hata: 'cok-istek' })
    expect(JSON.stringify(sonuc)).not.toContain(KIRACI)
    expect(oku).toHaveBeenCalledTimes(10)
    belirtec(KIRACI, 'u2')
    expect(await iliskiKimlikleriniOku('', 'tr')).toEqual({ ok: true, kimlikler: ['i'] })
  })

  it('URN-437: paralel ikinci istek reddedilir; ilk başarıyla bitince kilit açılır', async () => {
    let bitir: (v: { ok: true; kimlikler: string[] }) => void = () => undefined
    oku.mockImplementationOnce(() => new Promise((res) => { bitir = res }))
    const ilk = iliskiKimlikleriniOku('', 'tr')
    await vi.waitFor(() => expect(oku).toHaveBeenCalledTimes(1))
    expect(await iliskiKimlikleriniOku('', 'tr')).toEqual({ ok: false, hata: 'cok-istek' })
    expect(oku).toHaveBeenCalledTimes(1)
    bitir({ ok: true, kimlikler: ['i'] })
    expect(await ilk).toEqual({ ok: true, kimlikler: ['i'] })
    oku.mockResolvedValue({ ok: true, kimlikler: ['j'] })
    expect(await iliskiKimlikleriniOku('', 'tr')).toEqual({ ok: true, kimlikler: ['j'] })
  })
})
