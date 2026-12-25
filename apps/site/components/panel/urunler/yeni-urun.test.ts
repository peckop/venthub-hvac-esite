import { describe, expect, it } from 'vitest'

import { urunKartiAdresi } from '@/lib/panel/adres'
import { YENI_URUN_KODU } from '@/lib/panel/urunler/kart-tipleri'

import { yeniUrunAdresi } from './yeni-urun'

describe('yeniUrunAdresi', () => {
  it('kurulu ürün kartının yeni ürün kabuğu: iki dilde urunKartiAdresi ile aynı, üst şeridin "+ Yeni" adresiyle aynı kaynak', () => {
    expect(yeniUrunAdresi('tr')).toBe(urunKartiAdresi('tr', YENI_URUN_KODU))
    expect(yeniUrunAdresi('en')).toBe(urunKartiAdresi('en', YENI_URUN_KODU))
    expect(yeniUrunAdresi('tr')).toBe('/tr/panel/urunler/yeni')
    expect(yeniUrunAdresi('en')).toBe('/en/panel/urunler/yeni')
  })

  it('ürün sayfası kurulu değilse adres çözülmez: null (düğme kapalı kalır)', () => {
    expect(yeniUrunAdresi('tr', {})).toBeNull()
    expect(yeniUrunAdresi('tr', { fiyatlar: 'fiyatlar' })).toBeNull()
    expect(yeniUrunAdresi('tr', { urunler: 'urunler' })).toBe('/tr/panel/urunler/yeni')
  })
})
