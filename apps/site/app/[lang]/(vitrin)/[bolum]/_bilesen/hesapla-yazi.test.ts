import { describe, expect, it } from 'vitest'
import type { SecSatir } from '@/lib/hesaplayici/hesapla-sec'
import type { HatSatiri } from '@/lib/hesaplayici/hesap'
import { metinKur } from './hesapla-ortak'
import { ayirtParcalari, bagla, buyukHarf, hizMuh, hizSade, kartCumle, kosulluYazi, mekanKaydiYok, nedenCumle, parcaAdi, payCumlesi, tipAdi, yuzdeYaz, type Bicim } from './hesapla-yazi'

/** Hesapla yazı yardımcıları (TSR-311 dilim 2b; HS2-28, 49, 76, 77, 79). Küçük sahte sözlük: cümle kalıbı değil, birleştirme mantığı sınanır. */
const A = metinKur({
  'ha.hiz-volt': '{v} V kumandada', 'ha.hiz-dusuk': 'düşük', 'ha.hiz-ek': '{ad} hız',
  'ha.neden-sade': 'S{hiz}|{q}|%{f}', 'ha.neden-sade-tam': 'T{hiz}|{q}', 'ha.neden-muh': 'M {q}/{p}/{r}{hiz}',
  'ha.kart-sade': 'K{q}{hiz}|%{f}', 'ha.kart-sade-tam': 'KT{q}{hiz}',
  'ha.tip-duvar': 'Duvar fanı', 'ha.agiz': 'Ø{cap} ağız',
  'ha.kosullu': 'koşullu', 'ha.mekan-kaydi-yok': 'kayıt yok',
  'ds.bk-el-menfez': 'Menfez', 'ds.bk-el-bdd': 'Basınç düşürücü (BDD)',
  'ha.pay-kanal': 'Kanal Ø{cap}', 'ha.pay-duvar': 'Duvar Ø{cap}', 'ha.pay-dik': 'Kanal {a}×{b}',
  'ha.pay-c-duvar': 'D {p}', 'ha.pay-c-mp': 'MP {x}', 'ha.pay-c-genel': 'G {x}', 'ha.pay-c-kanal': 'K {x}',
})
const f0: Bicim = (x, o = 0) => (x == null ? '–' : x.toFixed(o))

const satir = (o: Partial<SecSatir> = {}): SecSatir => ({
  sku: 'X', ad: 'Model', f: 's', d: 'd', dal: 'Grup', tip: null, agiz: null, ses: null, guc: null,
  r: 1, q: 340, p: 120, i: 0, us: 0, uyg: null, kayitYok: false, oteki: 0,
  hiz: { kademe: null, volt: null, sira: null }, kademeler: [], ...o,
})

describe('hız adı', () => {
  it('Sade: gerilim kademesi, sıra adı, yoksa null', () => {
    expect(hizSade(A, satir({ hiz: { kademe: '4 V', volt: '4', sira: null } }))).toBe('4\u00A0V kumandada')
    expect(hizSade(A, satir({ hiz: { kademe: null, volt: null, sira: 'dusuk' } }))).toBe('düşük')
    expect(hizSade(A, satir())).toBeNull()
  })

  it('Mühendis: katalog adı korunur, hız sözcüğü yoksa eklenir, kademe yoksa null', () => {
    const h = (kademe: string | null) => satir({ hiz: { kademe, volt: null, sira: null } })
    expect(hizMuh(A, h('Yüksek devir'))).toBe('Yüksek devir')
    expect(hizMuh(A, h('Kademe 2'))).toBe('Kademe 2')
    expect(hizMuh(A, h('3. kademe'))).toBe('3. kademe')
    expect(hizMuh(A, h('Turbo'))).toBe('Turbo hız')
    expect(hizMuh(A, h(null))).toBeNull()
  })
})

describe('neden ve kart cümlesi', () => {
  it('Sade: fazlalık yüzde tam sayıya yuvarlanır; ihtiyacı tam karşılayan ayrı kalıp', () => {
    expect(nedenCumle(A, f0, true, satir({ r: 1.134 }))).toBe('S|340|%13')
    expect(nedenCumle(A, f0, true, satir({ r: 1 }))).toBe('T|340')
    // %0,4 fazla yuvarlanınca 0: "tam karşılar" kalıbı
    expect(nedenCumle(A, f0, true, satir({ r: 1.004 }))).toBe('T|340')
  })

  it('Sade cümlede hız adı boşlukla, kartta virgülle bağlanır', () => {
    const s = satir({ r: 1.2, hiz: { kademe: null, volt: '4', sira: null } })
    expect(nedenCumle(A, f0, true, s)).toBe('S 4\u00A0V kumandada|340|%20')
    expect(kartCumle(A, f0, true, s)).toBe('K340, 4\u00A0V kumandada|%20')
    expect(kartCumle(A, f0, true, satir())).toBe('KT340')
  })

  it('Mühendis: oran yüzdeye çevrilir, kademe " · " ile eklenir; kart cümlesi aynıdır', () => {
    const s = satir({ r: 1.25, hiz: { kademe: 'Turbo', volt: null, sira: null } })
    expect(nedenCumle(A, f0, false, s)).toBe('M 340/120/125 · Turbo hız')
    expect(kartCumle(A, f0, false, s)).toBe(nedenCumle(A, f0, false, s))
  })
})

describe('ayırt eden parçalar (HS2-77)', () => {
  it('kayıtsız alan yazılmaz; ses ve güç biçimi', () => {
    expect(ayirtParcalari(A, f0, satir({ dal: 'Kanal fanı' }))).toEqual(['Kanal fanı'])
    expect(ayirtParcalari(A, f0, satir({ tip: 'duvar', agiz: 150, ses: 32, guc: 18.4 }))).toEqual(['Duvar fanı', 'Ø150 ağız', '32.0\u00A0dB(A), 3\u00A0m', '18.4\u00A0W'])
    expect(ayirtParcalari(A, f0, satir({ dal: null, guc: 120 }))).toEqual(['120\u00A0W'])
  })

  it('ses 0 dB(A) kayıtsız sayılmaz (null ile ayrı)', () => {
    expect(ayirtParcalari(A, f0, satir({ dal: null, ses: 0 }))).toEqual(['0.0\u00A0dB(A), 3\u00A0m'])
  })

  it('tip yoksa grup adı; ikisi de yoksa boş', () => {
    expect(tipAdi(A, { tip: null, dal: 'Grup' })).toBe('Grup')
    expect(tipAdi(A, { tip: null, dal: null })).toBe('')
  })
})

describe('mekân uyarıları', () => {
  it('yalnız koşullu ve mekân bilinirken; kaydı olmayan seri ayrı not', () => {
    expect(kosulluYazi(A, satir({ uyg: 'kosullu' }), 'banyo')).toBe('koşullu')
    expect(kosulluYazi(A, satir({ uyg: 'kosullu' }), '')).toBeNull()
    expect(kosulluYazi(A, satir({ uyg: 'evet' }), 'banyo')).toBeNull()
    expect(mekanKaydiYok(A, satir({ kayitYok: true }), 'banyo')).toBe('kayıt yok')
    expect(mekanKaydiYok(A, satir({ kayitYok: true }), '')).toBeNull()
    expect(mekanKaydiYok(A, satir(), 'banyo')).toBeNull()
  })
})

describe('hat payı (HS2-49, HS2-79)', () => {
  const kanal: HatSatiri = { id: 2, tip: 'yuvarlak', cap: '200' }
  const menfez: HatSatiri = { id: 1, tip: 'menfez' }
  const panjur: HatSatiri = { id: 3, tip: 'panjur' }

  it('parça adı: eleman adından "(BDD)" atılır; kanal çapı ve duvar; boş ölçü "–"', () => {
    expect(parcaAdi(A, menfez, 'kanal')).toBe('Menfez')
    expect(parcaAdi(A, { id: 4, tip: 'bdd' }, 'kanal')).toBe('Basınç düşürücü')
    expect(parcaAdi(A, kanal, 'kanal')).toBe('Kanal Ø200')
    expect(parcaAdi(A, kanal, 'duvar')).toBe('Duvar Ø200')
    expect(parcaAdi(A, { id: 5, tip: 'yuvarlak' }, 'kanal')).toBe('Kanal Ø–')
    expect(parcaAdi(A, { id: 6, tip: 'dikdortgen', a: '300', b: '200' }, 'kanal')).toBe('Kanal 300×200')
  })

  it('basınç kaybı yoksa cümle yok', () => {
    expect(payCumlesi(A, f0, [kanal], [100], 0, 'kanal')).toBeNull()
    expect(payCumlesi(A, f0, [kanal], [100], Number.NaN, 'kanal')).toBeNull()
  })

  it('duvar çıkışı: kayıp tamamı duvar geçişinden', () => {
    expect(payCumlesi(A, f0, [kanal], [100], 42, 'duvar')).toBe('D 42')
  })

  it('kanal çıkışı: elemanların payı yarıdan fazlaysa menfez+panjur ya da genel, değilse kanal payı', () => {
    expect(payCumlesi(A, f0, [menfez, kanal, panjur], [40, 30, 30], 100, 'kanal')).toBe('MP 70')
    expect(payCumlesi(A, f0, [menfez, kanal, panjur, { id: 9, tip: 'g4Filtre' }], [30, 20, 30, 20], 100, 'kanal')).toBe('G 80')
    expect(payCumlesi(A, f0, [menfez, kanal, panjur], [10, 80, 10], 100, 'kanal')).toBe('K 80')
  })
})

describe('küçük yazı yardımcıları', () => {
  it('yüzde yazımı dile göre', () => {
    expect(yuzdeYaz('TR', 45)).toBe('%45')
    expect(yuzdeYaz('EN', 45)).toBe('45%')
  })

  it('buyukHarf: Türkçe noktalı İ, İngilizcede I', () => {
    expect(buyukHarf('iklim', 'TR')).toBe('İklim')
    expect(buyukHarf('iklim', 'EN')).toBe('Iklim')
    expect(buyukHarf('', 'TR')).toBe('')
  })
})

describe('bölünmeyen boşluk ve EN hız adı (TSR-320)', () => {
  it('sayı ile birim, "en düşük" ve "V hız" ikilileri U+00A0 ile bağlanır; sözlük metni aynı kalır', () => {
    expect(bagla('10 V hız')).toBe('10\u00A0V\u00A0hız')
    expect(bagla('39,7 dB(A), 3 m')).toBe('39,7\u00A0dB(A), 3\u00A0m')
    expect(bagla('en düşük hız')).toBe('en\u00A0düşük hız')
    expect(bagla('at the lowest speed')).toBe('at the lowest\u00A0speed')
    expect(bagla('69.4 dB(A), 3 m')).toBe('69.4\u00A0dB(A), 3\u00A0m')
  })

  it('birimle başlayan sözcüğe yapışmaz ("3 metre" bölünebilir), sayısız metne dokunmaz', () => {
    expect(bagla('3 metre')).toBe('3 metre')
    expect(bagla('Ø200 ağız')).toBe('Ø200 ağız')
    expect(bagla('')).toBe('')
  })

  it('katalog kademe adı İngilizce "speed" taşıyorsa "speed" eklenmez (minimum speed speed olmaz)', () => {
    const h = (kademe: string) => satir({ hiz: { kademe, volt: null, sira: null } })
    expect(hizMuh(A, h('Minimum speed'))).toBe('Minimum\u00A0speed')
    expect(hizMuh(A, h('Step 2'))).toBe('Step 2')
    expect(hizMuh(A, h('10 V'))).toBe('10\u00A0V\u00A0hız')
  })
})
