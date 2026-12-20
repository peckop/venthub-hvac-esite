import { beforeEach, describe, expect, it, vi } from 'vitest'

import { kalemAdi, LISTE_ANAHTARI, listeDeposu } from './liste-deposu'

const fan = { sku: 'VRT-1', adlar: { tr: 'Kanal Fanı', en: 'Duct Fan' }, foto: '/f.webp' }

beforeEach(() => window.localStorage.clear())

describe('listeDeposu', () => {
  it('ekler, aynı ürünü ikinci kez eklemek adedi artırır ve yeni depo örneği aynı listeyi okur', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.ekle(fan)
    expect(listeDeposu().al()).toEqual([{ sku: 'VRT-1', adet: 2, ad_tr: 'Kanal Fanı', ad_en: 'Duct Fan', foto: '/f.webp' }])
    expect(depo.adet('VRT-1')).toBe(2)
    expect(depo.adet('yok')).toBe(0)
  })

  it('adet en az 1 tam sayıdır', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.adetYaz('VRT-1', 0)
    expect(depo.adet('VRT-1')).toBe(1)
    depo.adetYaz('VRT-1', 3.7)
    expect(depo.adet('VRT-1')).toBe(3)
    depo.adetYaz('VRT-1', Number.NaN)
    expect(depo.adet('VRT-1')).toBe(1)
  })

  it('siler; geri alınan satır adı ve fotoğrafıyla döner', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.sil('VRT-1')
    expect(depo.al()).toEqual([])
    depo.geriKoy('VRT-1', 4)
    expect(depo.al()).toEqual([{ sku: 'VRT-1', adet: 4, ad_tr: 'Kanal Fanı', ad_en: 'Duct Fan', foto: '/f.webp' }])
  })

  it('temizlenen liste geri alınabilir', () => {
    const depo = listeDeposu()
    depo.ekle(fan)
    depo.temizle()
    expect(depo.al()).toEqual([])
    depo.geriKoy('VRT-1', 1)
    expect(depo.adet('VRT-1')).toBe(1)
  })

  it('ad dile göre seçilir; o dilde ad yoksa diğer dil değil ürün kodu yazılır', () => {
    expect(kalemAdi({ sku: 'X', ad_tr: 'Fan', ad_en: 'Blower' }, 'en')).toBe('Blower')
    expect(kalemAdi({ sku: 'X', ad_tr: 'Fan', ad_en: null }, 'en')).toBe('X')
  })

  it('bozuk kayıt sayfayı düşürmez: geçersiz satır atılır', () => {
    for (const ham of ['{', '"metin"', '{"a":1}', 'null']) {
      window.localStorage.setItem(LISTE_ANAHTARI, ham)
      expect(listeDeposu().al()).toEqual([])
    }
    window.localStorage.setItem(LISTE_ANAHTARI, JSON.stringify([null, { adet: 2 }, { sku: 'A', adet: -5 }, { sku: 'A', adet: 9 }]))
    expect(listeDeposu().al()).toEqual([{ sku: 'A', adet: 1, ad_tr: null, ad_en: null }])
  })

  it('aboneye bu sekmenin ve başka sekmenin yazımını bildirir; abonelik kalkınca susar', () => {
    const depo = listeDeposu()
    const dinleyen = vi.fn()
    const birak = depo.abone(dinleyen)
    depo.ekle(fan)
    window.dispatchEvent(new StorageEvent('storage', { key: LISTE_ANAHTARI }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'baska' }))
    expect(dinleyen).toHaveBeenCalledTimes(2)
    birak()
    depo.ekle(fan)
    window.dispatchEvent(new StorageEvent('storage', { key: LISTE_ANAHTARI }))
    expect(dinleyen).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['erişim hata atıyor', () => { throw new Error('SecurityError') }],
    ['depo yok', () => null],
    ['yazma kota hatası veriyor', () => ({ getItem: () => null, removeItem: () => {}, setItem: () => { throw new Error('QuotaExceededError') } })],
  ])('depo kapalıyken (%s) liste bellekte çalışır', (_ad, depolama) => {
    const depo = listeDeposu(depolama)
    depo.ekle(fan)
    depo.ekle(fan)
    expect(depo.adet('VRT-1')).toBe(2)
  })
})
