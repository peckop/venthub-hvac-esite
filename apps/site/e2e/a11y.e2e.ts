import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import type { Result } from 'axe-core'
import { SAYFALAR } from './sayfalar'

/**
 * INV-YENI-SITE-A11Y-1 (ALT-273) — derlenmiş yeni sitede (apps/site) her vitrin sayfası gerçek tarayıcıda axe taramasından
 * 0 İHLALLE geçmeli. TAVAN YOK, ATLAMA YOK, KURAL KAPATMA YOK. Plan: docs/plans/yeni-site-ortak-temel-2026-12-10.md §5 madde 2.
 *
 * NİÇİN TARAYICIDA: jsdom'daki axe `color-contrast` kuralını KOŞAMAZ ve CSS'i yüklemez
 * (src/__tests__/conformance/marka-palet-tokenlari.test.ts); "vitest-axe yeşil" kontrastı doğrulamaz. Kontrast yalnız burada ölçülür.
 *
 * KURAL KÜMESİ: WCAG 2.0, 2.1 ve 2.2 A/AA etiketli kuralların hepsi (`color-contrast` `wcag2aa`'dır, içeride). `best-practice` kuralları
 * (ör. `page-has-heading-one`, `region`) DIŞARIDA: iskelet sayfalar içeriksizdir ve bu kümeyi açmak ayrı bir karardır; küme genişletilirse
 * burada tek satırdır (ETIKETLER). Kural kimliğiyle kapatma (`disableRules`) kullanılmaz.
 *
 * SAYFALAR: tek kaynak `./sayfalar.ts` (VITRIN_SAYFALARI). Yeni vitrin sayfası eklenince adresi oraya girer; girmezse eşlik testi
 * (sayfalar.test.ts, INV-YENI-SITE-A11Y-2) kırmızıdır. Panel sayfaları oturum ister, bu kapının kapsamı dışındadır.
 *
 * DÜRÜSTLÜK SINIRI: axe'ın "karar veremedi" (`incomplete`) dediği `color-contrast` düğümleri (görsel ya da gradyan arka plan) İHLAL
 * SAYILMAZ ve geçti de DEĞİLDİR; sayı çıktıya basılır (Dalga 1'de bir sayfa artarsa görünür olsun), kapı onları ölçmez.
 *
 * ENSTRÜMAN KANITI (kök e2e/axe-anasayfa.e2e.ts ile aynı ilke): son test sayfaya KASITLI olarak kontrastsız bir metin enjekte eder; axe
 * bunu `color-contrast` olarak GÖREMEZSE tarama "ölçülemedi" diye kırmızıdır. Yani tarama sessizce hep-yeşil olamaz (yazı tipi, CSS ya da
 * tarayıcı yüzünden kontrast hesabı çalışmıyorsa 0 ihlal bir şey kanıtlamaz).
 */

/** WCAG 2.x A ve AA etiketli axe kuralları; `color-contrast` (wcag2aa) içeridedir. */
const ETIKETLER = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** Stil dosyası yükleme denemesi sayısı: yalnız SAYFA YÜKÜ yinelenir (ölçüm ve iddia değil); sürekli başarısızlık kırmızı kalır. */
const STIL_YUKLEME_DENEMESI = 3

/**
 * Stil dosyaları eksiksiz yüklenmiş bir sayfa açar (ALT-506). Stil dosyası yüklenmeyen sayfa ölçümü GEÇERSİZDİR: canlıda (koşu 53292445624,
 * deneme 1) `/en/auth/register` tek koşuda 14 düğümde `target-size` verdi (181.1 × 17 px); aynı ihlal `**\/*.css` istekleri düşürülünce
 * birebir üretildi (`.auth-baglanti` min-height 0), stil dosyaları yüklenince 0 ihlal (8/8). Yani sayfa değil, ölçüm anının ağ hatası: stilsiz sayfa
 * taranıp "erişilebilirlik hatası" diye kırmızı olmasın. Bu koruma ihlali GİZLEMEZ: YALNIZ ağ düşmesinde (`requestfailed`) sayfa yeniden açılır ve her yeniden
 * açış günlüğe ve test ek açıklamasına adres ve nedenle yazılır; stil dosyası HTTP 4xx/5xx dönerse ya da uygulanmazsa İLK açılışta kırmızıdır (müşteri de
 * stilsiz sayfa görür, hata sitenindir). Taranan sayfa her zaman tam stilli olmalıdır; üç denemede de düşerse açık nedenle kırmızı kalır.
 */
async function stilliAc(page: Page, yol: string): Promise<Awaited<ReturnType<Page['goto']>>> {
  let son: string[] = []
  for (let deneme = 1; deneme <= STIL_YUKLEME_DENEMESI; deneme++) {
    const dusen: string[] = [] // yalnız ağ düşmesi (requestfailed): yeniden açılabilir
    const siteHatasi: string[] = [] // HTTP 4xx/5xx ya da stil uygulanmadı: müşteri de stilsiz sayfa görür, hata sitenindir → ilk açılışta kırmızı
    const istekHatasi = (r: { resourceType(): string; url(): string }) => {
      if (r.resourceType() === 'stylesheet') dusen.push(`istek düştü ${r.url().slice(-70)}`)
    }
    const yanitIzle = (r: { status(): number; url(): string; request(): { resourceType(): string } }) => {
      if (r.request().resourceType() === 'stylesheet' && r.status() >= 400) siteHatasi.push(`HTTP ${r.status()} ${r.url().slice(-70)}`)
    }
    page.on('requestfailed', istekHatasi)
    page.on('response', yanitIzle)
    let yanit: Awaited<ReturnType<Page['goto']>> = null
    try {
      yanit = await page.goto(yol, { waitUntil: 'networkidle' })
      const yuklenmeyen = await page.evaluate(
        () => [...document.querySelectorAll('link[rel="stylesheet"]')].filter((l) => !(l as HTMLLinkElement).sheet).map((l) => (l as HTMLLinkElement).href.slice(-70)),
      )
      // Ağ düşmesi zaten nedeni açıklıyorsa "uygulanmadı" ayrıca sayılmaz; açıklanmayan uygulanmamış stil sitenin hatasıdır.
      if (dusen.length === 0) for (const u of yuklenmeyen) siteHatasi.push(`stil uygulanmadı ${u}`)
    } finally {
      page.off('requestfailed', istekHatasi)
      page.off('response', yanitIzle)
    }
    if (siteHatasi.length > 0) {
      throw new Error(`[${yol}] stil dosyası sitede hatalı (deneme ${deneme}; ağ düşmesi değil, müşteri de stilsiz sayfa görür): ${[...siteHatasi, ...dusen].join('; ')}`)
    }
    if (dusen.length === 0) return yanit
    // Ağ düşmesi: yeniden açılır ve iz bırakılır (günlük + test ek açıklaması); düzelen deneme sessiz kalmaz.
    const iz = `[${yol}] stil dosyası ağ düşmesi, sayfa yeniden açılıyor (deneme ${deneme}/${STIL_YUKLEME_DENEMESI}): ${dusen.join('; ')}`
    process.stdout.write(`[INV-YENI-SITE-A11Y-1] ${iz}\n`)
    test.info().annotations.push({ type: 'stil-ag-dusmesi', description: iz })
    son = dusen
  }
  throw new Error(`[${yol}] ölçüm GEÇERSİZ: stil dosyaları ${STIL_YUKLEME_DENEMESI} açılışta da ağ düşmesiyle yüklenemedi (stilsiz sayfa taranmaz): ${son.join('; ')}`)
}

/** Sayfayı açar ve bizim uygulamamızın sayfası olduğunu doğrular (hata ya da koruma sayfası taranıp yeşil sayılmasın). */
async function ac(page: Page, yol: string): Promise<void> {
  const yanit = await stilliAc(page, yol)
  expect(yanit?.status(), `${yol} HTTP durumu`).toBe(200)
  await expect(page.locator('html')).toHaveAttribute('lang', yol.split('/')[1] ?? '')
  await expect(page.locator('[data-kabuk="vitrin"]')).toBeAttached()
  // Yazı tipleri yüklenmeden ölçülürse yazı boyutu ve ağırlığı yedek yazı tipine göre hesaplanır.
  await page.evaluate(async () => {
    await document.fonts.ready
  })
}

function tara(page: Page) {
  return new AxeBuilder({ page }).withTags(ETIKETLER).analyze()
}

/** Her ihlal tek satır: kural, etki, düğüm sayısı, ilk beş hedef ve ilk düğümün sebebi (kontrast oranı burada yazar). */
function ihlalSatirlari(ihlaller: readonly Result[]): string[] {
  return ihlaller.map((v) => {
    const hedefler = v.nodes
      .slice(0, 5)
      .map((d) => d.target.join(' '))
      .join(' ; ')
    const ilk = v.nodes[0]
    const sebep = ilk ? ([...ilk.any, ...ilk.all, ...ilk.none].map((c) => c.message).find(Boolean) ?? '') : ''
    return `${v.id} [${v.impact ?? '-'}] ${v.nodes.length} düğüm: ${v.help} | ${hedefler} | ${sebep} | ${v.helpUrl}`
  })
}

test.describe('INV-YENI-SITE-A11Y-1 — derlenmiş uygulamada axe (WCAG 2.x A/AA, kontrast dahil)', () => {
  for (const yol of SAYFALAR) {
    test(`${yol}: axe ihlali 0 (tavan yok)`, async ({ page }) => {
      await ac(page, yol)
      const sonuc = await tara(page)

      const belirsiz = sonuc.incomplete.find((v) => v.id === 'color-contrast')?.nodes.length ?? 0
      process.stdout.write(`[INV-YENI-SITE-A11Y-1 ${yol}] color-contrast "karar verilemedi": ${belirsiz} düğüm (ihlal sayılmaz)\n`)

      const satirlar = ihlalSatirlari(sonuc.violations)
      expect(satirlar, `[${yol}] axe ihlalleri (0 olmalı, tavan yok):\n${satirlar.join('\n')}`).toEqual([])
    })
  }

  test('enstrüman kanıtı: kontrastsız metin axe tarafından color-contrast olarak görülüyor', async ({ page }) => {
    await ac(page, '/tr')
    await page.evaluate(() => {
      const p = document.createElement('p')
      p.textContent = 'kontrast kanıtı'
      p.style.color = 'rgb(204, 204, 204)'
      p.style.backgroundColor = 'rgb(255, 255, 255)'
      p.style.fontSize = '16px'
      document.body.appendChild(p)
    })
    const sonuc = await tara(page)
    expect(
      sonuc.violations.map((v) => v.id),
      'axe kontrastsız metni GÖREMEDİ: tarama ölçüm-geçersiz (ölçülemedi ≠ geçti)',
    ).toContain('color-contrast')
  })
})
