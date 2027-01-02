/**
 * INV-YENI-SITE-ICYAZIM-2 (ALT-320): derlenmiş ve yayındaki sitede dış adres sayfayı verir, iç klasör yolu 404'tür.
 * Yalnız veritabanı istemeyen sayfa (`hesap`) ölçülür; arama sayfası gelince buraya eklenir.
 */
import { expect, test } from '@playwright/test'

test('/en/account dış adres olarak çözülür (oturumsuz: girişe yönlenir), /en/hesap 404', async ({ request }) => {
  const dis = await request.get('/en/account', { maxRedirects: 0 })
  expect(dis.status()).toBe(307)
  expect(dis.headers().location ?? '').toContain('/en/auth/login?next=%2Fen%2Faccount')
  const ic = await request.get('/en/hesap', { maxRedirects: 0 })
  expect(ic.status()).toBe(404)
})
