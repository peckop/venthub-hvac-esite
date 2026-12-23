// @vitest-environment node
import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { dilOnekiKarari } from '@/lib/dil-oneki'
import { sayfaCoz, type SayfaYukleyicileri } from '@/lib/katalog/sayfa/cozum'
import { tabloKaydi } from '@/lib/katalog/sayfa/tablo-kaydi'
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

const istek = (yol: string) => proxy(new NextRequest(`https://ornek.test${yol}`))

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

  it('proxy 404 yanıtı verir, yazım ya da yönlendirme yapmaz', async () => {
    const y = await istek('/tr/urunler/rastgele-yok')
    expect(y.status).toBe(404)
    expect(y.headers.get('x-middleware-rewrite')).toBeNull()
    expect(y.headers.get('x-robots-tag')).toBe('noindex')
  })

  it('kapsam dışı: bölüm kökü, rehber/yazı, sabit sayfa ve çok parçalı yol karara girmez', () => {
    for (const yol of ['/tr/urunler', '/tr/bilgi-merkezi/herhangi', '/tr/yasal/kvkk', '/en/legal/cookies', '/tr/urunler/a/b', '/tr/iletisim']) {
      expect(dilOnekiKarari({ yol }).tur, yol).not.toBe('tabloda-yok')
    }
  })
})

describe('next.config: bilinmeyen dosya adı', () => {
  it('uzantılı tek parçalı yol afterFiles kuralıyla yakalayıcı rotaya yazılır; kural dosya sisteminden sonra gelir', async () => {
    const yazimlar = await yapilandirma.rewrites?.()
    const kurallar = Array.isArray(yazimlar) ? [] : (yazimlar?.afterFiles ?? [])
    expect(kurallar).toEqual([{ source: '/:dosya([^/]+\\.[A-Za-z0-9]+)', destination: '/tr/yok/yok/yok' }])
    const desen = new RegExp(`^${String(kurallar[0]?.source).replace('/:dosya(', '/(').replace(/\)$/, ')')}$`)
    for (const yol of ['/rastgele1.png', '/x.css', '/a.b.js']) expect(desen.test(yol), yol).toBe(true)
    for (const yol of ['/tr', '/tr/x.png', '/x']) expect(desen.test(yol), yol).toBe(false)
  })
})
