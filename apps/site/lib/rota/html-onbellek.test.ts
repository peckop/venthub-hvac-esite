import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'

/**
 * URN-277: vitrin HTML yanıtı tarayıcıda her açılışta doğrulanır (max-age=0, must-revalidate); statik dosya ve API bu kapsama girmez.
 * `next.config` ortam değişkenini modül yüklenirken okur, bu yüzden her durum için modül yeniden yüklenir.
 */
const require = createRequire(import.meta.url)
const { match } = require('next/dist/compiled/path-to-regexp') as { match: (kaynak: string) => (yol: string) => false | { params: object } }

async function basliklar(canli: boolean) {
  vi.resetModules()
  vi.stubEnv('VENTHUB_YAYIN', canli ? 'canli' : '')
  const { default: yapilandirma } = await import('../../next.config')
  const liste = await yapilandirma.headers?.()
  vi.unstubAllEnvs()
  return liste ?? []
}

const onbellekKurali = (liste: Awaited<ReturnType<typeof basliklar>>) => liste.find((k) => k.headers.some((h) => h.key === 'Cache-Control'))

describe('HTML önbellek başlığı (URN-277)', () => {
  it.each([true, false])('canlı=%s: Cache-Control kuralı vardır ve tarayıcıya tazelik 0 + doğrulama der', async (canli) => {
    const kural = onbellekKurali(await basliklar(canli))
    expect(kural).toBeDefined()
    expect(kural?.headers).toEqual([{ key: 'Cache-Control', value: 'max-age=0, must-revalidate' }])
    // Eski sayfayı sessizce veren iki ifade başlıkta YOK: s-maxage ISR'ın kendi başlığıdır (Next yazmaz, biz değiştiririz), swr tarayıcıyı bayata iter.
    expect(kural?.headers[0]?.value).not.toMatch(/stale-while-revalidate|immutable/)
  })

  it('kapsam: dil önekli sayfalar (kök, alt yol, iki dil) girer; /_next, /api, statik dosya, robots, site haritası ve öneksiz yol girmez', async () => {
    const kural = onbellekKurali(await basliklar(true))
    const eslesir = match(kural?.source ?? '')
    for (const yol of ['/tr', '/en', '/tr/urunler', '/tr/uygulama-alanlari/otopark-havalandirmasi', '/en/applications/car-parks']) expect(eslesir(yol), yol).not.toBe(false)
    for (const yol of ['/_next/static/chunks/a.js', '/api/saglik', '/robots.txt', '/sitemap.xml', '/favicon.ico', '/de/urunler', '/trx', '/']) expect(eslesir(yol), yol).toBe(false)
  })

  it.each([true, false])('canlı=%s: oturumlu sayfalar (hesap, account, panel) SON değerde private + no-store kalır, vitrin sayfaları ve belgeler max-age=0 olur', async (canli) => {
    const liste = await basliklar(canli)
    // Next kuralları sırayla uygular, aynı anahtarda son eşleşen kazanır.
    const etkin = (yol: string): string | undefined => {
      let deger: string | undefined
      for (const k of liste) {
        const h = k.headers.find((x) => x.key === 'Cache-Control')
        if (h !== undefined && match(k.source)(yol) !== false) deger = h.value
      }
      return deger
    }
    for (const yol of ['/tr/hesap', '/tr/hesap/siparisler', '/en/account', '/en/account/orders', '/tr/panel', '/en/panel/belge-onizle']) {
      expect(etkin(yol), yol).toContain('private')
      expect(etkin(yol), yol).toContain('no-store')
    }
    for (const yol of ['/tr', '/tr/urunler', '/en/applications/car-parks', '/tr/hesapla', '/tr/hesaplama-rehberi']) expect(etkin(yol), yol).toBe('max-age=0, must-revalidate')
  })

  it('canlı değilken noindex kuralı korunur (önizleme arama motoruna sızmaz); canlıdayken yalnız önbellek kuralı kalır', async () => {
    const onizleme = await basliklar(false)
    expect(onizleme.some((k) => k.headers.some((h) => h.key === 'X-Robots-Tag' && h.value === 'noindex, nofollow'))).toBe(true)
    const canli = await basliklar(true)
    // ALT-369 + ALT-371: canlıda noindex yalnız teklif onay adreslerinde (belirteçli adres) ve giriş sayfalarında vardır; genel kural canlıda yok.
    const robotsKurallari = canli.filter((k) => k.headers.some((h) => h.key === 'X-Robots-Tag'))
    expect(robotsKurallari.map((k) => k.source)).toEqual(['/tr/teklif/:yol*', '/en/quote/:yol*', '/tr/auth/:yol*', '/en/auth/:yol*'])
  })
})
