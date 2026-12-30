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

import { pahaliEylemSiniri } from '@/lib/panel/liste/pahali-eylem-siniri'

import { seriKimlikleriniOku, urunKimlikleriniOku } from './kimlik-eylemi'

const KIRACI = '11111111-1111-4111-8111-111111111111'
const sira: string[] = []

function belirtec(kiraci: string | null, kullanici = 'u1'): void {
  fabrika.mockImplementation(async () => {
    sira.push('istemci')
    return {
      auth: {
        getUser: async () => ({ data: { user: { id: kullanici } }, error: null }),
        getClaims: async () => ({ data: { claims: { sub: kullanici, app_metadata: kiraci === null ? {} : { tenant_id: kiraci } } }, error: null }),
      },
    }
  })
}

beforeEach(() => {
  pahaliEylemSiniri.sifirla()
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

  it('belirteçte kiracı yoksa okuma HİÇ çağrılmaz (okunamadi)', async () => {
    belirtec(null)
    urunOku.mockResolvedValue({ ok: false, hata: 'yetkisiz' })
    expect(await urunKimlikleriniOku('')).toEqual({ ok: false, hata: 'okunamadi' })
    expect(urunOku).not.toHaveBeenCalled()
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

/** URN-437: kullanıcı anahtarlı sınır ve tek eşzamanlı eylem; ret = ne okuma ne ham ayrıntı. */
describe('pahalı eylem sınırı (URN-437)', () => {
  it('11. istek reddedilir: cok-istek, okuma ÇAĞRILMAZ, kiracı kimliği ve ham ayrıntı sızmaz', async () => {
    urunOku.mockResolvedValue({ ok: true, kimlikler: ['a'] })
    for (let i = 0; i < 10; i++) expect(await urunKimlikleriniOku('')).toEqual({ ok: true, kimlikler: ['a'] })
    const sonuc = await urunKimlikleriniOku('')
    expect(sonuc).toEqual({ ok: false, hata: 'cok-istek' })
    expect(JSON.stringify(sonuc)).not.toContain(KIRACI)
    expect(urunOku).toHaveBeenCalledTimes(10)
  })

  it('aynı kullanıcının Seri eylemi aynı kovayı paylaşır; başka kullanıcı etkilenmez', async () => {
    urunOku.mockResolvedValue({ ok: true, kimlikler: ['a'] })
    seriOku.mockResolvedValue({ ok: true, kimlikler: ['s'] })
    for (let i = 0; i < 10; i++) await urunKimlikleriniOku('')
    expect(await seriKimlikleriniOku('', 'tr')).toEqual({ ok: false, hata: 'cok-istek' })
    expect(seriOku).not.toHaveBeenCalled()
    belirtec(KIRACI, 'u2')
    expect(await urunKimlikleriniOku('')).toEqual({ ok: true, kimlikler: ['a'] })
    expect(await seriKimlikleriniOku('', 'tr')).toEqual({ ok: true, kimlikler: ['s'] })
  })

  it('paralel ikinci eylem reddedilir (okuma bir kez); ilk bitince kilit açılır', async () => {
    let bitir: (v: { ok: true; kimlikler: string[] }) => void = () => undefined
    urunOku.mockImplementationOnce(() => new Promise((res) => { bitir = res }))
    const ilk = urunKimlikleriniOku('')
    await vi.waitFor(() => expect(urunOku).toHaveBeenCalledTimes(1))
    expect(await urunKimlikleriniOku('')).toEqual({ ok: false, hata: 'cok-istek' })
    expect(await seriKimlikleriniOku('', 'tr')).toEqual({ ok: false, hata: 'cok-istek' })
    expect(urunOku).toHaveBeenCalledTimes(1)
    expect(seriOku).not.toHaveBeenCalled()
    bitir({ ok: true, kimlikler: ['a'] })
    expect(await ilk).toEqual({ ok: true, kimlikler: ['a'] })
    urunOku.mockResolvedValue({ ok: true, kimlikler: ['b'] })
    expect(await urunKimlikleriniOku('')).toEqual({ ok: true, kimlikler: ['b'] })
  })

  it('ilk eylem HATA verirse de kilit açılır (okunamadi sonrası yeni istek geçer)', async () => {
    let patla: (e: Error) => void = () => undefined
    urunOku.mockImplementationOnce(() => new Promise((_res, rej) => { patla = rej }))
    const ilk = urunKimlikleriniOku('')
    await vi.waitFor(() => expect(urunOku).toHaveBeenCalledTimes(1))
    expect(await urunKimlikleriniOku('')).toEqual({ ok: false, hata: 'cok-istek' })
    patla(new Error('gizli ayrıntı'))
    expect(await ilk).toEqual({ ok: false, hata: 'okunamadi' })
    urunOku.mockResolvedValue({ ok: true, kimlikler: ['c'] })
    expect(await urunKimlikleriniOku('')).toEqual({ ok: true, kimlikler: ['c'] })
  })

  it('kimlik belirteçten çözülemezse (kiracı yok) iş hiç çağrılmaz, sınır sayacı da oluşmaz', async () => {
    belirtec(null)
    urunOku.mockResolvedValue({ ok: false, hata: 'yetkisiz' })
    for (let i = 0; i < 12; i++) expect(await urunKimlikleriniOku('')).toEqual({ ok: false, hata: 'okunamadi' })
    expect(urunOku).not.toHaveBeenCalled()
  })

  it('MED: ikinci getUser YOK: getUser önce başarısız sonra başarılı olsa da okuma 0 kez, kiracı tek doğrulamadan gelir', async () => {
    let cagri = 0
    const getUser = async () => {
      cagri += 1
      return cagri === 1 ? { data: { user: null }, error: { message: 'ag' } } : { data: { user: { id: 'u1' } }, error: null }
    }
    fabrika.mockResolvedValue({
      auth: { getUser, getClaims: async () => ({ data: { claims: { sub: 'u1', app_metadata: { tenant_id: KIRACI } } }, error: null }) },
    })
    urunOku.mockResolvedValue({ ok: true, kimlikler: ['a'] })
    expect(await urunKimlikleriniOku('')).toEqual({ ok: false, hata: 'okunamadi' })
    expect(urunOku).not.toHaveBeenCalled()
    expect(cagri).toBe(1)
    // sonraki istek (artık başarılı): kiracıyı yine tek getUser ile alır ve doğru kiracıyla okur
    expect(await urunKimlikleriniOku('')).toEqual({ ok: true, kimlikler: ['a'] })
    expect(cagri).toBe(2)
    expect(urunOku.mock.calls[0]?.[1]).toBe(KIRACI)
  })
})
