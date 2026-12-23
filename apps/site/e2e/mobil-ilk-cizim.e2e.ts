/**
 * INV-YENI-SITE-MOBIL-1 (ALT-375): telefon isteği ana sayfada İLK çizimde telefon düzeniyle gelir; varyant parçası (`trm`/`enm`) dışarı
 * sızmaz; masaüstü değişmez; hidrasyon uyarısı ve CLS eşiği aşılmaz. Derlenmiş sitede koşar (`pnpm --filter @venthub/site e2e`).
 */
import { expect, test } from '@playwright/test'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const MASAUSTU = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
const BOT = 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'

test('/trm ve /enm dışarıdan 404', async ({ request }) => {
  for (const yol of ['/trm', '/enm', '/trm/urunler']) {
    const yanit = await request.get(yol, { maxRedirects: 0, headers: { 'user-agent': IPHONE } })
    expect(yanit.status(), yol).toBe(404)
  }
})

test('telefon HTML\'inde varyant parçası, canonical ya da hreflang yok; Vary var', async ({ request }) => {
  const yanit = await request.get('/tr', { headers: { 'user-agent': IPHONE } })
  expect(yanit.status()).toBe(200)
  expect(yanit.headers().vary ?? '').toContain('User-Agent')
  const html = await yanit.text()
  expect(html).not.toMatch(/\/(trm|enm)(["'/?#\s]|$)/)
  expect(html).not.toMatch(/href="[^"]*\/(trm|enm)\b/)
})

test('bot masaüstüyle aynı içeriği ve başlıkları görür', async ({ request }) => {
  const [bot, masa] = await Promise.all([
    request.get('/tr', { headers: { 'user-agent': BOT } }),
    request.get('/tr', { headers: { 'user-agent': MASAUSTU } }),
  ])
  expect(bot.status()).toBe(masa.status())
  expect(await bot.text()).toBe(await masa.text())
})

test.describe('telefon (390 px) ilk çizim', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: IPHONE, isMobile: true, hasTouch: true })

  test('hidrasyon uyarısı yok, CLS < 0,1', async ({ page }) => {
    const uyarilar: string[] = []
    page.on('console', (m) => {
      if (/hydrat/i.test(m.text())) uyarilar.push(m.text())
    })
    await page.addInitScript(() => {
      const w = window as unknown as { __cls: number }
      w.__cls = 0
      new PerformanceObserver((liste) => {
        for (const g of liste.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!g.hadRecentInput) w.__cls += g.value
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await page.goto('/tr', { waitUntil: 'networkidle' })
    expect(uyarilar).toEqual([])
    const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls)
    expect(cls).toBeLessThan(0.1)
    expect(new URL(page.url()).pathname).toBe('/tr')
  })
})

test.describe('telefon: ana → Ürünler → geri (kök [lang] parçası trm → tr → trm)', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: IPHONE, isMobile: true, hasTouch: true })

  test('gezinme çalışır, adresler gerçek dilde kalır, kabuk durumu ölçülür', async ({ page }) => {
    await page.goto('/tr', { waitUntil: 'networkidle' })
    // Kabuğun üst bandına işaret koy; kök düzen yeniden kurulursa işaret kaybolur (kabuk durumu: teklif listesi, kıyas tepsisi, açık panel).
    await page.evaluate(() => document.querySelector('header')?.setAttribute('data-e2e-isaret', '1'))
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.locator('a[href^="/tr/urunler"]').first().click()
    await page.waitForURL(/\/tr\/urunler/)
    expect(new URL(page.url()).pathname).toMatch(/^\/tr\/urunler/)
    expect(new URL(page.url()).pathname).not.toMatch(/\/(trm|enm)/)
    const isaretSonra = await page.evaluate(() => document.querySelector('header')?.getAttribute('data-e2e-isaret') ?? null)
    test.info().annotations.push({ type: 'kabuk-kalici', description: String(isaretSonra === '1') })
    await page.goBack()
    await page.waitForURL(/\/tr\/?$/)
    expect(new URL(page.url()).pathname).not.toMatch(/\/(trm|enm)/)
    await expect(page.locator('header').first()).toBeVisible()
  })
})

test.describe('masaüstü (1366 px) değişmez', () => {
  test.use({ viewport: { width: 1366, height: 800 }, userAgent: MASAUSTU })

  test('adres /tr kalır, hidrasyon uyarısı yok', async ({ page }) => {
    const uyarilar: string[] = []
    page.on('console', (m) => {
      if (/hydrat/i.test(m.text())) uyarilar.push(m.text())
    })
    await page.goto('/tr', { waitUntil: 'networkidle' })
    expect(uyarilar).toEqual([])
    expect(new URL(page.url()).pathname).toBe('/tr')
  })
})
