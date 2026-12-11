import { describe, expect, it } from 'vitest'
import { sozluk } from './index'
import { DUZELTMELER, type SozlukDuzeltmesi } from './sozluk/duzeltme'
import { en } from './sozluk/en'
import { enEk, trEk } from './sozluk/site-ek'
import { tr } from './sozluk/tr'

/**
 * INV-YENI-SITE-SOZLUK-4 (ALT-275): üretilmiş sözlüğün düzeltme katmanı (`sozluk/duzeltme.ts`).
 *
 * Katman prototip metnini bilerek ezer; bu yüzden her satır ezdiği KAYNAK değeri taşır. Prototip değişip sözlük yeniden
 * üretilince kaynak değer tutmaz ve bu kapı kırmızıdır: düzeltme ya gereksizleşmiştir (prototip düzeldi, satır silinir)
 * ya da yeni metne göre yeniden yazılmalıdır. Sessizce eski düzeltmeyle yeni metnin üstüne yazmak bu kapının engelidir.
 * Dedektör fikstürle de sınanır (negatif çapa): yalnız "temiz çıktı" olsaydı bozuk dedektör de geçerdi.
 */

type Harita = Readonly<Record<string, string>>
type Uretilmis = Readonly<{ tr: Harita; en: Harita }>

const DILLER = ['tr', 'en'] as const

/** Katmanın üretilmiş sözlüğe karşı sorunları; boş dönüş = katman tutarlı. */
function duzeltmeSorunlari(uretilmis: Uretilmis, duzeltmeler: Readonly<Record<string, SozlukDuzeltmesi>>): string[] {
  const sorunlar: string[] = []
  for (const [anahtar, d] of Object.entries(duzeltmeler)) {
    for (const dil of DILLER) {
      const var_ = Object.hasOwn(uretilmis[dil], anahtar)
      if (d.kaynak === null) {
        if (var_) sorunlar.push(`${dil} ${anahtar}: prototip bu anahtarı artık içeriyor; düzeltme "kaynak: null" olamaz`)
      } else if (!var_) {
        sorunlar.push(`${dil} ${anahtar}: anahtar üretilmiş sözlükte yok (prototipten silinmiş)`)
      } else if (uretilmis[dil][anahtar] !== d.kaynak[dil]) {
        sorunlar.push(`${dil} ${anahtar}: prototip metni değişti; düzeltmeyi yeni metne göre gözden geçir ya da sil`)
      }
      const deger = d.deger[dil]
      if (deger.trim() === '') sorunlar.push(`${dil} ${anahtar}: boş değer`)
      if (d.kaynak !== null && deger === d.kaynak[dil]) sorunlar.push(`${dil} ${anahtar}: düzeltme kaynakla aynı`)
      const kucuk = deger.toLocaleLowerCase(dil)
      for (const yasak of d.yasak[dil]) {
        if (kucuk.includes(yasak.toLocaleLowerCase(dil))) sorunlar.push(`${dil} ${anahtar}: yasak ifade geçiyor: "${yasak}"`)
      }
    }
    if (d.dayanak.trim() === '') sorunlar.push(`${anahtar}: dayanak yazılmamış`)
    if (!/^[A-Z]+-\d+$/.test(d.kart)) sorunlar.push(`${anahtar}: kart numarası geçersiz: "${d.kart}"`)
  }
  return sorunlar
}

const ornek: SozlukDuzeltmesi = {
  kaynak: { tr: 'eski', en: 'old' },
  deger: { tr: 'yeni', en: 'new' },
  yasak: { tr: ['iade'], en: ['return'] },
  dayanak: 'kural §1',
  kart: 'ALT-1',
}

describe('INV-YENI-SITE-SOZLUK-4: sözlük düzeltme katmanı', () => {
  it('katman üretilmiş sözlükle tutarlı (kaynak değerler aynen, yasak ifade yok, dayanak ve kart var)', () => {
    expect(duzeltmeSorunlari({ tr, en }, DUZELTMELER)).toEqual([])
  })

  it('sozluk(dil) düzeltilmiş değeri döner (katman üretilmiş değeri ezer)', () => {
    for (const [anahtar, d] of Object.entries(DUZELTMELER)) {
      for (const dil of DILLER) expect(sozluk(dil)[anahtar as keyof ReturnType<typeof sozluk>], `${dil} ${anahtar}`).toBe(d.deger[dil])
    }
  })

  it('katman site-ek ile kesişmez', () => {
    const anahtarlar = Object.keys(DUZELTMELER)
    expect(anahtarlar.filter((a) => Object.hasOwn(trEk, a) || Object.hasOwn(enEk, a))).toEqual([])
  })

  describe('dedektörün kendisi (fikstür)', () => {
    it('temiz fikstürde sorun yok', () => {
      expect(duzeltmeSorunlari({ tr: { k: 'eski' }, en: { k: 'old' } }, { k: ornek })).toEqual([])
    })

    it('prototip metni değişince kırmızı', () => {
      const s = duzeltmeSorunlari({ tr: { k: 'eski, düzeltildi' }, en: { k: 'old' } }, { k: ornek })
      expect(s.join('\n')).toMatch(/tr k: prototip metni değişti/)
    })

    it('prototipten silinen anahtar kırmızı', () => {
      expect(duzeltmeSorunlari({ tr: {}, en: { k: 'old' } }, { k: ornek }).join('\n')).toMatch(/tr k: anahtar üretilmiş sözlükte yok/)
    })

    it('"kaynak: null" anahtar prototipe eklenince kırmızı', () => {
      const ekleme: SozlukDuzeltmesi = { ...ornek, kaynak: null }
      expect(duzeltmeSorunlari({ tr: { k: 'x' }, en: {} }, { k: ekleme }).join('\n')).toMatch(/tr k: prototip bu anahtarı artık içeriyor/)
    })

    it('yasak ifade (büyük-küçük harf duyarsız), boş değer, eksik dayanak ve geçersiz kart kırmızı', () => {
      const bozuk: SozlukDuzeltmesi = {
        ...ornek,
        deger: { tr: 'İade faturasıyla', en: '  ' },
        dayanak: ' ',
        kart: 'alt-1',
      }
      const s = duzeltmeSorunlari({ tr: { k: 'eski' }, en: { k: 'old' } }, { k: bozuk }).join('\n')
      expect(s).toMatch(/tr k: yasak ifade geçiyor: "iade"/)
      expect(s).toMatch(/en k: boş değer/)
      expect(s).toMatch(/k: dayanak yazılmamış/)
      expect(s).toMatch(/k: kart numarası geçersiz/)
    })
  })
})
