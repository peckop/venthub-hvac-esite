import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

/**
 * T7 (TSR-105): çerez bandı derlenmiş uygulamada, gerçek tarayıcıda. Bandın ilk açılıştaki axe taraması (kontrast dahil)
 * `a11y.e2e.ts` içinde zaten koşar; burada kalan iki söz ölçülür: (1) Tercihler penceresi açıkken axe 0, (2) tercih saklanır
 * ve bant yeniden açılmaz. Her test kendi tarayıcı bağlamında başlar, yani depo boştur.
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

test('Tercihler penceresi açıkken axe ihlali 0, Esc kapatır', async ({ page }) => {
  await ac(page)
  await bant(page).getByRole('button', { name: 'Tercihleri yönet' }).click()
  const pencere = page.getByRole('dialog')
  await expect(pencere).toBeVisible()
  const sonuc = await new AxeBuilder({ page }).withTags(ETIKETLER).analyze()
  expect(sonuc.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' ; ')}`)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(pencere).toBeHidden()
})

for (const [ad, sira, izin] of [
  ['Reddet', 0, false],
  ['Kabul et', 1, true],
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
    /* Telefonda alt bilgi çizilmez; "Çerez tercihleri" tam ekran menüde bağlantı olarak durur. */
    const telefon = (page.viewportSize()?.width ?? 0) < 768
    if (telefon) await page.getByRole('button', { name: 'Menü' }).click()
    await page.getByRole(telefon ? 'link' : 'button', { name: 'Çerez tercihleri' }).click()
    await expect(bant(page)).toBeVisible()
  })
}
