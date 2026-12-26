// KTL-336 (OPS-910): sayiOku ve bosMu betik adından bağımsız modüle taşındı; davranış ve içe aktarma yolları ölçülür.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// @ts-expect-error .mjs modülü tip bildirimi yok
import { bosMu, sayiOku } from '../ortak-deger-kurallari.mjs'
// @ts-expect-error .mjs modülü tip bildirimi yok
import * as eski from '../ktl236-kurallar.mjs'

describe('ortak-deger-kurallari: taşınan kurallar aynı davranır', () => {
  it('sayiOku: metin, sayı ve ölçü nesnesi aynı sayı; çözülemeyen null', () => {
    expect(sayiOku('1100.0000')).toBe(1100)
    expect(sayiOku('1,5')).toBe(1.5)
    expect(sayiOku(22)).toBe(22)
    expect(sayiOku({ amount: '18' })).toBe(18)
    for (const yok of [undefined, null, '', '   ', 'abc', Number.NaN, true]) expect(sayiOku(yok), String(yok)).toBeNull()
  })

  it('bosMu: boş ölçü nesnesi boş; 0 ve çözümlenemeyen dolu değerler DOLU', () => {
    for (const bos of [undefined, null, '', '   ', { amount: null }, { amount: '' }, { amount: '', unit: 'kg' }]) expect(bosMu(bos), JSON.stringify(bos)).toBe(true)
    for (const dolu of [0, '0', 'abc', '230/400', true, [], { foo: 1 }, { amount: 'abc' }, { amount: 0 }]) expect(bosMu(dolu), JSON.stringify(dolu)).toBe(false)
  })

  it('ktl236-kurallar aynı işlevleri yeniden dışa verir (silinene dek geri uyum)', () => {
    expect(eski.sayiOku).toBe(sayiOku)
    expect(eski.bosMu).toBe(bosMu)
  })

  it('ops870, ops873, ops878 kural dosyaları ktl236 yerine ortak modülden okur', () => {
    for (const ad of ['ops870', 'ops873', 'ops878']) {
      const metin = readFileSync(join(__dirname, '..', `${ad}-kurallar.mjs`), 'utf8')
      expect(metin, ad).toContain("from './ortak-deger-kurallari.mjs'")
      expect(metin, ad).not.toContain("from './ktl236-kurallar.mjs'")
    }
  })
})
