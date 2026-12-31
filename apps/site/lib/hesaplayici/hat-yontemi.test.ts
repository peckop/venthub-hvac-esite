import { describe, expect, it } from 'vitest'
import { PressureLoss } from '@/components/ds/data/basinc'
import { hatHesap } from './fan-secim'
import { MEKAN_TURLERI, MENFEZ_BOYLARI } from './hat-veri'
import { capSec, gerekenCap, gresCapSec, kanalDirenci, menfezDegerlendir, menfezNoktasi, menfezSec, odaSesi } from './hat-yontemi'
import type { HatSatiri } from './hesap'

/**
 * TSR-336 kabulü: MVZ-42 yönteminin (`hesap-yontemi-menfez-kanal-2026-12-31.md` §3) çözülmüş üç örneği. Beklenen sayıların HEPSİ o belgedeki
 * elle çözümden gelir; kodun ürettiği sayı buraya yazılmaz. Uzunluk ve parça sayıları örneğin varsayımıdır. Dış panjur ve filtre toplama katılmaz.
 */
const kritikYol = (hat: readonly HatSatiri[], Q: number): number => hatHesap(PressureLoss, hat, Q).TOP / 1.15 /* emniyet payı belgede yok */
/** Belge toplamı bir ondalığa yuvarlanmış kalemlerden kurar (5,5 + 5,9 + 3,5 + 3,0 + 5,0 = 22,9); yuvarlanmamış toplam bundan en çok 0,1 Pa ayrılır. */
const yakin = (x: number, belge: number, tam: number): void => {
  expect(Math.abs(x - belge)).toBeLessThan(0.1)
  expect(Math.round(x)).toBe(tam)
}
const kanal = (o: Partial<HatSatiri>): HatSatiri => ({ id: 2, tip: 'yuvarlak', boy: '0', dirsek: '0', te: '0', damper: '0', gc: '0', ...o })
const boyBul = (id: string) => {
  const b = MENFEZ_BOYLARI.find((x) => x.id === id)
  if (!b) throw new Error('boy yok')
  return b
}

describe('örnek 1: özel ofis 20 m² × 2,7 m, 325 m³/h', () => {
  const T = MEKAN_TURLERI['ozel-ofis']
  const m = menfezSec({ Q: 325, hedef: T.hedef, V: 54, tavan: 2.7 })
  it('1 menfez 500×300; serbest alan hızı 2,10 m/s, 5,5 Pa, LWA 21 dB(A)', () => {
    expect(m).toMatchObject({ n: 1, boy: { id: '500x300' }, uygun: true })
    expect(m.vk).toBeCloseTo(2.1, 2)
    expect(m.dp).toBeCloseTo(5.5, 5)
    expect(m.lw).toBeCloseTo(21, 5)
  })
  it('odada menfez sesi 15,7 dB(A), hedef 35', () => {
    expect(T.hedef).toBe(35)
    expect(m.oda).toBeCloseTo(15.7, 1)
  })
  it('gereken çap 188 mm → Ø200; 2,87 m/s, 0,59 Pa/m', () => {
    expect(gerekenCap(325)).toBeCloseTo(188, 0)
    expect(capSec(325, T.kol)).toEqual({ cap: 200, yeter: true })
    const k = kanalDirenci(325, 200)
    expect(k.hiz).toBeCloseTo(2.87, 2)
    expect(k.R).toBeCloseTo(0.593, 3)
    expect(kanalDirenci(325, 160).R).toBeCloseTo(1.76, 2)
  })
  it('kritik yol 22,9 Pa', () => {
    const hat: HatSatiri[] = [{ id: 1, tip: 'menfez', pa: m.dp }, kanal({ cap: '200', boy: '10', dirsek: '2', damper: '1', gc: '1' })]
    yakin(kritikYol(hat, 325), 22.9, 23)
  })
})

describe('örnek 2: açık ofis 200 m² × 4 m, 4.800 m³/h', () => {
  const T = MEKAN_TURLERI['acik-ofis']
  const m = menfezSec({ Q: 4800, hedef: T.hedef, V: 800, tavan: 4, yanki: 0.6 })
  it('1 menfez katalog üst ucunu aşar; 2 menfez 595×595: 2,09 m/s, 4 Pa, LWA 28 dB(A)', () => {
    expect(menfezNoktasi(boyBul('595x595'), 4800)).toBeNull()
    expect(m).toMatchObject({ n: 2, q: 2400, boy: { id: '595x595' }, dp: 4, lw: 28, uygun: true })
    expect(m.vk).toBeCloseTo(2.09, 2)
  })
  it('menfezin altında oturan kişide 14,8 dB(A), hedef 40', () => {
    expect(T.hedef).toBe(40)
    expect(m.oda).toBeCloseTo(14.8, 1)
  })
  it('kol Ø400 (396 mm; 5,31 m/s; 0,76 Pa/m), ana Ø560 (515 mm; 5,41 m/s; 0,53 Pa/m)', () => {
    expect(gerekenCap(2400)).toBeCloseTo(396, 0)
    expect(gerekenCap(4800)).toBeCloseTo(515, 0)
    expect(capSec(2400, T.kol).cap).toBe(400)
    expect(capSec(4800, T.ana).cap).toBe(560)
    expect(kanalDirenci(2400, 400).hiz).toBeCloseTo(5.31, 2)
    expect(kanalDirenci(2400, 400).R).toBeCloseTo(0.762, 3)
    expect(kanalDirenci(4800, 560).hiz).toBeCloseTo(5.41, 2)
    expect(kanalDirenci(4800, 560).R).toBeCloseTo(0.527, 3)
  })
  it('kritik yol 74,2 Pa: kolların yalnız biri toplanır', () => {
    const hat: HatSatiri[] = [
      { id: 1, tip: 'menfez', pa: m.dp },
      kanal({ id: 3, cap: '400', boy: '6', dirsek: '1', te: '1', damper: '1', debi: 2400 }),
      kanal({ cap: '560', boy: '15', dirsek: '2', gc: '1' }),
    ]
    yakin(kritikYol(hat, 4800), 74.2, 74)
  })
})

describe('örnek 3: ticari mutfak davlumbazı 1.500 m³/h', () => {
  it('çap hız bandından Ø280 (6,77 m/s, 1,85 Pa/m); eşit sürtünme Ø355 verirdi', () => {
    expect(gresCapSec(1500)).toEqual({ cap: 280, yeter: true })
    expect(kanalDirenci(1500, 280).hiz).toBeCloseTo(6.77, 2)
    expect(kanalDirenci(1500, 280).R).toBeCloseTo(1.85, 2)
    expect(capSec(1500, 8).cap).toBe(355)
  })
  it('12 m, 3 dirsek: 78,6 Pa (filtre ve davlumbaz hariç); Ø355 ile 28,7 Pa', () => {
    const yol = (cap: string) => kritikYol([kanal({ cap, boy: '12', dirsek: '3', gc: '1' })], 1500)
    yakin(yol('280'), 78.6, 79)
    yakin(yol('355'), 28.7, 29)
  })
  it('mutfakta menfez yoktur, hedef 45 dB(A)', () => {
    expect(MEKAN_TURLERI['ticari-mutfak']).toMatchObject({ gres: true, hedef: 45 })
  })
})

describe('menfez tablosu ve seçim zinciri', () => {
  it('her satırın kaynağı vardır, debiye göre artar', () => {
    for (const b of MENFEZ_BOYLARI) {
      b.noktalar.forEach((x, i) => {
        expect(x.kaynak.length).toBeGreaterThan(10)
        const o = b.noktalar[i - 1]
        if (o) expect(x.q > o.q && x.dp > o.dp && x.lw > o.lw).toBe(true)
      })
    }
  })
  it('tablonun altındaki debide kayıp debinin karesiyle azalır', () => {
    expect(menfezNoktasi(boyBul('595x595'), 800)?.dp).toBeCloseTo(0.5, 5)
  })
  it('önce boyut büyür, sonra adet: 500 m³/h tek büyük menfezle çözülür', () => {
    expect(menfezSec({ Q: 500, hedef: 35, V: 80, tavan: 2.7 })).toMatchObject({ n: 1, boy: { id: '595x595' } })
  })
  it('hedef sıkılaşınca adet azalmaz', () => {
    const adet = (hedef: number) => menfezSec({ Q: 9000, hedef, V: 1500, tavan: 4 }).n
    expect(adet(30)).toBeGreaterThan(adet(40))
  })
  it('elle küçük adet verilirse sonuç hesaplanır ama uygun sayılmaz', () => {
    const m = menfezDegerlendir({ Q: 4800, hedef: 40, V: 800, tavan: 4, n: 1, boy: boyBul('595x595') })
    expect(m.uygun).toBe(false)
    expect(m.dp).toBeCloseTo(12 * (4800 / 4200) ** 2, 5)
  })
  it('oda hacmi bilinmiyorsa oda sesi yazılmaz, menfez yine seçilir', () => {
    expect(menfezSec({ Q: 85, hedef: null, V: null, tavan: null })).toMatchObject({ n: 1, oda: null, uygun: true })
  })
  it('çok büyük debide döngü biter ve uygun değil der', () => {
    expect(menfezSec({ Q: 1_000_000, hedef: 35, V: 1000, tavan: 4 }).uygun).toBe(false)
  })
  it('yankı süresi yansıyan alanda sadeleşir: 0,5 yerine 0,6 s sonucu 1 dB’den az değiştirir', () => {
    const s = (yanki: number) => odaSesi({ lw: 28, n: 2, V: 800, tavan: 4, yanki })
    expect(Math.abs(s(0.5) - s(0.6))).toBeLessThan(1)
  })
})

describe('çap seçimi', () => {
  it('hız sınırı aşılırsa çap büyür', () => {
    expect(capSec(150, 100).cap).toBe(160)
    expect(kanalDirenci(4800, capSec(4800, 4).cap).hiz).toBeLessThanOrEqual(4)
  })
  it('en büyük standart çap yetmiyorsa sessizce geçilmez', () => {
    expect(capSec(200_000, 8)).toEqual({ cap: 1250, yeter: false })
  })
  it('gres kanalı hiçbir debide 2,5 m/s altına inmez', () => {
    for (const q of [200, 400, 900, 1500, 3000, 8000, 20_000]) expect(kanalDirenci(q, gresCapSec(q).cap).hiz).toBeGreaterThanOrEqual(2.5)
  })
})
