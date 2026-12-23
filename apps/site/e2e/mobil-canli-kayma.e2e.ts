/**
 * INV-YENI-SITE-MOBIL-2 (ALT-389): telefon (375 px) ilk çizim kayması, YAYINDAKİ sitede (yeni-site-canli.yml, E2E_CANLI=1).
 *
 * NİÇİN: `mobil-ilk-cizim.e2e.ts` aynı ölçümü derlenmiş uygulamada, SAHTE veritabanıyla yapar; orada katalog okuyan sayfalar (uygulama alanları, ürün
 * sayfaları) çizilmez, yani en çok kayan sayfalar (23 Aralık ölçümü: uygulama alanları 0,0729, Konut alan sayfası 0,1954) o testin kapsamı DIŞINDA kalır.
 * Bu dosya aynı sayfaları gerçek veriyle ölçer.
 *
 * ÖLÇÜM: `mobil-ilk-cizim.e2e.ts`'teki gözlemci aynen (`layout-shift`, girdiden sonraki 500 ms muaf), eşik 0,1. Her sayfa İKİ koşuda: normal ağ ve
 * yavaş ağ (CDP: 300 ms gecikme, 1,6 Mbps). Her koşuda yükleme bitince 5 sn daha beklenir (geç kaymalar: çerez bandı, alt menü, 4. saniye).
 * Kayan öğenin adı raporlanır (`kaynaklar`: en büyük kaymaların düğümü; etiket, kimlik, data-kabuk/data-testid, ilk sınıflar).
 *
 * RAPOR: her koşu bir satır yazdırır ve (varsa) `GITHUB_STEP_SUMMARY` tablosuna eklenir; eşik aşımı kırmızıdır ve hata iletisi sayfayı, ağı,
 * değeri ve kayan öğeleri adıyla listeler. Yalnız GET (yazma yok), yanıt gövdesi hata iletisine girmez (INV-E2E-CIKTI-1 ilkesi).
 *
 * Yalnız canlı kipte ve tek projede koşar (kendi ekranını ve kullanıcı aracısını kurar; iki proje aynı ölçümü iki kez yapmasın).
 */
import { appendFileSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { type APIRequestContext, expect, test, type Page } from '@playwright/test'

const CANLI = process.env.E2E_CANLI === '1'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const ESIK = 0.1
/** Yükleme bittikten sonra beklenen süre (ms): geç kaymalar bu pencerede yakalanır. */
const SONRA_BEKLEME_MS = 5000

interface TohumKaydi {
  tr?: string
}
interface Tohum {
  aile: Record<string, TohumKaydi>
  aileSayfa: Record<string, TohumKaydi>
  model: Record<string, TohumKaydi>
  kategori: Record<string, TohumKaydi>
}

/** Katalog sayfa türü başına örnekler (TR): seri (Lineo ES, CA ES), aile (Lineo), model (CA 150 MD, VRT-16153), ürün türü (kanal tipi fanlar). Tohumda yoksa test KIRMIZI (sessiz eksik kapsam olmaz). */
function tohumSayfalari(): { ad: string; yol: string; yavasYok?: true }[] {
  const tohum = JSON.parse(readFileSync(path.join(__dirname, '..', 'lib', 'rota', 'tohum', 'adres.json'), 'utf8')) as Tohum
  const al = (tur: string, kayit: Record<string, TohumKaydi>, anahtar: string): string => {
    const yol = kayit[anahtar]?.tr
    if (typeof yol !== 'string' || yol === '') throw new Error(`adres tohumunda ${tur} "${anahtar}" TR adresi yok`)
    return yol
  }
  return [
    { ad: 'seri Lineo ES TR', yol: al('aile', tohum.aile, 'vortice-lineo-es') },
    { ad: 'seri CA ES TR', yol: al('aile', tohum.aile, 'vortice-ca-es'), yavasYok: true },
    { ad: 'aile Lineo TR', yol: al('aileSayfa', tohum.aileSayfa, 'lineo'), yavasYok: true },
    { ad: 'model CA 150 MD TR', yol: al('model', tohum.model, 'VRT-16153') },
    { ad: 'ürün türü kanal tipi fanlar TR', yol: al('kategori', tohum.kategori, 'duct-fans'), yavasYok: true },
  ]
}

const SAYFALAR: readonly { ad: string; yol: string; yavasYok?: true }[] = [
  { ad: 'ana sayfa TR', yol: '/tr' },
  { ad: 'ana sayfa EN', yol: '/en' },
  { ad: 'uygulama alanları TR', yol: '/tr/uygulama-alanlari' },
  { ad: 'uygulama alanları EN', yol: '/en/applications' },
  { ad: 'Konut alan sayfası TR', yol: '/tr/uygulama-alanlari/konut-havalandirmasi' },
  { ad: 'Konut alan sayfası EN', yol: '/en/applications/residential-ventilation' },
  // ALT-391: katalog sayfa türleri. Adresler ELLE YAZILMAZ, adres tohumundan (lib/rota/tohum/adres.json) okunur; yalnız TR. 23 Aralık bölme ölçümü:
  // seri Lineo ES ve CA ES 0,8124, model CA 150 MD (VRT-16153) 0,3673; bu türler daha önce ölçülmüyordu.
  ...tohumSayfalari(),
]

interface Kaynak {
  ad: string
  deger: number
}
interface Olcum {
  kayma: number
  kaynaklar: Kaynak[]
}

const YAVAS_AG = { offline: false, latency: 300, downloadThroughput: Math.round((1.6 * 1024 * 1024) / 8), uploadThroughput: Math.round((750 * 1024) / 8) }

/** Gözlemci: mobil-ilk-cizim.e2e.ts ile aynı süzgeç (`hadRecentInput`), ek olarak en büyük kaymaların düğüm adı. */
async function gozlemciKur(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number; __kaynaklar: { ad: string; deger: number }[] }
    w.__cls = 0
    w.__kaynaklar = []
    const adi = (n: Node | null): string => {
      if (!(n instanceof Element)) return n === null ? '(kaldırılmış öğe)' : '(metin)'
      const sinif = (n.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).slice(0, 2).join('.')
      const bayrak = ['data-kabuk', 'data-testid', 'data-olcu'].flatMap((a) => (n.hasAttribute(a) ? [`[${a}=${n.getAttribute(a)}]`] : [])).join('')
      return `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${sinif ? `.${sinif}` : ''}${bayrak}`
    }
    new PerformanceObserver((liste) => {
      for (const g of liste.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources?: { node: Node | null }[] }[]) {
        if (g.hadRecentInput) continue
        w.__cls += g.value
        for (const s of g.sources ?? []) w.__kaynaklar.push({ ad: adi(s.node), deger: g.value })
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
}

async function oku(page: Page): Promise<Olcum> {
  const ham = await page.evaluate(() => {
    const w = window as unknown as { __cls: number; __kaynaklar: { ad: string; deger: number }[] }
    return { kayma: w.__cls, kaynaklar: w.__kaynaklar }
  })
  // Aynı öğenin kaymaları toplanır, büyükten küçüğe ilk beşi.
  const toplam = new Map<string, number>()
  for (const k of ham.kaynaklar) toplam.set(k.ad, (toplam.get(k.ad) ?? 0) + k.deger)
  const kaynaklar = [...toplam].map(([ad, deger]) => ({ ad, deger })).sort((a, b) => b.deger - a.deger).slice(0, 5)
  return { kayma: ham.kayma, kaynaklar }
}

const yuvarla = (n: number): string => n.toFixed(4)
const satirlar: string[] = []

function raporla(ad: string, yol: string, ag: string, o: Olcum): string {
  const ozet = o.kaynaklar.length === 0 ? '-' : o.kaynaklar.map((k) => `${k.ad} ${yuvarla(k.deger)}`).join('; ')
  const satir = `${ad} (${yol}) · ${ag}: CLS ${yuvarla(o.kayma)} · kayan: ${ozet}`
  process.stdout.write(`KAYMA ${satir}\n`)
  satirlar.push(`| ${ad} | \`${yol}\` | ${ag} | ${yuvarla(o.kayma)} | ${ozet} |`)
  const dosya = process.env.GITHUB_STEP_SUMMARY
  if (dosya) {
    appendFileSync(dosya, satirlar.length === 1 ? '### Telefon (375 px) ilk çizim kayması\n\n| Sayfa | Adres | Ağ | CLS | Kayan öğeler |\n|---|---|---|---|---|\n' : '')
    appendFileSync(dosya, `${satirlar[satirlar.length - 1]}\n`)
  }
  return satir
}

test.describe('telefon (375 px) ilk çizim kayması, yayındaki site', () => {
  test.use({ viewport: { width: 375, height: 812 }, userAgent: IPHONE, isMobile: true, hasTouch: true })
  test.beforeEach(({}, info) => {
    test.skip(!CANLI, 'Yalnız yayındaki sitede (E2E_CANLI=1, yeni-site-canli.yml): sahte veritabanında bu sayfalar çizilmez')
    test.skip(info.project.name !== 'masaustu-1440', 'Ölçüm kendi ekranını kurar; tek projede koşar')
  })
  test.setTimeout(180_000)

  /** Bir modelin adresini yayındaki katalogdan bulur: /tr/urunler'den başlayıp en çok 6 sayfa gezer, `-p-` ile biten ilk bağlantıyı verir. */
  async function modelAdresiBul(request: APIRequestContext): Promise<string | null> {
    const sirada = ['/tr/urunler']
    const gorulen = new Set<string>()
    while (sirada.length > 0 && gorulen.size < 6) {
      const yol = sirada.shift() as string
      if (gorulen.has(yol)) continue
      gorulen.add(yol)
      const yanit = await request.get(yol, { headers: { 'user-agent': IPHONE } })
      if (yanit.status() !== 200) continue
      const html = await yanit.text()
      const adresler = [...new Set([...html.matchAll(/href="(\/tr\/urunler\/[^"#?]+)"/g)].map((m) => m[1] as string))]
      const model = adresler.find((a) => /-p-[^/]+$/.test(a))
      if (model) return model
      sirada.push(...adresler.filter((a) => !gorulen.has(a)).slice(0, 3))
    }
    return null
  }

  async function olc(page: Page, yol: string, yavas: boolean): Promise<Olcum> {
    await gozlemciKur(page)
    if (yavas) {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Network.enable')
      await cdp.send('Network.emulateNetworkConditions', YAVAS_AG)
    }
    await page.goto(yol, { waitUntil: 'networkidle', timeout: 120_000 })
    await page.waitForTimeout(SONRA_BEKLEME_MS)
    expect(new URL(page.url()).pathname, 'adres değişmez').toBe(yol)
    return oku(page)
  }

  for (const { ad, yol, yavasYok } of SAYFALAR) {
    for (const yavas of yavasYok ? [false] : [false, true]) {
      const ag = yavas ? 'yavaş ağ' : 'normal ağ'
      test(`${ad}: ${ag}, CLS < ${ESIK}`, async ({ page }) => {
        const o = await olc(page, yol, yavas)
        const satir = raporla(ad, yol, ag, o)
        test.info().annotations.push({ type: 'kayma', description: satir })
        expect(o.kayma, satir).toBeLessThan(ESIK)
      })
    }
  }

  for (const yavas of [false, true]) {
    const ag = yavas ? 'yavaş ağ' : 'normal ağ'
    test(`model sayfası TR (katalogdan bulunur): ${ag}, CLS < ${ESIK}`, async ({ page, request }) => {
      const yol = await modelAdresiBul(request)
      expect(yol, 'yayındaki katalogda model bağlantısı bulunamadı (/tr/urunler en çok 6 sayfa)').not.toBeNull()
      const o = await olc(page, yol as string, yavas)
      const satir = raporla('model sayfası TR', yol as string, ag, o)
      test.info().annotations.push({ type: 'kayma', description: satir })
      expect(o.kayma, satir).toBeLessThan(ESIK)
    })
  }
})
