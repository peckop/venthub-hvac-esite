import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { odemeMetniDilden, redMetniDilden } from './dilden-metin'
import { ODEME_ANAHTARLARI, RED_ANAHTARLARI, odemeMetni, seritMetni } from './metin'

/**
 * URN-353: ödeme ekranlarının sözlük köprüsü. Anahtar listesi ile sözlük ve kaynak birbirini doğrular: eksik/öksüz anahtar kırmızıdır.
 */
// Vitest jsdom'da `import.meta.url` http adresine çevrilir: dizin `process.cwd()` (apps/site) üzerinden kurulur.
const KLASOR = path.join(process.cwd(), 'components', 'odeme')

describe('anahtar listeleri', () => {
  it('her anahtar iki dilde dolu bir değere çözülür (⟦…⟧ ham anahtar sızıntısı yok)', () => {
    for (const dil of ['tr', 'en'] as const) {
      const hepsi = { ...odemeMetniDilden(dil), ...redMetniDilden(dil) }
      for (const anahtar of [...ODEME_ANAHTARLARI, ...RED_ANAHTARLARI]) {
        const deger = hepsi[anahtar]
        expect(typeof deger, `${dil} ${anahtar}`).toBe('string')
        expect((deger ?? '').trim().length, `${dil} ${anahtar}`).toBeGreaterThan(0)
        expect(odemeMetni(hepsi, anahtar)).not.toMatch(/^⟦/)
      }
    }
  })

  it('listede yinelenen anahtar yok; her anahtar kaynakta (ck.* adı bile olsa) kullanılır ya da kasıtlı olarak dinamik kurulur', () => {
    expect(new Set(ODEME_ANAHTARLARI).size).toBe(ODEME_ANAHTARLARI.length)
    expect(new Set(RED_ANAHTARLARI).size).toBe(RED_ANAHTARLARI.length)
    const kaynak = readdirSync(KLASOR)
      .filter((ad) => /\.tsx?$/.test(ad) && !/\.test\./.test(ad) && ad !== 'metin.ts')
      .map((ad) => readFileSync(path.join(KLASOR, ad), 'utf8'))
      .join('\n')
    // Dinamik kurulan anahtarlar: `ck.y-${yontem}`, `ck.o-${yol}`, `ck.a${adim}`; hesap.ts'in döndürdüğü `ck.h-*`/`hf.h-*` ve `ck.a1..a4`.
    const DINAMIK = new Set(['ck.y-kargo', 'ck.y-magaza', 'ck.y-nakliye', 'ck.o-kart', 'ck.o-havale', 'ck.a1', 'ck.a2', 'ck.a3', 'ck.a4', 'ck.h-eposta', 'ck.h-yontem', 'ck.h-adres', 'ck.h-fadres', 'ck.h-odeme', 'ck.h-onay', 'hf.h-firma', 'hf.h-ad', 'tx.e_konumN', 'ds.konum-gizli-seviyeler', 'ds.bolumler', 'ds.diger-n'])
    const oksuz = [...new Set([...ODEME_ANAHTARLARI, ...RED_ANAHTARLARI])].filter((a) => !DINAMIK.has(a) && !kaynak.includes(`'${a}'`))
    expect(oksuz).toEqual([])
  })

  it('serit metni dört sözcüğü taşır', () => {
    expect(Object.keys(seritMetni(odemeMetniDilden('tr'))).sort()).toEqual(['ds.bolumler', 'ds.diger-n', 'ds.konum-gizli-seviyeler', 'tx.e_konumN'])
  })

  it('köprü yalnız listedeki anahtarları taşır; tam sözlük (~1 MB) istemciye gitmez', () => {
    expect(Object.keys(odemeMetniDilden('tr')).sort()).toEqual([...ODEME_ANAHTARLARI].sort())
    expect(Object.keys(redMetniDilden('en')).sort()).toEqual([...RED_ANAHTARLARI].sort())
    expect(Object.keys(odemeMetniDilden('tr')).length).toBeLessThan(Object.keys(sozluk('tr')).length / 20)
  })
})

describe('odemeMetni', () => {
  it('yer tutucuları doldurur', () => {
    expect(odemeMetni({ 'ck.kalan': '{n} eksik' }, 'ck.kalan', { n: 3 })).toBe('3 eksik')
  })
  it('eksik ya da boş anahtarda ⟦anahtar⟧ döner', () => {
    expect(odemeMetni({}, 'ck.yok')).toBe('⟦ck.yok⟧')
    expect(odemeMetni({ 'ck.bos': '  ' }, 'ck.bos')).toBe('⟦ck.bos⟧')
  })
})

describe('sözlük içeriği (bağımsız beklenen metinler)', () => {
  it('ödeme başlıkları ve ret kartı iki dilde beklenen metindir', () => {
    expect(odemeMetniDilden('tr')['ck.baslik']).toBe('Ödeme')
    expect(odemeMetniDilden('en')['ck.baslik']).toBe('Checkout')
    expect(redMetniDilden('tr')['ck.r-baslik']).toBe('Ödeme tamamlanamadı')
    expect(redMetniDilden('en')['ck.r-baslik']).toBe('Payment could not be completed')
  })

  it('"Henüz açık değil" (HAD) anahtarı ve kupon alanı etiketleri iki dilde hazırdır', () => {
    expect(odemeMetniDilden('tr')['odeme.henuz-acik-degil']).toBe('Henüz açık değil')
    expect(odemeMetniDilden('en')['odeme.henuz-acik-degil']).toBe('Not available yet')
    expect(odemeMetniDilden('tr')['ck.kupon']).toBe('Kupon kodu')
    expect(odemeMetniDilden('tr')['ck.kupon-uygula']).toBe('Uygula')
  })
})
