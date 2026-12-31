/**
 * URN-249 ölçümü: rota tablosunda olmayan ("uydurma") model adresi diske önbellek girdisi yazar mı? Derlenmiş uygulamaya (`next start`) karşı koşar;
 * `.next/server/app` (ISR sayfa girdileri: .html/.rsc/.meta) ile `.next/cache` (veri önbelleği) dosya sayısı ve baytı önce/sonra sayılır.
 * Uydurma adresin KENDİ dosyası yol adından bulunur (belirteç yol içinde geçer); toplam artış başka testlerin gürültüsünü de içerir ve yalnız bilgidir.
 * Karşılaştırma: aynı rota biçiminde (`[bolum]/[slug]`) sayfası olan GERÇEK adres (kontrol). Sonuçlar `console.log` ile CI günlüğüne yazılır
 * (satır öneki `URN-249 ÖLÇÜM`). Sunucu ile test aynı makinede olmalı; `.next` yolu bulunamazsa test atlanır (canlı kip, E2E_BASE_URL).
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'

const ADET = 20
const yaz = (satir: string): void => void process.stdout.write(`${satir}\n`)
const KOKLER = ['apps/site/.next', '.next'].map((k) => path.resolve(k))
const NEXT_DIZINI = process.env.E2E_NEXT_DIZINI ?? KOKLER.find((k) => existsSync(path.join(k, 'server'))) ?? null

interface Sayim { dosya: number; bayt: number; yollar: string[] }

function say(dizin: string): Sayim {
  const sonuc: Sayim = { dosya: 0, bayt: 0, yollar: [] }
  if (!existsSync(dizin)) return sonuc
  const gez = (d: string): void => {
    for (const ad of readdirSync(d, { withFileTypes: true })) {
      const tam = path.join(d, ad.name)
      if (ad.isDirectory()) gez(tam)
      else {
        sonuc.dosya += 1
        sonuc.bayt += statSync(tam).size
        sonuc.yollar.push(tam.split(path.sep).join('/'))
      }
    }
  }
  gez(dizin)
  return sonuc
}

const sayimlar = (): { sayfa: Sayim; veri: Sayim } => ({
  sayfa: say(path.join(NEXT_DIZINI ?? '', 'server', 'app')),
  veri: say(path.join(NEXT_DIZINI ?? '', 'cache')),
})

test.describe('URN-249: uydurma adres önbellek girdisi', () => {
  test('20 uydurma model adresi (TR+EN) ve gerçek kontrol adresi: dosya sayısı ve bayt', async ({ request }, bilgi) => {
    test.skip(bilgi.project.name !== 'masaustu-1440', 'Sunucu tarafı ölçüm: tek ekranda koşar')
    test.skip(NEXT_DIZINI === null, '.next dizini bulunamadı (sunucu başka makinede)')
    const belirtec = `uydurma-${Date.now().toString(36)}`

    const once = sayimlar()
    const adresler: string[] = []
    for (let i = 0; i < ADET; i++) adresler.push(`/tr/fanlar/${belirtec}-${i}`, `/en/fans/${belirtec}-${i}`)
    const durumlar: number[] = []
    for (const a of adresler) durumlar.push((await request.get(a, { maxRedirects: 0 })).status())
    const sonra = sayimlar()

    const kendi = (s: Sayim): string[] => s.yollar.filter((y) => y.includes(belirtec))
    const kendiSayfa = kendi(sonra.sayfa)
    const kendiVeri = kendi(sonra.veri)
    const bayt = (liste: string[]): number => liste.reduce((t, y) => t + statSync(y).size, 0)
    yaz(`URN-249 ÖLÇÜM uydurma: ${adresler.length} istek, durumlar=${[...new Set(durumlar)].join(',')}; ` +
      `sayfa dizini toplam ${once.sayfa.dosya}→${sonra.sayfa.dosya} dosya, ${once.sayfa.bayt}→${sonra.sayfa.bayt} bayt; ` +
      `veri önbelleği ${once.veri.dosya}→${sonra.veri.dosya} dosya, ${once.veri.bayt}→${sonra.veri.bayt} bayt; ` +
      `adresin kendi adıyla yazılan dosya: sayfa ${kendiSayfa.length} (${bayt(kendiSayfa)} bayt), veri ${kendiVeri.length} (${bayt(kendiVeri)} bayt)`)
    if (kendiSayfa.length > 0) yaz(`URN-249 ÖLÇÜM örnek dosyalar: ${kendiSayfa.slice(0, 6).map((y) => y.slice(y.indexOf('.next'))).join(' | ')}`)

    // Kontrol (ölçümün YAZMAYI görebildiğinin kanıtı): var olan adresler tek tek istenir, her adres için durum, önbellek başlığı ve dosya farkı yazılır.
    // En az biri 200 dönüp sayfa dizinine ya da veri önbelleğine dosya EKLEMELİDİR; eklemiyorsa sayım yazmayı göremiyor demektir ve uydurma adres "0" sonucu geçersizdir.
    const kontrol = ['/tr/urunler', '/tr/hesapla/oda-icin-fan', '/tr/bilgi-merkezi', '/tr/urunler/konut-havalandirma-urunleri', '/tr/uygulama-alanlari/banyo-havalandirmasi', '/tr/yasal/kvkk', '/tr/arama', '/tr/teklif/TK-0000', '/tr/hesapla/otopark', '/en/products']
    const satirlar: string[] = []
    let yazanAdres = 0, kontrolSayfa = 0, kontrolVeri = 0
    for (const a of kontrol) {
      const k0 = sayimlar()
      const yanit = await request.get(a, { maxRedirects: 0 })
      const k1 = sayimlar()
      const dSayfa = k1.sayfa.dosya - k0.sayfa.dosya, dVeri = k1.veri.dosya - k0.veri.dosya
      kontrolSayfa += dSayfa
      kontrolVeri += dVeri
      if (yanit.status() === 200 && dSayfa + dVeri > 0) yazanAdres += 1
      satirlar.push(`${a}=${yanit.status()} cache=${yanit.headers()['x-nextjs-cache'] ?? '-'} sayfa+${dSayfa} veri+${dVeri}`)
    }
    yaz(`URN-249 ÖLÇÜM kontrol: ${satirlar.join(' | ')}; yazan adres (200 ve dosya eklendi): ${yazanAdres}/${kontrol.length}; toplam sayfa +${kontrolSayfa}, veri +${kontrolVeri}`)

    // Bekçi: uydurma adres HİÇ dosya yazmaz (sayfa dizini ve veri önbelleği için eşik 0).
    expect(kendiSayfa.length, 'uydurma adresin kendi adıyla yazılan sayfa dosyası').toBe(0)
    expect(kendiVeri.length, 'uydurma adresin kendi adıyla yazılan veri önbelleği dosyası').toBe(0)
    // Ölçümün geçerliliği: gerçek bir adres dosya yazabiliyorsa sayım bunu görür.
    expect(yazanAdres, 'istekle üretilen ve dosya yazan en az bir kontrol adresi (yazmayı görebilen ölçüm)').toBeGreaterThan(0)
  })
})
