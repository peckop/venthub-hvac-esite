import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'

/* Uç kabuğu: durum kodları ve önbellek başlıkları (çekirdek `hesapla-sec.test.ts`'te). Yükleyici testte fikstüre bağlanır. */
const yukleyici = vi.hoisted(() => ({ yukle: vi.fn(), urun: vi.fn() }))
vi.mock('@/lib/hesaplayici/fan-veri-yukle', () => ({ fanVeriSetiYukle: yukleyici.yukle, fanUrunBilgisiYukle: yukleyici.urun }))
vi.mock('@/lib/tazeleme/gunluk', () => ({ gunluk: vi.fn() }))

import { sogukAsamaBildir } from '@/lib/katalog/sayfa/hesapla-soguk-olcum'
import { dynamic, GET } from './route'

const iste = (sorgu: string, ip = '203.0.113.7') => GET(new Request('http://yerel.test/api/hesapla-sec?' + sorgu, { headers: { 'x-real-ip': ip } }))
const GECERLI = 'lang=tr&q=325&p=130&kul=yasam-calisma-alani&cikis=kanal&cap=200'
const ZENGIN = (sku: string) => ({ marka: 'Marka', seri: 'Seri · Kanal fanı', gorsel: 'https://medya.test/' + sku + '.webp', href: '/tr/urunler/' + sku })

describe('GET /api/hesapla-sec', () => {
  beforeEach(() => { yukleyici.urun.mockImplementation(async (_dil: string, skular: string[]) => Object.fromEntries(skular.map((s) => [s, ZENGIN(s)]))) })
  it('dönen her satır marka, seri, fotoğraf ve model adresiyle gelir (okuma yalnız dönen SKU lar için, dil uca geçer)', async () => {
    yukleyici.yukle.mockResolvedValue(FAN_FIKSTUR)
    const r = await iste(GECERLI, '203.0.113.21')
    const g = await r.json()
    expect(g.satirlar.length).toBeGreaterThan(0)
    for (const s of g.satirlar) expect(s).toMatchObject({ marka: 'Marka', seri: 'Seri · Kanal fanı', gorsel: 'https://medya.test/' + s.sku + '.webp', href: '/tr/urunler/' + s.sku })
    const [dil, skular] = yukleyici.urun.mock.calls.at(-1) ?? []
    expect(dil).toBe('tr')
    expect(skular).toEqual(g.satirlar.map((s: { sku: string }) => s.sku))
    expect(skular.length).toBeLessThanOrEqual(25)
    expect(r.headers.get('cache-control')).toBe('public, s-maxage=300')
    await iste(GECERLI.replace('lang=tr', 'lang=en'), '203.0.113.22')
    expect(yukleyici.urun.mock.calls.at(-1)?.[0]).toBe('en')
  })
  it('ürün bilgisi okuması düşerse satırlar eksik alanlı gelir, 200 ama önbelleğe girmez, ayrıntı sızmaz', async () => {
    yukleyici.yukle.mockResolvedValue(FAN_FIKSTUR)
    yukleyici.urun.mockRejectedValue(new Error('gizli-ayrinti'))
    const r = await iste(GECERLI, '203.0.113.23')
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('no-store')
    const g = await r.json()
    expect(g.satirlar[0].sku).toBe('VRT-17164')
    expect(g.satirlar[0].marka).toBeUndefined()
    expect(JSON.stringify(g)).not.toContain('gizli')
  })
  it('Server-Timing: önbellek isabetinde yalnız zenginlestirme; kaçırılınca soğuk aşamalar soguk- önekiyle (URN-436)', async () => {
    yukleyici.yukle.mockResolvedValue(FAN_FIKSTUR)
    const sicak = await iste(GECERLI, '203.0.113.31')
    expect(sicak.headers.get('server-timing')).toMatch(/^zenginlestirme;dur=\d+\.\d$/)
    yukleyici.yukle.mockImplementationOnce(async () => {
      sogukAsamaBildir([{ ad: 'modeller', ms: 4200.46 }, { ad: 'toplam', ms: 5800 }])
      return FAN_FIKSTUR
    })
    const soguk = await iste(GECERLI, '203.0.113.32')
    expect(soguk.headers.get('server-timing')).toMatch(/^soguk-modeller;dur=4200\.5, soguk-toplam;dur=5800\.0, zenginlestirme;dur=\d+\.\d$/)
    expect(soguk.status).toBe(200)
    // İstekler birbirinin aşamasını görmez.
    const sonraki = await iste(GECERLI, '203.0.113.33')
    expect(sonraki.headers.get('server-timing')).not.toContain('soguk-')
  })
  it('her istekte çalışır (force-dynamic), çerez yazmaz', async () => {
    expect(dynamic).toBe('force-dynamic')
    yukleyici.yukle.mockResolvedValue(FAN_FIKSTUR)
    const r = await iste(GECERLI, '203.0.113.11')
    expect(r.headers.get('set-cookie')).toBeNull()
  })
  it('geçerli istek 200 ve "public, s-maxage=300"; gövde sınırlı yanıt', async () => {
    yukleyici.yukle.mockResolvedValue(FAN_FIKSTUR)
    const r = await iste(GECERLI, '203.0.113.12')
    expect(r.status).toBe(200)
    expect(r.headers.get('cache-control')).toBe('public, s-maxage=300')
    const g = await r.json()
    expect(g.durum).toBe('ok')
    expect(g.satirlar[0].sku).toBe('VRT-17164')
  })
  it('geçersiz girdi 400 ve önbelleğe girmez', async () => {
    const r = await iste('lang=tr&q=abc&p=130&cikis=kanal', '203.0.113.13')
    expect(r.status).toBe(400)
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(await r.json()).toEqual({ durum: 'gecersiz' })
  })
  it('veri yükleyicisi düşerse 503, önbelleğe girmez, ayrıntı sızmaz', async () => {
    yukleyici.yukle.mockRejectedValue(new Error('gizli-ayrinti'))
    const r = await iste(GECERLI, '203.0.113.14')
    expect(r.status).toBe(503)
    expect(r.headers.get('cache-control')).toBe('no-store')
    expect(JSON.stringify(await r.json())).not.toContain('gizli')
  })
  it('oran sınırı: aynı istemciden pencere içinde azami üstü istek 429 alır', async () => {
    yukleyici.yukle.mockResolvedValue(FAN_FIKSTUR)
    const durumlar: number[] = []
    for (let i = 0; i < 32; i++) durumlar.push((await iste(GECERLI, '203.0.113.99')).status)
    expect(durumlar.slice(0, 30).every((d) => d === 200)).toBe(true)
    expect(durumlar.slice(30)).toEqual([429, 429])
  })
})
