import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PressureLoss } from '@/components/ds/data/basinc'
import { hatHesap, ihtiyac } from '@/lib/hesaplayici/fan-secim'
import { jet, perde, VARSAYILAN_HAT, type HatSatiri, type JetSonuc, type PerdeSonuc } from '@/lib/hesaplayici/hesap'
import { FanSahne, type FanSahneMetin } from './hesapla-sahne-fan'
import { JetSahne, jetDizilim, jetGeometri, jetKamera, type JetSahneMetin } from './hesapla-sahne-jet'
import { Sahne } from './hesapla-sahne-ortak'
import { PerdeSahne, perdeGeometri, perdeKamera, type PerdeSahneMetin } from './hesapla-sahne-perde'
import { izdusum } from './hesapla-sahne-olcu'

afterEach(cleanup)

/**
 * Hesapla canlı kesit sahneleri (TSR-311 dilim 2a). Sahneler hesap yapmaz; girdi lib sonuçlarıdır. Beklenen sayılar çizimin kuralından elle çıkarıldı
 * (Ø200 kanal kalınlığı = 8 + 200/26; Ø200 yuvarlak kanal etiketi; perde ve jet birim sayıları = ilk önerinin sayısı).
 * Metinler testte Türkçe verilir: bileşende düz yazı yoktur, hepsi `metin` nesnesinden gelir.
 */
const fmt = (x: number | null | undefined, k = 0): string => (x == null || !isFinite(x) ? '–' : x.toLocaleString('tr-TR', { maximumFractionDigits: k, minimumFractionDigits: k }))

const FM: FanSahneMetin = {
  etiket: 'Bina kesiti', menfez: 'Menfez', panjur: 'Panjur', fan: 'Fan', catiFan: 'Çatı fanı', fanDuvarda: 'Fan duvarda · Ø{cap}', olcuGirin: 'ölçüyü girin',
  kaynakEtiket: '{ad} · saatte {debi} m³', olcuEtiket: '{a} m² · tavan {h} m', dkdaBir: '↻ {n} dk’da bir', dirsek: '{n} dirsek',
  kanalYuvarlak: 'Ø{cap} · {boy} m', kanalDikdortgen: '{a}×{b} · {boy} m', yuzde: '%{n}', yok: '–',
}
const PM: PerdeSahneMetin = { etiket: 'Perde kesiti', ruzgar: 'rüzgâr', cikisHiz: 'm/s çıkış', zeminHiz: 'm/s zemin', yaklasik: '≈ {n}', olcu: '{en} m × {boy} m', olcuAdet: '{en} m × {boy} m · {n} perde' }
const JM: JetSahneMetin = { etiket: 'Jet planı', temizHava: 'temiz hava', cikis: 'çıkış', egzoz: 'egzoz', olcu: '{boy} m × {en} m', olcuAdet: '{boy} m × {en} m · {n} jet fan' }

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
    expect(metinler).toEqual(expect.arrayContaining(['Menfez %45', 'Ø200 · 10 m', '2 dirsek · %11', 'Fan', 'Panjur %44', '20 m² · tavan 2,7 m']))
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

const perdeS = perde({ en: '3', boy: '2.5', uygulama: 'konfor', ruzgar: 'orta', trafik: 'orta' }) as PerdeSonuc
const jetS = jet({ tip: 'otopark', mod: 'normal', boy: '50', en: '20', yukseklik: '3', kapasite: '40', trafik: '100' }) as JetSonuc

describe('PerdeSahne', () => {
  const ciz = (o: { W?: number; H?: number; P?: PerdeSonuc | { hata: 'hp.hata-olcu' }; n?: number | null; ruzgar?: string; mob?: boolean } = {}) =>
    render(<svg><PerdeSahne W={o.W ?? 696} H={o.H ?? 540} P={o.P ?? perdeS} ilk={o.n === null ? null : { n: o.n ?? 3 }} ruzgar={o.ruzgar ?? 'orta'} fmt={fmt} mob={o.mob} metin={PM} /></svg>)
  const yazilar = (c: HTMLElement): (string | null)[] => Array.from(c.querySelectorAll('text')).map((x) => x.textContent)

  it('hava perdesi: n birim, rüzgâr akışı sayısı, hızlar ve ölçü etiketi', () => {
    expect(perdeS.hata).toBeUndefined()
    const { container } = ciz()
    expect(container.querySelectorAll('[data-ha="birim"] > polygon[fill="hsl(var(--surface-card))"]').length).toBeGreaterThanOrEqual(3)
    /* rüzgâr "orta" = 5 akış, her biri iki ok başıyla */
    expect(container.querySelectorAll('[data-ha="ruzgar"] > g')).toHaveLength(5)
    const t = yazilar(container)
    expect(t).toEqual(expect.arrayContaining(['rüzgâr', '2,5 m', '3,0 m × 2,5 m · 3 perde']))
    expect(t).toContain('≈ ' + fmt(perdeS.cikisHiz, 1) + ' m/s çıkış')
    expect(t).toContain('≈ ' + fmt(perdeS.zeminHiz, 2) + ' m/s zemin')
    expect(container.querySelectorAll('[data-ha="jet"] .ha-akis').length).toBeGreaterThanOrEqual(5)
  })

  it('rüzgâr yok: akış ve "rüzgâr" yazısı yok; öneri yok: tek birim, adet yazılmaz', () => {
    const { container } = ciz({ ruzgar: 'yok', n: null })
    expect(container.querySelector('[data-ha="ruzgar"]')).toBeNull()
    const t = yazilar(container)
    expect(t).not.toContain('rüzgâr')
    expect(t).toContain('3,0 m × 2,5 m')
    expect(container.querySelectorAll('[data-ha="birim"] > path')).toHaveLength(1)
  })

  it('ölçü hatası: örnek kapı çizilir, jet ve hız yazıları çizilmez, çökmez', () => {
    const { container } = ciz({ P: { hata: 'hp.hata-olcu' }, n: null, ruzgar: 'yok' })
    expect(container.querySelector('[data-ha="jet"]')).toBeNull()
    expect(yazilar(container)).toEqual(['2,5 m', '1,5 m × 2,5 m'])
  })

  it('telefon: üst bant yok, hız ve rüzgâr yazıları çizimde değil; en üstteki çizim kabın üst boşluğuna 12 px içinde', () => {
    const { container } = ciz({ W: 341, H: 236, mob: true, ruzgar: 'hafif' })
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
      const { container } = ciz({ P, n: v })
      expect(container.innerHTML).not.toMatch(/(?:points|d|x|y|cx|cy|r|transform|x1|y1|x2|y2)="[^"]*(?:NaN|Infinity)/)
      expect(container.querySelectorAll('polygon,path').length).toBeLessThan(1200)
      cleanup()
    }
  })

  /** Çizilen cihazların ön yüz genişliği ve konumu, m: kiremit çizgi cihazın iki ucundan 0,08 m içeridedir; px → m aynı derinlikteki (y 0,5) kamera ölçeğiyle. */
  const birimler = (W0: number, n: number, govde: number, mob = false): { x0: number; en: number }[] => {
    const [W, H] = mob ? [341, 236] : [696, 540]
    const P = { ...perdeS, girdi: { ...perdeS.girdi, W: W0, H: 2.5 } }
    const { container } = render(<svg><PerdeSahne W={W} H={H} P={P} ilk={{ n, govde }} ruzgar="yok" fmt={fmt} mob={mob} metin={PM} /></svg>)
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
    const { container } = ciz({ P: { ...perdeS, cikisHiz: 0 } })
    expect(container.querySelectorAll('[data-ha="jet"] .ha-akis')).toHaveLength(0)
  })
})

describe('JetSahne', () => {
  const ciz = (o: { J?: JetSonuc | { hata: 'jf.hata-olcu' }; ilk?: { n: number; aralik?: { yan: number } | null } | null; mob?: boolean } = {}) =>
    render(<svg><JetSahne W={o.mob ? 341 : 696} H={o.mob ? 236 : 540} J={o.J ?? jetS} ilk={o.ilk === undefined ? { n: 6, aralik: { yan: 10 } } : o.ilk} fmt={fmt} mob={o.mob} metin={JM} /></svg>)
  const yazilar = (c: HTMLElement): (string | null)[] => Array.from(c.querySelectorAll('text')).map((x) => x.textContent)
  const tunel: JetSonuc = { ...jetS, girdi: { ...jetS.girdi, tip: 'tunel' } }

  it('otopark: fan sayısı = k × m (ilk öneri 6, yan aralık 10 m, en 20 m → 2 × 3); yazılar', () => {
    expect(jetS.hata).toBeUndefined()
    expect(jetDizilim(false, 20, { n: 6, aralik: { yan: 10 } })).toEqual({ k: 2, m: 3, adet: 6 })
    const { container } = ciz()
    expect(container.querySelectorAll('[data-ha="fan"] > polygon[fill="url(#ha-fan)"]')).toHaveLength(6)
    expect(yazilar(container)).toEqual(expect.arrayContaining(['temiz hava', 'egzoz', '50 m × 20 m · 6 jet fan']))
  })

  it('tünel: tek sütun, "çıkış" yazar; çizilen fan en çok 14', () => {
    expect(jetDizilim(true, 10, { n: 20 })).toEqual({ k: 1, m: 14, adet: 14 })
    const { container } = ciz({ J: tunel, ilk: { n: 20 } })
    expect(container.querySelectorAll('[data-ha="fan"] > polygon[fill="url(#ha-fan)"]')).toHaveLength(14)
    const t = yazilar(container)
    expect(t).toContain('çıkış')
    expect(t).not.toContain('egzoz')
    expect(t).toContain('50 m × 20 m · 20 jet fan')
  })

  it('uzak ölçek: 100 m × 40 m, 6 fan: fan çizimi 50 m × 20 m ile aynı okunur boyutta kalır', () => {
    const fanKutu = (c: HTMLElement): number[] => Array.from(c.querySelectorAll('[data-ha="fan"] > polygon[fill="url(#ha-fan)"]')).map((p) => {
      const xs = (p.getAttribute('points') ?? '').split(' ').map((s) => Number(s.split(',')[0]))
      return Math.round(Math.max(...xs) - Math.min(...xs))
    })
    const kucuk = ciz()
    const buyuk = ciz({ J: { ...jetS, girdi: { ...jetS.girdi, L: 100, W: 40 } } })
    expect(fanKutu(buyuk.container)).toHaveLength(6)
    expect(Math.min(...fanKutu(buyuk.container))).toBeGreaterThanOrEqual(12)
    expect(Math.min(...fanKutu(kucuk.container))).toBeGreaterThanOrEqual(12)
  })

  it('akış çizgisinin ucunda ok başı var; debi yokken çizgiler durur', () => {
    const { container } = ciz()
    const cizgi = container.querySelectorAll('[data-ha="fan"] .ha-akis').length
    expect(cizgi).toBeGreaterThan(0)
    expect(container.querySelectorAll('[data-ha="fan"] .ha-akis + path').length).toBe(cizgi)
    const yok = ciz({ ilk: null })
    expect(yok.container.querySelectorAll('.ha-akis')).toHaveLength(0)
  })

  it('hata ya da öneri yok: fan çizilmez, örnek sahne ve ölçü yazısı kalır', () => {
    const a = ciz({ J: { hata: 'jf.hata-olcu' }, ilk: null })
    expect(a.container.querySelector('[data-ha="fan"]')).toBeNull()
    expect(yazilar(a.container)).toContain('50 m × 20 m')
  })

  it('telefon: çizim çökmez, yazılar aynı; hareketli çizgiler fanlarla birlikte gelir', () => {
    const { container } = ciz({ mob: true })
    expect(yazilar(container)).toContain('50 m × 20 m · 6 jet fan')
    expect(container.querySelectorAll('[data-ha="fan"] .ha-akis').length).toBeGreaterThan(0)
  })

  it('uç girdi: çok büyük adet ve ölçüde çizim sonlu ve sınırlı', () => {
    for (const n of [NaN, 1e9, -3]) {
      const { container } = ciz({ ilk: { n, aralik: { yan: 0 } }, J: { ...jetS, girdi: { ...jetS.girdi, L: 1e9, W: NaN } } })
      expect(container.innerHTML).not.toMatch(/(?:points|d|x|y|cx|cy|transform)="[^"]*(?:NaN|Infinity)/)
      expect(container.querySelectorAll('polygon,path').length).toBeLessThan(3000)
      cleanup()
    }
  })

  it('kamera taşmaz: iki kapta, iki tür için sınır noktaları kabın içinde', () => {
    for (const mob of [false, true]) for (const tun of [false, true]) {
      const [W, H] = mob ? [341, 236] : [696, 540], G = jetGeometri(tun), k = jetKamera(G, W, H, mob)
      for (const [x, y, z] of [[-0.2, 0, -0.22], [G.Wd + 0.2, 0, -0.22], [-0.2, 0, G.hd], [G.Wd + 0.2, 0, G.hd], [0, G.Ld, G.hd]] as const) {
        const p = izdusum(k, [x, y, z])
        expect(p[0]).toBeGreaterThanOrEqual(0); expect(p[0]).toBeLessThanOrEqual(W)
        expect(p[1]).toBeGreaterThanOrEqual(0); expect(p[1]).toBeLessThanOrEqual(H)
      }
    }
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
