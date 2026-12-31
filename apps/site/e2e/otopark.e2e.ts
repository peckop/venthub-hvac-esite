import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { type HareketOlcumu, hareketleriOku, kararli } from './hareket'

/**
 * Otopark kat planı (TSR-332, şartname HS3-236) derlenmiş uygulamada, gerçek tarayıcıda. jsdom'un ölçemediği beş söz:
 *  (1) 375'te parmakla fan sürüklemek sayfayı kaydırmaz (karşı kanıt: planın boş yerinden aynı parmak hareketi sayfayı kaydırır, HS3-164),
 *  (2) azaltılmış harekette hareketli öğe 0 (HS3-161),
 *  (3) telefonda 21 fanlı katta da hareketli öğe en çok 12 (HS3-160; karşı kanıt: hareket açıkken 0 değildir),
 *  (4) yatay taşma 0 (1440 ve 375, iki dil),
 *  (5) axe'ta ciddi ya da kritik bulgu 0 ("Detaylı seçim" açıkken: sayfanın bütün bölümleri çizili).
 *
 * VERİ: sayfa statiktir ve jet fan sayıları koddadır; sahte veritabanıyla derlenen CI'da da fanlar ve plan çizilir (ana egzoz "teklifte belirlenir" der, HS3-196).
 * Kat adres parametreleriyle verilir (HS3-205): 150 × 100 m kat 21 fan ister (HS3-145).
 */
const SAYFALAR = ['/tr/hesapla/otopark', '/en/calculate/car-park'] as const
/** Başlangıçtan (72 m) farklı uzunluklar: adresten okunduğu görülsün. */
const KAT = '80'
const BUYUK_KAT = '150&b=100'
const ETIKETLER = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const FAN = '[id^="ot-fan-"]'
const TELEFON = { width: 375, height: 812 }

/** Sayfayı `?w=<kat>` ile açar ve gövde canlanana dek bekler: kat uzunluğu istemcide okunur (HS3-206), kutuya yazılması gövdenin etkileşime hazır olduğunu gösterir. */
async function ac(page: Page, adres: string, kat: string): Promise<void> {
  const yol = `${adres}?w=${kat}`
  // 'networkidle' beklenmez (mobil-ilk-cizim.e2e.ts, TSR-331): sayfa kendi verisini taşır.
  const yanit = await page.goto(yol, { waitUntil: 'load' })
  expect(yanit?.status(), `${yol} HTTP durumu`).toBe(200)
  await expect
    .poll(() => page.locator('[data-vh-hesapla] input').evaluateAll((k) => k.map((e) => (e instanceof HTMLInputElement ? e.value : ''))), { message: `${yol}: adresteki kat okunmadı` })
    .toContain(kat.split('&')[0])
  await expect(page.locator(FAN).first()).toBeVisible()
  await page.evaluate(async () => {
    await document.fonts.ready
  })
}

/** Sayfa gövdesinde şu an oynayan bütün hareketler, geçişler dahil (azaltılmış harekette hiçbiri olmamalı). */
const hareketliSayisi = async (page: Page): Promise<number> => (await page.evaluate(hareketleriOku)).dokum.length

const plan = (page: Page) => page.locator('[data-vh-hesapla] .ha-ot-ic svg').first()

/** Planı ekranın ortasına getirir (hareket yalnız plan görünürken oynar). */
const planiOrtala = (page: Page): Promise<void> => plan(page).evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))

/** Gerçek dokunma olayları (CDP): tarayıcının kendi kaydırma kararı (`touch-action`) devrededir. `bosluk` düşey yol, eksi = parmak yukarı. */
async function parmakla(page: Page, x: number, y: number, bosluk: number): Promise<void> {
  const cdp = await page.context().newCDPSession(page)
  const ADIM = 12
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  for (let i = 1; i <= ADIM; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + (bosluk * i) / ADIM }] })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

/** Planın ekrandaki düşey yeri: parmak sayfayı kaydırırsa değişir; seçim satırı gibi plan ÜSTÜNE eklenen öğenin kaydırma bağlantısı (scroll anchoring) scrollY'yi oynatır ama planı yerinden oynatmaz. */
const kaydirma = (page: Page): Promise<number> => plan(page).evaluate((e) => Math.round(e.getBoundingClientRect().top))

/** Parmağın basacağı yer: ortaya en yakın, üstü örtülü olmayan fan ya da planın nesnesiz bir noktası (ikisi de ekranda gerçekten isabet alır). */
const basmaYeri = (page: Page, tur: 'fan' | 'bos'): Promise<{ x: number; y: number; kimlik: string } | null> =>
  plan(page).evaluate((svg, aranan) => {
    const k = svg.getBoundingClientRect(), ox = k.left + k.width / 2, oy = k.top + k.height / 2
    const adaylar: { x: number; y: number; kimlik: string }[] = []
    if (aranan === 'fan') {
      for (const f of svg.querySelectorAll('[id^="ot-fan-"]')) {
        const r = f.querySelector('rect')?.getBoundingClientRect()
        if (r) adaylar.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, kimlik: f.id })
      }
    } else {
      for (let y = k.top + 20; y < k.bottom - 20; y += 12) for (let x = k.left + 20; x < k.right - 20; x += 12) adaylar.push({ x, y, kimlik: '' })
    }
    const isabet = adaylar.filter((a) => {
      const e = document.elementFromPoint(a.x, a.y)
      return e !== null && svg.contains(e) && (e.closest('[data-nesne]')?.id ?? '') === a.kimlik
    })
    isabet.sort((a, b) => Math.hypot(a.x - ox, a.y - oy) - Math.hypot(b.x - ox, b.y - oy))
    return isabet[0] ?? null
  }, tur)

test.describe('Otopark kat planı: yerleşim ve erişilebilirlik (HS3-236)', () => {
  // Telefon KULLANICI ARACISI varyantı (mobil-390 projesi) istek anında üretilir ve katalog okur; CI'da veritabanı yok, o varyant 500 verir
  // (KatalogOkumaHatasi; e2e/sayfalar.ts VERI_ISTEYEN_SABLONLAR ile aynı sebep). O varyantın taşma ve axe ölçümü CI'da YAPILMAZ, yayında OPS bakar.
  // Telefon ÖLÇÜSÜ masaüstü kullanıcı aracısıyla 375 görünümde (önceden üretilmiş HTML) ölçülür.
  for (const yol of SAYFALAR) {
    for (const genislik of [1440, TELEFON.width]) {
      test(`${yol}: ${genislik} px yatay taşma 0, axe ciddi ve kritik bulgu 0`, async ({ page }, bilgi) => {
        test.skip(bilgi.project.name.startsWith('mobil'), "telefon kullanıcı aracısı varyantı CI'da (veritabanı yok) üretilemez; yayında ölçülür")
        await page.setViewportSize({ width: genislik, height: genislik === 1440 ? 900 : TELEFON.height })
        await ac(page, yol, KAT + '&detay=1')
        const en = await page.evaluate(() => ({ icerik: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), ekran: document.documentElement.clientWidth }))
        expect(en.icerik, `${yol} ${genislik} yatay taşma`).toBeLessThanOrEqual(en.ekran)

        const sonuc = await new AxeBuilder({ page }).withTags(ETIKETLER).analyze()
        const agir = sonuc.violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id} [${v.impact}]: ${v.nodes.slice(0, 5).map((n) => n.target.join(' ')).join(' ; ')}`)
        expect(agir, `${yol} ${genislik} axe:\n${agir.join('\n')}`).toEqual([])
      })
    }
  }
})

test.describe('Otopark kat planı: telefon ölçüsünde dokunma ve hareket (HS3-236)', () => {
  // Masaüstü kullanıcı aracısı + 375 görünüm + dokunma (önceden üretilmiş HTML): telefon varyantı CI'da üretilemediği için.
  test.use({ hasTouch: true, viewport: TELEFON })
  test.beforeEach(() => {
    test.skip(test.info().project.name.startsWith('mobil'), "telefon kullanıcı aracısı varyantı CI'da (veritabanı yok) üretilemez; yayında ölçülür")
  })

  test('375: parmakla fan sürüklemek sayfayı kaydırmaz, fan taşınır; planın boş yerinden aynı hareket sayfayı kaydırır', async ({ page }) => {
    await ac(page, SAYFALAR[0], KAT)
    await planiOrtala(page)
    const fan = await basmaYeri(page, 'fan')
    if (fan === null) throw new Error('ekranda basılabilir fan yok')
    const oge = page.locator(`#${fan.kimlik}`)
    const [once, adOnce] = [await kaydirma(page), await oge.getAttribute('aria-label')]
    await parmakla(page, fan.x, fan.y, -60)
    await expect(oge, 'fan taşınmadı').not.toHaveAttribute('aria-label', adOnce ?? '')
    expect(await kaydirma(page), 'fan sürüklenirken sayfa kaydı').toBe(once)

    // Karşı kanıt: aynı parmak hareketi kaydırabiliyor; yoksa yukarıdaki "kaymadı" hiçbir şey kanıtlamaz.
    const bos = await basmaYeri(page, 'bos')
    if (bos === null) throw new Error('planda boş yer yok')
    await parmakla(page, bos.x, bos.y, -120)
    // Parmak yukarı = sayfa aşağı kayar = plan ekranda yukarı çıkar (üst kenar küçülür).
    await expect.poll(() => kaydirma(page), { message: 'planın boş yerinden kaydırma çalışmadı' }).toBeLessThan(once)
  })

  test('azaltılmış harekette hareketli öğe 0', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await ac(page, SAYFALAR[0], BUYUK_KAT)
    await planiOrtala(page)
    await expect(page.locator('[data-akis]')).toBeAttached()
    expect(await hareketliSayisi(page)).toBe(0)
  })

  test('21 fanlı katta hareketli öğe en çok 12', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await ac(page, SAYFALAR[0], BUYUK_KAT)
    await expect.poll(() => page.locator(FAN).count(), { message: '150 × 100 m katta fan sayısı' }).toBeGreaterThanOrEqual(21)
    await planiOrtala(page)
    // Canlanma ve kaydırma anında kısa CSS geçişleri de oynar (hareket.ts): sayım, geçişler bitip iki ölçüm eşitlenince yapılır.
    let son: HareketOlcumu | null = null
    await expect
      .poll(async () => {
        const once = son
        son = await page.evaluate(hareketleriOku)
        return kararli(once, son) ? 'kararlı' : son
      }, { message: 'hareket kararlı hâle gelmedi (hiç hareket yok ya da geçişler bitmiyor): ölçüm geçersiz' })
      .toBe('kararlı')
    const oynayan = (son as HareketOlcumu | null)?.dokum ?? []
    expect(oynayan.length, `oynayan hareketler:\n${oynayan.join('\n')}`).toBeGreaterThan(0)
    expect(oynayan.length, `oynayan hareketler:\n${oynayan.join('\n')}`).toBeLessThanOrEqual(12)
  })
})
