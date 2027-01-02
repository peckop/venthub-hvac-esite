// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { GRUP_SUZGEC, ekSuzgecGruplari, ihtiyacOku, markasizAd, modelSatirAdi, suzDegerleri, type SuzKaynagi } from './grup-istemci'

/**
 * Ürün grubu istemci ucunun saf kuralları (TSR-150 GR-47, GR-61). Beklenen değerler bilerek düz yazıdır (bağımsız kaynak).
 */

const ETIKET = { faz: 'Faz', tekFaz: 'Tek faz', ucFaz: 'Üç faz', motor: 'Motor', cap: 'Kanal çapı', koruma: 'Koruma sınıfı', belirtilmedi: 'Belirtilmedi' }

const m = (o: Partial<SuzKaynagi>): SuzKaynagi => ({ tur: 't1', marka_suz: 'Vortice', ...o })

describe('modelSatirAdi (URN-339: model satırı prototipte markasız, r[0])', () => {
  it('marka önekini atar; iki kez yazılıysa (VARIO) ikisini de; markasız ad ve markası olmayan aynen kalır', () => {
    expect(modelSatirAdi('Vortice CA 150 MD', 'Vortice')).toBe('CA 150 MD')
    expect(modelSatirAdi('Vortice VORTICE VARIO 150/6” AR LL S', 'Vortice')).toBe('VARIO 150/6” AR LL S')
    expect(modelSatirAdi('CA 150 MD', 'Vortice')).toBe('CA 150 MD')
    expect(modelSatirAdi('Vorticel E 100', 'Vortice')).toBe('Vorticel E 100')
    expect(modelSatirAdi('Vortice CA 150 MD', undefined)).toBe('Vortice CA 150 MD')
  })
})

describe('markasizAd (GR-47: seri kartı başlığında marka tek kez)', () => {
  it('ad markayla başlıyorsa marka önekini atar', () => {
    expect(markasizAd('Vortice MPC-HP', 'Vortice')).toBe('MPC-HP')
    expect(markasizAd('AVenS QE-B Kasa', 'AVenS')).toBe('QE-B Kasa')
  })

  it('büyük/küçük harf ve Türkçe İ farkı önek sayılır', () => {
    expect(markasizAd('VORTICE CA ES', 'Vortice')).toBe('CA ES')
    expect(markasizAd('İstanbul Fan Serisi', 'istanbul')).toBe('Fan Serisi')
  })

  it('marka yoksa, boşsa ya da ad markayla başlamıyorsa ad aynen kalır', () => {
    expect(markasizAd('Vortice MPC-HP', undefined)).toBe('Vortice MPC-HP')
    expect(markasizAd('Vortice MPC-HP', '')).toBe('Vortice MPC-HP')
    expect(markasizAd('Lineo Quiet', 'Vortice')).toBe('Lineo Quiet')
  })

  it('önek sözcük sınırında olmalı; markanın tümü olan ad boş bırakılmaz', () => {
    expect(markasizAd('Vorticello 10', 'Vortice')).toBe('Vorticello 10')
    expect(markasizAd('Vortice', 'Vortice')).toBe('Vortice')
  })
})

describe('suzDegerleri', () => {
  it('tür ve marka her zaman; motor, çap, koruma yalnız değeri olan modelde', () => {
    expect(suzDegerleri(m({}))).toEqual({ [GRUP_SUZGEC.tur]: 't1', [GRUP_SUZGEC.marka]: 'Vortice' })
    expect(suzDegerleri(m({ motor: 'EC', cap: 100, koruma: 'IPX4' }))).toEqual({ tur: 't1', marka: 'Vortice', motor: 'EC', cap: 100, koruma: 'IPX4' })
  })
})

describe('ekSuzgecGruplari (GR-61)', () => {
  const modeller: SuzKaynagi[] = [
    m({ tur: 'a', marka_suz: 'Vortice', motor: 'EC', cap: 100, koruma: 'IPX4' }),
    m({ tur: 'a', marka_suz: 'Vortice', motor: 'AC', cap: 125, koruma: 'IPX4' }),
    m({ tur: 'b', marka_suz: 'AVenS', motor: 'AC', cap: 100, koruma: 'IP20' }),
  ]

  it('sıra: motor, kanal çapı, koruma sınıfı; başlıklar etiketten', () => {
    const g = ekSuzgecGruplari(modeller, ETIKET)
    expect(g.map((x) => x.id)).toEqual(['motor', 'cap', 'koruma'])
    expect(g.map((x) => x.baslik)).toEqual(['Motor', 'Kanal çapı', 'Koruma sınıfı'])
  })

  it('Belirtilmedi yalnız en az iki gerçek seçenek varken eklenir: tek değerli koruma grubu çizilmez', () => {
    const k = [m({ koruma: 'IPX4' }), m({ koruma: 'IPX4' }), m({})]
    expect(ekSuzgecGruplari(k, ETIKET).find((x) => x.id === 'koruma')).toBeUndefined()
  })

  it('kanal çapı sayıdır, değere göre artan; motor metindir', () => {
    const g = ekSuzgecGruplari(modeller, ETIKET)
    expect(g.find((x) => x.id === 'cap')?.secenekler).toEqual([{ deger: 100, ad: '100', n: 2 }, { deger: 125, ad: '125', n: 1 }])
    expect(g.find((x) => x.id === 'motor')?.secenekler).toEqual([{ deger: 'AC', ad: 'AC', n: 2 }, { deger: 'EC', ad: 'EC', n: 1 }])
  })

  it('seçeneği 2den az olan grup çizilmez (tek tür, tek marka)', () => {
    const g = ekSuzgecGruplari([m({ motor: 'EC' }), m({ motor: 'EC' })], ETIKET)
    expect(g).toEqual([])
  })

  it('serbest metin 8den çok seçenekliyse motor grubu çizilmez', () => {
    const cok = Array.from({ length: 9 }, (_, i) => m({ motor: `M${i}` }))
    expect(ekSuzgecGruplari(cok, ETIKET).find((x) => x.id === 'motor')).toBeUndefined()
  })

  it('URN-445: koruma sınıfı da prototipin serbest metin sınırında (8, katalog.js turSuzgec): 8 değerde çizilir, 9 değerde çizilmez (canlı ticari grupta 9 değer: açılır yok); motor sınırı 8', () => {
    const koruma = (n: number) => Array.from({ length: n }, (_, i) => m({ koruma: `IP${i}` }))
    expect(ekSuzgecGruplari(koruma(8), ETIKET).find((x) => x.id === 'koruma')?.secenekler).toHaveLength(8)
    expect(ekSuzgecGruplari(koruma(9), ETIKET).find((x) => x.id === 'koruma')).toBeUndefined()
    expect(ekSuzgecGruplari(koruma(10), ETIKET).find((x) => x.id === 'koruma')).toBeUndefined()
    const motor9 = Array.from({ length: 9 }, (_, i) => m({ motor: `M${i}` }))
    expect(ekSuzgecGruplari(motor9, ETIKET).find((x) => x.id === 'motor')).toBeUndefined()
  })

  it('motor: ikiden çok seçenekte değersiz model Belirtilmedi sayılır', () => {
    const k = [m({ motor: 'AC' }), m({ motor: 'EC' }), m({})]
    const motor = ekSuzgecGruplari(k, ETIKET).find((x) => x.id === 'motor')
    expect(motor?.secenekler).toEqual([{ deger: 'AC', ad: 'AC', n: 1 }, { deger: 'EC', ad: 'EC', n: 1 }, { deger: '\u2014', ad: 'Belirtilmedi', n: 1 }])
  })

  it('faz grubu: 1 ve 3 sabit sırada, etiket sözlükten; tek fazlı küme ve fazsız model grubu çizmez (GR-61)', () => {
    const f = [m({ faz: 3 }), m({ faz: 1 }), m({ faz: 3 }), m({})]
    expect(ekSuzgecGruplari(f, ETIKET).find((x) => x.id === 'faz')).toEqual({ id: 'faz', baslik: 'Faz', secenekler: [{ deger: '1', ad: 'Tek faz', n: 1 }, { deger: '3', ad: 'Üç faz', n: 2 }] })
    expect(ekSuzgecGruplari([m({ faz: 1 }), m({ faz: 1 }), m({})], ETIKET).find((x) => x.id === 'faz')).toBeUndefined()
    expect(suzDegerleri(m({ faz: 3 }))).toEqual({ tur: 't1', marka: 'Vortice', faz: '3' })
  })

  it('girdi değişmez', () => {
    const onceki = JSON.stringify(modeller)
    ekSuzgecGruplari(modeller, ETIKET)
    expect(JSON.stringify(modeller)).toBe(onceki)
  })
})

describe('ihtiyacOku (HS-143: Hesapla düğmelerinin ihtD/ihtP sorgusu)', () => {
  it('geçerli debi ve basınç: sayıya çevrilir', () => {
    expect(ihtiyacOku('1200', '150')).toEqual({ debi: 1200, basinc: 150 })
    expect(ihtiyacOku('850,5', '0')).toEqual({ debi: 850.5, basinc: 0 })
  })
  it('debi yok ya da geçersiz (boş, sıfır, negatif, metin, sonsuz) → null: süzme çalışmaz', () => {
    for (const d of [null, '', '0', '-5', 'abc', 'Infinity']) expect(ihtiyacOku(d, '150')).toBeNull()
  })
  it('basınç yok, boş ya da geçersizse yalnız debi taşınır (DS basınç olmadan süzmez, ama debi okunmuş olur)', () => {
    expect(ihtiyacOku('1200', null)).toEqual({ debi: 1200, basinc: null })
    expect(ihtiyacOku('1200', '')).toEqual({ debi: 1200, basinc: null })
    expect(ihtiyacOku('1200', '-1')).toEqual({ debi: 1200, basinc: null })
    expect(ihtiyacOku('1200', 'x')).toEqual({ debi: 1200, basinc: null })
  })
  it('uç değerler sınırlanır: çok büyük debi reddedilir (sorgu dışarıdan gelir)', () => {
    expect(ihtiyacOku('99999999', '10')).toBeNull()
    expect(ihtiyacOku('1000', '99999999')).toEqual({ debi: 1000, basinc: null })
  })
})
