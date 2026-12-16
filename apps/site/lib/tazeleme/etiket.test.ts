// @vitest-environment node
import { randomUUID } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import {
  ETIKET_ALANLARI,
  ETIKET_AZAMI_UZUNLUK,
  ETIKET_KURUCUSU,
  LISTE_TURLERI,
  etiket,
  etiketCoz,
  etiketUret,
  nextProfili,
} from './etiket'

/**
 * INV-YENI-SITE-TAZELEME-1 (ALT-261 parça H) · etiket sözlüğü: kiracı ve dil HER etiketin içindedir (kural 12), kural dışı
 * girdi fail-closed fırlatır, `revalidateTag` profili plan §2.11'deki gibidir.
 */
const KIRACI = randomUUID()
const BASKA_KIRACI = randomUUID()

describe('etiket anahtarı: kiracı ve dil', () => {
  it('her etiket kiracıyı ve dili taşır ve geri çözülür', () => {
    const e = etiket.fiyat(KIRACI, 'en', randomUUID())
    const parca = etiketCoz(e)
    expect(parca).toMatchObject({ kiraciId: KIRACI, dil: 'en', alan: 'fiyat' })
    expect(e.startsWith(`vh:${KIRACI}:en:fiyat:`)).toBe(true)
  })

  it('kiracı ya da dil değişince etiket değişir (başkasının önbelleğini silemez/atlayamaz)', () => {
    expect(etiket.liste(KIRACI, 'tr', 'urun')).not.toBe(etiket.liste(BASKA_KIRACI, 'tr', 'urun'))
    expect(etiket.liste(KIRACI, 'tr', 'urun')).not.toBe(etiket.liste(KIRACI, 'en', 'urun'))
  })

  it('kiracı büyük harfle gelse de etiket kanonik küçük harftir', () => {
    expect(etiket.sitemap(KIRACI.toUpperCase(), 'tr')).toBe(etiket.sitemap(KIRACI, 'tr'))
  })

  it('kimliksiz geniş etiket ile kimlikli etiket ayrıdır', () => {
    const modelId = randomUUID()
    expect(etiket.fiyat(KIRACI, 'tr')).toBe(`vh:${KIRACI}:tr:fiyat`)
    expect(etiket.fiyat(KIRACI, 'tr', modelId)).toBe(`vh:${KIRACI}:tr:fiyat:${modelId}`)
  })

  it('sayfa etiketi adresin dilini etiketin diliyle eşleştirir', () => {
    expect(etiket.sayfa(KIRACI, 'tr', '/tr/urunler/x')).toBe(`vh:${KIRACI}:tr:sayfa:/tr/urunler/x`)
    expect(() => etiket.sayfa(KIRACI, 'en', '/tr/urunler/x')).toThrow(/diliyle/)
  })
})

describe('kural dışı girdi fail-closed', () => {
  it('UUID olmayan kiracı, bilinmeyen dil ve alan fırlatır', () => {
    expect(() => etiketUret({ kiraciId: 'tenant-1', dil: 'tr', alan: 'liste' })).toThrow(/UUID/)
    expect(() => etiketUret({ kiraciId: KIRACI, dil: 'de' as never, alan: 'liste' })).toThrow(/dil/)
    expect(() => etiketUret({ kiraciId: KIRACI, dil: 'tr', alan: 'urun' as never })).toThrow(/alan/)
  })

  it('kimlikte ":" boşluk ve boş değer reddedilir (ayrıştırma belirsizleşmesin)', () => {
    for (const kimlik of ['a:b', 'a b', '', '-x', 'x\n']) {
      expect(() => etiketUret({ kiraciId: KIRACI, dil: 'tr', alan: 'stok', kimlik })).toThrow()
    }
  })

  it(`kimlik 200 karakteri aşarsa fırlatır; izinli en uzun etiket ${ETIKET_AZAMI_UZUNLUK} karakteri aşmaz (Next aşanı sessizce yok sayar)`, () => {
    expect(() => etiketUret({ kiraciId: KIRACI, dil: 'tr', alan: 'stok', kimlik: 'a'.repeat(201) })).toThrow(/kural dışı/)
    for (const alan of ETIKET_ALANLARI) {
      const enUzun = etiketUret({ kiraciId: KIRACI, dil: 'tr', alan, kimlik: 'a'.repeat(200) })
      expect(enUzun.length, alan).toBeLessThanOrEqual(ETIKET_AZAMI_UZUNLUK)
    }
  })

  it('etiketCoz kural dışı metne null verir', () => {
    for (const metin of ['', 'vh', 'x:a:b:c', `vh:${KIRACI}:de:liste`, `vh:${KIRACI}:tr:yok`, `vh:${KIRACI}:tr:liste:a:b`]) {
      expect(etiketCoz(metin)).toBeNull()
    }
  })
})

describe('kurucu tablosu', () => {
  it('her alanın bir kurucusu var ve kurucu o alanın etiketini üretir', () => {
    expect(Object.keys(ETIKET_KURUCUSU).sort()).toEqual([...ETIKET_ALANLARI].sort())
    for (const alan of ETIKET_ALANLARI) {
      const kurucu = etiket[ETIKET_KURUCUSU[alan]] as (kiraci: string, dil: 'tr', kimlik?: string) => string
      // sayfa adres, liste tür ister; diğerleri kimliksiz çağrılabilir.
      const kimlik = alan === 'sayfa' ? '/tr/urunler/x' : alan === 'liste' ? 'urun' : undefined
      expect(etiketCoz(kurucu(KIRACI, 'tr', kimlik))?.alan).toBe(alan)
    }
  })
})

describe('liste türleri: menü (URN-213)', () => {
  it("'menu' tanımlı bir liste türüdür; etiketi ayrıdır, kiracı ve dil taşır ve geri çözülür", () => {
    expect(LISTE_TURLERI).toContain('menu')
    expect(etiket.liste(KIRACI, 'tr', 'menu')).toBe(`vh:${KIRACI}:tr:liste:menu`)
    expect(etiketCoz(etiket.liste(KIRACI, 'en', 'menu'))).toEqual({ kiraciId: KIRACI, dil: 'en', alan: 'liste', kimlik: 'menu' })
    // Kabuk her sayfada çizilir: menü etiketi bir sayfa listesinin etiketiyle AYNI olamaz, yoksa tek bir model yazımı bütün siteyi bayatlatır.
    for (const tur of ['urun', 'aile', 'kategori'] as const) {
      expect(etiket.liste(KIRACI, 'tr', 'menu'), tur).not.toBe(etiket.liste(KIRACI, 'tr', tur))
    }
  })

  it('her liste türü geçerli bir etiket üretir ve geri çözülür (tür listesi ile etiket üretici birlikte yaşar)', () => {
    for (const tur of LISTE_TURLERI) {
      expect(etiketCoz(etiket.liste(KIRACI, 'tr', tur))).toMatchObject({ alan: 'liste', kimlik: tur })
    }
  })
})

describe('revalidateTag profili (plan §2.11, karar 412)', () => {
  it('anlik -> { expire: 0 }, max -> "max"', () => {
    expect(nextProfili('anlik')).toEqual({ expire: 0 })
    expect(nextProfili('max')).toBe('max')
  })
})
