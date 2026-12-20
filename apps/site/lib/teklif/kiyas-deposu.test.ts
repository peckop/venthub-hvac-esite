import { beforeEach, describe, expect, it } from 'vitest'

import { KIYAS_ANAHTARI, kiyasDeposu } from './kiyas-deposu'

const bilgi = { adlar: { tr: 'Kanal Fanı', en: 'Duct Fan' }, foto: '/f.webp' }
const kodlar = (depo: ReturnType<typeof kiyasDeposu>) => depo.al().map((kalem) => kalem.sku)

beforeEach(() => window.localStorage.clear())

describe('kiyasDeposu', () => {
  it('çevirir: yoksa ekler, varsa çıkarır', () => {
    const depo = kiyasDeposu()
    depo.cevir('A', bilgi)
    expect(depo.goster('en')).toEqual([{ sku: 'A', ad: 'Duct Fan', foto: '/f.webp' }])
    expect(depo.goster('tr')[0]?.ad).toBe('Kanal Fanı')
    depo.cevir('A')
    expect(kodlar(depo)).toEqual([])
    expect(window.localStorage.getItem(KIYAS_ANAHTARI)).toBeNull()
  })

  it('en çok 4 model tutar; beşincisi yok sayılır', () => {
    const depo = kiyasDeposu()
    for (const sku of ['A', 'B', 'C', 'D', 'E']) depo.cevir(sku)
    expect(kodlar(depo)).toEqual(['A', 'B', 'C', 'D'])
    expect(depo.goster('tr')[0]?.ad).toBe('A')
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

  it('depo kapalıyken bellekte çalışır', () => {
    const depo = kiyasDeposu(() => null)
    depo.cevir('A')
    expect(kodlar(depo)).toEqual(['A'])
  })
})
