import { describe, expect, it } from 'vitest'
import { kuponDene, tutarCoz, type KuponKurali } from './deneme'

/** Beklenen değerler `supabase/functions/apply-coupon/index.ts` kuralından ELLE hesaplanmış sabitlerdir (hesabı tekrarlayan ifade yok). */
const SIMDI = Date.parse('2026-12-25T12:00:00Z')
const kupon = (ek: Partial<KuponKurali> = {}): KuponKurali => ({
  tur: 'percentage',
  deger: 10,
  enAzTutar: null,
  baslangic: null,
  bitis: null,
  aktif: true,
  kullanilan: 0,
  kullanimSiniri: null,
  ...ek,
})

describe('kuponDene', () => {
  it('yüzde: 1000 sepette %10 → 100 indirim, 900 ödenecek', () => {
    expect(kuponDene(kupon(), 1000, SIMDI)).toEqual({ gecerli: true, indirim: 100, son: 900 })
  })

  it('yüzde 100: indirim sepete eşit, ödenecek 0', () => {
    expect(kuponDene(kupon({ deger: 100 }), 250, SIMDI)).toEqual({ gecerli: true, indirim: 250, son: 0 })
  })

  it('sabit tutar sepetten büyükse sepete kırpılır', () => {
    expect(kuponDene(kupon({ tur: 'fixed_amount', deger: 500 }), 120, SIMDI)).toEqual({ gecerli: true, indirim: 120, son: 0 })
  })

  it('sabit tutar sepetten küçükse tam düşer', () => {
    expect(kuponDene(kupon({ tur: 'fixed_amount', deger: 40 }), 120, SIMDI)).toEqual({ gecerli: true, indirim: 40, son: 80 })
  })

  it('bilinmeyen tür sunucudaki gibi sabit tutar sayılır', () => {
    expect(kuponDene(kupon({ tur: 'x', deger: 15 }), 100, SIMDI)).toEqual({ gecerli: true, indirim: 15, son: 85 })
  })

  it('ondalık yuvarlama: 33,33 sepette %15 → 5 indirim, 28,33 ödenecek', () => {
    // 33,33 * 15 / 100 = 4,9995 → indirim iki ondalığa 5; ödenecek 33,33 - 4,9995 = 28,3305 → 28,33
    expect(kuponDene(kupon({ deger: 15 }), 33.33, SIMDI)).toEqual({ gecerli: true, indirim: 5, son: 28.33 })
  })

  it('ondalık yuvarlama: 10 sepette %12,5 → 1,25 indirim, 8,75 ödenecek', () => {
    expect(kuponDene(kupon({ deger: 12.5 }), 10, SIMDI)).toEqual({ gecerli: true, indirim: 1.25, son: 8.75 })
  })

  it('başlamamış kupon uygulanmaz; başlangıç anı DAHİL', () => {
    expect(kuponDene(kupon({ baslangic: '2026-12-26T00:00:00Z' }), 100, SIMDI)).toEqual({ gecerli: false, neden: 'not_applicable' })
    expect(kuponDene(kupon({ baslangic: '2026-12-25T12:00:00Z' }), 100, SIMDI).gecerli).toBe(true)
  })

  it('bitmiş kupon uygulanmaz; bitiş anı DAHİL DEĞİL', () => {
    expect(kuponDene(kupon({ bitis: '2026-12-24T00:00:00Z' }), 100, SIMDI)).toEqual({ gecerli: false, neden: 'not_applicable' })
    expect(kuponDene(kupon({ bitis: '2026-12-25T12:00:00Z' }), 100, SIMDI)).toEqual({ gecerli: false, neden: 'not_applicable' })
    expect(kuponDene(kupon({ bitis: '2026-12-25T12:00:01Z' }), 100, SIMDI).gecerli).toBe(true)
  })

  it('geçersiz tarih metni koşulu sağlamaz (sunucudaki NaN davranışı)', () => {
    expect(kuponDene(kupon({ baslangic: 'bozuk' }), 100, SIMDI)).toEqual({ gecerli: false, neden: 'not_applicable' })
    expect(kuponDene(kupon({ bitis: 'bozuk' }), 100, SIMDI)).toEqual({ gecerli: false, neden: 'not_applicable' })
  })

  it('durdurulmuş kupon uygulanmaz', () => {
    expect(kuponDene(kupon({ aktif: false }), 100, SIMDI)).toEqual({ gecerli: false, neden: 'not_applicable' })
  })

  it('kullanım sınırı dolmuşsa uygulanmaz; bir eksikse uygulanır; sınırsızda hiç dolmaz', () => {
    expect(kuponDene(kupon({ kullanimSiniri: 5, kullanilan: 5 }), 100, SIMDI)).toEqual({ gecerli: false, neden: 'not_applicable' })
    expect(kuponDene(kupon({ kullanimSiniri: 5, kullanilan: 4 }), 100, SIMDI).gecerli).toBe(true)
    expect(kuponDene(kupon({ kullanimSiniri: null, kullanilan: 99999 }), 100, SIMDI).gecerli).toBe(true)
  })

  it('en az tutar: altında uygulanmaz, tam eşitte uygulanır', () => {
    expect(kuponDene(kupon({ enAzTutar: 200 }), 199.99, SIMDI)).toEqual({ gecerli: false, neden: 'not_applicable' })
    expect(kuponDene(kupon({ enAzTutar: 200 }), 200, SIMDI).gecerli).toBe(true)
    expect(kuponDene(kupon({ enAzTutar: 0 }), 1, SIMDI).gecerli).toBe(true)
  })

  it('indirim sıfır çıkıyorsa ayrı neden (uygulanmaz ile karışmaz)', () => {
    expect(kuponDene(kupon({ deger: 0 }), 100, SIMDI)).toEqual({ gecerli: false, neden: 'zero_discount' })
    expect(kuponDene(kupon({ tur: 'fixed_amount', deger: Number.NaN }), 100, SIMDI)).toEqual({ gecerli: false, neden: 'zero_discount' })
  })

  it('sepet tutarı sonlu ve > 0 değilse geçersiz tutar', () => {
    for (const t of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) expect(kuponDene(kupon(), t, SIMDI)).toEqual({ gecerli: false, neden: 'gecersiz_tutar' })
  })
})

describe('tutarCoz', () => {
  it('boş → null; sayı biçimleri çözülür', () => {
    expect(tutarCoz('')).toBeNull()
    expect(tutarCoz('   ')).toBeNull()
    expect(tutarCoz('1250')).toBe(1250)
    expect(tutarCoz('1250,5')).toBe(1250.5)
    expect(tutarCoz('1250.50')).toBe(1250.5)
    expect(tutarCoz('1.250,50')).toBe(1250.5)
    // Türkçe binlik noktası: virgül yoksa ve her noktadan sonra tam üç hane varsa binliktir.
    expect(tutarCoz('1.250')).toBe(1250)
    expect(tutarCoz('1.250.000')).toBe(1250000)
    expect(tutarCoz('12.345')).toBe(12345)
    expect(tutarCoz('0.500')).toBe(0.5)
    expect(tutarCoz('1.25')).toBe(1.25)
    expect(tutarCoz('1.2500')).toBe(1.25)
    expect(Number.isNaN(tutarCoz('1.250.00'))).toBe(true)
  })

  it('harf, eksi, çift ayraç ve üstel gösterim NaN', () => {
    for (const h of ['abc', '-5', '1,2,3', '1e3', '12 TL', ',5', '5,']) expect(Number.isNaN(tutarCoz(h)), h).toBe(true)
  })
})
