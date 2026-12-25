/**
 * INV-YENI-SITE-404-DURUM-1 (ALT-461): olmayan adres HTTP 404 verir VE ilk sunucu HTML'inde h1 vardır (JS çalışmadan).
 * Neden: sayfa düzeyinde `notFound()` kabuk düzeyinde boş `__next_error__` kabuğu basıyordu (h1 yok); yakalayıcı rotadaki Suspense
 * yedeği h1'i getirir ama durum kodunu 200'e çevirme riski taşır (arama motorunda bozuk sayfa). Durum kodu h1'den ÖNCE gelir:
 * bu test ikisini birlikte ister, ikinci istek (önbellekten) de 404 dönmelidir.
 * Derlenmiş uygulamaya (`next start`) karşı koşar; `request` tarayıcıyı değil ham yanıtı okur (ilk HTML).
 */
import { expect, test } from '@playwright/test'

const ADRESLER = [
  ['yakalayıcı TR', '/tr/yok-boyle-sayfa'],
  ['yakalayıcı EN', '/en/no-such-page'],
  ['olmayan ürün grubu', '/tr/urunler/yok-boyle-grup'],
  ['olmayan rehber yazısı', '/tr/bilgi-merkezi/yok-yazi'],
] as const

for (const [ad, yol] of ADRESLER) {
  test(`404: ${ad} (${yol}) durum 404 ve ilk HTML'de h1; ikinci istek de 404`, async ({ request }) => {
    for (const sira of [1, 2]) {
      const yanit = await request.get(yol, { maxRedirects: 0 })
      const html = await yanit.text()
      expect(yanit.status(), `${sira}. istek durum kodu`).toBe(404)
      expect(html, `${sira}. istek: ilk HTML'de h1`).toMatch(/<h1[\s>]/)
      expect(html, `${sira}. istek: boş hata kabuğu değil`).not.toContain('id="__next_error__"')
    }
  })
}
