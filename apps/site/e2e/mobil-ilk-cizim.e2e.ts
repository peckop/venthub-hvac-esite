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

test('telefon HTML\'inde varyant parçası, canonical ya da hreflang yok; ara önbellek her seferinde doğrular', async ({ request }) => {
  const yanit = await request.get('/tr', { headers: { 'user-agent': IPHONE } })
  expect(yanit.status()).toBe(200)
  // Next statik yanıtta Vary'yi kendi kurar (User-Agent eklenemez); varyantlar ara önbellekte karışmasın diye html her seferinde doğrulanır.
  expect(yanit.headers()['cache-control'] ?? '').toMatch(/must-revalidate|no-cache|no-store|private/)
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

  test('gezinme: kabuk her an telefon ölçüsünde, kayma < 0,1, teklif listesi korunur, adresler gerçek dilde', async ({ page }) => {
    // Teklif listesi tarayıcı deposunda (vh-liste); gezinme ve yeniden kurulum sayısını değiştirmemeli.
    await page.addInitScript(() => {
      if (!localStorage.getItem('vh-liste')) localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'E2E-1', adet: 2 }, { sku: 'E2E-2', adet: 1 }]))
    })
    await page.goto('/tr', { waitUntil: 'networkidle' })
    const once = await page.evaluate(() => localStorage.getItem('vh-liste'))
    expect(JSON.parse(once ?? '[]')).toHaveLength(2)
    // Gözlemciler tıklamadan ÖNCE kurulur: (1) hiçbir an telefon dışı ölçüde kabuk görünmesin (yeniden kurulan kabuk ilk çizimde doğru
    // ölçüyle gelmeli, masaüstü hâli görünüp düzelmemeli); (2) toplam kayma, girdi sonrası 500 ms muafiyeti dahil, 0,1 altında.
    await page.evaluate(() => {
      const w = window as unknown as { __masaustu: number; __kayma: number }
      w.__masaustu = 0
      w.__kayma = 0
      const kontrol = () => {
        for (const e of Array.from(document.querySelectorAll('[data-kabuk="vitrin"]'))) if (e.getAttribute('data-olcu') !== 'mobil') w.__masaustu++
      }
      new MutationObserver(kontrol).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-olcu'] })
      new PerformanceObserver((liste) => {
        for (const g of liste.getEntries() as unknown as { value: number }[]) w.__kayma += g.value
      }).observe({ type: 'layout-shift', buffered: false })
    })
    // Telefon ölçüsünde ilk eşleşen bağlantı gizli masaüstü menüsünde olabilir; istemci gezinmesini bağlantının kendi tıklamasıyla tetikle.
    await page.locator('a[href^="/tr/urunler"]').first().evaluate((a) => (a as HTMLAnchorElement).click())
    await page.waitForURL(/\/tr\/urunler/)
    await page.waitForLoadState('networkidle')
    expect(new URL(page.url()).pathname).not.toMatch(/\/(trm|enm)/)
    await page.goBack()
    await page.waitForURL(/\/tr\/?$/)
    await page.waitForLoadState('networkidle')
    expect(new URL(page.url()).pathname).not.toMatch(/\/(trm|enm)/)
    const sonuc = await page.evaluate(() => {
      const w = window as unknown as { __masaustu: number; __kayma: number }
      return { masaustu: w.__masaustu, kayma: w.__kayma, liste: localStorage.getItem('vh-liste') }
    })
    expect(sonuc.masaustu, 'kabuk hiçbir an telefon dışı ölçüde görünmemeli').toBe(0)
    expect(sonuc.kayma, 'gezinme sırasındaki toplam kayma').toBeLessThan(0.1)
    expect(sonuc.liste, 'teklif listesi gezinmede değişmez').toBe(once)
    expect(JSON.parse(sonuc.liste ?? '[]')).toHaveLength(2)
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
