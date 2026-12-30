import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

/**
 * Çerez bilgi şeridi (TSR-310, ALT-488, OPS-989) derlenmiş uygulamada, gerçek tarayıcıda. Ölçülen sözler:
 *  (1) şerit görünürken ve Tercihler penceresi açıkken axe 0; şerit yalnız cümle + politika bağlantısı + × içerir (kabul/reddet yok),
 *  (2) × şeridi kapatır, `vh-cerez-serit` bayrağı yazılır, `vh-cerez` (tercih) YAZILMAZ, yenileyince şerit çıkmaz,
 *  (3) 15 sn sonra kendiliğinden kapanır ("sure"),
 *  (4) şerit sabittir (fixed): sayfayı kaydırmaz, içeriği itmez; kapanınca yalnız sayfa sonundaki dolgu geri gelir,
 *  (5) altbilgideki "Çerez tercihleri" şeridi tamamlar ve yalnız Zorunlu + İşlevsel penceresini açar; seçim sürümlü kaydedilir,
 *  (6) İşlevsel kapalıyken `vh-son-gez`, `vh-son-arama`, `vh-ipucu-kaydir` YAZILMAZ; açıkken son arama yazılır.
 * Her test kendi tarayıcı bağlamında başlar, yani depo boştur. Kayan hareketin hover/odak/gizli sekmede durması birim testle sınanır
 * (bant.test.tsx, sahte zamanlayıcı); burada gerçek 15 sn beklenir.
 */

const ETIKETLER = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const TERCIH = 'vh-cerez'
const SERIT = 'vh-cerez-serit'
const ISLEVSEL = ['vh-son-gez', 'vh-son-arama', 'vh-ipucu-kaydir'] as const

const serit = (page: Page) => page.locator('[data-kabuk-cerez]')
const depo = (page: Page, anahtar: string) => page.evaluate((a) => window.localStorage.getItem(a), anahtar)
const json = async <T>(page: Page, anahtar: string): Promise<T | null> => JSON.parse((await depo(page, anahtar)) ?? 'null') as T | null

async function ac(page: Page): Promise<void> {
  const yanit = await page.goto('/tr', { waitUntil: 'networkidle' })
  expect(yanit?.status(), '/tr HTTP durumu').toBe(200)
  await page.evaluate(async () => {
    await document.fonts.ready
  })
}

/**
 * `kapsam` verilirse axe yalnız o alt ağacı ölçer. Tercih penceresi açıkken ölçüm PENCEREYLE sınırlanır: pencere (Panel) arkadaki
 * sayfayı inert yapmaz, yalnız perde (aria-hidden) ve aria-modal koyar; sayfa altbilgi tıklamasıyla en alta kaydığında pencerenin
 * altında kalan ürün şeridi okları (ScrollArrows, 44 px) axe target-size'da "kısmen örtülü: 44x11 px" sayılıyordu (ALT-488 sonrası
 * yeni-site-canli kırmızısı, masaustu-1440). Sayfanın kendisi pencere kapalıyken ayrıca ölçülür (şerit testi ve a11y.e2e.ts).
 */
async function ihlaller(page: Page, kapsam?: string): Promise<string[]> {
  const olcum = new AxeBuilder({ page }).withTags(ETIKETLER)
  const sonuc = await (kapsam ? olcum.include(kapsam) : olcum).analyze()
  return sonuc.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' ; ')}`)
}

/** Altbilgideki "Çerez tercihleri" (telefonda tam ekran menüdeki bağlantı) ile tercih penceresini açar. */
async function tercihleriAc(page: Page): Promise<void> {
  const telefon = (page.viewportSize()?.width ?? 0) < 768
  if (telefon) await page.getByRole('button', { name: 'Menü' }).click()
  await page.getByRole(telefon ? 'link' : 'button', { name: 'Çerez tercihleri' }).click()
  await expect(page.getByRole('dialog', { name: 'Çerez tercihleri' })).toBeVisible()
}

test('şerit görünür: yalnız cümle + politika bağlantısı + ×; kabul/reddet yok; axe 0', async ({ page }) => {
  await ac(page)
  await expect(serit(page)).toBeVisible()
  // Üstüne gelmek 15 sn sayacını durdurur: yavaş CI'da şerit denetimler bitmeden kapanıp testi kırmasın.
  await serit(page).hover()
  await expect(serit(page).getByRole('link', { name: 'Çerez politikası' })).toBeVisible()
  await expect(serit(page).getByRole('button')).toHaveCount(1)
  await expect(serit(page).getByRole('button', { name: 'Kapat' })).toBeVisible()
  await expect(page.getByRole('button', { name: /reddet|kabul/i })).toHaveCount(0)
  expect(await ihlaller(page)).toEqual([])
  const kutu = await serit(page).getByRole('button', { name: 'Kapat' }).boundingBox()
  expect(kutu?.width ?? 0, '× düğmesi genişliği').toBeGreaterThanOrEqual(44)
  expect(kutu?.height ?? 0, '× düğmesi yüksekliği').toBeGreaterThanOrEqual(44)
})

test('× şeridi kapatır: bayrak yazılır, tercih YAZILMAZ; yenileyince ve başka sayfada şerit çıkmaz', async ({ page }) => {
  await ac(page)
  await serit(page).getByRole('button', { name: 'Kapat' }).click()
  await expect(serit(page)).toHaveCount(0)
  const bayrak = await json<{ t: string; kaynak: string }>(page, SERIT)
  expect(bayrak?.kaynak).toBe('kapat')
  expect(Number.isNaN(Date.parse(bayrak?.t ?? '')), 'bayrak zamanı geçerli ISO').toBe(false)
  expect(await depo(page, TERCIH), 'sessizlik tercih yazmaz').toBeNull()
  await ac(page)
  await expect(serit(page)).toHaveCount(0)
  await page.goto('/tr/arama', { waitUntil: 'networkidle' })
  await expect(serit(page)).toHaveCount(0)
})

test('şerit 15 sn sonra kendiliğinden kapanır ve bir daha çıkmaz', async ({ page }) => {
  test.setTimeout(90_000)
  await ac(page)
  await expect(serit(page)).toBeVisible()
  await expect(serit(page)).toHaveCount(0, { timeout: 30_000 })
  expect((await json<{ kaynak: string }>(page, SERIT))?.kaynak).toBe('sure')
  expect(await depo(page, TERCIH)).toBeNull()
  await ac(page)
  await expect(serit(page)).toHaveCount(0)
})

test('şerit sabittir: sayfayı kaydırmaz ve içeriği itmez; kapanınca yalnız sayfa sonu dolgusu geri gelir', async ({ page }) => {
  await ac(page)
  await expect(serit(page)).toBeVisible()
  await serit(page).hover() // sayaç dursun: ölçümler bitmeden şerit kendiliğinden kapanmasın
  const konum = await serit(page).evaluate((oge) => window.getComputedStyle(oge).position)
  expect(konum).toBe('fixed')
  const olc = () =>
    page.evaluate(() => ({
      scrollY: window.scrollY,
      yukseklik: document.documentElement.scrollHeight,
      ilkBaslikUstu: document.querySelector('main h1, main h2, [id="icerik"]')?.getBoundingClientRect().top ?? -1,
      altbilgiUstu: (document.querySelector('footer')?.getBoundingClientRect().top ?? 0) + window.scrollY,
    }))
  const acikken = await olc()
  await serit(page).getByRole('button', { name: 'Kapat' }).click()
  await expect(serit(page)).toHaveCount(0)
  const kapaliyken = await olc()
  expect(kapaliyken.scrollY, 'şerit kaydırmayı değiştirmez').toBe(acikken.scrollY)
  expect(kapaliyken.ilkBaslikUstu, 'şerit içeriği itmez').toBeCloseTo(acikken.ilkBaslikUstu, 0)
  expect(kapaliyken.altbilgiUstu, 'şerit altbilgiyi itmez').toBeCloseTo(acikken.altbilgiUstu, 0)
  // Açıkken gövdeye şerit yüksekliği + 16 px dolgu eklenir (sayfa sonunda içerik örtülmesin); kapanınca geri alınır.
  const fark = acikken.yukseklik - kapaliyken.yukseklik
  expect(fark, 'yalnız sayfa sonu dolgusu').toBeGreaterThan(0)
  expect(fark).toBeLessThanOrEqual(120)
})

test('"Çerez tercihleri" şeridi tamamlar ve yalnız Zorunlu + İşlevsel penceresini açar; axe 0; Esc kapatır, şerit geri gelmez', async ({ page }) => {
  await ac(page)
  await expect(serit(page)).toBeVisible()
  await tercihleriAc(page)
  await expect(serit(page)).toHaveCount(0)
  expect((await json<{ kaynak: string }>(page, SERIT))?.kaynak).toBe('tercih')
  const pencere = page.getByRole('dialog', { name: 'Çerez tercihleri' })
  const kutular = pencere.getByRole('checkbox')
  await expect(kutular).toHaveCount(2)
  await expect(pencere.getByRole('checkbox', { name: /^Zorunlu/ })).toBeChecked()
  await expect(pencere.getByRole('checkbox', { name: /^Zorunlu/ })).toBeDisabled()
  await expect(pencere.getByRole('checkbox', { name: /^İşlevsel/ })).not.toBeChecked()
  await expect(pencere.getByText(/Analitik|Pazarlama/)).toHaveCount(0)
  await expect(pencere.getByRole('button', { name: 'Tümünü reddet' })).toBeVisible()
  await expect(pencere.getByRole('button', { name: 'Tümünü kabul et' })).toBeVisible()
  expect(await ihlaller(page, '[role="dialog"]')).toEqual([])
  await page.keyboard.press('Escape')
  await expect(pencere).toBeHidden()
  await expect(serit(page)).toHaveCount(0)
  expect(await depo(page, TERCIH), 'kapatmak kaydetmez').toBeNull()
})

for (const [ad, islevsel] of [
  ['Tümünü reddet', false],
  ['Tümünü kabul et', true],
] as const) {
  test(`${ad}: {zorunlu:true, islevsel:${String(islevsel)}} sürümlü yazılır; yenileyince şerit çıkmaz`, async ({ page }) => {
    await ac(page)
    await tercihleriAc(page)
    await page.getByRole('dialog', { name: 'Çerez tercihleri' }).getByRole('button', { name: ad }).click()
    await expect(page.getByRole('dialog', { name: 'Çerez tercihleri' })).toBeHidden()
    expect(await json(page, TERCIH)).toEqual({ surum: 2, zorunlu: true, islevsel })
    await ac(page)
    await expect(serit(page)).toHaveCount(0)
  })
}

test('"Kaydet": İşlevsel işaretlenip kaydedilince {islevsel:true} yazılır', async ({ page }) => {
  await ac(page)
  await tercihleriAc(page)
  const pencere = page.getByRole('dialog', { name: 'Çerez tercihleri' })
  await pencere.getByRole('checkbox', { name: /^İşlevsel/ }).check()
  await pencere.getByRole('button', { name: 'Kaydet' }).click()
  expect(await json(page, TERCIH)).toEqual({ surum: 2, zorunlu: true, islevsel: true })
})

test('İşlevsel kapalıyken (varsayılan) son arama ve öteki işlevsel kayıtlar YAZILMAZ; açıkken son arama yazılır', async ({ page }, bilgi) => {
  test.skip(bilgi.project.name.startsWith('mobil'), 'telefonda arama kutusu menünün arkasındadır; kapsam birim testte (bant-arama.test.tsx)')
  await ac(page)
  const ara = async (sorgu: string) => {
    const kutu = page.getByRole('searchbox').first()
    await kutu.fill(sorgu)
    await kutu.press('Enter')
    await page.waitForURL(/arama\?q=|search\?q=/)
    await page.waitForLoadState('networkidle')
  }
  await ara('jet fan')
  for (const anahtar of ISLEVSEL) expect(await depo(page, anahtar), `${anahtar} İşlevsel kapalıyken yazılmamalı`).toBeNull()

  await tercihleriAc(page)
  await page.getByRole('dialog', { name: 'Çerez tercihleri' }).getByRole('button', { name: 'Tümünü kabul et' }).click()
  await ac(page)
  await ara('lineo')
  expect(await json<string[]>(page, 'vh-son-arama')).toEqual(['lineo'])

  // İşlevsel kapatılınca üç kayıt silinir.
  await tercihleriAc(page)
  await page.getByRole('dialog', { name: 'Çerez tercihleri' }).getByRole('button', { name: 'Tümünü reddet' }).click()
  for (const anahtar of ISLEVSEL) expect(await depo(page, anahtar), `${anahtar} kapatılınca silinmeli`).toBeNull()
})

/* ALT-375: şerit statik HTML'de gelir (Ürünler'de LCP öğesiydi, hidrasyonu bekliyordu); şeridi görmüş ziyaretçide ilk boyamadan önce gizlenir. */
test("bayrak yokken şerit sunucu HTML'inde vardır (JavaScript kapalıyken de)", async ({ browser }) => {
  const baglam = await browser.newContext({ javaScriptEnabled: false })
  const sayfa = await baglam.newPage()
  const yanit = await sayfa.goto('/tr', { waitUntil: 'domcontentloaded' })
  expect(yanit?.status(), '/tr HTTP durumu').toBe(200)
  await expect(serit(sayfa)).toBeVisible()
  await baglam.close()
})

test('şerit bayrağı varken şerit ilk boyamadan önce gizlidir (betik şeridin önünde, yanıp sönme yok) ve sonra da yoktur', async ({ page }) => {
  await page.addInitScript(([anahtar, deger]) => window.localStorage.setItem(anahtar, deger), [SERIT, JSON.stringify({ t: '2026-12-29T10:00:00.000Z', kaynak: 'kapat' })] as const)
  await page.goto('/tr', { waitUntil: 'commit' })
  /* Ayrıştırıcı şeridi çizmeden önce betik koşar: ilk anlık görüntüde bile şerit görünmez. */
  await page.waitForFunction(() => document.querySelector('[data-cerez-kok]') !== null)
  const goruldu = await page.evaluate(() => {
    const oge = document.querySelector('[data-kabuk-cerez]')
    return oge ? getComputedStyle(oge).display !== 'none' : false
  })
  expect(goruldu, 'şeridi görmüş ziyaretçide şerit ilk anlık görüntüde görünmemeli').toBe(false)
  await page.waitForLoadState('networkidle')
  await expect(serit(page)).toHaveCount(0)
})
