import { beforeEach, describe, expect, it } from 'vitest'

import { KIYAS_ANAHTARI, kiyasDeposu } from './kiyas-deposu'

const bilgi = { adlar: { tr: 'Kanal Fanı', en: 'Duct Fan' }, foto: '/f.webp' }
const kodlar = (depo: ReturnType<typeof kiyasDeposu>) => depo.al().map((kalem) => kalem.sku)

beforeEach(() => window.localStorage.clear())

describe('kiyasDeposu', () => {
  it('çevirir: yoksa ekler, varsa çıkarır', () => {
    const depo = kiyasDeposu()
    depo.cevir('A', bilgi)
    expect(depo.al()).toEqual([{ sku: 'A', ad_tr: 'Kanal Fanı', ad_en: 'Duct Fan', foto: '/f.webp' }])
    depo.cevir('A')
    expect(kodlar(depo)).toEqual([])
    expect(window.localStorage.getItem(KIYAS_ANAHTARI)).toBeNull()
  })

  it('en çok 4 model tutar; beşincisi yok sayılır', () => {
    const depo = kiyasDeposu()
    for (const sku of ['A', 'B', 'C', 'D', 'E']) depo.cevir(sku)
    expect(kodlar(depo)).toEqual(['A', 'B', 'C', 'D'])
  })

  it('24 saat sonra boşalır', () => {
    let simdi = 1_000_000
    const depo = kiyasDeposu(undefined, () => simdi)
    depo.cevir('A')
    simdi += 24 * 60 * 60 * 1000
    expect(kodlar(depo)).toEqual(['A'])
    simdi += 1
    expect(kodlar(depo)).toEqual([])
  })

  it('bozuk ya da zaman damgasız kayıt boş listedir', () => {
    for (const ham of ['{', '["A"]', '{"L":["A"]}', 'null']) {
      window.localStorage.setItem(KIYAS_ANAHTARI, ham)
      expect(kiyasDeposu().al()).toEqual([])
    }
  })

  it('gelecek tarihli, sonsuz ya da sayı olmayan zaman damgası süresiz kalmaz', () => {
    const simdi = 1_000_000
    for (const t of [simdi + 1, 1e999, 'x', null]) {
      window.localStorage.setItem(KIYAS_ANAHTARI, `{"t":${typeof t === 'string' ? `"${t}"` : String(t)},"L":["A"]}`)
      expect(kiyasDeposu(undefined, () => simdi).al()).toEqual([])
    }
    window.localStorage.setItem(KIYAS_ANAHTARI, `{"t":${simdi},"L":["A"]}`)
    expect(kiyasDeposu(undefined, () => simdi).al()).toHaveLength(1)
  })

  it('tekrarlı kod bire iner; prototip anahtarı ve bozuk ad kaydı listeyi bozmaz; sınır tekilleştirmeden sonra uygulanır', () => {
    window.localStorage.setItem(
      KIYAS_ANAHTARI,
      JSON.stringify({ t: Date.now(), L: ['A', 'A', '__proto__', 'B', 'C', 'D', 'E'], B: { A: { ad_tr: 5, foto: 7 }, B: 'metin', __proto__: { ad_tr: 'x' } } }),
    )
    const kalemler = kiyasDeposu().al()
    expect(kalemler.map((k) => k.sku)).toEqual(['A', '__proto__', 'B', 'C'])
    expect(kalemler[0]).toEqual({ sku: 'A', ad_tr: null, ad_en: null })
    expect(({} as Record<string, unknown>).ad_tr).toBeUndefined()
  })

  it('aboneye başka sekmenin yazımını bildirir', () => {
    const depo = kiyasDeposu()
    let sayi = 0
    const birak = depo.abone(() => (sayi += 1))
    window.dispatchEvent(new StorageEvent('storage', { key: KIYAS_ANAHTARI }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'baska' }))
    expect(sayi).toBe(1)
    birak()
    window.dispatchEvent(new StorageEvent('storage', { key: KIYAS_ANAHTARI }))
    expect(sayi).toBe(1)
  })

  it('depo kapalıyken bellekte çalışır', () => {
    const depo = kiyasDeposu(() => null)
    depo.cevir('A')
    expect(kodlar(depo)).toEqual(['A'])
  })
})
