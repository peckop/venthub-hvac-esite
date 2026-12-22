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

  it('atlanan yenileme (oran sınırı, geçici hata) çerezi ve başlıkları olduğu gibi bırakır', async () => {
    yenile.sonuc = { tur: 'atlandi', neden: 'oran-siniri', yazilacaklar: [] }
    const y = await proxy(istek('/tr/urunler'))
    expect(y.headers.get('set-cookie')).toBeNull()
    expect(y.headers.get('cache-control')).toBeNull()
  })
})
