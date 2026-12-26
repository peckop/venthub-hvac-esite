import { describe, expect, it } from 'vitest'

import { urunKartiAdresi } from '@/lib/panel/adres'
import { YENI_URUN_KODU } from '@/lib/panel/urunler/kart-tipleri'

import { fiyatlarAdresi, yeniUrunAdresi } from './yeni-urun'

describe('fiyatlarAdresi (URN-407, boş katalog "Fiyatlara git")', () => {
  it('kurulu Fiyatlar sayfası: iki dilde panel adresi', () => {
    expect(fiyatlarAdresi('tr')).toBe('/tr/panel/fiyatlar')
    expect(fiyatlarAdresi('en')).toBe('/en/panel/fiyatlar')
  })

  it('Fiyatlar sayfası kurulu değilse adres çözülmez: null (düğme kapalı kalır)', () => {
    expect(fiyatlarAdresi('tr', {})).toBeNull()
    expect(fiyatlarAdresi('tr', { urunler: 'urunler' })).toBeNull()
  })
})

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
