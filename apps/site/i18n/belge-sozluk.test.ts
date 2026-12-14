import { describe, expect, it } from 'vitest'
import { BELGE_ANAHTARLARI, BELGE_SOZLUK_KARSILIGI, belgeMetni } from '@/components/ds/belge/metin'
import { METIN } from '@/components/ds/belge/ornek.fikstur'
import { sozluk } from './index'
import { enBelge, trBelge } from './sozluk/belge'

/** INV-YENI-SITE-SOZLUK-3 (TSR-113): belge metinleri. Küme, TR/EN paritesi, yer tutucular, yüzde yazımı. */
const tr: Readonly<Record<string, string>> = trBelge
const en: Readonly<Record<string, string>> = enBelge
const yerTutucular = (s: string) => (s.match(/\{[a-zA-Z]+\}/g) ?? []).sort()

describe('belge sözlüğü', () => {
  it('karşılığı olmayan her belge anahtarı iki dilde var, fazlası yok', () => {
    const beklenen = BELGE_ANAHTARLARI.filter((a) => !(a in BELGE_SOZLUK_KARSILIGI)).sort()
    expect(Object.keys(tr).sort()).toEqual(beklenen)
    expect(Object.keys(en).sort()).toEqual(beklenen)
  })

  it('boş değer yok, yer tutucular iki dilde aynı', () => {
    for (const a of Object.keys(tr)) {
      expect(tr[a]!.trim(), a).not.toBe('')
      expect(en[a]!.trim(), a).not.toBe('')
      expect(yerTutucular(en[a]!), a).toEqual(yerTutucular(tr[a]!))
    }
  })

  it('TR metinleri bileşen testlerinin fikstürüyle aynı (tek metin, iki yerde kaymaz)', () => {
    for (const a of Object.keys(tr)) expect(tr[a], a).toBe(METIN[a as keyof typeof METIN])
  })

  it('EN metinde Türkçe harf ve "%20" biçimi yok', () => {
    for (const [a, deger] of Object.entries(en)) {
      expect(deger, a).not.toMatch(/[çğışöüÇĞİŞÖÜ]/)
      expect(deger, a).not.toMatch(/%\s*[\d{]/)
    }
  })

  it('birleşim bütün belge anahtarlarını iki dilde doldurur', () => {
    for (const [dil, ek] of [['tr', trBelge], ['en', enBelge]] as const) {
      const m = belgeMetni(sozluk(dil), ek)
      expect(Object.keys(m).sort()).toEqual([...BELGE_ANAHTARLARI].sort())
      expect(Object.values(m).every((v) => typeof v === 'string' && v.trim() !== '')).toBe(true)
    }
  })
})
