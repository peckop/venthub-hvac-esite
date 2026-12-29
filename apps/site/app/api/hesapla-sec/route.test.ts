import { describe, expect, it, vi } from 'vitest'
import { FAN_FIKSTUR } from '@/lib/hesaplayici/fan-secim.fikstur'

/* Uç kabuğu: durum kodları ve önbellek başlıkları (çekirdek `hesapla-sec.test.ts`'te). Yükleyici testte fikstüre bağlanır. */
const yukleyici = vi.hoisted(() => ({ yukle: vi.fn() }))
vi.mock('@/lib/hesaplayici/fan-veri-yukle', () => ({ fanVeriSetiYukle: yukleyici.yukle }))
vi.mock('@/lib/tazeleme/gunluk', () => ({ gunluk: vi.fn() }))

import { dynamic, GET } from './route'

const iste = (sorgu: string, ip = '203.0.113.7') => GET(new Request('http://yerel.test/api/hesapla-sec?' + sorgu, { headers: { 'x-real-ip': ip } }))
const GECERLI = 'lang=tr&q=325&p=130&kul=yasam-calisma-alani&cikis=kanal&cap=200'

describe('GET /api/hesapla-sec', () => {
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
