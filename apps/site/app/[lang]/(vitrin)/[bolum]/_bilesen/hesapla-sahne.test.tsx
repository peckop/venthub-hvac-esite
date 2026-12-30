import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PressureLoss } from '@/components/ds/data/basinc'
import { hatHesap, ihtiyac } from '@/lib/hesaplayici/fan-secim'
import { jet, perde, VARSAYILAN_HAT, type HatSatiri, type JetSonuc, type PerdeSonuc } from '@/lib/hesaplayici/hesap'
import { FanSahne, type FanSahneMetin } from './hesapla-sahne-fan'
import { JetSahne, type JetSahneMetin } from './hesapla-sahne-jet'
import { Sahne } from './hesapla-sahne-ortak'
import { PerdeSahne, type PerdeSahneMetin } from './hesapla-sahne-perde'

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
  it('hava perdesi: n birim, rüzgâr oku sayısı, hızlar ve ölçü etiketi', () => {
    expect(perdeS.hata).toBeUndefined()
    const { container } = render(<svg><PerdeSahne W={700} H={420} P={perdeS} ilk={{ n: 3 }} ruzgar="orta" fmt={fmt} metin={PM} /></svg>)
    expect(container.querySelectorAll('rect[rx="6"]')).toHaveLength(3)
    /* rüzgâr "orta" = 2 ok: soluk renkli çizgi + ok kafası, ikişer kez */
    expect(Array.from(container.querySelectorAll('path[transform^="translate"]')).filter((p) => p.getAttribute('stroke') === 'hsl(var(--text-on-dark-muted))')).toHaveLength(2)
    const t = Array.from(container.querySelectorAll('text')).map((x) => x.textContent)
    expect(t).toEqual(expect.arrayContaining(['rüzgâr', 'm/s çıkış', 'm/s zemin', '3,0 m × 2,5 m · 3 perde']))
    expect(t).toContain('≈ ' + fmt(perdeS.cikisHiz, 1))
    expect(t).toContain('≈ ' + fmt(perdeS.zeminHiz, 2))
    expect(container.querySelectorAll('.ha-akis').length).toBeGreaterThanOrEqual(5)
  })

  it('rüzgâr yok: ok ve "rüzgâr" yazısı yok; öneri yok: tek birim, adet yazılmaz', () => {
    const { container } = render(<svg><PerdeSahne W={700} H={420} P={perdeS} ilk={null} ruzgar="yok" fmt={fmt} metin={PM} /></svg>)
    expect(container.querySelectorAll('rect[rx="6"]')).toHaveLength(1)
    const t = Array.from(container.querySelectorAll('text')).map((x) => x.textContent)
    expect(t).not.toContain('rüzgâr')
    expect(t).toContain('3,0 m × 2,5 m')
  })

  it('ölçü hatası: örnek kapı çizilir, jet ve hız yazıları çizilmez, çökmez', () => {
    const { container } = render(<svg><PerdeSahne W={700} H={420} P={{ hata: 'hp.hata-olcu' }} ilk={null} ruzgar="yok" fmt={fmt} metin={PM} /></svg>)
    expect(container.querySelectorAll('.ha-akis')).toHaveLength(0)
    const t = Array.from(container.querySelectorAll('text')).map((x) => x.textContent)
    expect(t).toEqual(['1,5 m × 2,5 m'])
  })
})

describe('JetSahne', () => {
  it('otopark: fan sayısı = k × m (ilk öneri 6, yan aralık 10 m, en 20 m → 2 × 3)', () => {
    expect(jetS.hata).toBeUndefined()
    const { container } = render(<svg><JetSahne W={800} H={420} J={jetS} ilk={{ n: 6, aralik: { yan: 10 } }} fmt={fmt} metin={JM} /></svg>)
    expect(container.querySelectorAll('rect[rx="7"]')).toHaveLength(6)
    const t = Array.from(container.querySelectorAll('text')).map((x) => x.textContent)
    expect(t).toEqual(expect.arrayContaining(['temiz hava', 'egzoz', '50 m × 20 m · 6 jet fan']))
  })

  it('tünel: tek sıra, "çıkış" yazar; 14 üstü fan çizimde 14 ile sınırlanır', () => {
    const tunel: JetSonuc = { ...jetS, girdi: { ...jetS.girdi, tip: 'tunel' } }
    const { container } = render(<svg><JetSahne W={800} H={420} J={tunel} ilk={{ n: 20 }} fmt={fmt} metin={JM} /></svg>)
    expect(container.querySelectorAll('rect[rx="7"]')).toHaveLength(14)
    const t = Array.from(container.querySelectorAll('text')).map((x) => x.textContent)
    expect(t).toContain('çıkış')
    expect(t).not.toContain('egzoz')
    expect(t).toContain('50 m × 20 m · 20 jet fan')
  })

  it('hata ya da öneri yok: fan çizilmez, örnek plan ve ölçü yazısı kalır', () => {
    const a = render(<svg><JetSahne W={800} H={420} J={{ hata: 'jf.hata-olcu' }} ilk={null} fmt={fmt} metin={JM} /></svg>)
    expect(a.container.querySelectorAll('rect[rx="7"]')).toHaveLength(0)
    expect(Array.from(a.container.querySelectorAll('text')).map((x) => x.textContent)).toContain('50 m × 20 m')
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
