import { describe, expect, it } from 'vitest'
import { modelOnerileri, oneriSayisi, type OneriAdayi } from './oneri'

const aday = (sku: string, ek: Partial<OneriAdayi>): OneriAdayi => ({ sku, ad: sku, adlar: { tr: sku, en: sku }, adresler: { tr: null, en: null }, ...ek })

const LISTE: OneriAdayi[] = [
  aday('A', { debi: 1000, basinc: 300, ses: 45 }),
  aday('B', { debi: 1100, basinc: 250, ses: 38 }),
  aday('C', { debi: 900, basinc: 400, ses: 52 }),
  aday('D', { debi: 1140, basinc: 500 }),
  aday('E', { debi: 1160, basinc: 500, ses: 30 }),
  aday('F', { debi: 840, basinc: 500, ses: 30 }),
  aday('G', { basinc: 500, ses: 30 }),
]

describe('modelOnerileri (TK-14, prototip katalog.js oneri)', () => {
  it('debi girilmemiş ya da geçersizse öneri yok', () => {
    for (const d of ['', '0', 'abc', '-5']) expect(modelOnerileri(LISTE, d, ''), d).toEqual([])
  })

  it('debi %15 bandında (sınır dahil) uyar; band dışı ve debisiz model elenir; en sessiz önde, sesi bilinmeyen sonda', () => {
    // q = 1000: 850..1150. F (840) ve E (1160) dışarıda, G debisiz.
    expect(modelOnerileri(LISTE, '1000', '').map((m) => m.sku)).toEqual(['B', 'A', 'C', 'D'].slice(0, 3))
    expect(modelOnerileri(LISTE, '1000', '', 10).map((m) => m.sku)).toEqual(['B', 'A', 'C', 'D'])
  })

  it('basınç girilmişse modelin en yüksek basıncı ≥ girilen olmalı; basıncı bilinmeyen elenir', () => {
    expect(modelOnerileri(LISTE, '1000', '300', 10).map((m) => m.sku)).toEqual(['A', 'C', 'D'])
    expect(modelOnerileri([aday('X', { debi: 1000, ses: 40 })], '1000', '50')).toEqual([])
    expect(modelOnerileri([aday('X', { debi: 1000, ses: 40 })], '1000', '')).toHaveLength(1)
  })

  it('en çok üç öneri döner', () => {
    const cok = Array.from({ length: 6 }, (_, i) => aday(`M${i}`, { debi: 1000, basinc: 100, ses: 40 + i }))
    expect(modelOnerileri(cok, '1000', '').map((m) => m.sku)).toEqual(['M0', 'M1', 'M2'])
  })

  it('sesi bilinmeyenler kendi aralarında girilen debiye yakınlığa göre', () => {
    const l = [aday('U', { debi: 1100 }), aday('V', { debi: 1010 })]
    expect(modelOnerileri(l, '1000', '').map((m) => m.sku)).toEqual(['V', 'U'])
  })
})

describe('oneriSayisi', () => {
  it('ondalık virgül, binlik nokta ve boşluk', () => {
    expect(oneriSayisi('1500')).toBe(1500)
    expect(oneriSayisi('1.500')).toBe(1500)
    expect(oneriSayisi('1.500,5')).toBe(1500.5)
    expect(oneriSayisi('325,5')).toBe(325.5)
    expect(oneriSayisi(' 12 ')).toBe(12)
    expect(oneriSayisi('abc')).toBe(0)
    expect(oneriSayisi('-3')).toBe(0)
  })
})
