import { describe, expect, it } from 'vitest'
import { calismaNoktasi } from '@/components/ds/data/fanEgrisi'
import { egridenOku, egriHazirla, eksenAdimi, girdiOku, grafikKur, modelSonucu, type EgriKademe } from './karsilastir-egri'

/** URN-447: karşılaştırma grafiğinin saf hesabı. Hüküm ortak hesaptandır; burada yalnız o hesabın doğru çağrıldığı ve çizim geometrisi sınanır. */

const k = (ad: string, ...pq: Array<[number, number]>): EgriKademe => ({ ad, pq })
const DUSUK = k('düşük', [0, 100], [100, 50], [200, 0])
const YUKSEK = k('yüksek', [0, 300], [300, 150], [600, 0])

describe('modelSonucu', () => {
  it('eğri yoksa EĞRİSİ YOK; girdi boşsa hüküm verilmez', () => {
    expect(modelSonucu([], 100, 50)).toEqual({ hukum: 'egriyok' })
    expect(modelSonucu([YUKSEK], null, null)).toEqual({ hukum: 'bekle' })
    expect(modelSonucu([YUKSEK], 100, null)).toEqual({ hukum: 'bekle' })
  })

  it('hüküm, oran ve hız kademesi ortak hesapla (calismaNoktasi) birebir aynıdır: yeten EN DÜŞÜK kademe', () => {
    for (const [q, p] of [[90, 50], [150, 60], [300, 150], [320, 170], [500, 200]] as const) {
      const ortak = calismaNoktasi([DUSUK, YUKSEK], q, p)
      const s = modelSonucu([DUSUK, YUKSEK], q, p)
      expect([s.hukum, s.nokta], `${q}/${p}`).toEqual([ortak?.h, ortak])
    }
    expect(modelSonucu([DUSUK, YUKSEK], 90, 50).nokta?.ad).toBe('düşük')
    expect(modelSonucu([DUSUK, YUKSEK], 290, 145)).toMatchObject({ hukum: 'yeter', nokta: { ad: 'yüksek' } })
    expect(modelSonucu([DUSUK, YUKSEK], 320, 170).hukum).toBe('sinirda')
    expect(modelSonucu([DUSUK, YUKSEK], 500, 200).hukum).toBe('yetmez')
  })

  it('eğri hattı kesmeden bitiyorsa (Hesapla "kısa") ya da hattın altında başlıyorsa değerlendirilemez; uydurma YETER çıkmaz', () => {
    const kisa = k('tek', [100, 400], [200, 300])
    expect(calismaNoktasi([kisa], 100, 10)?.h).toBe('buyuk')
    expect(modelSonucu([kisa], 100, 10)).toEqual({ hukum: 'yok' })
    expect(modelSonucu([k('tek', [300, 40], [400, 10])], 100, 90)).toEqual({ hukum: 'yok' })
  })
})

describe('girdiOku', () => {
  it('boş ve sıfır debi girilmemiştir, sıfır basınç geçerlidir; okunamayan yazı hatadır', () => {
    expect(girdiOku('9'.repeat(400), 'TR', false)).toEqual({ deger: null, gecersiz: true })
    expect(girdiOku('', 'TR', false)).toEqual({ deger: null, gecersiz: false })
    expect(girdiOku('0', 'TR', false)).toEqual({ deger: null, gecersiz: false })
    expect(girdiOku('0', 'TR', true)).toEqual({ deger: 0, gecersiz: false })
    for (const bozuk of ['abc', '12a', '-5', '1,2,3', '1e5']) expect(girdiOku(bozuk, 'TR', false), bozuk).toEqual({ deger: null, gecersiz: true })
  })

  it('binlik ayraç dilin yazımıyla okunur: tablodaki "1.145" aynen yazılınca 1,145 olmaz', () => {
    expect(girdiOku('1.145', 'TR', false).deger).toBe(1145)
    expect(girdiOku('1,145', 'EN', false).deger).toBe(1145)
    expect(girdiOku('1.145,5', 'TR', false).deger).toBe(1145.5)
    expect(girdiOku('82,5', 'TR', false).deger).toBe(82.5)
    expect(girdiOku('82.5', 'TR', false).deger).toBe(82.5)
    expect(girdiOku('82.5', 'EN', false).deger).toBe(82.5)
    expect(girdiOku('12,', 'TR', false).deger).toBe(12)
  })
})

describe('grafikKur', () => {
  const kur = (q: number | null, p: number | null, kademeler = [DUSUK, YUKSEK]) =>
    grafikKur({ modeller: [{ i: 2, kademeler, sonuc: modelSonucu(kademeler, q, p) }], q, p, genislik: 640, yukseklik: 330 })

  it('girdi yokken yalnız en yüksek hız çizilir; çalışma noktası, hat ve halka yok', () => {
    const g = kur(null, null)
    expect(g.egriler).toHaveLength(1)
    expect(g.egriler[0]).toMatchObject({ i: 2 })
    expect(g.egriler[0]?.dusuk).toBeUndefined()
    expect(g.egriler[0]?.yol.startsWith(`M52.0 `)).toBe(true)
    expect([g.noktalar, g.hat, g.ihtiyac]).toEqual([[], undefined, undefined])
    expect(g.rozetler).toHaveLength(1)
  })

  it('model düşük hızda yetiyorsa o hızın eğrisi de döner; çalışma noktası hattın üstündedir', () => {
    const g = kur(90, 50)
    expect(g.egriler[0]?.dusuk).toBeDefined()
    expect(g.hat?.startsWith('M52.0')).toBe(true)
    expect(g.ihtiyac).toEqual({ x: g.X(90), y: g.Y(50) })
    expect(g.noktalar).toHaveLength(1)
  })

  it('girdi eğrilerden büyükse eksen büyür, halka çizimin içinde kalır; eksen değerleri yuvarlak adımlıdır', () => {
    const g = kur(5000, 2000)
    expect(g.ihtiyac!.x).toBeLessThanOrEqual(g.sag)
    expect(g.ihtiyac!.y).toBeGreaterThanOrEqual(g.ust)
    expect(g.xCizgileri.map((c) => c.deger)).toEqual([0, 2000, 4000, 6000])
    expect([0, 3, 7, 34, 590, 1454].map(eksenAdimi)).toEqual([1, 1, 2, 10, 200, 500])
  })

  it('rozetler çakışmaz: üst üste iki eğrinin numarası ayrı noktalara gelir', () => {
    const ayni = egriHazirla([k('a', [0, 300], [100, 250], [200, 200], [300, 150], [400, 100], [500, 50], [600, 0])])
    const g = grafikKur({ modeller: [0, 1].map((i) => ({ i, kademeler: ayni, sonuc: modelSonucu(ayni, null, null) })), q: null, p: null, genislik: 640, yukseklik: 330 })
    expect(Math.hypot(g.rozetler[0]!.x - g.rozetler[1]!.x, g.rozetler[0]!.y - g.rozetler[1]!.y)).toBeGreaterThan(22)
  })
})

describe('egriHazirla ve egridenOku', () => {
  it('tek noktalı kademe atılır, noktalar debiye göre sıralanır; aralık dışı okuma null', () => {
    const h = egriHazirla([k('tek', [1, 1]), k('ters', [200, 0], [0, 100])])
    expect(h).toEqual([k('ters', [0, 100], [200, 0])])
    expect(egridenOku(h, 100)).toBe(50)
    expect(egridenOku(h, 300)).toBeNull()
  })
})
