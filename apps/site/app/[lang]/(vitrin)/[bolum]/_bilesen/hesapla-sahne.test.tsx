import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PressureLoss } from '@/components/ds/data/basinc'
import { hatHesap, ihtiyac } from '@/lib/hesaplayici/fan-secim'
import { perde, VARSAYILAN_HAT, type HatSatiri, type PerdeCephe, type PerdeSonuc } from '@/lib/hesaplayici/hesap'
import { FanSahne, type FanSahneMetin } from './hesapla-sahne-fan'
import { Sahne } from './hesapla-sahne-ortak'
import { PerdeSahne, perdeGeometri, perdeKamera, type PerdeSahneMetin } from './hesapla-sahne-perde'
import { izdusum } from './hesapla-sahne-olcu'

afterEach(cleanup)

/**
 * Hesapla canlı kesit sahneleri (TSR-311 dilim 2a). Sahneler hesap yapmaz; girdi lib sonuçlarıdır. Beklenen sayılar çizimin kuralından elle çıkarıldı
 * (Ø200 kanal kalınlığı = 8 + 200/26; Ø200 yuvarlak kanal etiketi; perde birim sayısı = ilk önerinin sayısı). Jet fan sahnesi: `hesapla-sahne-jet.test.tsx`.
 * Metinler testte Türkçe verilir: bileşende düz yazı yoktur, hepsi `metin` nesnesinden gelir.
 */
const fmt = (x: number | null | undefined, k = 0): string => (x == null || !isFinite(x) ? '–' : x.toLocaleString('tr-TR', { maximumFractionDigits: k, minimumFractionDigits: k }))

const FM: FanSahneMetin = {
  etiket: 'Bina kesiti', menfez: 'Menfez', panjur: 'Panjur', fan: 'Fan', catiFan: 'Çatı fanı', fanDuvarda: 'Fan duvarda · Ø{cap}', olcuGirin: 'ölçüyü girin',
  kaynakEtiket: '{ad} · saatte {debi} m³', olcuEtiket: '{a} m² · tavan {h} m', dkdaBir: '↻ {n} dk’da bir', dirsek: '{n} dirsek',
  kanalYuvarlak: 'Ø{cap} · {boy} m', kanalDikdortgen: '{a}×{b} · {boy} m', yuzde: '%{n}', yok: '–',
}
const PM: PerdeSahneMetin = { etiket: 'Perde kesiti', ruzgar: 'rüzgâr', cikisHiz: 'm/s çıkış', zeminHiz: 'm/s zemin', yaklasik: '≈ {n}', olcu: '{en} m × {boy} m', olcuAdet: '{en} m × {boy} m · {n} perde' }

const HAT_DUVAR: HatSatiri[] = [{ id: 1, tip: 'yuvarlak', cap: '100', a: '300', b: '200', boy: '0', dirsek: '0', te: '0', damper: '0', gc: '2' }]
const ODA = { mekan: 'oda', alan: '20', yuk: '2.7', deg: '6' }

function fan(kisim: { girdi?: Parameters<typeof ihtiyac>[0]; hat?: readonly HatSatiri[]; cikis?: 'kanal' | 'duvar'; cati?: boolean; mob?: boolean } = {}) {
  const I = ihtiyac(kisim.girdi ?? ODA)
  const hat = kisim.hat ?? VARSAYILAN_HAT
  const hs = hatHesap(PressureLoss, hat, I.HQ)
  const git = vi.fn()
  const r = render(<svg><FanSahne W={720} H={420} I={I} hat={hat} hs={hs} cikis={kisim.cikis ?? 'kanal'} fmt={fmt} mob={kisim.mob} cati={kisim.cati} git={git} metin={FM} /></svg>)
  return { ...r, git, metinler: Array.from(r.container.querySelectorAll('text')).map((t) => t.textContent ?? '') }
}

describe('FanSahne', () => {
  it('ölçü yok (boş girdi) çökmez, "ölçüyü girin" yazar', () => {
    const { metinler, container } = fan({ girdi: { mekan: 'oda', alan: '', yuk: '', deg: '' } })
    expect(metinler).toContain('ölçüyü girin')
    expect(container.querySelector('svg')?.children.length).toBeGreaterThan(5)
  })

  it('kanalla dışarı: menfez, kanal ölçüsü ve payı, fan ve panjur etiketleri; kanal Ø200 kalınlığında (gerçek çap, m)', () => {
    const { metinler, container } = fan()
    expect(metinler).toEqual(expect.arrayContaining(['Menfez %44', 'Ø200 · 10 m', '2 dirsek · %12', 'Fan', 'Panjur %44', '20 m² · tavan 2,7 m']))
    /* kanal gövdesi: dış çizgi iç çizgiden 3 px kalın; kalınlık Ø200 → 0,2 m × px/m (en az 6 px) */
    const kal = Array.from(container.querySelectorAll('path[stroke-width]')).map((p) => parseFloat(p.getAttribute('stroke-width') ?? '0'))
    const ic = kal.filter((k) => kal.some((j) => Math.abs(j - (k + 3)) < 0.11))
    expect(ic.length).toBeGreaterThan(0)
  })

  it('hava değişimi çipi: 6 değişim/saat → 10 dk; fana tıklanınca model listesine gider', () => {
    const { metinler, container, git } = fan()
    expect(metinler).toContain('↻ 10 dk’da bir')
    ;(container.querySelector('g[style*="cursor"]') as SVGGElement).dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(git).toHaveBeenCalledWith('model')
  })

  it('kaynaklı debi yönteminde alt etiket mekân adı ve saatlik debiyi yazar, hava değişimi çipi çizilmez', () => {
    const { metinler } = fan({ girdi: { mekan: 'banyo', yontem: 'kaynak' } })
    expect(metinler).toContain('Banyo, WC · saatte 85 m³')
    expect(metinler.some((t) => t.startsWith('↻'))).toBe(false)
  })

  it('duvardan dışarı: "Fan duvarda" yazısı hattın ilk çapıyla, menfez ve panjur yok', () => {
    const { metinler } = fan({ cikis: 'duvar', hat: HAT_DUVAR })
    expect(metinler).toContain('Fan duvarda · Ø100')
    expect(metinler).not.toContain('Fan')
    expect(metinler.some((t) => t.startsWith('Menfez') || t.startsWith('Panjur'))).toBe(false)
  })

  it('çatı fanı: "Çatı fanı" yazar, kanal ucundaki "Fan" etiketi yoktur', () => {
    const { metinler } = fan({ cati: true })
    expect(metinler).toContain('Çatı fanı')
    expect(metinler).not.toContain('Fan')
  })

  it('dar ekranda menfez ve panjur yazıları gizlenir (çizim mob)', () => {
    const { metinler } = fan({ mob: true })
    expect(metinler.some((t) => t.startsWith('Menfez') || t.startsWith('Panjur'))).toBe(false)
    /* telefonda çizimde yalnız tavan ölçüsü ve alt satır; Pa ve hız şeritte (TSR-325) */
    expect(metinler).not.toContain('Fan')
    expect(metinler).toContain('2,7 m')
  })

  it('akış çizgileri hareket sınıfını taşır (oda içi üç + hat)', () => {
    const { container } = fan()
    expect(container.querySelectorAll('.ha-akis').length).toBeGreaterThanOrEqual(4)
    expect(container.querySelectorAll('.ha-don').length).toBeGreaterThanOrEqual(1)
  })
})

const perdeS = perde({ en: '3', boy: '2.5', ic: '20', dis: '0', cephe: 'kismen', ruzgar: '5' }) as PerdeSonuc
/** Sahneye verilen cihaz: boyu, katalog çıkış hızı ve zemindeki hızı (örnek değerler; sahne hesap yapmaz). */
const CIHAZ = { govdeM: 0.95, cikisHiz: 11, zeminHiz: 3.31 }

describe('PerdeSahne', () => {
  const ciz = (o: { W?: number; H?: number; P?: PerdeSonuc | { hata: 'hp.hata-olcu' }; n?: number | null; cihaz?: typeof CIHAZ; ruzgar?: PerdeCephe | null; mob?: boolean } = {}) =>
    render(<svg><PerdeSahne W={o.W ?? 696} H={o.H ?? 540} P={o.P ?? perdeS} ilk={o.n === null ? null : { ...(o.cihaz ?? CIHAZ), n: o.n ?? 3 }} ruzgar={o.ruzgar === undefined ? 'kismen' : o.ruzgar} fmt={fmt} mob={o.mob} metin={PM} /></svg>)
  const yazilar = (c: HTMLElement): (string | null)[] => Array.from(c.querySelectorAll('text')).map((x) => x.textContent)

  it('hava perdesi: n birim, rüzgâr akışı sayısı, hızlar ve ölçü etiketi', () => {
    expect(perdeS.hata).toBeUndefined()
    const { container } = ciz()
    expect(container.querySelectorAll('[data-ha="birim"] > polygon[fill="hsl(var(--surface-card))"]').length).toBeGreaterThanOrEqual(3)
    /* rüzgâr "kısmen korunaklı" = 5 akış, her biri iki ok başıyla */
    expect(container.querySelectorAll('[data-ha="ruzgar"] > g')).toHaveLength(5)
    const t = yazilar(container)
    expect(t).toEqual(expect.arrayContaining(['rüzgâr', '2,5 m', '3,0 m × 2,5 m · 3 perde']))
    /* çıkış hızı katalog değeridir (işaretsiz), zemindeki hız türetilmiştir (≈) */
    expect(t).toContain('11,0 m/s çıkış')
    expect(t).toContain('≈ 3,31 m/s zemin')
    expect(container.querySelectorAll('[data-ha="jet"] .ha-akis').length).toBeGreaterThanOrEqual(5)
  })

  it('cephe açıldıkça rüzgâr akışı artar: korunaklı 3, kısmen 5, açık 7', () => {
    for (const [cephe, n] of [['korunakli', 3], ['kismen', 5], ['acik', 7]] as const) {
      expect(ciz({ ruzgar: cephe }).container.querySelectorAll('[data-ha="ruzgar"] > g'), cephe).toHaveLength(n)
      cleanup()
    }
  })

  it('rüzgâr yok: akış ve "rüzgâr" yazısı yok; öneri yok: tek birim, adet ve hız yazılmaz, jet durur', () => {
    const { container } = ciz({ ruzgar: null, n: null })
    expect(container.querySelector('[data-ha="ruzgar"]')).toBeNull()
    expect(yazilar(container).some((x) => x?.includes('m/s'))).toBe(false)
    expect(container.querySelectorAll('[data-ha="jet"] .ha-akis')).toHaveLength(0)
    const t = yazilar(container)
    expect(t).not.toContain('rüzgâr')
    expect(t).toContain('3,0 m × 2,5 m')
    expect(container.querySelectorAll('[data-ha="birim"] > path')).toHaveLength(1)
  })

  it('ölçü hatası: örnek kapı çizilir, jet ve hız yazıları çizilmez, çökmez', () => {
    const { container } = ciz({ P: { hata: 'hp.hata-olcu' }, n: null, ruzgar: null })
    expect(container.querySelector('[data-ha="jet"]')).toBeNull()
    expect(yazilar(container)).toEqual(['2,5 m', '1,5 m × 2,5 m'])
  })

  it('telefon: üst bant yok, hız ve rüzgâr yazıları çizimde değil; en üstteki çizim kabın üst boşluğuna 12 px içinde', () => {
    const { container } = ciz({ W: 341, H: 236, mob: true, ruzgar: 'korunakli' })
    expect(yazilar(container)).toEqual(['2,5 m', '3,0 m × 2,5 m · 3 perde'])
    const ys = Array.from(container.querySelectorAll('polygon')).filter((p) => !p.closest('[clip-path]')).flatMap((p) => (p.getAttribute('points') ?? '').split(' ').map((q) => parseFloat(q.split(',')[1] ?? 'NaN')))
    expect(Math.min(...ys)).toBeLessThanOrEqual(12)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0)
  })

  it('kamera taşmaz: 1366 ve 375 kaplarında her sınır noktası kabın içinde', () => {
    for (const [W, H, mob] of [[696, 540, false], [341, 236, true]] as const) for (const [en, boy] of [[0.5, 1.5], [3, 2.5], [10, 6]] as const) {
      const G = perdeGeometri(en, boy, mob), k = perdeKamera(G, W, H)
      for (const [x, y, z] of [[-0.2, 0, -0.22], [G.a + 0.2, 0, -0.22], [-0.2, 0, G.h], [G.a + 0.2, 0, G.h]] as const) {
        const p = izdusum(k, [x, y, z])
        expect(p[0]).toBeGreaterThanOrEqual(0); expect(p[0]).toBeLessThanOrEqual(W)
        expect(p[1]).toBeGreaterThanOrEqual(0); expect(p[1]).toBeLessThanOrEqual(H)
      }
    }
  })

  it('uç girdi: NaN, sonsuz, çok büyük ölçü ve çok büyük birim sayısında çizim sonlu ve sınırlı', () => {
    for (const v of [NaN, Infinity, -5, 1e9]) {
      const P = { ...perdeS, girdi: { ...perdeS.girdi, W: v, H: v } }
      const { container } = ciz({ P, n: v, cihaz: { govdeM: v, cikisHiz: v, zeminHiz: v } })
      expect(container.innerHTML).not.toMatch(/(?:points|d|x|y|cx|cy|r|transform|x1|y1|x2|y2)="[^"]*(?:NaN|Infinity)/)
      expect(container.querySelectorAll('polygon,path').length).toBeLessThan(1200)
      cleanup()
    }
  })

  /** Çizilen cihazların ön yüz genişliği ve konumu, m: kiremit çizgi cihazın iki ucundan 0,08 m içeridedir; px → m aynı derinlikteki (y 0,5) kamera ölçeğiyle. */
  const birimler = (W0: number, n: number, govde: number, mob = false): { x0: number; en: number }[] => {
    const [W, H] = mob ? [341, 236] : [696, 540]
    const P = { ...perdeS, girdi: { ...perdeS.girdi, W: W0, H: 2.5 } }
    const { container } = render(<svg><PerdeSahne W={W} H={H} P={P} ilk={{ ...CIHAZ, n, govdeM: govde }} ruzgar={null}fmt={fmt} mob={mob} metin={PM} /></svg>)
    const k = perdeKamera(perdeGeometri(W0, 2.5, mob, n * govde + (n - 1) * 0.06), W, H)
    const o = izdusum(k, [0, 0.5, 0])[0], m = izdusum(k, [1, 0.5, 0])[0] - o
    return Array.from(container.querySelectorAll('[data-ha="birim"] > path')).map((p) => {
      const [a = NaN, , b = NaN] = (p.getAttribute('d') ?? '').match(/-?[\d.]+/g)?.map(Number) ?? []
      return { x0: (Math.min(a, b) - o) / m - 0.08, en: Math.abs(b - a) / m + 0.16 }
    })
  }

  it('TSR-334: cihaz gerçek boyunda çizilir, kapıya göre esnemez (sınır 0,9 · 1,0 · 2,2 m; masaüstü ve telefon)', () => {
    for (const mob of [false, true]) for (const [W0, n, govde] of [[0.9, 1, 0.9], [0.9, 1, 0.95], [1, 1, 0.95], [2.2, 2, 1.23], [1.5, 1, 2]] as const) {
      const b = birimler(W0, n, govde, mob)
      expect(b).toHaveLength(n)
      for (const x of b) { expect(Math.abs(x.en - govde)).toBeLessThan(0.02); expect(x.x0).toBeGreaterThan(0) }
      cleanup()
    }
  })

  it('TSR-334: cihaz kapıya ortalanır; en küçük kapıda en kısa cihaz kapıyı tam örter', () => {
    const G = perdeGeometri(0.9, 2.5, false, 0.9)
    const [b] = birimler(0.9, 1, 0.9)
    expect(b?.x0).toBeCloseTo(G.xd0, 1)
    expect(G.xd1 - G.xd0).toBeCloseTo(0.9, 6)
  })

  it('TSR-334: birimler kapıdan taşınca duvar genişler, normalde çevre payı değişmez', () => {
    expect(perdeGeometri(1.5, 2.5, false, 1.51)).toEqual(perdeGeometri(1.5, 2.5, false))
    const G = perdeGeometri(1, 2.5, false, 4)
    expect(G.xd0 - 1.5).toBeGreaterThan(0)
    expect(G.a - G.xd1 - 1.5).toBeGreaterThan(0)
  })

  it('debi yok (hız 0): jet çizgileri akmaz', () => {
    const { container } = ciz({ cihaz: { ...CIHAZ, cikisHiz: 0 } })
    expect(container.querySelectorAll('[data-ha="jet"] .ha-akis')).toHaveLength(0)
  })
})

describe('Sahne kabı ve hareket', () => {
  it('kap ölçüsü okununca SVG o ölçüde çizilir; ölçü 0 iken çizilmez', () => {
    const w = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(640)
    const h = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(380)
    const a = render(<Sahne boy={400} etiket="Kesit">{(gw, gh) => <rect width={gw} height={gh} />}</Sahne>)
    const svg = a.container.querySelector('svg')
    expect(svg?.getAttribute('width')).toBe('640')
    expect(svg?.getAttribute('viewBox')).toBe('0 0 640 380')
    expect(svg?.getAttribute('aria-label')).toBe('Kesit')
    cleanup(); w.mockReturnValue(0); h.mockReturnValue(0)
    const b = render(<Sahne boy={400} etiket="Kesit">{() => <rect />}</Sahne>)
    expect(b.container.querySelector('svg')).toBeNull()
    w.mockRestore(); h.mockRestore()
  })

  it('prefers-reduced-motion akışı ve pervane dönüşünü durdurur (CSS kuralı)', () => {
    const css = readFileSync(path.join(__dirname, 'hesapla-sahne.css'), 'utf8')
    expect(css).toMatch(/\.ha-akis\{animation:ha-akis [^}]*infinite\}/)
    expect(css).toMatch(/\.ha-don\{animation:ha-don [^}]*infinite[^}]*\}/)
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{\.ha-akis,\.ha-don\{animation:none\}\}/)
  })

  it('sahne dosyalarında HEX renk ve keyfi Tailwind değeri yok; renkler jeton', () => {
    for (const ad of ['ortak', 'fan', 'perde', 'jet']) {
      const kaynak = readFileSync(path.join(__dirname, `hesapla-sahne-${ad}.tsx`), 'utf8')
      expect(kaynak, ad).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(kaynak, ad).not.toMatch(/className="[^"]*\[[^\]]+\]/)
    }
  })
})
