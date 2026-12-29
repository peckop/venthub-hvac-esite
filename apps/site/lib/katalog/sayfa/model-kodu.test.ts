import { describe, expect, it } from 'vitest'

import { modelListeKodu } from './model-kodu'

describe('modelListeKodu (URN-426)', () => {
  it('model kodu dolu ise kırpılmış model kodu', () => {
    expect(modelListeKodu({ model_kodu: '  P125 ', sku: 'VRT-16201' })).toBe('P125')
  })

  it('model kodu boş, boşluk ya da null ise SKU (canlıda 1306 modelin hepsi böyle)', () => {
    for (const bos of [null, '', '   ']) expect(modelListeKodu({ model_kodu: bos, sku: 'VRT-11966' })).toBe('VRT-11966')
  })
})
