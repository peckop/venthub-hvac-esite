/**
 * INV-YENI-SITE-MOBIL-3 (URN-450): telefon genişliğinde (375 ve 390 px) ana sayfa, seri ve karşılaştır sayfalarının ilk çizim kayması
 * (CLS) derlenmiş uygulamada (CI `tarayici` işi) ölçülür; eşik 0,1.
 *
 * NİÇİN: URN-450, tarayıcı bölmesinde telefon kipinde duyuru şeridinin 40 → 48 px büyüdüğünü ve CLS'in 0,14-0,17 çıktığını bildirdi. Bölme ilk karede
 * sayfayı küçültülmüş çiziyor (tüm sayılar aynı oranda, 1,198, büyüyor), yani ölçüm ortamının artefaktı olabilir. Gerçek tarayıcıda (Playwright,
 * Chromium, telefon kullanıcı aracısı) derlenmiş sitede ölçüm bunu kesinleştirir: yeşilse sorun sayfada değil ölçüm ortamındadır ve bu test kalıcı
 * koruma olarak kalır; kırmızıysa hata iletisindeki kayan öğe adları (`sources`) gerçek sebebi verir.
 *
 * KAPSAM: CI'ın sahte veritabanında katalog okunamaz; seri sayfası orada 404 gövdesiyle gelir, 404 gövdesi de kabuğu (duyuru şeridi, üst bant,
 * alt çubuk, kök içerik) çizer ve URN-450'nin kaynağı kabuktur (şerit + kök içerik). Gerçek veriyle aynı üç sayfanın ölçümü `mobil-canli-kayma.e2e.ts`'te
 * (yayındaki site) sürer. Adresler tohumdan okunur (elle yazılmaz).
 *
 * ÖLÇÜM: `mobil-ilk-cizim.e2e.ts` ile aynı gözlemci (`layout-shift`, girdiden sonraki 500 ms muaf); yükleme bitince 1 sn daha beklenir. Kayan
 * öğenin adı raporlanır. Yalnız GET.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const ESIK = 0.1
const SONRA_BEKLEME_MS = 1000
const GENISLIKLER = [375, 390] as const

interface TohumKaydi {
  tr?: string
}
interface Tohum {
  aile: Record<string, TohumKaydi>
  sabit: { karsilastir: TohumKaydi }
}
interface Kaynak {
  ad: string
  deger: number
}

function sayfalar(): { ad: string; yol: string }[] {
  const tohum = JSON.parse(readFileSync(path.join(__dirname, '..', 'lib', 'rota', 'tohum', 'adres.json'), 'utf8')) as Tohum
  const seri = tohum.aile['vortice-lineo-es']?.tr
  const karsilastir = tohum.sabit.karsilastir.tr
  if (typeof seri !== 'string' || seri === '') throw new Error('adres tohumunda aile "vortice-lineo-es" TR adresi yok')
  if (typeof karsilastir !== 'string' || karsilastir === '') throw new Error('adres tohumunda sabit.karsilastir TR adresi yok')
  return [
    { ad: 'ana sayfa', yol: '/tr' },
    { ad: 'seri', yol: seri },
    { ad: 'karşılaştır', yol: karsilastir },
  ]
}

async function gozlemciKur(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const kaynaklar: Kaynak[] = []
    let toplam = 0
    Reflect.set(window, '__clsOku', () => ({ kayma: toplam, kaynaklar }))
    const adi = (n: Node | null): string => {
      if (!(n instanceof Element)) return n === null ? '(kaldırılmış öğe)' : '(metin)'
      const sinif = (n.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).slice(0, 2).join('.')
      const bayrak = ['data-kabuk', 'data-testid', 'data-olcu'].flatMap((a) => (n.hasAttribute(a) ? [`[${a}=${n.getAttribute(a)}]`] : [])).join('')
      return `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${sinif ? `.${sinif}` : ''}${bayrak}`
    }
    new PerformanceObserver((liste) => {
      for (const g of liste.getEntries()) {
        const deger: unknown = Reflect.get(g, 'value')
        if (typeof deger !== 'number' || Reflect.get(g, 'hadRecentInput') === true) continue
        toplam += deger
        const kaynak: unknown = Reflect.get(g, 'sources')
        for (const s of Array.isArray(kaynak) ? kaynak : []) {
          const dugum: unknown = Reflect.get(s, 'node')
          kaynaklar.push({ ad: adi(dugum instanceof Node ? dugum : null), deger })
        }
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
}

for (const genislik of GENISLIKLER) {
  test.describe(`telefon (${genislik} px): ana sayfa, seri, karşılaştır ilk çizim kayması`, () => {
    test.use({ viewport: { width: genislik, height: 812 }, userAgent: IPHONE, isMobile: true, hasTouch: true })
    test.beforeEach(({}, info) => {
      test.skip(info.project.name !== 'masaustu-1440', 'Ölçüm kendi ekranını kurar; tek projede koşar')
    })

    for (const { ad, yol } of sayfalar()) {
      test(`${ad} (${yol}): CLS < ${ESIK}`, async ({ page }) => {
        await gozlemciKur(page)
        await page.goto(yol, { waitUntil: 'networkidle' })
        await page.waitForTimeout(SONRA_BEKLEME_MS)
        expect(new URL(page.url()).pathname, 'adres değişmez').toBe(yol)
        const ham = await page.evaluate((): { kayma: number; kaynaklar: Kaynak[] } => {
          const oku: unknown = Reflect.get(window, '__clsOku')
          if (typeof oku !== 'function') return { kayma: -1, kaynaklar: [] }
          return oku()
        })
        expect(ham.kayma, 'gözlemci kurulmadı').toBeGreaterThanOrEqual(0)
        const toplam = new Map<string, number>()
        for (const k of ham.kaynaklar) toplam.set(k.ad, (toplam.get(k.ad) ?? 0) + k.deger)
        const kayan = [...toplam]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([n, d]) => `${n} ${d.toFixed(4)}`)
          .join('; ')
        const satir = `${ad} (${yol}) · ${genislik} px: CLS ${ham.kayma.toFixed(4)} · kayan: ${kayan === '' ? '-' : kayan}`
        process.stdout.write(`[mobil-kayma-uc-sayfa] ${satir}\n`)
        test.info().annotations.push({ type: 'kayma', description: satir })
        expect(ham.kayma, satir).toBeLessThan(ESIK)
      })
    }
  })
}
