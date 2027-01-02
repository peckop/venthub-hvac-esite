// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { YenilemeSonucu } from '@/lib/yetki/oturum-yenile'

/**
 * `proxy.ts` uçtan uca (ALT-371 aşama 1): oturum yenileme sonucunun yanıta ve isteğe işlenmesi. Yenilemenin kendisi
 * (`lib/yetki/oturum-yenile.test.ts`) ve dil kararı (`lib/dil-oneki.test.ts`) ayrı testlerde; burada yalnız birleşim.
 */
const yenile = vi.hoisted(() => ({ sonuc: { tur: 'gerekmedi', yazilacaklar: [] } as YenilemeSonucu }))
vi.mock('@/lib/yetki/oturum-yenile', () => ({ oturumuYenile: vi.fn(async () => yenile.sonuc) }))

import { proxy } from './proxy'

const YENI: YenilemeSonucu = {
  tur: 'yenilendi',
  yazilacaklar: [{ name: 'sb-abcdefgh-auth-token', value: 'base64-YENI', options: { path: '/', sameSite: 'lax', maxAge: 34_560_000, secure: true } }],
}
const SILINEN: YenilemeSonucu = {
  tur: 'temizlendi',
  yazilacaklar: [{ name: 'sb-abcdefgh-auth-token', value: '', options: { path: '/', sameSite: 'lax', maxAge: 0, secure: true } }],
}

const istek = (yol: string, cerez = 'sb-abcdefgh-auth-token=base64-ESKI') => new NextRequest(`https://ornek.test${yol}`, { headers: { cookie: cerez } })

beforeEach(() => {
  yenile.sonuc = { tur: 'gerekmedi', yazilacaklar: [] }
})

describe('proxy · yenileme yokken', () => {
  it('dil önekli yol geçer; Set-Cookie ve önbellek başlığı eklenmez', async () => {
    const y = await proxy(istek('/tr/urunler'))
    expect(y.headers.get('x-middleware-next')).toBe('1')
    expect(y.headers.get('set-cookie')).toBeNull()
    expect(y.headers.get('cache-control')).toBeNull()
  })

  it('dil önekli olmayan yol 307 alır (yenileme çalışmış olsa da dil kararı korunur)', async () => {
    const y = await proxy(istek('/urunler'))
    expect(y.status).toBe(307)
    expect(y.headers.get('location')).toBe('https://ornek.test/tr/urunler')
  })
})

describe('proxy · yenilenen oturum çerezi', () => {
  it('geçen istekte: yanıta Set-Cookie, Cache-Control private no-store, aynı isteğe yeni çerez (Server Component görsün)', async () => {
    yenile.sonuc = YENI
    const y = await proxy(istek('/tr/urunler'))
    expect(y.headers.get('x-middleware-next')).toBe('1')
    expect(y.headers.get('set-cookie')).toContain('sb-abcdefgh-auth-token=base64-YENI')
    expect(y.headers.get('set-cookie')).toMatch(/Secure/i)
    expect(y.headers.get('cache-control')).toBe('private, no-store')
    // `NextResponse.next({ request })`: aşağı akışa giden istek çerezi YENİ değerdir.
    expect(y.headers.get('x-middleware-request-cookie')).toContain('base64-YENI')
    expect(y.headers.get('x-middleware-request-cookie')).not.toContain('base64-ESKI')
  })

  it.each([
    ['/urunler', 307],
    ['/about', 307],
  ])('%s yönlendirmesi (%s) yenilenen çerezi taşır, önbelleğe girmez', async (yol, durum) => {
    yenile.sonuc = YENI
    const y = await proxy(istek(yol))
    expect(y.status).toBe(durum)
    expect(y.headers.get('set-cookie')).toContain('base64-YENI')
    expect(y.headers.get('cache-control')).toBe('private, no-store')
  })

  it('308 (eski adres), 404 (iç yol) ve 410 (kalkmış adres) yanıtları da yenilenen çerezi taşır', async () => {
    const { ESKI_ADRES_HARITASI, GONE_ADRESLERI } = await import('@/lib/yonlendirme')
    const eski = [...ESKI_ADRES_HARITASI.keys()][0]
    const gone = [...GONE_ADRESLERI][0]
    const yollar: Array<[string, number]> = [['/en/hesap', 404]]
    if (eski !== undefined) yollar.push([eski, 308])
    if (gone !== undefined) yollar.push([gone, 410])
    // Gerçek GONE verisi boş olabilir (kalkmış adres yok); 410 yolu `dil-oneki.test.ts`'te enjekte kümeyle ölçülür ve çerez
    // taşıma yanıt türüne bakmaz (`proxy.ts` tek yoldan yazar). Burada 404 ve 308 zorunlu, 410 veri varsa.
    expect(yollar.map(([, d]) => d)).toEqual(expect.arrayContaining([404, 308]))
    yenile.sonuc = YENI
    for (const [yol, durum] of yollar) {
      const y = await proxy(istek(yol))
      expect(y.status, yol).toBe(durum)
      expect(y.headers.get('set-cookie'), yol).toContain('base64-YENI')
      expect(y.headers.get('cache-control'), yol).toBe('private, no-store')
    }
  })

  it('kesin retle temizlenen çerez Max-Age=0 ile silinir ve isteğin çerezinden de düşer', async () => {
    yenile.sonuc = SILINEN
    const y = await proxy(istek('/tr/urunler'))
    expect(y.headers.get('set-cookie')).toMatch(/sb-abcdefgh-auth-token=;/)
    expect(y.headers.get('set-cookie')).toMatch(/Max-Age=0/i)
    expect(y.headers.get('x-middleware-request-cookie') ?? '').not.toContain('sb-abcdefgh-auth-token')
  })

  it('oran sınırına takılan, SDK payı içindeki oturum: çerez yalnız aşağı akışa giden istekten düşer, Set-Cookie YOK', async () => {
    yenile.sonuc = { tur: 'atlandi', neden: 'oran-siniri', yazilacaklar: [], istektenDusur: ['sb-abcdefgh-auth-token'] }
    const y = await proxy(istek('/tr/urunler', 'sb-abcdefgh-auth-token=base64-ESKI; NEXT_LOCALE=tr'))
    expect(y.headers.get('x-middleware-next')).toBe('1')
    expect(y.headers.get('set-cookie')).toBeNull()
    const iletilen = y.headers.get('x-middleware-request-cookie') ?? ''
    expect(iletilen).not.toContain('sb-abcdefgh-auth-token')
    expect(iletilen).toContain('NEXT_LOCALE=tr')
  })

  // ALT-292: çerez düşürülen isteğe dahili işaret konur (sayfa girişe/404'e atmadan bir kez yeniden denesin); istemciden gelen sahte işaret her istekte silinir.
  it('çerezi düşürülen istek işaret başlığı taşır (yol + sorgu); çerez düşmeyen istek taşımaz', async () => {
    yenile.sonuc = { tur: 'atlandi', neden: 'zaman-asimi', yazilacaklar: [], istektenDusur: ['sb-abcdefgh-auth-token'] }
    const y = await proxy(istek('/tr/hesap?sekme=siparisler'))
    expect(y.headers.get('x-middleware-request-x-oturum-yenileme-gecici')).toBe('/tr/hesap?sekme=siparisler')
    yenile.sonuc = { tur: 'atlandi', neden: 'oran-siniri', yazilacaklar: [] }
    const yok = await proxy(istek('/tr/hesap'))
    expect(yok.headers.get('x-middleware-request-x-oturum-yenileme-gecici')).toBeNull()
  })

  it('istemciden gelen sahte işaret başlığı silinir (yenileme yokken de, çerez düşerken de)', async () => {
    const sahte = (yol: string) => new NextRequest(`https://ornek.test${yol}`, { headers: { cookie: 'sb-abcdefgh-auth-token=base64-ESKI', 'x-oturum-yenileme-gecici': '/tr/panel' } })
    const y = await proxy(sahte('/tr/hesap'))
    expect(y.headers.get('x-middleware-request-x-oturum-yenileme-gecici')).toBeNull()
    yenile.sonuc = { tur: 'atlandi', neden: 'zaman-asimi', yazilacaklar: [], istektenDusur: ['sb-abcdefgh-auth-token'] }
    const d = await proxy(sahte('/tr/hesap'))
    expect(d.headers.get('x-middleware-request-x-oturum-yenileme-gecici')).toBe('/tr/hesap')
  })

  it('yeniden deneme işareti (?yd=1): çerez düşmeyen turda temiz adrese 307 (yenilenen çerez taşınır); çerez yine düşerse işaret KALIR (döngü yok)', async () => {
    const y = await proxy(istek('/tr/hesap?sekme=siparisler&yd=1'))
    expect(y.status).toBe(307)
    expect(y.headers.get('location')).toBe('https://ornek.test/tr/hesap?sekme=siparisler')
    yenile.sonuc = YENI
    const yeni = await proxy(istek('/tr/panel?yd=1'))
    expect(yeni.status).toBe(307)
    expect(yeni.headers.get('location')).toBe('https://ornek.test/tr/panel')
    expect(yeni.headers.get('set-cookie')).toContain('base64-YENI')
    yenile.sonuc = { tur: 'atlandi', neden: 'zaman-asimi', yazilacaklar: [], istektenDusur: ['sb-abcdefgh-auth-token'] }
    const kalan = await proxy(istek('/tr/hesap?yd=1'))
    expect(kalan.status).toBe(200)
    expect(kalan.headers.get('x-middleware-request-x-oturum-yenileme-gecici')).toBe('/tr/hesap?yd=1')
    yenile.sonuc = { tur: 'gerekmedi', yazilacaklar: [] }
    const baska = await proxy(istek('/tr/hesap?yd=2'))
    expect(baska.status).toBe(200)
  })

  it('atlanan yenileme (oran sınırı, geçici hata) çerezi ve başlıkları olduğu gibi bırakır', async () => {
    yenile.sonuc = { tur: 'atlandi', neden: 'oran-siniri', yazilacaklar: [] }
    const y = await proxy(istek('/tr/urunler'))
    expect(y.headers.get('set-cookie')).toBeNull()
    expect(y.headers.get('cache-control')).toBeNull()
  })
})

describe('proxy · eski sorgulu Hesapla adresi (TSR-331, HS3-6, HS3-78)', () => {
  it.each([
    ['/tr/hesapla?arac=jet&detay=1&utm_source=a', '/tr/hesapla/jet-fan?detay=1&utm_source=a'],
    ['/en/calculate?arac=jet&detay=1&utm_source=a', '/en/calculate/jet-fan?detay=1&utm_source=a'],
    ['/tr/hesapla?arac=perde', '/tr/hesapla/hava-perdesi'],
    ['/en/calculate?mekan=mutfak&alan=12', '/en/calculate/room-fan?mekan=mutfak&alan=12'],
    ['/tr/hesapla?gor=muh', '/tr/hesapla/oda-icin-fan?gor=muh'],
  ])('%s → 308 %s (arac düşer, kalan sorgu aynen)', async (yol, hedef) => {
    const y = await proxy(istek(yol))
    expect(y.status).toBe(308)
    expect(y.headers.get('location')).toBe(`https://ornek.test${hedef}`)
  })

  it('giriş yönlenmez: sorgusuz, yalnız tanınmayan sorgu (utm, fbclid) ve tanınmayan araç', async () => {
    for (const yol of ['/tr/hesapla', '/en/calculate', '/tr/hesapla?utm_source=x&fbclid=y', '/tr/hesapla?arac=xyz']) {
      const y = await proxy(istek(yol))
      expect(y.status, yol).toBe(200)
      expect(y.headers.get('location'), yol).toBeNull()
    }
  })

  it('araç adresi sorguluyken yönlenmez (kendi adresinde açılır)', async () => {
    const y = await proxy(istek('/tr/hesapla/jet-fan?detay=1&mekan=mutfak'))
    expect(y.status).toBe(200)
    expect(y.headers.get('location')).toBeNull()
  })

  it('yenilenen oturum çerezi 308 yanıtında kalır ve yanıt ortak önbelleğe girmez', async () => {
    yenile.sonuc = YENI
    const y = await proxy(istek('/tr/hesapla?arac=jet'))
    expect(y.status).toBe(308)
    expect(y.headers.get('set-cookie')).toContain('sb-abcdefgh-auth-token=base64-YENI')
    expect(y.headers.get('cache-control')).toBe('private, no-store')
  })

  it('çerezsiz 308 önbelleği sürekli doğrulatır (yönlendirme bayatlayınca ziyaretçi kilitlenmez)', async () => {
    const y = await proxy(istek('/tr/hesapla?arac=perde'))
    expect(y.status).toBe(308)
    expect(y.headers.get('cache-control')).toBe('max-age=0, must-revalidate')
  })
})
