import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PressureLoss } from '@/components/ds/data/basinc'
import { hatHesap, ihtiyac, type IhtiyacGirdi } from '@/lib/hesaplayici/fan-secim'
import { VARSAYILAN_HAT, type HatSatiri } from '@/lib/hesaplayici/hesap'
import { FanSahne, bantYerlesim, fanGeometri, fanSinirNoktalari, type FanSahneMetin } from './hesapla-sahne-fan'
import { hatPlani } from './hesapla-sahne-hat'
import { izdusum, kameraSec, odaOlcusu, yaziGenisligi } from './hesapla-sahne-olcu'

afterEach(cleanup)

/**
 * Hesapla derinlikli kesit (TSR-326): oran sınırı, kameranın taşmaması, hat durum makinesi, altı mekân, hareket hızı.
 * Beklenen sayılar bağımsız hesaptan (elle): sik(x, lo, hi, p) = lo·(x/lo)^p; örn. 5 m²: 8·(5/8)^0,5 = 6,3246 m².
 */
const fmt = (x: number | null | undefined, k = 0): string => (x == null || !isFinite(x) ? '–' : x.toLocaleString('tr-TR', { maximumFractionDigits: k, minimumFractionDigits: k }))
const FM: FanSahneMetin = {
  etiket: 'Bina kesiti', menfez: 'Menfez', panjur: 'Panjur', fan: 'Fan', catiFan: 'Çatı fanı', fanDuvarda: 'Fan duvarda · Ø{cap}', olcuGirin: 'ölçüyü girin',
  kaynakEtiket: '{ad} · saatte {debi} m³', olcuEtiket: '{a} m² · tavan {h} m', dkdaBir: '↻ {n} dk’da bir', dirsek: '{n} dirsek',
  kanalYuvarlak: 'Ø{cap} · {boy} m', kanalDikdortgen: '{a}×{b} · {boy} m', yuzde: '%{n}', yok: '–',
}
const KAPLAR = [[696, 540, false], [341, 236, true]] as const

function ciz(girdi: IhtiyacGirdi, o: { hat?: readonly HatSatiri[]; cikis?: 'kanal' | 'duvar'; fanTip?: 'kanal' | 'duvar' | 'cati' | null; W?: number; H?: number; mob?: boolean } = {}) {
  const I = ihtiyac(girdi)
  const hat = o.hat ?? VARSAYILAN_HAT
  const hs = hatHesap(PressureLoss, hat, I.HQ)
  return render(<svg><FanSahne W={o.W ?? 696} H={o.H ?? 540} I={I} hat={hat} hs={hs} cikis={o.cikis ?? 'kanal'} fmt={fmt} mob={o.mob} fanTip={o.fanTip} git={vi.fn()} metin={FM} /></svg>)
}

describe('girdi koruması (güvenlik)', () => {
  const KOTU = ['1e9', '-5', 'NaN', 'Infinity', 'abc', '1e308'] as const
  it('oda ölçüsü her kötü değerde sonlu ve sınırlı', () => {
    for (const v of [1e9, -5, NaN, Infinity, -Infinity, 0]) {
      const o = odaOlcusu(v, v)
      expect(Number.isFinite(o.a) && Number.isFinite(o.b) && Number.isFinite(o.h)).toBe(true)
      expect(o.a).toBeLessThan(100)
      expect(o.h).toBeLessThan(10)
    }
  })
  it('alan, tavan, değişim kötü değerinde çizim hızlı biter, ızgara çizgisi ≤ sınır', () => {
    for (const v of KOTU) {
      const t0 = Date.now()
      const { container } = ciz({ mekan: 'oda', alan: v, yuk: v, deg: v })
      expect(Date.now() - t0).toBeLessThan(5000)
      expect(container.querySelectorAll('line,polyline,path').length).toBeLessThan(2500)
      cleanup()
    }
  })
  it('hat boy, dirsek, çap, en, yükseklik kötü değerinde çizim hızlı biter', () => {
    for (const v of KOTU) {
      const hat: HatSatiri[] = [{ id: 1, tip: 'menfez' }, { id: 2, tip: 'dikdortgen', cap: v, a: v, b: v, boy: v, dirsek: v, te: v, damper: v, gc: v }, { id: 3, tip: 'panjur' }]
      const t0 = Date.now()
      const { container } = ciz({ mekan: 'oda', alan: '20', yuk: '2.7', deg: '6' }, { hat })
      expect(Date.now() - t0).toBeLessThan(5000)
      // Yazıda kullanıcının yazdığı metin aynen görünebilir; geometri özniteliklerinde NaN olmaz
      expect(container.innerHTML).not.toMatch(/ (?:points|d|x|y|cx|cy|r|rx|ry|width|height|transform|x1|y1|x2|y2|stroke-width)="[^"]*(?:NaN|Infinity)/)
      cleanup()
    }
  })
})

describe('oran sınırı', () => {
  it('aralık içinde gerçek ölçü, dışında sıkıştırılmış', () => {
    const r = odaOlcusu(20, 2.7)
    expect(r.a).toBeCloseTo(Math.sqrt(28), 6)
    expect(r.a * r.b).toBeCloseTo(20, 6)
    expect(r.h).toBeCloseTo(2.7, 6)
    const k = odaOlcusu(5, 2.2)
    expect(k.a * k.b).toBeCloseTo(6.3246, 3)
    expect(k.h).toBeCloseTo(2.329, 2)
    const g = odaOlcusu(200, 8)
    expect(g.a * g.b).toBeCloseTo(109.54, 1)
    expect(g.h).toBeCloseTo(4.58, 1)
  })

  it('5 ve 200 m² ile 2,2 ve 8 m: kamera tüm görünür noktaları kabın içine sığdırır (taşma 0), hem 1366 hem 375', () => {
    for (const [W, H, mob] of KAPLAR) for (const A of [5, 200]) for (const h of [2.2, 8]) {
      const girdi = { mekan: 'oda', alan: String(A), yuk: String(h), deg: '6' }
      const g = fanGeometri({ I: ihtiyac(girdi), hat: VARSAYILAN_HAT, cikis: 'kanal' })
      const m = mob ? 6 : 14, kap = { kx0: m, kx1: W - m, ky0: m + (mob ? 0 : 54), ky1: H - m - (mob ? 18 : 24) }
      const nok = fanSinirNoktalari(g.oda, g.plan, false)
      const { kamera } = kameraSec(nok, g.oda.a, g.oda.h, kap)
      for (const p of nok) {
        const [x, y] = izdusum(kamera, p)
        expect(x, `A=${A} h=${h} x`).toBeGreaterThanOrEqual(kap.kx0 - 0.01)
        expect(x).toBeLessThanOrEqual(kap.kx1 + 0.01)
        expect(y, `A=${A} h=${h} y`).toBeGreaterThanOrEqual(kap.ky0 - 0.01)
        expect(y).toBeLessThanOrEqual(kap.ky1 + 0.01)
      }
    }
  })

  it('375: tipik odalarda (8-40 m², 2,5-3,5 m) çizim kabın üstünden en çok 12 px boş bırakır ve genişliğin en az %60 doldurur', () => {
    for (const [A, h] of [[20, 2.7], [8, 2.5], [40, 3.5], [12, 3]] as const) {
      const g = fanGeometri({ I: ihtiyac({ mekan: 'oda', alan: String(A), yuk: String(h), deg: '6' }), hat: VARSAYILAN_HAT, cikis: 'kanal' })
      const kap = { kx0: 6, kx1: 335, ky0: 6, ky1: 212 }
      const { sinir } = kameraSec(fanSinirNoktalari(g.oda, g.plan, false), g.oda.a, g.oda.h, kap)
      expect(sinir.y0 - 0, `üst ${A}`).toBeLessThanOrEqual(12)
      expect(sinir.x1 - sinir.x0, `genişlik ${A}`).toBeGreaterThanOrEqual(0.6 * 329)
    }
  })
})

describe('hat durum makinesi (yan kesitle aynı kural)', () => {
  const hatD = (d: string): HatSatiri[] => [{ id: 1, tip: 'menfez' }, { id: 2, tip: 'yuvarlak', cap: '200', a: '300', b: '200', boy: '10', dirsek: d, te: '0', damper: '0', gc: '1' }, { id: 3, tip: 'panjur' }]
  const p = (d: string, tip: 'kanal' | 'duvar' | 'cati' | null = null) => hatPlani({ hat: hatD(d), cikis: 'kanal', tip, a: 5.3, b: 3.8, h: 2.7 })
  it('dirsek 0: yükselen kanal yok; 1: yükselir, cepheden çıkar; 2: çatıdan çıkar; 3: yükselir + 1 kıvrım; 4: çatı + 1 kıvrım', () => {
    expect([p('0').riser, p('0').roof, p('0').jog]).toEqual([false, false, 0])
    expect([p('1').riser, p('1').roof, p('1').jog]).toEqual([true, false, 0])
    expect([p('2').riser, p('2').roof, p('2').jog]).toEqual([true, true, 0])
    expect([p('3').riser, p('3').roof, p('3').jog]).toEqual([true, false, 1])
    expect([p('4').riser, p('4').roof, p('4').jog]).toEqual([true, true, 1])
  })
  it('çatı tipi fan dirsek 1 iken de çatıdan çıkar; hat tavan arasına sığar (z kıvrımı kanalı taşırmaz)', () => {
    const pl = p('1', 'cati')
    expect(pl.roof).toBe(true)
    for (const hc of pl.hucre) for (const [, z] of hc.yol) { expect(z).toBeLessThanOrEqual(pl.zr); expect(z).toBeGreaterThanOrEqual(2.7) }
  })
  it('menfez ve panjur satırı silinmiş hat: plaka/panjur yok işareti, ilk parça kanal', () => {
    const pl = hatPlani({ hat: [hatD('2')[1] as HatSatiri], cikis: 'kanal', tip: null, a: 5.3, b: 3.8, h: 2.7 })
    expect([pl.bas, pl.son]).toEqual([false, false])
    expect(pl.hucre[0]?.kanal).toBe(true)
  })
  it('dikdörtgen kanal: a×b kıskaçlı ölçü; çok uzun boy kesinti işareti verir', () => {
    const pl = hatPlani({ hat: [{ id: 1, tip: 'dikdortgen', cap: '', a: '400', b: '250', boy: '60', dirsek: '0', te: '0', damper: '0', gc: '0' }], cikis: 'kanal', tip: null, a: 5.3, b: 3.8, h: 2.7 })
    const k = pl.hucre.find((x) => x.kanal)
    expect([k?.dik, k?.gen, k?.kal]).toEqual([true, 0.4, 0.25])
    expect(pl.kesinti).toBeGreaterThanOrEqual(0)
  })
})

describe('altı mekân, iki çıkış, iki kap', () => {
  const MEKANLAR = ['banyo', 'mutfak', 'oda', 'ev', 'depo', 'baska'] as const
  it('her mekân kendi eşyasını çizer (çokgen sayıları farklı), başka yerde eşya yok; hiçbiri çökmez', () => {
    const say: Record<string, number> = {}
    for (const mk of MEKANLAR) say[mk] = ciz({ mekan: mk, alan: '20', yuk: '2.7', deg: '6' }).container.querySelectorAll('polygon').length
    const dev = Object.values(say)
    expect(new Set(dev).size).toBe(dev.length)
    expect(say.baska).toBe(Math.min(...dev))
  })
  it.each(MEKANLAR)('%s: kanal ve duvar çıkışı, 1366 ve 375, çizim üretir ve etiket taşımaz', (mk) => {
    for (const [W, H, mob] of KAPLAR) for (const cikis of ['kanal', 'duvar'] as const) {
      const r = ciz({ mekan: mk, alan: '20', yuk: '2.7', deg: '6' }, { W, H, mob, cikis, hat: cikis === 'duvar' ? [{ id: 1, tip: 'yuvarlak', cap: '100', a: '300', b: '200', boy: '0', dirsek: '0', te: '0', damper: '0', gc: '2' }] : VARSAYILAN_HAT })
      expect(r.container.querySelectorAll('polygon').length).toBeGreaterThan(20)
      for (const t of Array.from(r.container.querySelectorAll('text'))) {
        const x = parseFloat(t.getAttribute('x') ?? '0')
        if (!t.getAttribute('transform')) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(W) }
      }
      cleanup()
    }
  })
  it('fan tipine göre gövde: çatı tipi "Çatı fanı", duvar tipi "Fan" (cephede), kanal tipi "Fan" (hat içinde)', () => {
    const ad = (tip: 'kanal' | 'duvar' | 'cati') => Array.from(ciz({ mekan: 'oda', alan: '20', yuk: '2.7', deg: '6' }, { fanTip: tip, hat: [{ id: 1, tip: 'menfez' }, { id: 2, tip: 'yuvarlak', cap: '200', a: '300', b: '200', boy: '10', dirsek: '1', te: '0', damper: '0', gc: '1' }, { id: 3, tip: 'panjur' }] }).container.querySelectorAll('text')).map((t) => t.textContent)
    expect(ad('cati')).toContain('Çatı fanı')
    expect(ad('duvar')).toContain('Fan')
    expect(ad('duvar')).not.toContain('Çatı fanı')
    expect(ad('kanal')).toContain('Fan')
  })
})

describe('hareket', () => {
  const sureler = (q: string) => {
    const r = ciz({ mekan: 'oda', alan: '20', yuk: '2.7', deg: '6', yontem: 'degisim', hDebi: q })
    const kanal = r.container.querySelector('path.ha-akis[stroke="hsl(var(--pq-ton-4))"]') as SVGPathElement
    const don = r.container.querySelector('.ha-don') as SVGGElement
    return { kanal: parseFloat(kanal.style.animationDuration), don: parseFloat(don.style.animationDuration), akis: r.container.querySelectorAll('.ha-akis').length }
  }
  it('hız debiyle orantılı: debi 2 katına çıkınca kanal akışı ve pervane süresi yarıya iner', () => {
    const a = sureler('325'), b = sureler('650')
    expect(a.kanal / b.kanal).toBeCloseTo(2, 1)
    expect(a.don / b.don).toBeCloseTo(2, 1)
    expect(a.don).toBeCloseTo(260 / 325, 6)
  })
  it('debi yokken akış çizgileri ve pervane akmaz/dönmez (animasyon sınıfı yok)', () => {
    const r = ciz({ mekan: 'oda', alan: '', yuk: '', deg: '' })
    expect(r.container.querySelectorAll('.ha-akis').length).toBe(0)
    expect(r.container.querySelectorAll('.ha-don').length).toBe(0)
    expect(r.container.querySelectorAll('polygon').length).toBeGreaterThan(20)
  })
  it('telefonda hareketli öğe sayısı en çok 12', () => {
    const r = ciz({ mekan: 'oda', alan: '20', yuk: '2.7', deg: '6' }, { W: 341, H: 236, mob: true })
    expect(r.container.querySelectorAll('.ha-akis, .ha-don').length).toBeLessThanOrEqual(12)
  })
  it('çizimde bulanıklık süzgeci yok (telefonda yeniden boyama maliyeti)', () => {
    const r = ciz({ mekan: 'oda', alan: '20', yuk: '2.7', deg: '6' })
    expect(r.container.querySelectorAll('filter, feGaussianBlur').length).toBe(0)
  })
})

describe('üst bant etiket yerleşimi', () => {
  const etk = (hx: number, ...t: string[]) => ({ hx, hy: 100, satir: t.map((x) => ({ t: x, kalin: true })) })
  it('1366 kabı (527 px): dört etiket üst üste binmez ve kap içinde kalır', () => {
    const L = bantYerlesim([etk(120, 'Menfez %50 · 59 Pa'), etk(300, 'Ø200 · 10 m · 0,8 m/s', '2 dirsek · %1 · 1 Pa'), etk(470, 'Fan'), etk(495, 'Panjur %49 · 59 Pa')], 527, 14)
    L.forEach((l) => {
      const w = Math.max(...l.satir.map((s) => yaziGenisligi(s.t, s.kalin)))
      expect(l.x0).toBeGreaterThanOrEqual(14)
      expect(l.x0 + w).toBeLessThanOrEqual(527 - 14 + 0.5)
    })
    for (let i = 1; i < L.length; i++) {
      const p = L[i - 1], q = L[i]
      const wp = Math.max(...(p?.satir ?? []).map((s) => yaziGenisligi(s.t, s.kalin)))
      expect((q?.x0 ?? 0) - ((p?.x0 ?? 0) + wp)).toBeGreaterThanOrEqual(4 - 0.01)
    }
  })
})
