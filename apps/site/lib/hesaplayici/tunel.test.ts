// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { jet, tunelAdaylari, type JetGirdi, type JetSonuc } from './hesap'
import { KAYNAK } from './kaynak'
import { jetOner } from './otopark'
import { kritikHizKennedy, kritikHizLi, tunelKaybi, yanginGucuBul, YANGIN_GUCLERI } from './tunel'
import { HESAP_VERISI } from './veri'

/**
 * Tünel yöntemi (TSR-340; MVZ-44 §4 ve §6 örnek 3). Beklenen sayılar raporun çözülmüş örneğindendir: tünel 200 m, kesit 10 × 5 m, T 293 K.
 * Kennedy'nin K1 = 0,606 sütunu, 2017 tablosundan önceki sabit katsayıdır; ekranda 2017 değeri gösterilir.
 */
const ORNEK: JetGirdi = { tip: 'tunel', mod: 'duman', boy: '200', en: '10', yukseklik: '5', kapasite: '0', trafik: '1000', pay: '20', mevsim: 'yaz', guc: '30', karsi: '0' }
const tam = (o: Partial<JetGirdi> = {}): JetSonuc => {
  const s = jet({ ...ORNEK, ...o })
  if (s.hata !== undefined) throw new Error(s.hata)
  return s
}
const adet = (s: JetSonuc, sku: string): number | undefined => tunelAdaylari(s, (HESAP_VERISI.jet?.model ?? []).filter((m) => m.sku === sku))[0]?.n

describe('kritik hız (MVZ-44 §6 örnek 3)', () => {
  it.each([[5, 5, 2.45], [30, 5, 3.01], [30, 7, 3.56], [5, 7, 2.19]])('Li 2010: %d MW, yükseklik %d m → %d m/s', (MW, H, v) => {
    expect(kritikHizLi(MW, H)).toBeCloseTo(v, 2)
  })
  it.each([[5, 5, 0.606, 1.23], [5, 5, 0.87, 1.79], [30, 5, 0.606, 2.01], [30, 5, 0.74, 2.52], [30, 7, 0.606, 2.29], [30, 7, 0.74, 2.86]])('Kennedy: %d MW, yükseklik %d m, K1 %d → %d m/s', (MW, H, K1, v) => {
    expect(kritikHizKennedy(MW, H, 50, K1)).toBeCloseTo(v, 2)
  })
  it('seçenekler yalnız kaynaklı noktalardır; K1 ve yangın kaybı tablodan, ara değer yok', () => {
    expect(YANGIN_GUCLERI.map((g) => [g.MW, g.K1, g.kayip, g.kayipVarsayim])).toEqual([[30, 0.74, 20, false], [200, 0.606, 100, false]])
    expect(yanginGucuBul('30')?.MW).toBe(30)
    for (const v of ['', '0', '40', 'abc', null]) expect(yanginGucuBul(v)).toBeNull()
  })
})

describe('itki dengesi (MVZ-44 §6 örnek 3, adım 4)', () => {
  const k = (yangin: number, karsi = 0) => tunelKaybi({ u: 3, L: 200, W: 10, H: 5, yangin, karsi })
  it('u = 3 m/s: tünel kaybı 10,8 Pa (ζe 0,4); eski ζe 0,5 ile 11,3 Pa idi', () => {
    expect(KAYNAK.jfGirisKayip.deger).toBe(0.4)
    expect(k(0).tunel).toBeCloseTo(10.8, 6)
    expect(k(0).tunel + 0.1 * 5.4).toBeCloseTo(11.3, 1)
  })
  it('terimler toplanır: 10,8 + yangın 20 + karşı basınç 50 = 80,8 Pa', () => {
    expect(k(20, 50)).toMatchObject({ yangin: 20, karsi: 50 })
    expect(k(20, 50).toplam).toBeCloseTo(80.8, 6)
  })
  /* Raporda "+15 Pa → 19" ζe 0,5 iledir (26,3 Pa, 18,2 → 19); ζe 0,4 ile 25,8 Pa, 17,8 → 18. Öteki üç satır aynı kalır. */
  it.each([[0, 8], [10, 15], [15, 18], [20, 22]])('VRT-45719 (100 N), u = 3 m/s, yangın kaybı %d Pa → %d fan', (yangin, n) => {
    expect(adet({ ...tam(), hiz: 3, itki: k(yangin).toplam * 50 }, 'VRT-45719')).toBe(n)
  })
})

describe('jet() tünelde (TSR-340)', () => {
  it('30 MW: hız Li bağıntısından, Kennedy yan değer, yangın kaybı 20 Pa; VRT-45719 22 adet', () => {
    const s = tam()
    expect(s).toMatchObject({ hiz: 3.01, belirleyen: 'duman', debiCo: 11004, uyari: ['ha.jet-uy-alt'] })
    expect(s.kritik?.li).toBeCloseTo(3.01, 2)
    expect(s.kritik?.kennedy).toBeCloseTo(2.52, 2)
    expect(s.kayip).toMatchObject({ tunel: 10.9, yangin: 20, karsi: 0, toplam: 30.9, yanginVarsayim: false })
    expect(s.debi).toBeCloseTo(3.01 * 50 * 3600, -3)
    expect(adet(s, 'VRT-45719')).toBe(22)
  })
  it('hız yangın gücüne ve yüksekliğe bağlıdır; sabit 3 m/s yok', () => {
    expect(Object.keys(KAYNAK)).not.toContain('jfKritikHiz')
    expect(kritikHizLi(5, 5)).toBeCloseTo(2.45, 2) /* rapor tablosu, 5 MW; seçenek değil, yalnız formül */
    expect(tam({ yukseklik: '7' }).hiz).toBe(3.56)
  })
  it('normal işletmede kritik hız ve yangın kaybı yoktur, karşı basınç yine eklenir', () => {
    const s = tam({ mod: 'normal' }), r = tam({ mod: 'normal', karsi: '10' })
    expect(s).toMatchObject({ debi: 11004, belirleyen: 'co', kritik: null, uyari: [] })
    expect(s.kayip).toMatchObject({ yangin: 0, karsi: 0 })
    expect(jetOner(s, HESAP_VERISI).liste[0]?.n).toBe(1)
    expect(r.itki - s.itki).toBeCloseTo(500, 0)
  })
  it('karşı basınç isteğe bağlı: boş = 0; eksi, harf ya da sınır üstü hesabı durdurur', () => {
    expect(tam({ karsi: '' })).toEqual(tam())
    expect(tam({ karsi: '50' }).kayip?.toplam).toBe(80.9)
    for (const karsi of ['-1', 'abc']) expect(jet({ ...ORNEK, karsi })).toEqual({ hata: 'ha.jet-hata-karsi' })
    expect(jet({ ...ORNEK, karsi: '1001' })).toEqual({ hata: 'ha.hata-sinir' })
  })
  it('listede olmayan yangın gücü hesabı durdurur; normal işletmede ve otoparkta sorulmaz', () => {
    for (const guc of ['', '0', '40']) expect(jet({ ...ORNEK, guc })).toEqual({ hata: 'ha.jet-hata-guc' })
    expect(jet({ ...ORNEK, guc: '', mod: 'normal' }).hata).toBeUndefined()
    expect(jet({ ...ORNEK, guc: '', karsi: '-1', tip: 'otopark' }).hata).toBeUndefined()
  })
  it('sınır uçlarında sayı hep sonludur', () => {
    for (const g of YANGIN_GUCLERI) for (const [boy, en, yukseklik] of [['15000', '200', '100'], ['1', '0,5', '0,5'], ['200', '10', '5']]) {
      const s = tam({ guc: String(g.MW), boy, en, yukseklik })
      for (const v of [s.debi, s.itki, s.hiz, s.kritik?.li, s.kritik?.kennedy, s.kayip?.toplam]) expect(Number.isFinite(v)).toBe(true)
    }
  })
})

describe('otopark mevsim ve hareket payı (MVZ-44 §6 örnek 1 ve 2)', () => {
  const OT: JetGirdi = { ...ORNEK, tip: 'otopark', mod: 'normal', boy: '72', en: '40', yukseklik: '3', kapasite: '100', trafik: '' }
  const BUYUK: Partial<JetGirdi> = { boy: '150', en: '100', kapasite: '500' }
  it.each([
    ['yaz', '20', 3231, 51840, 'alan', 20], ['kis', '20', 13007, 51840, 'alan', 20], ['yaz', '100', 16157, 51840, 'alan', 100], ['kis', '100', 65036, 65036, 'co', 100],
  ] as const)('72 × 40 × 3 m, 100 araç, %s, pay %%%s → CO %d, debi %d (%s)', (mevsim, pay, co, debi, belirleyen, arac) => {
    expect(tam({ ...OT, mevsim, pay })).toMatchObject({ debiCo: co, debi, belirleyen, aracSayisi: arac, debiAlan: 51840 })
  })
  it('örnek 1 yangın 86.400 m³/h, örnek 2 alan 270.000 ve yangın 450.000 m³/h; adet 6 ve 21', () => {
    for (const mevsim of ['yaz', 'kis']) {
      expect(tam({ ...OT, mod: 'duman', mevsim }).debi).toBe(86400)
      expect(tam({ ...OT, ...BUYUK, mevsim }).debi).toBe(270000)
      expect(tam({ ...OT, ...BUYUK, mod: 'duman', mevsim }).debi).toBe(450000)
      for (const mod of ['normal', 'duman']) {
        expect(jetOner(tam({ ...OT, mod, mevsim }), HESAP_VERISI).liste.map((m) => m.n)).toEqual([6, 6, 6])
        expect(jetOner(tam({ ...OT, ...BUYUK, mod, mevsim }), HESAP_VERISI).liste.map((m) => m.n)).toEqual([21, 21, 21])
      }
    }
  })
  it('pay boş, sıfır, harf ya da kaynağın alt ucundan (%3) küçükse hesap yok; %100 üstü sınır hatası', () => {
    for (const pay of ['', '0', 'abc', '-5', '2,9']) expect(jet({ ...OT, pay }), pay).toEqual({ hata: 'ha.jet-hata-pay' })
    for (const pay of ['3', '100']) expect(jet({ ...OT, pay }).hata).toBeUndefined()
    expect(jet({ ...OT, pay: '101' })).toEqual({ hata: 'ha.hata-sinir' })
    expect(tam({ pay: '' }).debiCo).toBe(11004)
  })
})
