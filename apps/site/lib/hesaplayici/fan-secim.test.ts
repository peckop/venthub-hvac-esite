import { describe, expect, it } from 'vitest'
import { PressureLoss } from '@/components/ds/data/basinc'
import { FanEgrisi, YETER_ORAN } from '@/components/ds/data/fanEgrisi'
import { MEKAN as MEKAN_METIN } from './fan-metin'
import { adaylar, capSira, CAPLAR, ELT, fanGucu, hatHesap, ihtiyac, kanalMi, MEKAN, mekanBul, n, OZEL_AMACLI_SERILER, sy, tipSira, UC, UST, yuzdeler, type FanAdaylari } from './fan-secim'
import { FAN_FIKSTUR } from './fan-secim.fikstur'
import type { FanCikis, FanSecimVeri } from './fan-tipler'
import { hatHesapla, VARSAYILAN_HAT, type HatSatiri } from './hesap'

/* Altın vektörler: şartname HS2-103; beklenen değerler çizimin kendi mantığıyla (`mantik.js` + DS formülleri, 29 Aralık)
 * ve `TASARIM-hesapla-arac-duzeltme-2026-12-29.md` §2 tablosuyla üretildi, tabloya birebir: SKU sırası ve çalışma noktası (q m³/h, p Pa). */
type Vektor = { ad: string; cikis: FanCikis; mekan: string; girdi: Record<string, string>; cap: string; HQ: number; P: number; kul: string | null; ilk: ReadonlyArray<readonly [sku: string, ad: string, q: number, p: number]> }
const VEKTOR: readonly Vektor[] = [
  { ad: 'banyo Ø125', cikis: 'kanal', mekan: 'banyo', girdi: {}, cap: '125', HQ: 85, P: 125, kul: 'banyo-tuvalet', ilk: [['VRT-16018', 'Vortice CA 125 V0 D', 92, 147], ['VRT-17171', 'Vortice Lineo 125 Quiet ES', 98, 167], ['VRT-17178', 'Vortice Lineo 125 ES', 104, 186]] },
  { ad: 'mutfak Ø125', cikis: 'kanal', mekan: 'mutfak', girdi: {}, cap: '125', HQ: 170, P: 150, kul: 'mutfak', ilk: [['VRT-17178', 'Vortice Lineo 125 ES', 167, 144], ['VRT-16018', 'Vortice CA 125 V0 D', 171, 151], ['VRT-16108', 'Vortice CA 125 MD', 206, 220]] } /* TSR-349 (OPS-1024): yeter oranı 0,98; Lineo 125 ES 167 m³/h verir (istenen 170, r = 0,982) ve artık yeter; çizimin r ≥ 1 tablosundan bilinçli fark (Recep kararı) */,
  { ad: 'oda Ø200', cikis: 'kanal', mekan: 'oda', girdi: { alan: '20', yuk: '2.7', deg: '6' }, cap: '200', HQ: 325, P: 130, kul: 'yasam-calisma-alani', ilk: [['VRT-17164', 'Vortice Lineo 200 Quiet', 336, 139], ['VRT-17180', 'Vortice Lineo 200', 341, 143], ['VRT-16276', 'Vortice CA-IL 200 QUIET ES', 352, 153]] },
  { ad: 'ev Ø160 (100 m², 2,7 m)', cikis: 'kanal', mekan: 'ev', girdi: { alan: '100', yuk: '2.7', deg: '0.5' }, cap: '160', HQ: 135, P: 125, kul: 'yasam-calisma-alani', ilk: [['VRT-17173', 'Vortice LINEO 160 QUIET ES', 146, 147], ['VRT-16275', 'Vortice CA-IL 160 QUIET ES', 147, 148], ['VRT-17163', 'Vortice LINEO 160 QUIET', 149, 153]] },
  { ad: 'depo Ø560 (200 m², 5 m)', cikis: 'kanal', mekan: 'depo', girdi: { alan: '200', yuk: '5', deg: '6' }, cap: '560', HQ: 6000, P: 165, kul: 'endustriyel-havalandirma', ilk: [['VRT-42110', 'Vortice VORTICEL MHP 564 T', 6155, 174], ['VRT-41227', 'Vortice VORTICEL A-E 500 T ES', 6000, 165], ['VRT-40616', 'Vortice VORTICEL EHP 564 M', 6008, 165]] },
  { ad: 'başka yer Ø200', cikis: 'kanal', mekan: 'baska', girdi: { alan: '20', yuk: '2.7', deg: '6' }, cap: '200', HQ: 325, P: 130, kul: null, ilk: [['VRT-17164', 'Vortice Lineo 200 Quiet', 336, 139], ['VRT-17180', 'Vortice Lineo 200', 341, 143], ['VRT-16276', 'Vortice CA-IL 200 QUIET ES', 352, 153]] },
  { ad: 'duvardan banyo', cikis: 'duvar', mekan: 'banyo', girdi: {}, cap: '100', HQ: 85, P: 10, kul: 'banyo-tuvalet', ilk: [['VRT-11211', 'Vortice PUNTO M 100/4” T', 87, 10], ['VRT-10941', 'Vortice MEX 100/4” LL 1S T HCS', 87, 10], ['VRT-11264', 'Vortice PUNTO EVO ME 100/4” LL T', 92, 12]] },
  { ad: 'duvardan mutfak', cikis: 'duvar', mekan: 'mutfak', girdi: {}, cap: '100', HQ: 170, P: 25, kul: 'mutfak', ilk: [['VRT-11411', 'Vortice PUNTO M 150/6” T', 188, 30], ['VRT-16121', 'Vortice CA 125 MD E W', 215, 40], ['VRT-11952', 'Vortice VORT QUADRO SUPER', 173, 26]] },
  { ad: 'duvardan oda', cikis: 'duvar', mekan: 'oda', girdi: { alan: '20', yuk: '2.7', deg: '6' }, cap: '100', HQ: 325, P: 95, kul: 'yasam-calisma-alani', ilk: [['VRT-16121', 'Vortice CA 125 MD E W', 332, 99], ['VRT-42207', 'Vortice VORTICEL A-E 252M', 409, 150], ['VRT-16200', 'Vortice CA 100 ES', 325, 95]] },
  { ad: 'duvardan ev', cikis: 'duvar', mekan: 'ev', girdi: { alan: '100', yuk: '2.7', deg: '0.5' }, cap: '100', HQ: 135, P: 20, kul: 'yasam-calisma-alani', ilk: [['VRT-12004', 'Vortice VORT PRESS HABITAT LL 45/135', 139, 21], ['VRT-11411', 'Vortice PUNTO M 150/6” T', 171, 32], ['VRT-11952', 'Vortice VORT QUADRO SUPER', 171, 32]] },
  { ad: 'duvardan depo (Ø100\'de uygun model yok)', cikis: 'duvar', mekan: 'depo', girdi: { alan: '200', yuk: '5', deg: '6' }, cap: '100', HQ: 6000, P: 31075, kul: 'endustriyel-havalandirma', ilk: [] },
  { ad: 'duvardan başka yer', cikis: 'duvar', mekan: 'baska', girdi: { alan: '20', yuk: '2.7', deg: '6' }, cap: '100', HQ: 325, P: 95, kul: null, ilk: [['VRT-16121', 'Vortice CA 125 MD E W', 332, 99], ['VRT-42207', 'Vortice VORTICEL A-E 252M', 409, 150], ['VRT-16200', 'Vortice CA 100 ES', 325, 95]] },
]

/** Çizimin hattı (`tablo.cjs`): kanalla dışarı = menfez, 10 m yuvarlak kanal (2 dirsek, 1 giriş/çıkış), panjur; duvardan dışarı = 0 m kanal (2 giriş/çıkış). */
const hatKur = (cikis: FanCikis, cap: string): HatSatiri[] => (cikis === 'kanal'
  ? [{ id: 1, tip: 'menfez' }, { id: 2, tip: 'yuvarlak', cap, boy: '10', dirsek: '2', te: '0', damper: '0', gc: '1' }, { id: 3, tip: 'panjur' }]
  : [{ id: 1, tip: 'yuvarlak', cap, boy: '0', dirsek: '0', te: '0', damper: '0', gc: '2' }])

/**
 * TSR-336: aynı hatların yeni kaybı (serbest çıkış ζ 1,0; sürtünme MVZ-42 §1.4). Yöntem formülü ayrı bir betikte elle çözüldü (kodun çıktısı değil).
 * Vektörün `P`si fan SEÇİMİNİN girdisidir (çizimin tablosu); o tablo değişmez, bu yüzden seçim o basınçla sınanır.
 */
const HAT_SONUC: Readonly<Record<string, readonly [P: number, yuz: readonly number[]]>> = {
  'banyo Ø125': [130, [46, 8, 46]], 'mutfak Ø125': [155, [38, 25, 37]], 'oda Ø200': [135, [44, 12, 44]], 'ev Ø160 (100 m², 2,7 m)': [125, [47, 7, 46]],
  'depo Ø560 (200 m², 5 m)': [180, [32, 36, 32]], 'başka yer Ø200': [135, [44, 12, 44]],
  'duvardan banyo': [10, [100]], 'duvardan mutfak': [40, [100]], 'duvardan oda': [140, [100]], 'duvardan ev': [25, [100]],
  'duvardan depo (Ø100\'de uygun model yok)': [46610, [100]], 'duvardan başka yer': [140, [100]],
}

const hesapla = (v: Vektor, veri: FanSecimVeri = FAN_FIKSTUR): { HQ: number | null; P: number; yuz: number[]; A: FanAdaylari | null } => {
  const I = ihtiyac({ mekan: v.mekan, yontem: MEKAN[v.mekan as keyof typeof MEKAN].debi ? 'kaynak' : 'degisim', ...v.girdi })
  const h = hatHesap(PressureLoss, hatKur(v.cikis, v.cap), I.HQ)
  return { HQ: I.HQ, P: h.P, yuz: h.satir.map((x) => x.yuz), A: I.HQ ? adaylar(FanEgrisi, veri, I.HQ, v.P, I.M.kul, v.cikis, v.cap) : null }
}
/** Fikstürden yalnız verilen SKU'lu modellerle veri seti (eğri ve uygunluk kaydı aynen). */
const altVeri = (...sku: string[]): FanSecimVeri => ({ ...FAN_FIKSTUR, model: FAN_FIKSTUR.model.filter((m) => sku.includes(m.s)) })
const SAYAC0 = { yetmez: 0, buyuk: 0, egrisiz: 0, kisa: 0, bak: 0, kayitsiz: 0 }

describe('girdi ayrıştırma ve sabitler (HS2-102)', () => {
  it('n: > 0 ya da null, virgül ondalık', () => {
    expect(n('1,5')).toBe(1.5)
    expect(n('20')).toBe(20)
    expect(n('0')).toBeNull()
    expect(n('-3')).toBeNull()
    expect(n('')).toBeNull()
    expect(n('abc')).toBeNull()
    expect(n(null)).toBeNull()
  })
  it('sy: ≥ 0 ya da 0', () => {
    expect(sy('2,5')).toBe(2.5)
    expect(sy('0')).toBe(0)
    expect(sy('-3')).toBe(0)
    expect(sy(null)).toBe(0)
    expect(sy('x')).toBe(0)
  })
  it('çap listesi 100…1250 (TSR-336: 280 ve 900 üstü eklendi), hat elemanları yedi tür, kanalMi yalnız yuvarlak ve dikdörtgen', () => {
    expect([...CAPLAR]).toEqual([100, 125, 150, 160, 200, 250, 280, 315, 355, 400, 450, 500, 560, 630, 710, 800, 900, 1000, 1120, 1250])
    expect([...ELT]).toEqual(['menfez', 'panjur', 'bdd', 'g4Filtre', 'aktifKarbon', 'elektrikliIsitici', 'davlumbaz'])
    expect(kanalMi({ tip: 'yuvarlak' })).toBe(true)
    expect(kanalMi({ tip: 'dikdortgen' })).toBe(true)
    expect(kanalMi({ tip: 'menfez' })).toBe(false)
  })
  it('seçim eşikleri: uygun üst sınırı 1,3, küçük uç %25', () => {
    expect(UST).toBe(1.3)
    expect(UC).toBe(0.25)
  })
})

describe('mekân tablosu ve başlangıç çapı (HS2-21, HS2-23)', () => {
  it('kaynaklı debi yalnız banyo (85) ve mutfakta; evde 0,5 hava değişimi; öteki mekânda kaynaklı değer yok', () => {
    expect(MEKAN.banyo.debi).toBe(85)
    expect(MEKAN.mutfak.debi).toBe(170)
    expect(MEKAN.ev.deg).toBe('0.5')
    expect(MEKAN.oda.debi).toBeUndefined()
    expect(MEKAN.depo.debi).toBeUndefined()
    expect(MEKAN.baska.kul).toBeNull()
    expect(MEKAN.banyo.kul).toBe('banyo-tuvalet')
    expect(MEKAN).toBe(MEKAN_METIN)
  })
  it('davlumbaz yönteminde debi yalnız kutudan gelir, hacimden hesaplanmaz (TSR-336)', () => {
    const s = { mekan: 'mutfak', yontem: 'davlumbaz', alan: '20', yuk: '2.7', deg: '6' }
    expect(ihtiyac(s)).toMatchObject({ Qh: null, HQ: null, kay: false })
    expect(ihtiyac({ ...s, hDebi: '1500' })).toMatchObject({ Qh: null, HQ: 1500 })
  })
  it('bilinmeyen ve prototip adlı mekân "Başka yer" olur', () => {
    expect(mekanBul('banyo').ad).toBe('Banyo, WC')
    expect(mekanBul('xyz')).toBe(MEKAN.baska)
    expect(mekanBul('constructor')).toBe(MEKAN.baska)
    expect(mekanBul(undefined)).toBe(MEKAN.baska)
  })
})

describe('ihtiyaç: kaynaklı debi ve hacimden debi (HS2-21, HS2-22)', () => {
  it('banyo, yöntem kaynak → 85 m³/h; mutfak → 170 m³/h', () => {
    expect(ihtiyac({ mekan: 'banyo', yontem: 'kaynak' }).HQ).toBe(85)
    expect(ihtiyac({ mekan: 'mutfak', yontem: 'kaynak' }).HQ).toBe(170)
  })
  it('oda 20 m², 2,7 m, 6 1/h → hacim 54, debi 325 (324 → 5 üst katı); virgüllü ondalık da çalışır', () => {
    const I = ihtiyac({ mekan: 'oda', yontem: 'degisim', alan: '20', yuk: '2,7', deg: '6' })
    expect(I.V).toBe(54)
    expect(I.Qo).toBe(325)
    expect(I.HQ).toBe(325)
    expect(I.kay).toBe(false)
  })
  it('evin tamamı 100 m², 2,7 m, 0,5 1/h → 135 m³/h; depo 200 m², 5 m, 6 1/h → 6.000 m³/h', () => {
    expect(ihtiyac({ mekan: 'ev', yontem: 'degisim', alan: '100', yuk: '2.7', deg: '0.5' }).HQ).toBe(135)
    expect(ihtiyac({ mekan: 'depo', yontem: 'degisim', alan: '200', yuk: '5', deg: '6' }).HQ).toBe(6000)
  })
  it('hat debisi kutusu doluysa o kullanılır; boş alan, boş debi → null (sonuç çıkmaz)', () => {
    expect(ihtiyac({ mekan: 'oda', yontem: 'degisim', alan: '20', yuk: '2.7', deg: '6', hDebi: '400' }).HQ).toBe(400)
    const bos = ihtiyac({ mekan: 'ev', yontem: 'degisim', alan: '', yuk: '2.7', deg: '0.5' })
    expect(bos.V).toBeNull()
    expect(bos.HQ).toBeNull()
  })
  it('kaynaklı debisi olmayan mekânda yöntem "kaynak" olsa da kaynak sayılmaz', () => {
    const I = ihtiyac({ mekan: 'oda', yontem: 'kaynak', alan: '20', yuk: '2.7', deg: '6' })
    expect(I.kay).toBe(false)
    expect(I.HQ).toBe(325)
  })
})

describe('yüzdeler: en büyük kalan yöntemi (HS2-52 / düzeltme kalemi 3)', () => {
  it('eşit üç pay 34 + 33 + 33 (kalan ilk sıraya)', () => {
    expect(yuzdeler([1, 1, 1])).toEqual([34, 33, 33])
  })
  it('toplamı sıfır ya da boş liste → sıfırlar', () => {
    expect(yuzdeler([0, 0])).toEqual([0, 0])
    expect(yuzdeler([])).toEqual([])
  })
  it('her girdide tam sayıların toplamı 100', () => {
    const listeler = [[1, 2, 3], [124.3, 0.1, 7.7], [5, 5, 5, 5, 5, 5, 5], [0.3333, 0.3333, 0.3334], [100], [46.2, 7.6, 46.2], [1e-3, 1e3, 7]]
    listeler.forEach((L) => {
      const y = yuzdeler(L)
      expect(y.reduce((a, b) => a + b, 0)).toBe(100)
      expect(y.every((x) => Number.isInteger(x) && x >= 0)).toBe(true)
    })
  })
})

describe('hatHesap: altın hatlar ve sitedeki hatHesapla ile karşılaştırma (HS2-99)', () => {
  VEKTOR.forEach((v) => it(`${v.ad}: debi, hat kaybı ve yüzdeler`, () => {
    const s = hesapla(v)
    expect(s.HQ).toBe(v.HQ)
    expect([s.P, s.yuz]).toEqual(HAT_SONUC[v.ad])
  }))
  const HATLAR: ReadonlyArray<readonly [string, HatSatiri[], number | null]> = [
    ['varsayılan hat, 325 m³/h', [...VARSAYILAN_HAT], 325],
    ['banyo Ø125, 85 m³/h', hatKur('kanal', '125'), 85],
    ['depo Ø200, 6.000 m³/h (hız uyarısı)', hatKur('kanal', '200'), 6000],
    ['duvardan Ø100', hatKur('duvar', '100'), 325],
    ['dikdörtgen kanal 300 × 200', [{ id: 1, tip: 'dikdortgen', a: '300', b: '200', boy: '8', dirsek: '1', te: '1', damper: '1', gc: '2' }, { id: 2, tip: 'g4Filtre' }], 500],
    ['geçersiz kanal (çap yok) ve davlumbaz', [{ id: 1, tip: 'yuvarlak', boy: '5' }, { id: 2, tip: 'davlumbaz' }, { id: 3, tip: 'dikdortgen', a: '300', boy: '5' }], 325],
    ['debi yok', [...VARSAYILAN_HAT], null],
  ]
  HATLAR.forEach(([ad, hat, Q]) => it(`hatHesap = hatHesapla: ${ad}`, () => {
    const a = hatHesap(PressureLoss, hat, Q), b = hatHesapla(hat, '', Q)
    expect(a.TOP).toBe(b.TOP)
    expect(a.P).toBe(b.topPa)
    expect(a.satir.map((x) => x.hizli)).toEqual(b.hizUyarisi)
    expect(a.satir.map((x) => x.hiz != null)).toEqual(hat.map((r, i) => kanalMi(r) && b.gecerli[i] === true))
  }))
  it('geçersiz kanal 0 Pa sayılır, hız yazılmaz', () => {
    const s = hatHesap(PressureLoss, [{ id: 1, tip: 'yuvarlak', boy: '5' }], 325)
    expect(s.TOP).toBe(0)
    expect(s.P).toBe(0)
    expect(s.satir[0]).toEqual({ yuz: 0, pay: 0, hiz: null, sinir: 8, hizli: false })
  })
  it('hız 8 m/s üstündeyse satır işaretlenir', () => {
    const s = hatHesap(PressureLoss, hatKur('kanal', '200'), 6000)
    expect(s.satir[1]?.hizli).toBe(true)
    expect(s.satir[1]?.hiz).toBeGreaterThan(8)
    expect(s.satir[0]?.hizli).toBe(false)
  })
})

describe('tipSira ve capSira (HS2-73)', () => {
  it('kanalla dışarı: kanal tipi 0, duvar tipi sona (2); duvardan dışarı: duvar tipi 0', () => {
    expect(tipSira({ y: 'kanal', d: 'duct-fans' }, 'kanal')).toBe(0)
    expect(tipSira({ y: 'duvar', d: 'bathroom-toilet-fans' }, 'kanal')).toBe(2)
    expect(tipSira({ y: 'duvar', d: 'bathroom-toilet-fans' }, 'duvar')).toBe(0)
    expect(tipSira({ y: 'kanal', d: 'duct-fans' }, 'duvar')).toBe(1)
  })
  it('URN-443: kanallı hatta kutulu, plug ve radyal kanal tipiyle birlikte öne geçer (0); çatı tipi ve çatı fanı sona (2); grubu belirsiz model öne alınmaz (1)', () => {
    expect(tipSira({ y: null, d: 'cabinet-fans' }, 'kanal')).toBe(0)
    expect(tipSira({ y: null, d: 'plug-fans' }, 'kanal')).toBe(0)
    expect(tipSira({ y: null, d: 'centrifugal-fans' }, 'kanal')).toBe(0)
    expect(tipSira({ y: 'cati', d: 'duct-fans' }, 'kanal')).toBe(2)
    expect(tipSira({ y: null, d: 'roof-fans' }, 'kanal')).toBe(2)
    expect(tipSira({ y: null, d: 'axial-industrial-fans' }, 'kanal')).toBe(1)
    /* duvardan dışarıda eski kural aynen: radyal, çatı ve duman egzoz öne geçmez */
    expect(tipSira({ y: null, d: 'smoke-exhaust-fans' }, 'duvar')).toBe(2)
    expect(tipSira({ y: null, d: 'centrifugal-fans' }, 'duvar')).toBe(2)
  })
  it('ağız çapı: eşit 0, başka 1, kayıt ya da hat çapı yok 2 (sayı ve metin karışık)', () => {
    expect(capSira({ c: 125 }, '125')).toBe(0)
    expect(capSira({ c: 160 }, '125')).toBe(1)
    expect(capSira({ c: null }, '125')).toBe(2)
    expect(capSira({ c: 125 }, null)).toBe(2)
    expect(capSira({ c: 125 }, undefined)).toBe(2)
    expect(capSira({ c: 125 }, 125)).toBe(0)
  })
})

describe('adaylar: altın vektörler, ilk üç öneri (HS2-103)', () => {
  VEKTOR.forEach((v) => it(`${v.ad}: ilk üç öneri ve çalışma noktası tabloyla birebir`, () => {
    const A = hesapla(v).A
    expect(A).not.toBeNull()
    const ilk = (A?.uygun ?? []).slice(0, 3).map((o) => [o.m.s, o.m.a, Math.round(o.k.x.q), Math.round(o.k.x.p ?? Number.NaN)])
    expect(ilk).toEqual(v.ilk.map((x) => [...x]))
    if (v.ilk.length === 0) expect(A?.nUygun).toBe(0)
  }))
  it('uygun kümesinde her modelin 0,98 ≤ r ≤ 1,3; sınırda 0,9 ≤ r < 0,98 (büyükten küçüğe); büyükte r > 1,3; sayaçlar tutarlı', () => {
    VEKTOR.forEach((v) => {
      const A = hesapla(v).A
      if (!A) throw new Error('aday yok: ' + v.ad)
      const duz = (L: FanAdaylari['uygun']) => L.flatMap((o) => [o, ...o.oteki])
      duz(A.uygun).forEach((o) => { expect(o.r).toBeGreaterThanOrEqual(YETER_ORAN - 1e-6); expect(o.r).toBeLessThanOrEqual(1.3) })
      duz(A.sinir).forEach((o) => { expect(o.r).toBeGreaterThanOrEqual(0.9); expect(o.r).toBeLessThan(YETER_ORAN - 1e-6) })
      duz(A.buyuk).forEach((o) => expect(o.r).toBeGreaterThan(1.3))
      expect(duz(A.uygun).length).toBe(A.nUygun)
      expect(duz(A.sinir).length).toBe(A.nSinir)
      expect(duz(A.buyuk).length).toBe(A.say.buyuk)
    })
  })
  it('üç kümede de seri satırları aynı sıra anahtarıyla dizilir: tip → ağız → küçük uç → r → kayıt durumu (URN-443)', () => {
    /* Not: HS2-75 "sinir r büyükten küçüğe" der; çizimin kodunda (`mantik.js` 77) ön sıralama `seri` içindeki ortak sıralamayla ezilir, sonuç bu anahtardır. */
    const anahtar = (o: { ts: number; cs: number; us: number; ks: number; r: number }): number[] => [o.ts, o.cs, o.us, o.r, o.ks]
    const kucukMu = (x: number[], y: number[]): number => { for (let i = 0; i < x.length; i++) { const f = (x[i] ?? 0) - (y[i] ?? 0); if (f !== 0) return f } return 0 }
    VEKTOR.forEach((v) => {
      const A = hesapla(v).A
      if (!A) throw new Error('aday yok: ' + v.ad)
      for (const L of [A.uygun, A.sinir, A.buyuk]) { const a = L.map(anahtar); expect(a).toEqual([...a].sort(kucukMu)) }
    })
  })
  it('her seriden yalnız bir satır; kalan modeller "oteki" listesinde', () => {
    const A = hesapla(VEKTOR[2] as Vektor).A
    const seriler = (A?.uygun ?? []).map((o) => o.m.f)
    expect(new Set(seriler).size).toBe(seriler.length)
    expect((A?.uygun ?? []).every((o) => o.oteki.every((x) => x.m.f === o.m.f))).toBe(true)
  })
})

describe('adaylar: sıra kuralları (HS2-73, HS2-74, HS2-75)', () => {
  const MUTFAK = VEKTOR[1] as Vektor
  it('küçük uç: eğrisinin %25 altında çalışan model, daha yakın r\'ye rağmen ağız çapı eşitlerin sonuna gider', () => {
    /* VRT-17165 Lineo 250 Quiet r 1,06 ama debisi modelin en yüksek debisinin %25'inden az; VRT-17146 Lineo 150 r 1,09 */
    const A = hesapla(MUTFAK, altVeri('VRT-16018', 'VRT-16108', 'VRT-17183', 'VRT-17146', 'VRT-17165')).A
    expect((A?.uygun ?? []).map((o) => o.m.s)).toEqual(['VRT-16018', 'VRT-16108', 'VRT-17183', 'VRT-17146', 'VRT-17165'])
    const kucuk = (A?.uygun ?? []).find((o) => o.m.s === 'VRT-17165')
    expect(kucuk?.us).toBe(1)
    expect(kucuk?.pay).toBeLessThan(UC)
    expect(kucuk?.cs).toBe(1)
    const yakin = (A?.uygun ?? []).find((o) => o.m.s === 'VRT-17146')
    expect(yakin?.us).toBe(0)
    expect(kucuk?.r).toBeLessThan(yakin?.r ?? 0)
  })
  it('ağız çapı hat çapına eşit olan (cs 0), daha yakın r\'ye rağmen başka çaplının önüne geçer', () => {
    const A = hesapla(MUTFAK, altVeri('VRT-16108', 'VRT-17183')).A
    const s = A?.uygun ?? []
    expect(s.map((o) => o.m.s)).toEqual(['VRT-16108', 'VRT-17183'])
    expect(s[0]?.cs).toBe(0)
    expect(s[1]?.cs).toBe(1)
    expect(s[1]?.r).toBeLessThan(s[0]?.r ?? 0)
  })
  it('çatı tipi, daha yakın r\'ye rağmen kanal tipinin arkasında kalır, listeden çıkmaz; duman egzoz fanı genel öneriden ve sayaçlardan çıkar (URN-443)', () => {
    const baska = VEKTOR[5] as Vektor
    const A = hesapla(baska, altVeri('VRT-16187', 'VRT-15160', 'VRT-17164')).A
    const s = A?.uygun ?? []
    expect(s.map((o) => o.m.s)).toEqual(['VRT-17164', 'VRT-16187'])
    expect(s.map((o) => o.ts)).toEqual([0, 2])
    expect(s[1]?.r).toBeLessThan(s[0]?.r ?? 0)
    expect(FAN_FIKSTUR.model.find((m) => m.s === 'VRT-15160')?.d).toBe('smoke-exhaust-fans')
    expect(A?.say.bak).toBe(2)
  })
  it('URN-443: ticari davlumbazda yalnız belgesi olan seri (QBK SAL KC EVO) önerilir, kayıtsız notu üretilmez; öteki seriler ve özel amaçlı seriler genel öneride yok', () => {
    const m = (s: string, f: string, d: string, e: number) => ({ s, a: s, f, d, c: null, y: null, e, k: null, lp: null })
    const veri: FanSecimVeri = {
      model: [m('QBK', 'vortice-vort-qbk-sal-kc-evo', 'centrifugal-fans', 0), m('DIGER', 'baska-seri', 'centrifugal-fans', 0), m('HEAT', 'vortice-heatmaster-f400', 'roof-fans', 0), m('CRC', 'vortice-vorticent-crc-a', 'centrifugal-fans', 0)],
      egri: [[[[[0, 200], [400, 0]], null]]],
      kullanim: {},
    }
    const dav = adaylar(FanEgrisi, veri, 170, 100, 'ticari-mutfak', 'kanal', '280')
    expect((dav?.uygun ?? []).map((o) => o.m.s)).toEqual(['QBK'])
    expect(dav?.say.kayitsiz).toBe(0)
    expect(dav?.say.bak).toBe(1)
    const genel = adaylar(FanEgrisi, veri, 170, 100, null, 'kanal', '280')
    expect((genel?.uygun ?? []).map((o) => o.m.s).sort()).toEqual(['DIGER', 'QBK'])
  })
  it('URN-443 (OPS sınavı): özel amaçlı seriler (duman, radon kanal, sığınak ünitesi) genel öneriden çıkar; 18.000 m³/h 160 Pa kanallı hatta radyal NIMUS 501 plug KENTALFAN 630 T4\'ün önünde kalır (ikisi de tip 0, r küçük olan önce)', () => {
    const m = (s: string, f: string, d: string, e: number) => ({ s, a: s, f, d, c: null, y: null, e, k: null, lp: null })
    const veri: FanSecimVeri = {
      model: [
        m('KENTAL', 'avens-plug-fanlar', 'plug-fans', 0), m('NIMUS501', 'avens-nimus', 'centrifugal-fans', 1),
        m('RADON', 'vortice-radon-range-circular', 'duct-fans', 2), m('BVU', 'avens-siginak-havalandirma-uniteleri', 'plug-fans', 2), m('HEAT', 'vortice-heatmaster-f400', 'roof-fans', 2),
      ],
      egri: [[[[[0, 1378], [21183, 235], [22538, 4]], null]], [[[[0, 3279], [15054, 1427], [18817, 29]], null]], [[[[0, 3279], [15054, 1427], [18817, 29]], null]]],
      kullanim: {},
    }
    const A = adaylar(FanEgrisi, veri, 18000, 160, null, 'kanal', null)
    const sira = (A?.uygun ?? []).map((o) => o.m.s)
    expect(sira).not.toContain('RADON')
    expect(sira).not.toContain('BVU')
    expect(sira).not.toContain('HEAT')
    expect(sira.slice(0, 2)).toEqual(['NIMUS501', 'KENTAL'])
    expect((A?.uygun ?? []).slice(0, 2).map((o) => o.ts)).toEqual([0, 0])
  })
  it('URN-443: kanalla çıkışta ağzı kayıtlı olmayan grup (radyal) çap sırasında geri itilmez; duvardan çıkışta eski kural', () => {
    const kanal = { s: 'KANAL', a: 'KANAL', f: 'seri-k', d: 'duct-fans', c: 100, y: 'kanal' as const, e: 0, k: null, lp: null }
    const radyal = { s: 'RADYAL', a: 'RADYAL', f: 'seri-r', d: 'centrifugal-fans', c: null, y: null, e: 1, k: null, lp: null }
    const veri: FanSecimVeri = { model: [kanal, radyal], egri: [[[[[0, 200], [400, 0]], null]], [[[[0, 300], [500, 0]], null]]], kullanim: {} }
    const A = adaylar(FanEgrisi, veri, 170, 100, null, 'kanal', '280')
    const sira = (A?.uygun ?? []).map((o) => [o.m.s, o.ts, o.cs])
    expect(sira.find((x) => x[0] === 'RADYAL')).toEqual(['RADYAL', 0, 0])
    expect(sira.find((x) => x[0] === 'KANAL')).toEqual(['KANAL', 0, 1])
    expect(sira[0]?.[0]).toBe(A?.uygun.slice().sort((a, b) => a.cs - b.cs || a.r - b.r)[0]?.m.s)
    const duvar = adaylar(FanEgrisi, veri, 170, 100, null, 'duvar', '280')
    expect((duvar?.uygun ?? []).find((o) => o.m.s === 'RADYAL')?.cs).toBe(2)
  })
  it('URN-443: duman egzoz fanı hiçbir kümede önerilmez; mekân kaydı eksikliği modeli geri itmez (r önce, kayıt yalnız eşit r\'de)', () => {
    const tumu = (A: FanAdaylari | null) => [...(A?.uygun ?? []), ...(A?.sinir ?? []), ...(A?.buyuk ?? [])].flatMap((o) => [o, ...o.oteki])
    for (const v of VEKTOR) expect(tumu(hesapla(v).A).some((o) => o.m.d === 'smoke-exhaust-fans'), v.ad).toBe(false)
    /* aynı çalışma noktası, aynı tip: kayıtlı olan yalnız eşit r'de öne geçer */
    const m = (s: string, f: string) => ({ s, a: s, f, d: 'duct-fans', c: 125, y: 'kanal' as const, e: 0, k: null, lp: null })
    const veri: FanSecimVeri = { model: [m('KAYITSIZ', 'seri-a'), m('KAYITLI', 'seri-b')], egri: [[[[[0, 200], [400, 0]], null]]], kullanim: { 'seri-b': { mutfak: ['evet', ''] } } }
    const sira = (adaylar(FanEgrisi, veri, 170, 100, 'mutfak', 'kanal', '125')?.uygun ?? []).map((o) => o.m.s)
    expect(sira).toEqual(['KAYITLI', 'KAYITSIZ'])
  })
  it('mekân süzgeci (OPS kararı 29 Aralık): kaydı YOK seri elenmez, işaretlenir; kaydı olup evet/koşullu değilse (teyit, hayır) ELENİR; "Başka yer"de süzgeç yok', () => {
    const duz = (A: FanAdaylari | null) => (A?.uygun ?? []).flatMap((o) => [o, ...o.oteki])
    /* URN-443: CA-RM 100 ES (radon kanal) özel amaçlıdır, banyo önerisinde yoktur; kaydı olmayan başka bir seri listelenir ve işaretlidir */
    const banyo = hesapla(VEKTOR[0] as Vektor).A
    expect(duz(banyo).map((o) => o.m.s)).not.toContain('VRT-16277')
    const kayitsiz = duz(banyo).find((o) => o.ks === 1)
    expect(kayitsiz?.ks).toBe(1)
    expect(kayitsiz?.uyg).toBeNull()
    expect(banyo?.say.kayitsiz).toBeGreaterThan(0)
    /* kayıtlı "evet" satırı işaretsizdir */
    expect(duz(banyo).find((o) => o.m.s === 'VRT-16018')?.ks).toBe(0)
    /* CA-IL Quiet ES serisinin mutfak kaydı "teyit": kaydı VAR ve evet/koşullu değil → elenir (kayıtsız sayılmaz) */
    const mutfak = hesapla(VEKTOR[1] as Vektor).A
    expect(duz(mutfak).map((o) => o.m.s)).not.toContain('VRT-16275')
    /* süzgeç yoksa her model değerlendirilir ve kayıtsız sayacı sıfırdır */
    const suzsuz = adaylar(FanEgrisi, FAN_FIKSTUR, 85, 125, null, 'kanal', '125')
    expect(duz(suzsuz)).toContainEqual(expect.objectContaining({ ks: 0 }))
    expect(suzsuz?.say.bak).toBe(FAN_FIKSTUR.model.filter((m) => m.d !== 'smoke-exhaust-fans' && !OZEL_AMACLI_SERILER.has(m.f)).length)
    expect(suzsuz?.say.kayitsiz).toBe(0)
    expect(banyo?.say.bak).toBeLessThanOrEqual(FAN_FIKSTUR.model.length)
  })
  it('sıra: tip → ağız → küçük uç → r → kayıt durumu (URN-443); kayıtsız seri r daha yakınsa kayıtlıdan ÖNCE gelir, kayıt eksikliği modeli geri itmez', () => {
    const m = (s: string, f: string, e: number) => ({ s, a: s, f, d: 'duct-fans', c: 125, y: 'kanal' as const, e, k: null, lp: null })
    /* iki eğri: A hedefe daha yakın (kayıtsız), B biraz uzak (kayıtlı) */
    const veri: FanSecimVeri = {
      model: [m('KAYITSIZ', 'seri-a', 0), m('KAYITLI', 'seri-b', 1)],
      egri: [[[[[0, 200], [400, 0]], null]], [[[[0, 260], [500, 0]], null]]],
      kullanim: { 'seri-b': { mutfak: ['evet', ''] } },
    }
    const A = adaylar(FanEgrisi, veri, 170, 100, 'mutfak', 'kanal', '125')
    const sira = (A?.uygun ?? []).map((o): [string, number, number] => [o.m.s, o.ks, Math.round(o.r * 100)])
    expect(sira.map((x) => x[0])).toEqual(['KAYITSIZ', 'KAYITLI'])
    expect(sira.map((x) => x[1])).toEqual([1, 0])
    const KAYITSIZ_R = sira[0]?.[2] ?? 0, KAYITLI_R = sira[1]?.[2] ?? 0
    expect(KAYITSIZ_R).toBeLessThan(KAYITLI_R)
  })
  it('çalışma noktası kaydı: kademe sırası, eşleşen mekân kaydı', () => {
    const A = hesapla(VEKTOR[0] as Vektor).A
    const o = A?.uygun[0]
    expect(o?.m.s).toBe('VRT-16018')
    expect(o?.uyg?.[0]).toBe('evet')
    expect(o?.k.i).toBeGreaterThanOrEqual(0)
  })
})

describe('adaylar: eğri hataları ve sayaçlar (HS2-71, HS2-79, HS2-104)', () => {
  const DEPO200 = (): { Q: number; P: number } => {
    /* Çizimin tablosundaki basınç: eğri hata yolları bu noktada tanımlıdır (hattın bugünkü kaybı 5.080 Pa, aşağıda) */
    return { Q: 6000, P: 4295 }
  }
  it('depo Ø200: hat 5.080 Pa', () => {
    expect(hatHesap(PressureLoss, hatKur('kanal', '200'), 6000).P).toBe(5080)
  })
  it('eğrisi hattı son noktada hâlâ kesmeyen model (SEAT 15 · 950 d/dk, hat 4.295 Pa) önerilmez ve "kısa" sayısına girer', () => {
    const { Q, P } = DEPO200()
    const A = adaylar(FanEgrisi, altVeri('SEA-51151000'), Q, P, null, 'kanal', '200')
    expect(A?.uygun).toEqual([])
    expect(A?.nUygun).toBe(0)
    expect(A?.sinir).toEqual([])
    expect(A?.buyuk).toEqual([])
    expect(A?.say).toEqual({ ...SAYAC0, kisa: 1, bak: 1 })
  })
  it('eğrisi ilk noktada hat üstünde başlayan model (NIC AT 18/13: çalışma noktası yok) "kısa" sayısına girer, "eğrisiz"e değil', () => {
    const { Q, P } = DEPO200()
    const A = adaylar(FanEgrisi, altVeri('NIC-11939'), Q, P, null, 'kanal', '200')
    expect(A?.nUygun).toBe(0)
    expect(A?.say).toEqual({ ...SAYAC0, kisa: 1, bak: 1 })
  })
  it('Slimroof 500 T ES (TSR-312: eğrisi hat direncinin ötesinde başlıyordu, depo Ø200, 4.295 Pa) hiçbir kümede önerilmez', () => {
    const { Q, P } = DEPO200()
    const A = adaylar(FanEgrisi, altVeri('VRT-15278'), Q, P, null, 'kanal', '200')
    expect(A?.uygun).toEqual([])
    expect(A?.sinir).toEqual([])
    expect(A?.buyuk).toEqual([])
    expect(A?.say.bak).toBe(1)
    expect(A?.say.yetmez).toBe(1)
  })
  it('depo Ø200 (4.295 Pa): hiçbir model uygun çıkmaz (çizim: "Ø200\'de hiç model yok, Ø560 öneriliyor")', () => {
    const { Q, P } = DEPO200()
    expect(adaylar(FanEgrisi, FAN_FIKSTUR, Q, P, 'endustriyel-havalandirma', 'kanal', '200')?.nUygun).toBe(0)
  })
  it('eğrisiz model önerilmez ve "eğrisiz" sayısına girer; elenen değil, sayılır', () => {
    const A = adaylar(FanEgrisi, altVeri('AVE-1200'), 325, 130, null, 'kanal', '200')
    expect(A?.uygun).toEqual([])
    expect(A?.say).toEqual({ ...SAYAC0, egrisiz: 1, bak: 1 })
  })
  it('eğri kaydı olmayan kimlik (bozuk veri) eğrisiz sayılır, hata atmaz', () => {
    const [m] = FAN_FIKSTUR.model
    if (!m) throw new Error('fikstür boş')
    const bozuk: FanSecimVeri = { model: [{ ...m, e: 9999 }], egri: FAN_FIKSTUR.egri, kullanim: FAN_FIKSTUR.kullanim }
    expect(adaylar(FanEgrisi, bozuk, 325, 130, null, 'kanal', '200')?.say).toEqual({ ...SAYAC0, egrisiz: 1, bak: 1 })
  })
  it('aynı eğriyi paylaşan modeller çalışma noktasını bir kez hesaplar', () => {
    let cagri = 0
    const sayan = { calismaNoktasi: (...a: Parameters<typeof FanEgrisi.calismaNoktasi>) => { cagri++; return FanEgrisi.calismaNoktasi(...a) } }
    const m = FAN_FIKSTUR.model.find((x) => x.e != null)
    if (!m) throw new Error('fikstürde eğrili model yok')
    const veri: FanSecimVeri = { model: [m,{ ...m, s: 'KOPYA-1' }, { ...m, s: 'KOPYA-2' }], egri: FAN_FIKSTUR.egri, kullanim: FAN_FIKSTUR.kullanim }
    adaylar(sayan, veri, 325, 130, null, 'kanal', '200')
    expect(cagri).toBe(1)
  })
  it('debi ya da basınç geçersizse null: 0, negatif, NaN', () => {
    expect(adaylar(FanEgrisi, FAN_FIKSTUR, 0, 130, null, 'kanal', '200')).toBeNull()
    expect(adaylar(FanEgrisi, FAN_FIKSTUR, Number.NaN, 130, null, 'kanal', '200')).toBeNull()
    expect(adaylar(FanEgrisi, FAN_FIKSTUR, 325, -1, null, 'kanal', '200')).toBeNull()
    expect(adaylar(FanEgrisi, FAN_FIKSTUR, 325, Number.NaN, null, 'kanal', '200')).toBeNull()
  })
  it('model listesi boşsa sonuç boş, sayaçlar sıfır', () => {
    const A = adaylar(FanEgrisi, { model: [], egri: [], kullanim: {} }, 325, 130, null, 'kanal', '200')
    expect(A).toEqual({ uygun: [], nUygun: 0, sinir: [], nSinir: 0, buyuk: [], say: SAYAC0 })
  })
})

describe('fanGucu: kartın güç satırı (HS2-77, HS2-112)', () => {
  it('güç eğrisi kayıtlı modelde çalışma debisindeki değeri doğrusal aradeğerle verir', () => {
    const A = hesapla(VEKTOR[1] as Vektor).A
    const o = A?.uygun.find((x) => x.m.s === 'VRT-16018')
    if (!o) throw new Error('öneri yok')
    expect(o.m.s).toBe('VRT-16018')
    /* kaynak güç noktaları: 164 m³/h → 49 W, 191 m³/h → 50,2 W; çalışma debisi 170,69 m³/h → 49 + 1,2 × (170,69 − 164) / 27 */
    const w = fanGucu(FAN_FIKSTUR, o)
    expect(w).not.toBeNull()
    expect(w ?? 0).toBeCloseTo(49 + 1.2 * (o.k.x.q - 164) / 27, 6)
    expect(w ?? 0).toBeGreaterThan(49)
    expect(w ?? 0).toBeLessThan(50.2)
  })
  it('güç eğrisi kayıtsızsa null', () => {
    const A = hesapla(VEKTOR[1] as Vektor).A
    const o = A?.uygun.find((s) => s.m.s === 'VRT-16108')
    if (!o) throw new Error('öneri yok')
    expect(fanGucu(FAN_FIKSTUR, o)).toBeNull()
  })
})
