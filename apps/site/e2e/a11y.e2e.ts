import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import type { Result } from 'axe-core'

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
 * SAYFALAR: vitrin kökünde bugün tek sayfa var (`app/[lang]/(vitrin)/page.tsx`) ve iki dilde sunulur. Yeni vitrin sayfası eklenince
 * adresi SAYFALAR'a girer (Dalga 1 sayfa PR'ları bunu yapar); panel sayfaları oturum ister, bu kapının kapsamı dışındadır.
 *
 * DÜRÜSTLÜK SINIRI: axe'ın "karar veremedi" (`incomplete`) dediği `color-contrast` düğümleri (görsel ya da gradyan arka plan) İHLAL
 * SAYILMAZ ve geçti de DEĞİLDİR; sayı çıktıya basılır (Dalga 1'de bir sayfa artarsa görünür olsun), kapı onları ölçmez.
 *
 * ENSTRÜMAN KANITI (kök e2e/axe-anasayfa.e2e.ts ile aynı ilke): son test sayfaya KASITLI olarak kontrastsız bir metin enjekte eder; axe
 * bunu `color-contrast` olarak GÖREMEZSE tarama "ölçülemedi" diye kırmızıdır. Yani tarama sessizce hep-yeşil olamaz (yazı tipi, CSS ya da
 * tarayıcı yüzünden kontrast hesabı çalışmıyorsa 0 ihlal bir şey kanıtlamaz).
 */

/** Taranacak vitrin adresleri (dil önekli). Yeni sayfa eklenince buraya. */
const SAYFALAR = ['/tr', '/en'] as const

/** WCAG 2.x A ve AA etiketli axe kuralları; `color-contrast` (wcag2aa) içeridedir. */
const ETIKETLER = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** Sayfayı açar ve bizim uygulamamızın sayfası olduğunu doğrular (hata ya da koruma sayfası taranıp yeşil sayılmasın). */
async function ac(page: Page, yol: (typeof SAYFALAR)[number]): Promise<void> {
  const yanit = await page.goto(yol, { waitUntil: 'networkidle' })
  expect(yanit?.status(), `${yol} HTTP durumu`).toBe(200)
  await expect(page.locator('html')).toHaveAttribute('lang', yol.slice(1))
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
