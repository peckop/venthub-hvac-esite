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

    // Kontrol: aynı rota biçiminde (`[bolum]/[slug]`) var olan adres. Sahte veri kaynağında sayfa 200 olmayabilir; durum ve dosya sayısı yine yazılır.
    const kontrol = ['/tr/urunler', '/tr/hesapla/oda-icin-fan', '/tr/bilgi-merkezi']
    const k0 = sayimlar()
    const kontrolDurum: Array<[string, number]> = []
    for (const a of kontrol) kontrolDurum.push([a, (await request.get(a, { maxRedirects: 0 })).status()])
    const k1 = sayimlar()
    yaz(`URN-249 ÖLÇÜM kontrol: ${kontrolDurum.map(([a, d]) => `${a}=${d}`).join(' ')}; sayfa dizini ${k0.sayfa.dosya}→${k1.sayfa.dosya} dosya, ${k0.sayfa.bayt}→${k1.sayfa.bayt} bayt; veri ${k0.veri.dosya}→${k1.veri.dosya}`)

    // Bekçi (taslak kipte gevşek): her uydurma adres en çok 3 dosya (.html/.rsc/.meta) yazabilir; bunun üstü kırmızıdır.
    expect(kendiSayfa.length, 'uydurma adres başına yazılan sayfa dosyası').toBeLessThanOrEqual(adresler.length * 3)
  })
})
