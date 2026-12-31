import { describe, expect, it, vi } from 'vitest'
import { FAN_FIKSTUR } from './fan-secim.fikstur'
import { darCapListesi, hesaplaSecIsle, SATIR_AZAMI, secGirdisiOku, secHesapla, secSorguDizgisi, type SecSorgu, type SecYaniti } from './hesapla-sec'
import { hatHesap } from './fan-secim'
import { PressureLoss } from '@/components/ds/data/basinc'
import type { FanVeriSeti } from './fan-tipler'
import type { HatSatiri } from './hesap'

/* Uç çekirdeği (HS2-103 altın vektörler, sunucu doğrulaması, sınırlı yanıt). Beklenen SKU ve çalışma noktaları
 * `TASARIM-hesapla-arac-duzeltme-2026-12-29.md` §2 tablosundan; fikstür 35 modeldir (`fan-secim.fikstur.ts`). */
const yukle = async (): Promise<FanVeriSeti> => FAN_FIKSTUR
const sorgu = (o: Record<string, string>) => new URLSearchParams({ lang: 'tr', cikis: 'kanal', ...o })
const ok = (s: Awaited<ReturnType<typeof hesaplaSecIsle>>): SecYaniti => {
  expect(s.durum).toBe(200)
  return s.govde as SecYaniti
}
const ilk3 = (y: SecYaniti) => y.satirlar.slice(0, 3).map((s) => [s.sku, Math.round(s.q), Math.round(s.p ?? Number.NaN)])

describe('hesaplaSecIsle: altın vektörler (HS2-103)', () => {
  it('oda, kanalla dışarı Ø200, 325 m³/h 130 Pa: Lineo 200 Quiet, Lineo 200, CA-IL 200 Quiet ES', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ q: '325', p: '130', kul: 'yasam-calisma-alani', cap: '200' }), yukle))
    expect(ilk3(y)).toEqual([['VRT-17164', 336, 139], ['VRT-17180', 341, 143], ['VRT-16276', 352, 153]])
    expect(y.yedek).toBe(false)
  })
  it('banyo Ø125, 85 m³/h 125 Pa: CA 125 V0 D, Lineo 125 Quiet ES, Lineo 125 ES', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ q: '85', p: '125', kul: 'banyo-tuvalet', cap: '125' }), yukle))
    expect(ilk3(y)).toEqual([['VRT-16018', 92, 147], ['VRT-17171', 98, 167], ['VRT-17178', 104, 186]])
  })
  it('duvardan dışarı, oda 325 m³/h 95 Pa Ø100: CA 125 MD E W, Vorticel A-E 252M, CA 100 ES', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ cikis: 'duvar', q: '325', p: '95', kul: 'yasam-calisma-alani', cap: '100' }), yukle))
    expect(ilk3(y)).toEqual([['VRT-16121', 332, 99], ['VRT-42207', 409, 150], ['VRT-16200', 325, 95]])
  })
  it('URN-443: kul=ticari-mutfak geçerli sorgudur (400 değil), kayıtsız seriyi elemez ve yedek duman egzoz satırı dönmez', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ q: '1500', p: '365', kul: 'ticari-mutfak', cap: '280' }), yukle))
    expect(y.say.kayitsiz).toBeGreaterThan(0)
    expect(y.satirlar.some((s) => s.sku === 'VRT-15160')).toBe(false)
  })
  it('başka yer (kul yok): mekân süzgeci uygulanmaz, oda ile aynı sıra', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ q: '325', p: '130', cap: '200' }), yukle))
    expect(ilk3(y)[0]).toEqual(['VRT-17164', 336, 139])
  })
  it('depo Ø200 (4.295 Pa): uygun model yok; yanıt yedek (gereğinden büyük) satırlarına düşer, en çok üç', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ q: '6000', p: '4295', kul: 'endustriyel-havalandirma', cap: '200' }), yukle))
    expect(y.say.nUygun).toBe(0)
    expect(y.yedek).toBe(true)
    expect(y.satirlar.length).toBeLessThanOrEqual(3)
    y.satirlar.forEach((s) => expect(s.r).toBeGreaterThan(1.3))
  })
})

describe('hesaplaSecIsle: yanıt sınırlıdır ve yapısaldır (HS2-105)', () => {
  it('satır sayısı SATIR_AZAMI üstüne çıkmaz; her seriden bir satır; kalan modeller "oteki" sayısıdır', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ q: '325', p: '130', cap: '200' }), yukle))
    expect(y.satirlar.length).toBeLessThanOrEqual(SATIR_AZAMI)
    expect(new Set(y.satirlar.map((s) => s.f)).size).toBe(y.satirlar.length)
    expect(y.nSeri).toBe(y.satirlar.length)
    expect(y.nModel).toBe(y.satirlar.reduce((t, s) => t + 1 + s.oteki, 0))
  })
  it('çok satırlı veri setinde yanıt azamiye kırpılır, sayaçlar tüm seriyi sayar', async () => {
    const taban = FAN_FIKSTUR.model.find((m) => m.s === 'VRT-17164')
    expect(taban).toBeDefined()
    /* 40 ayrı seri: aynı eğrisi paylaşan kopya model (her biri ayrı seri kimliğiyle) */
    const kopyalar = Array.from({ length: 40 }, (_, i) => ({ ...taban!, s: `KOP-${i}`, a: `Kopya ${i}`, f: `kopya-seri-${i}` }))
    const veri: FanVeriSeti = { ...FAN_FIKSTUR, model: kopyalar }
    const y = secHesapla(veri, { dil: 'tr', q: 325, p: 130, kul: null, cikis: 'kanal', cap: 200, tur: null, alt: [] })
    expect(y?.nSeri).toBe(40)
    expect(y?.satirlar.length).toBe(SATIR_AZAMI)
  })
  it('satır ürün adı, seri, tip, ağız, kademe eğrileri ve hız bilgisi taşır; metin cümlesi yoktur', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ q: '85', p: '125', kul: 'banyo-tuvalet', cap: '125' }), yukle))
    const s = y.satirlar[0]!
    expect(s).toMatchObject({ sku: 'VRT-16018', ad: 'Vortice CA 125 V0 D', f: 'vortice-ca-v0', d: 'duct-fans', dal: 'Kanal Tipi Fanlar', tip: 'kanal', agiz: 125 })
    expect(s.kademeler.length).toBe(3)
    expect(s.kademeler[0]![0]).toHaveLength(2)
    expect(s.uyg).toBe('evet')
    expect(s.guc).not.toBeNull()
    expect(s.hiz.kademe).not.toBeNull()
    /* marka, seri, görsel ve adres FanAday'da yok: tanımsız kalır (Ürün'ün veri katmanı verecek) */
    expect(s.marka).toBeUndefined()
    expect(s.gorsel).toBeUndefined()
    expect(s.href).toBeUndefined()
  })
  it('mekân kaydı olmayan seri listelenir ve kayitYok işaretlidir; sayaç tutar (OPS kararı)', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ q: '85', p: '125', kul: 'banyo-tuvalet', cap: '125' }), yukle))
    expect(y.say.kayitsiz).toBeGreaterThan(0)
    expect(y.satirlar.find((s) => s.sku === 'VRT-16018')?.kayitYok).toBe(false)
    expect(y.satirlar.filter((s) => s.kayitYok).every((s) => s.uyg === null)).toBe(true)
    const sz = ok(await hesaplaSecIsle(sorgu({ q: '85', p: '125', cap: '125' }), yukle))
    expect(sz.say.kayitsiz).toBe(0)
  })
  it('ses yalnız kademe sayısı eşleşince (ya da tek eğride) yazılır; güç eğrisi yoksa null', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ cikis: 'duvar', q: '85', p: '10', kul: 'banyo-tuvalet', cap: '100' }), yukle))
    const evo = y.satirlar.find((s) => s.sku === 'VRT-11264')
    expect(evo?.ses).not.toBeNull()
    expect(evo?.guc).toBeNull()
  })
  it('hız bilgisi: gerilim kademesi "8 V" → volt "8"; yön adı sıra vermez', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ q: '85', p: '125', kul: 'banyo-tuvalet', cap: '125' }), yukle))
    const volt = y.satirlar.find((s) => s.hiz.volt !== null)
    expect(volt?.hiz.kademe).toMatch(/\d+ V$/)
    expect(volt?.hiz.volt).toBe(volt?.hiz.kademe?.replace(/ V$/, ''))
    expect(volt?.hiz.sira).toBeNull()
  })
})

describe('hesaplaSecIsle: ürün grubu çipleri ve tür süzgeci (HS2-70)', () => {
  it('tür sayaçları süzgeçten bağımsızdır; süzgeç satırları ve model sayısını daraltır', async () => {
    const hepsi = ok(await hesaplaSecIsle(sorgu({ cikis: 'duvar', q: '325', p: '95', kul: 'yasam-calisma-alani', cap: '100' }), yukle))
    expect(hepsi.turler.length).toBeGreaterThan(1)
    expect(hepsi.turler.reduce((t, x) => t + x.n, 0)).toBe(hepsi.say.nUygun)
    expect(hepsi.turler.map((x) => x.n)).toEqual([...hepsi.turler.map((x) => x.n)].sort((a, b) => b - a))
    const d = hepsi.turler[hepsi.turler.length - 1]!.d
    const suz = ok(await hesaplaSecIsle(sorgu({ cikis: 'duvar', q: '325', p: '95', kul: 'yasam-calisma-alani', cap: '100', tur: d }), yukle))
    expect(suz.satirlar.every((s) => s.d === d)).toBe(true)
    expect(suz.nModel).toBe(hepsi.turler.find((x) => x.d === d)?.n)
    expect(suz.turler).toEqual(hepsi.turler)
  })
  it('listede olmayan tür süzgeci yok sayılır (tümü)', async () => {
    const a = ok(await hesaplaSecIsle(sorgu({ q: '325', p: '130', cap: '200' }), yukle))
    const b = ok(await hesaplaSecIsle(sorgu({ q: '325', p: '130', cap: '200', tur: 'olmayan-grup' }), yukle))
    expect(b.satirlar.map((s) => s.sku)).toEqual(a.satirlar.map((s) => s.sku))
  })
})

describe('hesaplaSecIsle: sunucu girdi doğrulaması (geçersiz → 400)', () => {
  const GECERSIZ: ReadonlyArray<readonly [string, Record<string, string>]> = [
    ['q eksik', { p: '130' }], ['p eksik', { q: '325' }], ['q sıfır', { q: '0', p: '130' }], ['q negatif', { q: '-5', p: '130' }],
    ['q sayı değil', { q: 'abc', p: '130' }], ['q aşırı büyük', { q: '99999999999', p: '130' }], ['q üstel', { q: '1e5', p: '130' }],
    ['p sayı değil', { q: '325', p: 'x' }], ['p negatif', { q: '325', p: '-1' }],
    ['kul listede yok', { q: '325', p: '130', kul: 'bahce' }], ['cap listede yok', { q: '325', p: '130', cap: '999' }], ['cap sayı değil', { q: '325', p: '130', cap: 'abc' }],
    ['tür biçimi bozuk', { q: '325', p: '130', tur: 'A B' }], ['alt bozuk', { q: '325', p: '130', alt: '125-140' }], ['alt çap listede yok', { q: '325', p: '130', alt: '123:140' }],
    ['alt çok uzun', { q: '325', p: '130', alt: Array.from({ length: 16 }, () => '125:10').join(',') }],
  ]
  GECERSIZ.forEach(([ad, o]) => it(ad, async () => {
    const s = await hesaplaSecIsle(sorgu(o), yukle)
    expect(s.durum).toBe(400)
    expect(s.govde).toEqual({ durum: 'gecersiz' })
  }))
  it('dil eksik ya da bilinmeyen; çıkış bilinmeyen', async () => {
    expect((await hesaplaSecIsle(new URLSearchParams({ cikis: 'kanal', q: '325', p: '130' }), yukle)).durum).toBe(400)
    expect((await hesaplaSecIsle(new URLSearchParams({ lang: 'de', cikis: 'kanal', q: '325', p: '130' }), yukle)).durum).toBe(400)
    expect((await hesaplaSecIsle(sorgu({ cikis: 'cati', q: '325', p: '130' }), yukle)).durum).toBe(400)
  })
  it('veri yükleyicisi düşerse 503 "veri-yok", ayrıntı sızdırmaz ve hata bildirilir', async () => {
    const bildir = vi.fn()
    const s = await hesaplaSecIsle(sorgu({ q: '325', p: '130' }), async () => { throw new Error('gizli-ayrinti') }, bildir)
    expect(s).toEqual({ durum: 503, govde: { durum: 'veri-yok' } })
    expect(bildir).toHaveBeenCalledTimes(1)
  })
  it('geçerli girdide yükleyici yalnız istenen dille çağrılır', async () => {
    const y = vi.fn(yukle)
    await hesaplaSecIsle(new URLSearchParams({ lang: 'en', cikis: 'kanal', q: '325', p: '130' }), y)
    expect(y).toHaveBeenCalledWith('en')
  })
})

describe('sorgu dizgisi ve daha dar çap (HS2-33)', () => {
  it('secSorguDizgisi ↔ secGirdisiOku gidiş-dönüş; boş alanlar yazılmaz', () => {
    const s: SecSorgu = { dil: 'en', q: 325, p: 130, kul: 'yasam-calisma-alani', cikis: 'kanal', cap: 200, tur: 'duct-fans', alt: [{ cap: 160, p: 190 }, { cap: 150, p: 215 }] }
    const d = secGirdisiOku(new URLSearchParams(secSorguDizgisi(s)))
    expect(d).toEqual({ tamam: true, girdi: s })
    expect(secSorguDizgisi({ dil: 'tr', q: 85, p: 10, kul: null, cikis: 'duvar', cap: null, tur: null, alt: [] })).toBe('lang=tr&q=85&p=10&cikis=duvar')
  })
  const HAT: HatSatiri[] = [{ id: 1, tip: 'menfez' }, { id: 2, tip: 'yuvarlak', cap: '200', boy: '10', dirsek: '2', te: '0', damper: '0', gc: '1' }, { id: 3, tip: 'panjur' }]
  const direnc = (h: readonly HatSatiri[], Q: number) => { const r = hatHesap(PressureLoss, h, Q); return { P: r.P, hizli: r.satir.some((x) => x.hizli) } }
  it('darCapListesi: çapın altındaki çaplar büyükten küçüğe, her biri o çapta hesaplanmış direnç; hızı 8 m/s aşan çapta durur', () => {
    const L = darCapListesi(HAT, 200, 325, direnc)
    expect(L.map((x) => x.cap)).toEqual([160, 150, 125])
    expect(L[0]?.p).toBe(direnc(HAT.map((r) => (r.tip === 'yuvarlak' ? { ...r, cap: '160' } : r)), 325).P)
    expect(L[0]!.p).toBeGreaterThan(130)
  })
  it('hatta yuvarlak kanal yoksa liste boş', () => {
    expect(darCapListesi([{ id: 1, tip: 'menfez' }], 200, 325, direnc)).toEqual([])
  })
  /* Yapay veri: Ø200 ağızlı model eğrisinin küçük ucunda (%8) çalışır; Ø160 ağızlı model küçük uçta değildir. */
  const DAR: FanVeriSeti = {
    model: [
      { s: 'GENIS-200', a: 'Geniş 200', f: 'genis', d: 'duct-fans', c: 200, y: 'kanal', e: 0, k: null, lp: null },
      { s: 'DAR-160', a: 'Dar 160', f: 'dar', d: 'duct-fans', c: 160, y: 'kanal', e: 1, k: null, lp: null },
    ],
    egri: [[[[[0, 200], [5000, 0]], null]], [[[[0, 600], [500, 0]], null]]],
    kullanim: {}, dal: { 'duct-fans': 'Kanal Tipi Fanlar' },
  }
  const darGirdi = { dil: 'tr' as const, q: 325, p: 130, kul: null, cikis: 'kanal' as const, cap: 200, tur: null }
  it('dahaDar: ilk uygun model küçük uçtaysa ve daha dar çapta küçük uçtan çıkan model varsa o çap döner', () => {
    const y = secHesapla(DAR, { ...darGirdi, alt: [{ cap: 160, p: 190 }] })
    expect(y?.satirlar[0]).toMatchObject({ sku: 'GENIS-200', us: 1 })
    expect(y?.dahaDar).toBe(160)
  })
  it('dahaDar: "alt" verilmezse ya da duvardan dışarı iken null', () => {
    expect(secHesapla(DAR, { ...darGirdi, alt: [] })?.dahaDar).toBeNull()
    expect(secHesapla(DAR, { ...darGirdi, cikis: 'duvar', alt: [{ cap: 160, p: 190 }] })?.dahaDar).toBeNull()
  })
  it('dahaDar: daha dar çapta yine küçük uç ya da tip/ağız uyumsuzsa null', () => {
    expect(secHesapla(DAR, { ...darGirdi, alt: [{ cap: 125, p: 190 }] })?.dahaDar).toBeNull()
  })
  it('dahaDar: ilk uygun model küçük uçta değilse null; "alt" verilmezse null', async () => {
    const y = ok(await hesaplaSecIsle(sorgu({ q: '325', p: '130', kul: 'yasam-calisma-alani', cap: '200', alt: '160:190' }), yukle))
    expect(y.dahaDar).toBeNull()
  })
})
