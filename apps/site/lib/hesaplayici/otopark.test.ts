// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { jet } from './hesap'
import {
  adaylar, anaFan, debiHesabi, egzozHatti, havaYolu, itkiAdedi, jetOner, kapasiteSigmaz, kapsama, kapsamaYuzdesi, secimDebisi, yakinSaft, yeniFan, yonetmelikEsigiAsildi, yonler,
  EN_COK_FAN, type AnaFanModeli, type KatPlani,
} from './otopark'
import { icinde, katAlani, kolonlar, paylaIcinde, parkYerleri, rampaKutusu, tasi, varsayilanSaftlar, yonVektoru, type Fan, type Kat } from './otopark-geometri'
import { aralik } from './hesap'
import { HESAP_VERISI } from './veri'

/**
 * TSR-332 saf hesap. Altın değerler şartnameden (HS3-141…HS3-147: onaylı örneğin hesap bölümü ile sitenin jet() işlevi aynı girdiyle koşuldu).
 * TSR-340: saatlik hareket yerine kapasite × pay; altın değerler 100 araç hareketiyle üretildiği için burada pay %100'dür (ekranın hazır değeri %20, `tunel.test.ts`).
 * Ana fan listesi TEST verisidir (HS3-193 canlı değerlerinin kıyas kopyası); üretim kodu listeyi katalogdan okur.
 */
const plan = (o: Partial<Kat> = {}, C = 100, pay = 100): KatPlani => {
  const kat: Kat = { sekil: 'dik', W: 72, B: 40, k1: 18, k2: 26, H: 3, kolon: 8, rampa: 'sa', ...o }
  return { kat, saft: varsayilanSaftlar(kat), trafik: { kapasite: C, pay, mevsim: 'yaz' } }
}
const fan = (boy: string, debi: number, o: Partial<AnaFanModeli> = {}): AnaFanModeli => ({ sku: 'T-' + boy, debi, basinc: 900, ikiDevir: false, kisa: false, dusukDebi: null, ...o })
const ANA: AnaFanModeli[] = [fan('450', 12400), fan('560', 24800), fan('630', 20340), fan('710', 27510), fan('800', 34460), fan('900', 54810), fan('1000', 77810), fan('1120', 104010), fan('1250', 141010)]
const yuv = Math.round

describe('altın değerler (HS3-141…HS3-147)', () => {
  it.each([
    ['HS3-141', plan(), 51840, 'alan', 86400, 5.8, 'VRT-45653', 6, 'T-1250', 1],
    ['HS3-142', plan({ W: 50, B: 20 }, 40), 18000, 'alan', 30000, 1.4, 'VRT-45653', 2, 'T-900', 1],
    ['HS3-143', plan({ W: 30, B: 20 }), 16157, 'co', 18000, 0.5, 'VRT-45649', 2, 'T-710', 1],
    ['HS3-144', plan({ W: 100, B: 60 }), 108000, 'alan', 180000, 16.7, 'VRT-45653', 8, 'T-1250', 2],
    ['HS3-145', plan({ W: 150, B: 100 }), 270000, 'alan', 450000, 62.5, 'VRT-45653', 21, null, 0],
    ['HS3-146', plan({}, 5000), 807860, 'co', 807860, 504, 'VRT-45653', 9, null, 0],
    ['HS3-147', plan({ sekil: 'l' }), 33624, 'alan', 56040, 5.4, 'VRT-45653', 6, 'T-1120', 1],
  ] as const)('%s', (_ad, p, gunluk, belirleyen, yangin, itki, sku, n, ana, anaN) => {
    const g = debiHesabi(p, 'gunluk'), y = debiHesabi(p, 'yangin')
    expect(yuv(g.Q)).toBe(gunluk)
    expect(g.belirleyen).toBe(belirleyen)
    expect(yuv(y.Q)).toBe(yangin)
    expect(itki >= 100 ? yuv(y.itki) : Math.round(y.itki * 10) / 10).toBe(itki)
    const ilk = adaylar(p, HESAP_VERISI)[0]
    expect([ilk?.model.sku, ilk?.n]).toEqual([sku, n])
    const F = anaFan({ yangin: y.Q, gunluk: g.Q, hatBasinci: 0, modeller: ANA })
    expect([F?.model.sku ?? null, F?.n ?? 0]).toEqual([ana, anaN])
  })
})

describe('Jet fan aracı ile tek adet (TSR-335, HS2-47)', () => {
  const jetListesi = (mod: string, W: number, B: number, H: number, C: number, pay: number) =>
    jetOner(jet({ tip: 'otopark', mod, boy: W, en: B, yukseklik: H, kapasite: C, pay, mevsim: 'yaz', trafik: '', guc: '', karsi: '' }), HESAP_VERISI).liste
  it('480 girdide iki araç aynı modelleri, aynı adedi ve aynı fan yerlerini verir: fark 0', () => {
    const fark: string[] = []
    let say = 0
    for (const mod of ['normal', 'duman']) for (const W of [15, 30, 50, 72, 100, 150]) for (const B of [12, 20, 40, 60, 100]) for (const H of [2.2, 3, 5, 8]) for (const [C, pay] of [[40, 20], [5000, 100]] as const) {
      const J = jetListesi(mod, W, B, H, C, pay), P = adaylar(plan({ W, B, H }, C, pay), HESAP_VERISI).slice(0, 3)
      say++
      const oz = (L: ReadonlyArray<{ sku: string; n: number; fanlar?: readonly Fan[] }>): string => JSON.stringify(L.map((x) => [x.sku, x.n, x.fanlar]))
      if (oz(J) !== oz(P.map((x) => ({ sku: x.model.sku, n: x.n, fanlar: x.fanlar })))) fark.push(`${mod} ${W}×${B}×${H} ${C}/${pay}`)
      for (const a of J) expect(a.fanlar).toHaveLength(a.n)
    }
    expect(say).toBe(480)
    expect(fark).toEqual([])
  })
  it.each(['normal', 'duman'])('eskiden ayrılan ölçüler (%s): adet sıranın katıdır, 3 yerine 4', (mod) => {
    for (const W of [15, 30, 50]) expect([jetListesi(mod, W, 20, 3, 2175, 100)[0]].map((x) => [x?.sku, x?.n])).toEqual([['VRT-45718', 4]])
  })
})

describe('jet() ile tutarlılık (HS3-224)', () => {
  it.each([[72, 40, 3, 100, 100], [50, 20, 3, 40, 20], [30, 20, 3, 100, 100], [100, 60, 3, 100, 3], [150, 100, 3, 100, 100], [60, 60, 4, 500, 90]])('%d × %d × %d', (W, B, H, C, pay) => {
    const p = plan({ W, B, H }, C, pay)
    for (const kip of ['gunluk', 'yangin'] as const) {
      const s = jet({ tip: 'otopark', mod: kip === 'yangin' ? 'duman' : 'normal', boy: W, en: B, yukseklik: H, kapasite: C, pay, mevsim: 'yaz', trafik: '', guc: '', karsi: '' })
      if (s.hata !== undefined) throw new Error('jet hata')
      const d = debiHesabi(p, kip)
      expect(yuv(d.Q)).toBe(s.debi)
      expect(d.itki).toBeCloseTo(s.itki, 0)
    }
  })
})

describe('özellik testi (HS3-225)', () => {
  it('sınırlar içinde 500 kat: fanlar kat içinde, itki yeter, kapsama 0-1, NaN yok, istisna yok', () => {
    let t = 332
    const r = (a: number, b: number): number => { t = (t * 1103515245 + 12345) % 2147483648; return a + ((b - a) * t) / 2147483648 }
    for (let i = 0; i < 500; i++) {
      const W = yuv(r(15, 150)), B = yuv(r(12, 100)), l = i % 2 === 1
      const p = plan({ sekil: l ? 'l' : 'dik', W, B, k1: yuv(r(6, B - 6)), k2: yuv(r(6, W - 6)), H: yuv(r(22, 80)) / 10, kolon: yuv(r(4, 20)), rampa: (['sa', 'su', 'ga', 'gu'] as const)[i % 4] ?? 'sa' }, yuv(r(0, 5000)), yuv(r(3, 100)))
      const y = debiHesabi(p, 'yangin')
      for (const v of Object.values(y)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true)
      const A = adaylar(p, HESAP_VERISI)
      for (const a of A) {
        expect(a.model.ters).not.toBe(true)
        expect(a.n).toBeLessThanOrEqual(EN_COK_FAN)
        expect(a.n).toBeGreaterThanOrEqual(itkiAdedi(a.model, y))
        expect(a.fanlar.every((f) => icinde(p.kat, f.x, f.y))).toBe(true)
      }
      const ilk = A[0]
      if (i % 5 === 0 && ilk !== undefined) {
        const k = kapsama(p.kat, ilk.fanlar, aralik(ilk.model.itki, HESAP_VERISI))
        expect(k.oran).toBeGreaterThanOrEqual(0)
        expect(k.oran).toBeLessThanOrEqual(1)
        expect(havaYolu(p, ilk.fanlar, aralik(ilk.model.itki, HESAP_VERISI), 0.5).every((n) => Number.isFinite(n.x) && icinde(p.kat, n.x, n.y))).toBe(true)
      }
      parkYerleri(p.kat).forEach((q) => expect(icinde(p.kat, q.x, q.y)).toBe(true))
      kolonlar(p.kat).forEach((q) => expect(icinde(p.kat, q.x, q.y)).toBe(true))
      expect(rampaKutusu(p.kat).w).toBeGreaterThan(0)
    }
  })
})

describe('yerleşim ve kapsama', () => {
  it('boş aday: 60 × 60 L, kollar 6, tavan 2,2, 10.000 araç, hepsi hareketli hata atmaz, liste boş (HS3-132, HS3-226)', () => {
    expect(adaylar(plan({ sekil: 'l', W: 60, B: 60, k1: 6, k2: 6, H: 2.2 }, 10000), HESAP_VERISI)).toEqual([])
  })
  it('L alanı ortak köşeyi bir kez sayar; yönler taze havadan egzoza gider (HS3-124, HS3-125)', () => {
    const p = plan({ sekil: 'l' })
    expect(katAlani(p.kat)).toBe(72 * 18 + 26 * 22)
    expect(yonler(p)).toEqual([0, 90])
    expect(yonler(plan())).toEqual([0])
    const ters = plan()
    expect(yonler({ ...ters, saft: { taze: ters.saft.egzoz, egzoz: ters.saft.taze } })).toEqual([180])
  })
  it('L görüşü: dirsek arkasındaki hücre ulaşan sayılmaz, oraya fan gelince sayılır (HS3-227)', () => {
    const k = plan({ sekil: 'l', W: 30, B: 30, k1: 8, k2: 8 }).kat, ar = { yan: 100, seri: 100 }
    const f: Fan = { x: 26, y: 26, yon: 180 }, ust = (b: { bos: { x: number; y: number }[] }): boolean => b.bos.some((n) => n.x < 8 && n.y < 4)
    expect(ust(kapsama(k, [f], ar))).toBe(true)
    expect(ust(kapsama(k, [f, { x: 4, y: 4, yon: 90 }], ar))).toBe(false)
  })
  it('kapsama: otomatik yerleşim 100; fan silinince yer açılır; fansız 0; yuvarlama 100 yapmaz (HS3-133, HS3-174)', () => {
    const p = plan(), a = adaylar(p, HESAP_VERISI)[0]
    if (a === undefined) throw new Error('aday yok')
    const ar = aralik(a.model.itki, HESAP_VERISI)
    const tam = kapsama(p.kat, a.fanlar, ar), eksik = kapsama(p.kat, a.fanlar.slice(1), ar)
    expect([tam.bosAlan, tam.yol, kapsamaYuzdesi(tam)]).toEqual([0, '', 100])
    expect(eksik.bosAlan).toBeGreaterThan(0)
    expect(kapsamaYuzdesi(eksik)).toBeLessThan(100)
    expect(kapsamaYuzdesi(kapsama(p.kat, [], ar))).toBe(0)
    expect(kapsamaYuzdesi({ oran: 0.9999, bosAlan: 0.25, yol: 'M', bos: [{ x: 1, y: 1 }], hucre: 0.5 })).toBe(99)
    const yeni = yeniFan(p, eksik, null)
    expect(Math.hypot(yeni.x - (a.fanlar[0]?.x ?? 0), yeni.y - (a.fanlar[0]?.y ?? 0))).toBeLessThan(6)
    expect(kapsama(p.kat, [...a.fanlar.slice(1), yeni], ar).bosAlan).toBeLessThan(eksik.bosAlan)
  })
  it('havasız yer yokken yeni fan seçili fanın yanına gelir (HS3-136)', () => {
    const p = plan(), dolu = { oran: 1, bosAlan: 0, yol: '', bos: [], hucre: 0.5 }
    expect(yeniFan(p, dolu, { x: 20, y: 10, yon: 0 })).toEqual({ x: 23, y: 10, yon: 0 })
    expect(yeniFan(p, dolu, null)).toEqual({ x: 36, y: 20, yon: 0 })
  })
  it('kip değişince yerleşim, ana fan ve pay debisi aynı (HS3-230, HS3-248)', () => {
    const p = plan({}, 100, 100)
    expect(adaylar(p, HESAP_VERISI)).toEqual(adaylar(p, HESAP_VERISI))
    expect(secimDebisi(debiHesabi(p, 'yangin').Q)).toBe(129600)
  })
  it('taşıma kat dışına çıkarmaz, L duvarı boyunca kayar', () => {
    const k = plan({ sekil: 'l' }).kat
    expect(tasi(k, { x: 10, y: 10 }, -50, 10)).toEqual({ x: 1, y: 10 })
    const n = tasi(k, { x: 20, y: 5 }, 60, 8)
    expect(paylaIcinde(k, n.x, n.y, 1)).toBe(true)
    expect(n).toEqual({ x: 20, y: 8 })
    expect(yonVektoru(270)).toEqual([0, -1])
  })
})

describe('ana egzoz fanı (HS3-228, HS3-243, HS3-250)', () => {
  const sec = (secim: number, modeller: readonly AnaFanModeli[] = ANA, gunluk = 1000, hatBasinci = 0) => anaFan({ yangin: secim / 1.5, gunluk, hatBasinci, modeller })
  it('boya göre değil debiye göre; sığmayan 2-3 fana bölünür, o da yetmezse null', () => {
    expect(sec(24000)).toMatchObject({ model: { sku: 'T-560' }, n: 1 })
    expect(sec(141011)).toMatchObject({ n: 2 })
    expect(sec(423031)).toBeNull()
    expect(sec(1000, [])).toBeNull()
  })
  it('basıncı yetmeyen ya da bilinmeyen model elenir', () => {
    const L = [fan('a', 10000, { basinc: 50 }), fan('b', 12000, { basinc: null }), fan('c', 20000)]
    expect(sec(9000, L, 100, 80)?.model.sku).toBe('T-c')
    expect(sec(9000, L, 100, 40)?.model.sku).toBe('T-a')
  })
  it('Dahlander: düşük devir verisi yoksa tek devirli ve neden yok, yetiyorsa iki devirli, yetmiyorsa tek devirli; neden döner', () => {
    const tek = fan('x', 10000), D = (dusukDebi: number | null) => fan('x-D', 10000, { ikiDevir: true, dusukDebi })
    expect(sec(9000, [D(null), tek], 4000)).toMatchObject({ model: { sku: 'T-x' }, neden: null })
    expect(sec(9000, [tek, D(5000)], 4000)).toMatchObject({ model: { sku: 'T-x-D' }, neden: 'iki-devir' })
    expect(sec(9000, [D(3000), tek], 4000)).toMatchObject({ model: { sku: 'T-x' }, neden: 'tek-yetmez' })
    expect(sec(9000, [tek], 4000)?.neden).toBeNull()
  })
  it('eşit debide standart gövde kısa gövdeden önce', () => {
    expect(sec(9000, [fan('a-SC', 10000, { kisa: true }), fan('z', 10000)])?.model.sku).toBe('T-z')
  })
})

describe('egzoz kanalı (HS3-201, HS3-249)', () => {
  it('2 × 1,5 m, 20 m, 2 dirsek: günlük ≈ 29,7 ve yangın ≈ 82,2 Pa; satırların toplamı toplamı verir', () => {
    const c = { en: 2, boy: 1.5, hat: 20, dirsek: 2 }, g = egzozHatti(51840, c), y = egzozHatti(86400, c)
    expect(g.toplam).toBeCloseTo(29.7, 1)
    expect(y.toplam).toBeCloseTo(82.2, 1)
    expect(g.hiz).toBeCloseTo(4.8, 2)
    expect(g.duz + g.yerel).toBeCloseTo(g.toplam, 6)
  })
  it('basınç formülü yalnız basinc.ts: otopark dosyalarında sürtünme ve dirsek katsayısı yok', () => {
    const oku = (d: string): string => readFileSync(path.join(import.meta.dirname, d), 'utf8')
    for (const d of ['otopark.ts', 'otopark-geometri.ts', 'otopark-durum.ts']) {
      expect(oku(d), d).not.toMatch(/jfSurtunme|lambda|sürtünme|0\.35|PARCA_ZETA/i)
      expect(oku(d), d).not.toMatch(/VRT-/)
    }
  })
})

describe('uyarılar', () => {
  it('şaft yakınlığı, kapasite ve yönetmelik eşiği (2.000 aşmaz, 2.001 aşar)', () => {
    const p = plan()
    expect(yakinSaft(p)).toBeNull()
    expect(yakinSaft({ kat: p.kat, saft: { taze: { x: 10, y: 10 }, egzoz: { x: 20, y: 10 } } })).toBe(10)
    expect(kapasiteSigmaz(p.kat, 230)).toBe(false)
    expect(kapasiteSigmaz(p.kat, 231)).toBe(true)
    expect(kapasiteSigmaz(p.kat, 0)).toBe(false)
    expect(yonetmelikEsigiAsildi(2000)).toBe(false)
    expect(yonetmelikEsigiAsildi(2001)).toBe(true)
  })
})
