import { readFileSync } from 'node:fs'
import path from 'node:path'
import { type APIRequestContext, expect, type Page, test } from '@playwright/test'
import { type MenuSonucu, menuKararlari } from './bekleyen-menu'

/**
 * INV-YENI-SITE-MENU-1 (ALT-317) — ana sayfanın üstbilgi, altbilgi ve gezinme (alt sekme çubuğu) bölgelerindeki her aynı kökenli
 * bağlantının hedefi AÇILMALI: HTTP durumu 400'ün altında (yönlendirme izlenir, son durum sayılır).
 *
 * NİÇİN VAR: 15 Aralık 2026 gecesi menü bağlantılarının hedefleri yayındaki sitede 404 verirken tarayıcı kapısı (a11y.e2e.ts) yeşildi:
 * o kapı yalnız ana sayfanın ve listedeki sayfaların kendisini açar, menünün gösterdiği hedefe hiç gitmez. Bu test o boşluğu kapatır;
 * hedefi 404 olan bir menü bağlantısı kırmızıdır ve başarısızlar adreslerle listelenir.
 *
 * İKİ KİP (tek kural: ölçüm geçerli değilse kırmızı, ölçülecek şey yoksa atla):
 *   - HER KİPTE (yerel CI ve canlı): bağlantı TOPLAMA testi. Üstbilgi ve altbilgi bağlantıları toplanır ve sayısı tabanın üstünde olmalı.
 *     Toplayıcı bozulursa (işaretleme değişir, seçici boşa düşer) hedef testi hiçbir şey ölçmeden "yeşil" olurdu; bu test onu yakalar.
 *   - YALNIZ CANLI KİP (`E2E_CANLI=1`, .github/workflows/yeni-site-canli.yml): hedeflerin durum testi. Yerel CI'da (yeni-site.yml `tarayici`,
 *     veritabanısız) koşmaz, çünkü menünün gösterdiği sayfaların çoğu henüz YAZILMAMIŞTIR (app/ altında yalnız ana sayfa, hesap ve
 *     [bolum]/[slug] var; ölçüldü): hedef testi orada her zaman kırmızı olur ve her PR'ı kilitlerdi. Kısmi liste de (yalnız "var olanlar")
 *     seçilmedi: elle bakımı gerekir ve yeni bir menü sayfası eklenince listeden unutulması sessiz eksik kapsam olurdu. Ölçülecek şey
 *     yayındaki sitedir; orada beklenen sonuç "hepsi açılır"dır.
 *
 * İKİ GENİŞLİK: masaüstü ve telefon projelerinde de koşar. Sunucu çıktısı tektir (başlığın iki varyantı, alt sekme çubuğu ve alt bilgi
 * işaretlemede hazırdır, görünürlüğü CSS seçer), bu yüzden bağlantı kümesi ikisinde de aynıdır; gizli (CSS ile `display: none`) bağlantılar
 * da toplanır, çünkü başka genişlikte görünürler. Tam ekran menü (☰) tıklamayla kurulur; bağlantı kimlikleri üstbilgi ve altbilgidekilerle aynıdır (bant-menu.ts TAM_MENU, ALT_SUTUNLAR, YASAL), yeni adres getirmez.
 *
 * BEKLEYEN SAYFALAR (ALT-326): kapı GEVŞEMEZ; yazılmamış sayfalar `bekleyen-menu.ts`te TAM adresle bir Ürün kartına (URN-…) bağlıdır.
 * Hedef 4xx verirse: listede olup kartı AÇIK → "bilinen" (test geçer, annotation `bekleyen-sayfa` ve çıktı satırı düşer);
 * kartı Done → KIRMIZI; listede olmayan → KIRMIZI; kart-durum.json bayat (3 gün) ya da bozuksa → KIRMIZI (bilinen sayılmaz).
 * Karar mantığı saf işlevdedir (bekleyen-menu.ts `menuKararlari`) ve vitest'te sınanır (bekleyen-menu.test.ts, INV-YENI-SITE-MENU-2).
 *
 * SINIRLAR (dürüstlük): yalnız GET atılır, yazma yok; yanıt GÖVDESİ okunmaz ve hata iletisine girmez (INV-E2E-CIKTI-1 ilkesi). Aynı kökenli
 * olmayan bağlantılar (WhatsApp, tel:) bu testin kapsamı dışındadır. Hedef sayfanın İÇERİĞİ ölçülmez, yalnız açıldığı (durum < 400).
 */

const CANLI = process.env.E2E_CANLI === '1'
const DILLER = ['tr', 'en'] as const

/** Toplama tabanı: ölçülmüş küme 15 benzersiz adrestir (16 Aralık 2026, canlı /tr); taban "toplayıcı çalışıyor" kanıtıdır, küme tavanı değildir. */
const EN_AZ_BAGLANTI = 8
/** Aynı anda en çok bu kadar istek: yayındaki siteyi yormadan süre içinde biter. */
const ESZAMANLI_ISTEK = 6
/** Ağ düzeyinde (DNS, bağlantı kopması) hata ve zaman aşımı için toplam deneme; HTTP durumları (404, 500) yeniden DENENMEZ. */
const AG_DENEMESI = 3

type Sonuc = MenuSonucu

/**
 * Sayfadaki üstbilgi, altbilgi ve gezinme bölgelerinin aynı kökenli bağlantı adresleri: sayfa içi çapa ve sorgu dışı parça (#sss) atılır,
 * tekrarlar tek sayılır, sıralıdır. Çözümleme tarayıcıdadır (`a.href` mutlak adres verir).
 */
async function baglantilariTopla(page: Page): Promise<string[]> {
  const ham = await page
    .locator('header a[href], footer a[href], nav a[href]')
    .evaluateAll((ogeler) => ogeler.map((oge) => (oge as HTMLAnchorElement).href))
  const kok = new URL(page.url()).origin
  const adresler = new Set<string>()
  for (const metin of ham) {
    let adres: URL
    try {
      adres = new URL(metin)
    } catch {
      continue
    }
    if (adres.origin !== kok) continue
    adresler.add(`${adres.origin}${adres.pathname}${adres.search}`)
  }
  return [...adresler].sort()
}

async function durumAl(request: APIRequestContext, adres: string): Promise<Sonuc> {
  let sonHata = ''
  for (let deneme = 1; deneme <= AG_DENEMESI; deneme++) {
    try {
      const yanit = await request.get(adres, { timeout: 30_000 })
      return { adres, durum: yanit.status() }
    } catch (hata) {
      // Yalnız ilk satır: Playwright hata iletisi çağrı günlüğünü sonraki satırlara yazar.
      sonHata = hata instanceof Error ? (hata.message.split('\n')[0] ?? '') : 'bilinmeyen hata'
      if (deneme < AG_DENEMESI) await new Promise((devam) => setTimeout(devam, 1_000))
    }
  }
  return { adres, hata: sonHata }
}

async function hepsiniAl(request: APIRequestContext, adresler: readonly string[]): Promise<Sonuc[]> {
  const sonuclar: Sonuc[] = []
  for (let bas = 0; bas < adresler.length; bas += ESZAMANLI_ISTEK) {
    sonuclar.push(...(await Promise.all(adresler.slice(bas, bas + ESZAMANLI_ISTEK).map((a) => durumAl(request, a)))))
  }
  return sonuclar
}

/** Commit'li kart durumu (scripts/board/kart-durum.cjs üretir). Okunamazsa null: bilinen sayılmaz, hedefler kırmızı olur (sessiz yeşil yok). */
function kartDurumunuOku(): unknown {
  try {
    return JSON.parse(readFileSync(path.join(__dirname, 'kart-durum.json'), 'utf8')) as unknown
  } catch {
    return null
  }
}

async function anaSayfayiAc(page: Page, dil: string): Promise<void> {
  const yanit = await page.goto(`/${dil}`, { waitUntil: 'domcontentloaded' })
  expect(yanit?.status(), `/${dil} HTTP durumu`).toBe(200)
}

test.describe('INV-YENI-SITE-MENU-1 — menü bağlantılarının hedefleri', () => {
  for (const dil of DILLER) {
    test(`/${dil}: üstbilgi ve altbilgi bağlantıları toplanıyor (ölçüm geçerli)`, async ({ page }) => {
      await anaSayfayiAc(page, dil)
      const adresler = await baglantilariTopla(page)
      expect(
        adresler.length,
        `/${dil}: toplayıcı ${adresler.length} bağlantı buldu (en az ${EN_AZ_BAGLANTI} olmalı); seçici ya da işaretleme bozulduysa hedef testi hiçbir şey ölçmez:\n${adresler.join('\n')}`,
      ).toBeGreaterThanOrEqual(EN_AZ_BAGLANTI)
    })
  }

  test.describe('yayındaki sitede hedef durumları', () => {
    test.skip(!CANLI, 'Hedef sayfaların çoğu henüz yazılmadı; durum testi yalnız yayındaki sitede koşar (E2E_CANLI=1, yeni-site-canli.yml)')

    for (const dil of DILLER) {
      test(`/${dil}: her menü bağlantısının hedefi açılıyor (durum < 400)`, async ({ page, request }) => {
        test.setTimeout(120_000)
        await anaSayfayiAc(page, dil)
        const adresler = await baglantilariTopla(page)
        expect(adresler.length, `/${dil}: toplayıcı ${EN_AZ_BAGLANTI} bağlantıdan azını buldu, ölçüm geçersiz`).toBeGreaterThanOrEqual(EN_AZ_BAGLANTI)

        const sonuclar = await hepsiniAl(request, adresler)
        const karar = menuKararlari(sonuclar, kartDurumunuOku(), new Date())
        process.stdout.write(
          `[INV-YENI-SITE-MENU-1 /${dil}] ${sonuclar.length} bağlantı, ${karar.kirmizi.length} kırmızı, ${karar.bilinen.length} bilinen bekleyen sayfa\n`,
        )
        for (const b of karar.bilinen) {
          test.info().annotations.push({ type: 'bekleyen-sayfa', description: b.aciklama })
          process.stdout.write(`  BİLİNEN BEKLEYEN: ${b.aciklama}\n`)
        }
        for (const b of karar.bilgi) process.stdout.write(`  BİLGİ: ${b}\n`)
        expect(
          karar.kirmizi,
          `[/${dil}] ${sonuclar.length} menü bağlantısından ${karar.kirmizi.length} tanesi KIRMIZI (açılmıyor ve bilinen bekleyen sayfa sayılamadı: satırdaki nedene bak; ${karar.bilinen.length} bilinen bekleyen sayfa ayrıca kayıtlı):`,
        ).toEqual([])
      })
    }
  })
})
