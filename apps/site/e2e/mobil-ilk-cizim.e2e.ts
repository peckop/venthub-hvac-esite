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

/**
 * Kapsamdaki sayfalar. Tarayıcı işi sahte Supabase ile koşar: katalog okuyan sayfalar (ürünler, marka) orada çizilemez (404 gövdesinde varyant ölçüsü ölçülemedi, CI'da kırmızı verdi); bunların kapsamı birim testte (`mobil-varyant.test.ts`) ve yayından sonra gerçek ölçümde doğrulanır. Burada yalnız arama ve hesap (iki dilde dile göre slug). Eski not: katalog
 * okuyan sayfalar (ürünler, marka) orada 404 verir, ama 404 gövdesi de kabuğu çizer; ölçülen kabuğun ilk çizim ölçüsüdür, durum kodu değil.
 * Arama (sorgusuz) ve hesap (oturumsuz) 200 verir.
 */
const KAPSAM_SAYFALARI: readonly { yol: string; durumlar: readonly number[] }[] = [
  { yol: '/tr/arama', durumlar: [200] },
  { yol: '/en/search', durumlar: [200] },
  // /tr/hesap ve /en/account oturumsuzda girişe yönlenir (ALT-392, 307); oturumlu hâl yerel ölçüm ortamında (VENTHUB_OLCUM_HESAP) ölçülür.
]
/** Kapsam DIŞI: bugünkü davranış (masaüstü ilk çizim, hidrasyondan sonra telefon). */
const KAPSAM_DISI = ['/tr/yasal/kvkk', '/en/legal/cookies', '/tr/auth/login', '/tr/iletisim']

test('kapsamdaki sayfalar: telefon HTML\'i telefon düzeniyle gelir, masaüstü gelmez, varyant parçası sızmaz', async ({ request }) => {
  for (const { yol, durumlar } of KAPSAM_SAYFALARI) {
    const tel = await request.get(yol, { maxRedirects: 0, headers: { 'user-agent': IPHONE } })
    expect(durumlar, `${yol} telefon durumu ${tel.status()}`).toContain(tel.status())
    const telHtml = await tel.text()
    expect(telHtml, `${yol}: telefonda kabuk data-olcu=mobil ile gelmeli`).toContain('data-olcu="mobil"')
    expect(telHtml, yol).not.toMatch(/\/(trm|enm)(["'/?#\s]|$)/)
    const masa = await request.get(yol, { maxRedirects: 0, headers: { 'user-agent': MASAUSTU } })
    expect(masa.status(), `${yol} masaüstü durumu`).toBe(tel.status())
    expect(await masa.text(), `${yol}: masaüstü ilk çizimde telefon ölçüsü almamalı`).not.toContain('data-olcu="mobil"')
  }
})

test('kapsam dışı sayfalar telefonda da masaüstü ilk çizimle gelir (varyant yok)', async ({ request }) => {
  for (const yol of KAPSAM_DISI) {
    const tel = await request.get(yol, { maxRedirects: 0, headers: { 'user-agent': IPHONE } })
    expect(tel.status(), yol).toBe(200)
    expect(await tel.text(), yol).not.toContain('data-olcu="mobil"')
  }
})

test('varyant parçası kapsamdaki adreslerde de dışarıdan 404', async ({ request }) => {
  for (const yol of ['/trm/urunler', '/enm/products', '/enm/search', '/trm/hesap', '/enm/account', '/trm/markalar/x']) {
    const yanit = await request.get(yol, { maxRedirects: 0, headers: { 'user-agent': IPHONE } })
    expect(yanit.status(), yol).toBe(404)
  }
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

test.describe('telefon (375 px): kapsamdaki sayfalarda ilk çizim', () => {
  test.use({ viewport: { width: 375, height: 812 }, userAgent: IPHONE, isMobile: true, hasTouch: true })

  // Hesap oturumsuz: alt bilgi ilk çizimde gerçek yüksekliğiyle gelmeli (eskiden 26 → 304 px geç doluyor, CLS 0,343).
  // Hesapla (23 Aralık: varyant kapsamına girdi; 375'te CLS 0,1207 idi). Uygulama alanları katalog okur, CI'ın sahte veritabanında çizilmez: orada ölçülmez.
  // Karşılaştır (URN-451): kapsam dışıyken ilk çizim masaüstü düzeniydi, hidrasyonda telefona geçerken kabuk kayıyordu (yayında 0,0744, CI'da 0,3453, aralıklı).
  for (const yol of ['/tr/karsilastir', '/en/compare']) {
    test(`${yol}: telefon isteğinin sunucu HTML'i zaten telefon düzeninde (data-olcu="mobil"), masaüstü isteğinde değil`, async ({ request }) => {
      const tel = await (await request.get(yol, { headers: { 'user-agent': IPHONE } })).text()
      expect(tel, 'telefon isteği: kabuk ilk çizimde telefon ölçüsünde gelmeli').toContain('data-olcu="mobil"')
      const masa = await (await request.get(yol, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' } })).text()
      expect(masa, 'masaüstü isteği telefon düzeni almaz').not.toContain('data-olcu="mobil"')
    })
  }
  for (const yol of ['/tr/arama', '/en/search', '/tr/hesapla', '/en/calculate', '/tr/karsilastir', '/en/compare']) {
    test(`${yol}: hidrasyon uyarısı yok, CLS < 0,1, adres değişmez`, async ({ page }) => {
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
      await page.goto(yol, { waitUntil: 'networkidle' })
      expect(uyarilar).toEqual([])
      expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.1)
      expect(new URL(page.url()).pathname).toBe(yol)
    })
  }
})

test.describe('telefon: ana → Ürünler → geri (kök [lang] parçası trm → tr → trm)', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: IPHONE, isMobile: true, hasTouch: true })

  test('gezinme: kabuk her an telefon ölçüsünde, kayma < 0,1, teklif listesi korunur, adresler gerçek dilde', async ({ page }) => {
    // Teklif listesi tarayıcı deposunda (vh-liste); gezinme ve yeniden kurulum sayısını değiştirmemeli.
    await page.addInitScript(() => {
      if (!localStorage.getItem('vh-liste')) localStorage.setItem('vh-liste', JSON.stringify([{ sku: 'E2E-1', adet: 2 }, { sku: 'E2E-2', adet: 1 }]))
    })
    // Gözlemciler HER belge yüklemesinde kurulur (addInitScript) ve sayaçlar sessionStorage'ta tutulur: kök [lang] parçası trm → tr
    // değişince Next tam belge yüklemesi yapabilir (kök yerleşim değişimi); pencere değişkeni o zaman kaybolurdu.
    // (1) hiçbir an telefon dışı ölçüde kabuk görünmesin (yeniden kurulan kabuk ilk çizimde doğru ölçüyle gelmeli, masaüstü hâli
    // görünüp düzelmemeli); (2) toplam kayma, girdi sonrası 500 ms muafiyeti dahil, 0,1 altında; (3) yükleme sayısı bilgi olarak okunur.
    await page.addInitScript(() => {
      const oku = (k: string): number => Number(sessionStorage.getItem(k) ?? '0')
      sessionStorage.setItem('vh-yukleme', String(oku('vh-yukleme') + 1))
      const kontrol = () => {
        let n = 0
        for (const e of Array.from(document.querySelectorAll('[data-kabuk="vitrin"]'))) if (e.getAttribute('data-olcu') !== 'mobil') n++
        if (n > 0) sessionStorage.setItem('vh-masaustu', String(oku('vh-masaustu') + n))
      }
      new MutationObserver(kontrol).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-olcu'] })
      // Her kayma kaydı kaynak öğesi ve adımla saklanır (ALT-486): eşik aşılırsa sebep, geçse bile en büyük kayma her koşuda yazdırılır.
      type Kayit = { deger: number; adim: string; oge: string; girdi: boolean }
      const tanim = (n: Node | null): string => {
        if (!(n instanceof Element)) return n ? n.nodeName : '(öğe yok)'
        const sinif = (n.getAttribute('class') ?? '').trim().split(/\s+/).slice(0, 3).join('.')
        const kabuk = n.closest('[data-kabuk]')?.getAttribute('data-kabuk')
        return n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (sinif ? '.' + sinif : '') + (kabuk ? ' [kabuk=' + kabuk + ']' : '')
      }
      new PerformanceObserver((liste) => {
        let t = 0
        const kayitlar: Kayit[] = JSON.parse(sessionStorage.getItem('vh-kayma-kayit') ?? '[]')
        for (const g of liste.getEntries() as unknown as { value: number; hadRecentInput: boolean; sources?: { node: Node | null }[] }[]) {
          t += g.value
          kayitlar.push({ deger: g.value, adim: sessionStorage.getItem('vh-adim') ?? 'ilk-yukleme', oge: tanim(g.sources?.[0]?.node ?? null), girdi: g.hadRecentInput })
        }
        sessionStorage.setItem('vh-kayma', String(oku('vh-kayma') + t))
        sessionStorage.setItem('vh-kayma-kayit', JSON.stringify(kayitlar.slice(-40)))
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await page.goto('/tr', { waitUntil: 'networkidle' })
    const once = await page.evaluate(() => localStorage.getItem('vh-liste'))
    expect(JSON.parse(once ?? '[]')).toHaveLength(2)
    // İlk yüklemenin sayaçları sıfırlanır: ölçülen yalnız gezinme (ana → Ürünler → geri).
    await page.evaluate(() => {
      sessionStorage.setItem('vh-masaustu', '0')
      sessionStorage.setItem('vh-kayma', '0')
      sessionStorage.setItem('vh-yukleme', '0')
      sessionStorage.setItem('vh-kayma-kayit', '[]')
      sessionStorage.setItem('vh-adim', 'ana-sayfadan-hesapla-ya')
    })
    // Telefon ölçüsünde `a[href="/tr/urunler"]` ilk eşleşmesi alttaki çubuğun "Ürünler" öğesidir: o gezinmez, menü penceresini açar (23 Aralık, koşu
    // 51379967249). Gezinmeyi görünür, gerçekten gezinen bir bağlantı sınasın.
    // CI'ın sahte veritabanında ana sayfada ürün bağlantısı yoktur (katalog okunamaz); statik kısa yol karosu "Hesapla" her ortamda görünür ve kapsamdadır
    // (trm → tr → trm geçişini aynı biçimde sınar). TSR-331 (HS3-22): telefon karosu Oda için fan aracına gider, menü ve alt sekme girişe (/tr/hesapla);
    // ikisi de Hesapla kapsamındadır, görünen ilki tıklanır.
    await page.locator('a[href="/tr/hesapla/oda-icin-fan"]:visible, a[href="/tr/hesapla"]:visible').first().click()
    await page.waitForURL(/\/tr\/hesapla/)
    // 'networkidle' burada beklenmez (TSR-331, koşu 163498036172): CI'ın sahte veritabanında katalog okunamaz; Oda için fan sayfası ilk öneriyi katalogsuz
    // getiremez ve öneri ucunu sorar (hata yanıtı alınır, tekrar yok: tek istek). Ağın boşalması bu ortamda 60 sn içinde görülmedi; sayfanın gerçekten yüklendiğini
    // h1 (araç adı) ve 'load' gösterir. Kayma sayaçları gezinme boyunca açık kalır; hesapla-dan-geri adımına geçmeden ölçülen kayma aynen eşiğe girer.
    await page.waitForLoadState('load')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    expect(new URL(page.url()).pathname).not.toMatch(/\/(trm|enm)/)
    await page.evaluate(() => sessionStorage.setItem('vh-adim', 'hesapla-dan-geri'))
    await page.goBack()
    await page.waitForURL(/\/tr\/?$/)
    await page.waitForLoadState('networkidle')
    expect(new URL(page.url()).pathname).not.toMatch(/\/(trm|enm)/)
    const sonuc = await page.evaluate(() => ({
      masaustu: Number(sessionStorage.getItem('vh-masaustu') ?? '0'),
      kayma: Number(sessionStorage.getItem('vh-kayma') ?? '0'),
      yukleme: Number(sessionStorage.getItem('vh-yukleme') ?? '0'),
      liste: localStorage.getItem('vh-liste'),
      kayitlar: JSON.parse(sessionStorage.getItem('vh-kayma-kayit') ?? '[]') as { deger: number; adim: string; oge: string; girdi: boolean }[],
    }))
    // ALT-486: her koşuda toplam kayma ve en büyük kaymanın öğesi/adımı yazılır (eşik aşılmasa da); eşik değişmedi (0,1).
    const enBuyuk = [...sonuc.kayitlar].sort((a, b) => b.deger - a.deger)[0]
    const ozet = `toplam kayma ${sonuc.kayma.toFixed(4)}; en büyük ${enBuyuk ? `${enBuyuk.deger.toFixed(4)} · adım ${enBuyuk.adim} · öğe ${enBuyuk.oge}${enBuyuk.girdi ? ' · girdi sonrası' : ''}` : 'yok'}`
    test.info().annotations.push({ type: 'kayma', description: ozet })
    await test.info().attach('kayma-kayitlari.json', { body: JSON.stringify(sonuc.kayitlar, null, 2), contentType: 'application/json' })
    // CI günlüğünde her koşuda görünsün (ALT-486); rapor eki ve açıklama da aynı özeti taşır. Site lint'i satır içi devre dışı bırakmayı yasaklar (noInlineConfig),
    // bu yüzden console yerine standart çıktıya yazılır.
    process.stdout.write(`[mobil-ilk-cizim] ${ozet}\n`)
    // Bilgi: kök parça değişimi tam belge yüklemesi getirir (en az bir yükleme); kabul koşulu kayma ve ölçü, yükleme sayısı değil.
    test.info().annotations.push({ type: 'belge-yuklemesi', description: String(sonuc.yukleme) })
    expect(sonuc.masaustu, 'kabuk hiçbir an telefon dışı ölçüde görünmemeli').toBe(0)
    expect(sonuc.kayma, `gezinme sırasındaki toplam kayma (${ozet})`).toBeLessThan(0.1)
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
