import { describe, expect, it } from 'vitest'
import { dosyaAdiSkuMu, modelFotograflari, modelKartFotosu } from './model-fotosu'

const model = (yol: string) => ({ foto_turu: 'model', yol })
const KAPAK = 'https://m/seri/kapak.webp'

describe('dosyaAdiSkuMu', () => {
  it('uzantısız dosya adı SKU ile eşit olmalı; büyük/küçük harf ve ?# eki sayılmaz', () => {
    expect(dosyaAdiSkuMu('https://m/vortice/VRT-30134.webp', 'VRT-30134')).toBe(true)
    expect(dosyaAdiSkuMu('https://m/vortice/vrt-30134.WEBP', 'VRT-30134')).toBe(true)
    expect(dosyaAdiSkuMu('https://m/vortice/VRT-30134.webp?v=2', 'vrt-30134')).toBe(true)
    expect(dosyaAdiSkuMu('https://m/vortice/VRT-30134.webp#x', 'VRT-30134')).toBe(true)
    expect(dosyaAdiSkuMu('  https://m/VRT-30134.webp  ', 'VRT-30134')).toBe(true)
  })
  it('önek, sonek, başka ad, klasör adı ve boş değer eşleşmez', () => {
    expect(dosyaAdiSkuMu('https://m/vortice/VRT-3013.webp', 'VRT-30134')).toBe(false)
    expect(dosyaAdiSkuMu('https://m/vortice/VRT-301340.webp', 'VRT-30134')).toBe(false)
    expect(dosyaAdiSkuMu('https://m/VRT-30134/foto.webp', 'VRT-30134')).toBe(false)
    expect(dosyaAdiSkuMu('https://m/urun/68098d9287503f22.webp', 'VRT-30134')).toBe(false)
    expect(dosyaAdiSkuMu('', 'VRT-30134')).toBe(false)
    expect(dosyaAdiSkuMu('https://m/VRT-30134.webp', '  ')).toBe(false)
  })
  it('uzantısız yol dosya adı olarak okunur (son noktadan kesilmez)', () => {
    expect(dosyaAdiSkuMu('https://m/VRT-30134', 'VRT-30134')).toBe(true)
  })
})

describe('modelFotograflari: öncelik sırası', () => {
  it('(1) model türündeki fotoğraflar her zaman önce gelir, etiketsizdir, okuma sırası korunur', () => {
    const s = modelFotograflari('S-1', [model(' https://m/a.webp '), model('https://m/b.webp')], ['https://m/S-1.webp'], KAPAK)
    expect(s).toEqual({ gorseller: ['https://m/a.webp', 'https://m/b.webp'], seriGorseli: false })
  })

  it('(2) model fotoğrafı yoksa dosya adı SKU olan seri fotoğrafı modelin kendisidir: etiketsiz', () => {
    const s = modelFotograflari('VRT-30134', [], ['https://m/baska.webp', 'https://m/VRT-30134.webp'], KAPAK)
    expect(s).toEqual({ gorseller: ['https://m/VRT-30134.webp'], seriGorseli: false })
  })

  it('(2) büyük/küçük harf ve ?query ile eşleşir; yol kırpılarak döner', () => {
    const s = modelFotograflari('VRT-30134', [], [' https://m/vrt-30134.WEBP?v=2 '], null)
    expect(s).toEqual({ gorseller: ['https://m/vrt-30134.WEBP?v=2'], seriGorseli: false })
  })

  it('(2) birden çok SKU adlı fotoğraf hepsi galeriye girer (sırayla, yinelenen bir kez)', () => {
    const s = modelFotograflari('VRT-1', [], ['https://m/a/VRT-1.webp', 'https://m/b/vrt-1.jpg', 'https://m/a/VRT-1.webp'], KAPAK)
    expect(s).toEqual({ gorseller: ['https://m/a/VRT-1.webp', 'https://m/b/vrt-1.jpg'], seriGorseli: false })
  })

  it('model fotoğrafı varsa SKU adlı seri fotoğrafı galeriye karışmaz', () => {
    const s = modelFotograflari('VRT-1', [model('https://m/kendi.webp')], ['https://m/VRT-1.webp'], null)
    expect(s.gorseller).toEqual(['https://m/kendi.webp'])
  })

  it('(3) eşleşen yoksa serinin başka fotoğrafı, o da yoksa kapak: "Seri görseli" etiketli', () => {
    expect(modelFotograflari('VRT-1', [], ['https://m/baska.webp', 'https://m/digeri.webp'], KAPAK)).toEqual({ gorseller: ['https://m/baska.webp'], seriGorseli: true })
    expect(modelFotograflari('VRT-1', [], [], KAPAK)).toEqual({ gorseller: [KAPAK], seriGorseli: true })
    expect(modelFotograflari('VRT-1', [], [], ' https://m/seri/kapak.webp ')).toEqual({ gorseller: [KAPAK], seriGorseli: true })
  })

  it('boş yol, boş kapak ve hiç veri yoksa boş liste ve etiket yok', () => {
    expect(modelFotograflari('VRT-1', [model('  ')], ['  '], '  ')).toEqual({ gorseller: [], seriGorseli: false })
    expect(modelFotograflari('VRT-1', [], [], null)).toEqual({ gorseller: [], seriGorseli: false })
  })

  it('galeride seri türü satır model fotoğrafı sayılmaz', () => {
    const s = modelFotograflari('VRT-1', [{ foto_turu: 'seri', yol: 'https://m/s.webp' }], [], KAPAK)
    expect(s).toEqual({ gorseller: [KAPAK], seriGorseli: true })
  })
})

describe('modelKartFotosu: kart ve satır tek fotoğraf', () => {
  it('yalnız ilk fotoğrafı alır; kuralın diğer adımları aynıdır', () => {
    expect(modelKartFotosu('S-1', [model('https://m/a.webp'), model('https://m/b.webp')], [], KAPAK)).toEqual({ gorseller: ['https://m/a.webp'], seriGorseli: false })
    expect(modelKartFotosu('S-1', [], ['https://m/S-1.webp'], KAPAK)).toEqual({ gorseller: ['https://m/S-1.webp'], seriGorseli: false })
    expect(modelKartFotosu('S-1', [], ['https://m/baska.webp'], KAPAK)).toEqual({ gorseller: ['https://m/baska.webp'], seriGorseli: true })
    expect(modelKartFotosu('S-1', [], [], '  ')).toEqual({ gorseller: [], seriGorseli: false })
  })

  it('liste yüzeyleri (panel, grup listesi, arama tür bloğu): SKU adlı seri fotoğrafı prototipte etiketli (KT.modeller seriGorseli); ana görsel etiketsiz kalır', () => {
    expect(modelKartFotosu('S-1', [], ['https://m/S-1.webp'], KAPAK, true)).toEqual({ gorseller: ['https://m/S-1.webp'], seriGorseli: true })
    expect(modelKartFotosu('S-1', [model('https://m/a.webp')], ['https://m/S-1.webp'], KAPAK, true)).toEqual({ gorseller: ['https://m/a.webp'], seriGorseli: false })
    expect(modelFotograflari('S-1', [], ['https://m/S-1.webp'], KAPAK)).toEqual({ gorseller: ['https://m/S-1.webp'], seriGorseli: false })
  })
})
