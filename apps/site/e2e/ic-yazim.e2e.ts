/**
 * INV-YENI-SITE-ICYAZIM-2 (ALT-320): derlenmiş ve yayındaki sitede dış adres sayfayı verir, iç klasör yolu 404'tür.
 * Yalnız veritabanı istemeyen sayfa (`hesap`) ölçülür; arama sayfası gelince buraya eklenir.
 */
import { expect, test } from '@playwright/test'

test('/en/account sayfayı verir, /en/hesap 404', async ({ request }) => {
  const dis = await request.get('/en/account', { maxRedirects: 0 })
  expect(dis.status()).toBe(200)
  const ic = await request.get('/en/hesap', { maxRedirects: 0 })
  expect(ic.status()).toBe(404)
})
