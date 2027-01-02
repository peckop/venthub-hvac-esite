import { describe, expect, it } from 'vitest'
import { sozluk } from '@/i18n'
import { aracSayfasiMetni, cogulCoz, haMetinSuz, JET_SAYFASI_OT_ANAHTARLARI, metinKur, modelAdresi, sorguluAdres } from './hesapla-ortak'

/** "Modeli aç" adresi (HS2-114): hattın ihtiyacı model sayfasına taşınır. */
describe('modelAdresi', () => {
  it('debi ve basınç ihtD, ihtP olarak eklenir', () => {
    expect(modelAdresi('/tr/urunler/lineo-200-p-vrt-17164', 325, 130)).toBe('/tr/urunler/lineo-200-p-vrt-17164?ihtD=325&ihtP=130')
  })

  it('basınç yoksa yalnız ihtD; debi yoksa adres aynen kalır', () => {
    expect(modelAdresi('/tr/urunler/x', 325, 0)).toBe('/tr/urunler/x?ihtD=325')
    expect(modelAdresi('/tr/urunler/x', null, 130)).toBe('/tr/urunler/x')
    expect(modelAdresi('/tr/urunler/x', 0, 130)).toBe('/tr/urunler/x')
  })

  it('adres yoksa undefined (bağlantı çizilmez); adreste sorgu varsa & ile eklenir', () => {
    expect(modelAdresi(undefined, 325, 130)).toBeUndefined()
    expect(modelAdresi('/tr/urunler/x?a=1', 325, 130)).toBe('/tr/urunler/x?a=1&ihtD=325&ihtP=130')
  })

  it('ondalıklı debi uç ve teklif adresiyle aynı yazılır', () => {
    expect(modelAdresi('/x', 123.457, 85)).toBe(sorguluAdres('/x', { ihtD: '123.457', ihtP: '85' }))
  })
})

describe('cogulCoz ve metinKur (TSR-320: EN tekil/çoğul)', () => {
  it('{?n|tekil|çoğul}: n=1 tekil, başka sayı çoğul; metinKur n değerinden çözer', () => {
    const A0 = metinKur({ 'k.model': '{n} {?n|model|models}', 'k.var': '{n} {?n|model has|models have} no curve; {?n|it|they} {?n|was|were} skipped' })
    const A: typeof A0 = (k, d) => A0(k, d).replace(/\u00A0/g, ' ') /* bölünmeyen boşluk (TSR-323) normal boşluk sayılır */
    expect(A('k.model', { n: 1 })).toBe('1 model')
    expect(A('k.model', { n: 0 })).toBe('0 models')
    expect(A('k.model', { n: 2 })).toBe('2 models')
    expect(A('k.var', { n: 1 })).toBe('1 model has no curve; it was skipped')
    expect(A('k.var', { n: 3 })).toBe('3 models have no curve; they were skipped')
  })

  it('n sayı değilse (sahne şablonunda "{n}" yer tutucusu) işaret kalır; doldurulunca çözülür', () => {
    const A = metinKur({ 'k.sahne': '{n} {?n|curtain|curtains}' })
    const sablon = A('k.sahne', { n: '{n}' })
    expect(sablon).toBe('{n} {?n|curtain|curtains}')
    expect(cogulCoz(sablon.replace('{n}', '1'), 1)).toBe('1 curtain')
    expect(cogulCoz(sablon.replace('{n}', '4'), '4')).toBe('4 curtains')
  })

  it('sayısal olmayan ya da eksik n işareti bozmaz', () => {
    expect(cogulCoz('{?n|a|b}', undefined)).toBe('{?n|a|b}')
    expect(cogulCoz('{?n|a|b}', 'x')).toBe('{?n|a|b}')
  })
})

describe('metinKur: bölünmeyen boşluk (TSR-323, 375 px)', () => {
  const NB = '\u00A0'
  const TR = metinKur({
    'k.neden': 'saatte {q} m³ hava verir', 'k.hiz': '{ad} hız', 'k.perde': 'çıkışta {v} m/s.', 'k.daha': 'bu seriden {n} model daha', 'k.az': 'en düşük hız',
  })
  const EN = metinKur({ 'k.daha': '{n} more {?n|model|models} in this series', 'k.dusuk': 'at the lowest speed' })

  it('sayı-birim ve "1 model daha" bölünmez', () => {
    expect(TR('k.neden', { q: 92 })).toBe(`saatte 92${NB}m³ hava verir`)
    expect(TR('k.perde', { v: '2,25' })).toBe(`çıkışta 2,25${NB}m/s.`)
    expect(TR('k.daha', { n: 1 })).toBe(`bu seriden 1${NB}model${NB}daha`)
    expect(TR('k.az')).toBe(`en${NB}düşük hız`)
  })

  it('EN: "1 more model" ve "lowest speed" bölünmez', () => {
    expect(EN('k.daha', { n: 1 })).toBe(`1${NB}more model in this series`)
    expect(EN('k.daha', { n: 3 })).toBe(`3${NB}more models in this series`)
    expect(EN('k.dusuk')).toBe(`at the lowest${NB}speed`)
  })
})

describe('araç sayfası metin süzgeci (TSR-340)', () => {
  it.each(['tr', 'en'] as const)('%s: jet sayfasının çizdiği ha.ot-* anahtarları süzülmez, kat planı metinleri süzülür', (dil) => {
    const m = aracSayfasiMetni(haMetinSuz(sozluk(dil), dil), 'jet')
    for (const k of JET_SAYFASI_OT_ANAHTARLARI) expect(m[k], k).toBeTruthy()
    expect(Object.keys(m).filter((k) => k.startsWith('ha.ot-') && !JET_SAYFASI_OT_ANAHTARLARI.has(k))).toEqual([])
  })
})
