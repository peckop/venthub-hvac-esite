// @vitest-environment node
import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { dilOnekiKarari } from '@/lib/dil-oneki'
import { sayfaCoz, type SayfaYukleyicileri } from '@/lib/katalog/sayfa/cozum'
import { tabloKaydi } from '@/lib/katalog/sayfa/tablo-kaydi'
import { BILINMEYEN_ISARET_BASLIGI } from '@/lib/bilinmeyen-adres'
import yapilandirma from '../../next.config'
import type { YenilemeSonucu } from '@/lib/yetki/oturum-yenile'

/**
 * INV-YENI-SITE-404-KAYIT-1 (ALT-375): bilinmeyen adresin 404 yanıtı ISR önbelleğine adres başına kalıcı kayıt olarak GİRMEZ.
 * Canlıda ölçüldü: rastgele `/tr/urunler/<x>` ve `/<x>.png` her yeni adreste `X-Nextjs-Cache: MISS`, ikinci istekte `HIT`.
 * Kapılar: (1) tablodaki katalog adresi proxy'den geçer, tabloda olmayan proxy'de 404 olur (sayfa çizilmez); proxy kararı `sayfaCoz` kararıyla
 * aynıdır; (2) uzantılı tek parçalı bilinmeyen yol yakalayıcı rotaya yazılır. Derlenmiş çıktıdaki ölçüm ALT-375 raporundadır.
 */
const yenile = vi.hoisted(() => ({ sonuc: { tur: 'gerekmedi', yazilacaklar: [] } as YenilemeSonucu }))
vi.mock('@/lib/yetki/oturum-yenile', () => ({ oturumuYenile: vi.fn(async () => yenile.sonuc) }))
import { proxy } from '../../proxy'



describe('tabloKaydi', () => {
  it('tablodaki gerçek adres kayıt verir; slug, bölüm ya da dil yanlışsa null', () => {
    expect(tabloKaydi('tr', 'urunler', 'rastgele-yok')).toBeNull()
    expect(tabloKaydi('en', 'urunler', 'x')).toBeNull() // bölüm adı başka dilin
    expect(tabloKaydi('tr', 'bilinmeyen', 'x')).toBeNull()
    expect(tabloKaydi('tr', 'urunler', '__proto__')).toBeNull()
  })

  it('sayfaCoz ile aynı karar: tabloda yoksa sayfa da DB\'ye gitmeden yok der', async () => {
    const yasak = vi.fn(async () => {
      throw new Error('DB\'ye gidilmemeli')
    })
    const yukleyiciler: SayfaYukleyicileri = { kategori: yasak, aile: yasak, ustAile: yasak, model: yasak, uygulamalar: yasak, marka: yasak }
    for (const [dil, bolum, slug] of [['tr', 'urunler', 'rastgele-yok'], ['en', 'products', 'zzz'], ['tr', 'markalar', 'yok-marka']] as const) {
      expect(tabloKaydi(dil, bolum, slug)).toBeNull()
      expect(await sayfaCoz(dil, bolum, slug, yukleyiciler)).toEqual({ durum: 'yok' })
    }
    expect(yasak).not.toHaveBeenCalled()
  })
})

describe('dilOnekiKarari: bilinmeyen katalog adresi', () => {
  it('tabloda olmayan adres 404 (sayfa çizilmez), ürünler/marka/uygulama alanları ve iki dil', () => {
    for (const yol of ['/tr/urunler/rastgele-yok', '/en/products/zzz', '/tr/markalar/yok', '/en/applications/yok', '/tr/uygulama-alanlari/yok']) {
      expect(dilOnekiKarari({ yol }), yol).toEqual({ tur: 'tabloda-yok', durum: 404 })
    }
  })

  it('proxy düz metin DÖNMEZ: isteği işaretleyip geçirir (tasarımlı 404 sayfasına yazım next.config kuralındadır), noindex; telefon varyantı atlanır', async () => {
    for (const ua of ['Mozilla/5.0 (Windows NT 10.0)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1']) {
      const y = await proxy(new NextRequest('https://ornek.test/tr/urunler/rastgele-yok', { headers: { 'user-agent': ua } }))
      expect(y.status).toBe(200)
      expect(y.headers.get(`x-middleware-request-${BILINMEYEN_ISARET_BASLIGI}`)).toBe('1')
      expect(y.headers.get('x-middleware-request-x-vh-mobil')).toBeNull()
      expect(y.headers.get('x-middleware-rewrite')).toBeNull()
      expect(y.headers.get('x-robots-tag')).toBe('noindex')
    }
  })

  it('istemci işareti taklit edemez: gerçek adreste gönderilen işaret silinir', async () => {
    const y = await proxy(new NextRequest('https://ornek.test/tr/iletisim', { headers: { [BILINMEYEN_ISARET_BASLIGI]: '1' } }))
    expect(y.headers.get(`x-middleware-request-${BILINMEYEN_ISARET_BASLIGI}`)).toBeNull()
    expect(y.headers.get('x-robots-tag')).toBeNull()
  })

  it('kapsam dışı: bölüm kökü, rehber/yazı, sabit sayfa ve çok parçalı yol karara girmez', () => {
    for (const yol of ['/tr/urunler', '/tr/bilgi-merkezi', '/tr/yasal/kvkk', '/en/legal/cookies', '/tr/urunler/a/b', '/tr/iletisim']) {
      expect(dilOnekiKarari({ yol }).tur, yol).not.toBe('tabloda-yok')
    }
  })
})

describe('next.config: bilinmeyen katalog adresi', () => {
  it('işaret başlığı varsa /<dil>/<bölüm>/<ad> aynı dilde yakalayıcıya yazılır; kural beforeFiles başında', async () => {
    const yazimlar = await yapilandirma.rewrites?.()
    const once = Array.isArray(yazimlar) ? [] : (yazimlar?.beforeFiles ?? [])
    const has = [{ type: 'header', key: BILINMEYEN_ISARET_BASLIGI, value: '1' }]
    expect(once.slice(0, 4)).toEqual([
      { source: '/tr/:bolum/:slug', has, destination: '/tr/yok/yok/yok' },
      { source: '/tr/:ad', has, destination: '/tr/yok/yok/yok' },
      { source: '/en/:bolum/:slug', has, destination: '/en/yok/yok/yok' },
      { source: '/en/:ad', has, destination: '/en/yok/yok/yok' },
    ])
  })
})

describe('dilOnekiKarari: tek parçalı bilinmeyen kök adı', () => {
  it('/<dil>/<rastgele> proxy 404 (kayıt oluşmaz); tablodaki tüm tek parçalı adresler, panel ve alt yollu kökler geçer', () => {
    for (const yol of ['/tr/rastgele', '/en/zzz', '/tr/rastgele-urunler', '/en/urunler', '/tr/__proto__']) {
      expect(dilOnekiKarari({ yol }), yol).toEqual({ tur: 'tabloda-yok', durum: 404 })
    }
    for (const yol of ['/tr', '/tr/urunler', '/en/products', '/tr/arama', '/en/search', '/tr/hesap', '/en/account', '/tr/iletisim', '/tr/panel', '/en/panel', '/tr/yasal', '/tr/auth', '/tr/teklif-iste', '/tr/bilgi-merkezi', '/en/legal']) {
      expect(dilOnekiKarari({ yol }).tur, yol).not.toBe('tabloda-yok')
    }
  })
})

describe('dilOnekiKarari: iki parçalı bilinmeyen kök adı', () => {
  it('/<dil>/<rastgele>/<ad> proxy 404 (kayıt oluşmaz); bilinen kökün alt yolları geçer', () => {
    for (const yol of ['/tr/rastgele/ad', '/en/zzz/yyy', '/tr/__proto__/x']) {
      expect(dilOnekiKarari({ yol }), yol).toEqual({ tur: 'tabloda-yok', durum: 404 })
    }
    for (const yol of ['/tr/yasal/kvkk', '/en/legal/cookies', '/tr/bilgi-merkezi/DB-de-yeni-yazi', '/tr/panel/x', '/tr/teklif/T-1', '/en/quote/T-1', '/tr/teklif-iste/tesekkurler', '/en/request-quote/thank-you']) {
      expect(dilOnekiKarari({ yol }).tur, yol).not.toBe('tabloda-yok')
    }
  })

  it('bilinen kök altında bilinmeyen alt ad de 404 (ALT-467): yasal, hesap, sepet, odeme, auth, arama; iki dil', () => {
    for (const yol of ['/tr/yasal/yok', '/tr/hesap/yok', '/tr/sepet/yok', '/tr/odeme/yok', '/tr/auth/yok', '/tr/arama/yok', '/en/legal/yok', '/en/account/yok', '/tr/teklif-iste/yok', '/en/request-quote/yok', '/en/knowledge-hub/yok']) {
      expect(dilOnekiKarari({ yol }), yol).toEqual({ tur: 'tabloda-yok', durum: 404 })
    }
  })
})

describe('next.config: bilinmeyen dosya adı', () => {
  it('uzantılı tek parçalı yol afterFiles kuralıyla yakalayıcı rotaya yazılır; kural dosya sisteminden sonra gelir', async () => {
    const yazimlar = await yapilandirma.rewrites?.()
    const kurallar = Array.isArray(yazimlar) ? [] : (yazimlar?.afterFiles ?? [])
    expect(kurallar[0]).toEqual({ source: '/:dosya([^/]+\\.[A-Za-z0-9]+)', destination: '/tr/yok/yok/yok' })
    expect(kurallar[1]).toEqual({ source: '/:dil(tr|en|trm|enm)/:dosya([^/]+\\.[A-Za-z0-9]+)', destination: '/tr/yok/yok/yok' })
    const desen = new RegExp(`^${String(kurallar[0]?.source).replace('/:dosya(', '/(').replace(/\)$/, ')')}$`)
    for (const yol of ['/rastgele1.png', '/x.css', '/a.b.js']) expect(desen.test(yol), yol).toBe(true)
    for (const yol of ['/tr', '/tr/x.png', '/x']) expect(desen.test(yol), yol).toBe(false)
    const dilli = /^\/(tr|en|trm|enm)\/[^/]+\.[A-Za-z0-9]+$/
    for (const yol of ['/tr/x.png', '/trm/a.css', '/en/b.js']) expect(dilli.test(yol), yol).toBe(true)
    for (const yol of ['/tr/iletisim', '/tr/urunler/x.png', '/tr', '/x.png']) expect(dilli.test(yol), yol).toBe(false)
  })
})

describe('sıra: eski adres 308/410 kararı tabloda-yok 404 kararından ÖNCE gelir (geçiş günü)', () => {
  it('yönlendirme tablosundaki dil önekli tek parçalı her eski adres 308 alır, 404 almaz; kalkmış adres 410', async () => {
    const { ESKI_ADRES_HARITASI, GONE_ADRESLERI } = await import('@/lib/yonlendirme')
    const tekParca = (yol: string): boolean => /^\/(tr|en)\/[^/]+$/.test(yol)
    const eskiler = [...ESKI_ADRES_HARITASI.keys()].filter(tekParca)
    expect(eskiler.length).toBeGreaterThan(0)
    for (const yol of eskiler) expect(dilOnekiKarari({ yol }).tur, yol).toBe('eski-adres')
    for (const yol of [...GONE_ADRESLERI].filter(tekParca)) expect(dilOnekiKarari({ yol }).tur, yol).toBe('gone')
  })
})
