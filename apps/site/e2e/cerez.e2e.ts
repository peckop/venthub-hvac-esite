import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

/**
 * T7 (TSR-105): çerez bandı derlenmiş uygulamada, gerçek tarayıcıda. Üç söz ölçülür: (1) bant görünürken ve Tercihler
 * penceresi açıkken axe 0 (kontrast dahil), (2) tercih saklanır ve bant yeniden açılmaz, (3) "Çerez tercihleri" ile
 * yeniden açılır. Her test kendi tarayıcı bağlamında başlar, yani depo boştur.
 */

const ETIKETLER = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const DEPO = 'vh-cerez'

const bant = (page: Page) => page.locator('[data-kabuk-cerez]')
const eylem = (page: Page, sira: 0 | 1) => bant(page).locator('[data-cerez-eylem] button').nth(sira)

async function ac(page: Page): Promise<void> {
  const yanit = await page.goto('/tr', { waitUntil: 'networkidle' })
  expect(yanit?.status(), '/tr HTTP durumu').toBe(200)
  await page.evaluate(async () => {
    await document.fonts.ready
  })
}

const kayit = (page: Page) => page.evaluate((anahtar) => window.localStorage.getItem(anahtar), DEPO)

async function ihlaller(page: Page): Promise<string[]> {
  const sonuc = await new AxeBuilder({ page }).withTags(ETIKETLER).analyze()
  return sonuc.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' ; ')}`)
}

test('bant ve Tercihler penceresi açıkken axe ihlali 0, Esc kapatır', async ({ page }) => {
  await ac(page)
  await expect(bant(page)).toBeVisible()
  expect(await ihlaller(page)).toEqual([])
  await bant(page).getByRole('button', { name: 'Tercihleri yönet' }).click()
  const pencere = page.getByRole('dialog')
  await expect(pencere).toBeVisible()
  expect(await ihlaller(page)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(pencere).toBeHidden()
})

test('Tercihlerde yalnız Analitik seçilip "Kaydet" denince o seçim saklanır', async ({ page }) => {
  await ac(page)
  await bant(page).getByRole('button', { name: 'Tercihleri yönet' }).click()
  const pencere = page.getByRole('dialog')
  await pencere.getByRole('checkbox', { name: /^Analitik/ }).check()
  await pencere.getByRole('button', { name: 'Kaydet' }).click()
  await expect(bant(page)).toHaveCount(0)
  expect(JSON.parse((await kayit(page)) ?? 'null')).toEqual({ surum: 1, analitik: true, pazarlama: false })
})

for (const [ad, sira, izin] of [
  ['Tümünü reddet', 0, false],
  ['Tümünü kabul et', 1, true],
] as const) {
  test(`${ad}: tercih saklanır, yeniden yüklemede bant açılmaz, "Çerez tercihleri" ile açılır`, async ({ page }) => {
    await ac(page)
    await expect(bant(page)).toBeVisible()
    await expect(eylem(page, sira)).toHaveText(ad)
    await eylem(page, sira).click()
    await expect(bant(page)).toHaveCount(0)
    expect(JSON.parse((await kayit(page)) ?? 'null')).toEqual({ surum: 1, analitik: izin, pazarlama: izin })

    await ac(page)
    await expect(bant(page)).toHaveCount(0)
    /* Telefonda "Çerez tercihleri" tam ekran menüde bağlantı olarak durur (alt bilgide ayrıca düğme vardır). */
    const telefon = (page.viewportSize()?.width ?? 0) < 768
    if (telefon) await page.getByRole('button', { name: 'Menü' }).click()
    await page.getByRole(telefon ? 'link' : 'button', { name: 'Çerez tercihleri' }).click()
    await expect(bant(page)).toBeVisible()
  })
}

/* ALT-375: bant statik HTML'de gelir (Ürünler'de LCP öğesiydi, hidrasyonu bekliyordu); kayıtlı ziyaretçide ilk boyamadan önce gizlenir. */
test('tercih yokken bant sunucu HTML\'inde vardır (JavaScript kapalıyken de)', async ({ browser }) => {
  const baglam = await browser.newContext({ javaScriptEnabled: false })
  const sayfa = await baglam.newPage()
  const yanit = await sayfa.goto('/tr', { waitUntil: 'domcontentloaded' })
  expect(yanit?.status(), '/tr HTTP durumu').toBe(200)
  await expect(bant(sayfa)).toBeVisible()
  await baglam.close()
})

test('tercih varken bant ilk boyamadan önce gizlidir (betik bandın önünde, yanıp sönme yok) ve sonra da yoktur', async ({ page }) => {
  await page.addInitScript(([anahtar, deger]) => window.localStorage.setItem(anahtar, deger), [DEPO, JSON.stringify({ surum: 1, analitik: false, pazarlama: false })] as const)
  await page.goto('/tr', { waitUntil: 'commit' })
  /* Ayrıştırıcı bandı çizmeden önce betik koşar: ilk anlık görüntüde bile bant görünmez. */
  await page.waitForFunction(() => document.querySelector('[data-cerez-kok]') !== null)
  const goruldu = await page.evaluate(() => {
    const oge = document.querySelector('[data-kabuk-cerez]')
    return oge ? getComputedStyle(oge).display !== 'none' : false
  })
  expect(goruldu, 'kayıtlı ziyaretçide bant ilk anlık görüntüde görünmemeli').toBe(false)
  await page.waitForLoadState('networkidle')
  await expect(bant(page)).toHaveCount(0)
})
