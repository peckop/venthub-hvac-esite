import { cleanup, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sozluk } from '@/i18n'
import { jet, type JetHata, type JetSonuc } from '@/lib/hesaplayici/hesap'
import { JET_FAN_BOYU, SIMGE_EN_AZ } from '@/lib/hesaplayici/jet-cizim'
import { jetOner } from '@/lib/hesaplayici/otopark'
import { HESAP_VERISI } from '@/lib/hesaplayici/veri'
import { HesaplaGovdesi } from './hesapla-govdesi.fikstur'
import { haMetinSuz, metinKur } from './hesapla-ortak'
import { JetSahne, type JetSahneProps } from './hesapla-sahne-jet'
import { jetSahneMetni } from './hesapla-yazi'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

/**
 * Jet fan aracının ölçekli üst bakışı (TSR-335; şartname HS2-47, HS2-47a, HS2-50). Adet gerçek `jet()` + `jetOner()` çıktısı ve gerçek üretici verisidir;
 * yazılar gerçek sözlükten gelir. Beklenen adetler yayında ölçülen sonuçlardır (150 × 100 m: 21, 300 × 200 m: 70).
 */
afterEach(cleanup)

const fmt = (x: number | null | undefined, k = 0): string => (x == null || !isFinite(x) ? '–' : x.toLocaleString('tr-TR', { maximumFractionDigits: k, minimumFractionDigits: k }))
const metinler = (dil: 'tr' | 'en') => jetSahneMetni(metinKur(haMetinSuz(sozluk(dil), dil)), 'Jet')
const hesap = (tip: 'otopark' | 'tunel', boy: number, en: number, mod: 'normal' | 'duman' = 'normal', yukseklik = 3) => jet({ tip, mod, boy, en, yukseklik, kapasite: 40, trafik: 100, pay: 20, mevsim: 'yaz', guc: '30', karsi: 0 })

interface Secenek { J: JetSonuc | JetHata; ilk?: JetSahneProps['ilk']; mob?: boolean; dil?: 'tr' | 'en' }
function ciz({ J, ilk, mob = false, dil = 'tr' }: Secenek) {
  const o = jetOner(J, HESAP_VERISI).liste[0]
  const oneri = ilk === undefined ? (o ? { n: o.n, aralik: o.aralik, fanlar: o.fanlar } : null) : ilk
  const { container } = render(<svg><JetSahne W={mob ? 341 : 696} H={mob ? 236 : 540} J={J} ilk={oneri} fmt={fmt} mob={mob} metin={metinler(dil)} /></svg>)
  const say = (g: Element | null | undefined): number[] => (/translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/.exec(g?.getAttribute('transform') ?? '') ?? []).slice(1).map(Number)
  const fanlar = Array.from(container.querySelectorAll('[data-ha="fan"] > [data-fan]')).map((g) => { const [x = NaN, y = NaN, k = NaN] = say(g); return { x, y, boy: 38 * k } })
  const zemin = Array.from(container.querySelectorAll('polygon')).find((p) => /-zem\)$/.test(p.getAttribute('fill') ?? ''))
  const nok = (zemin?.getAttribute('points') ?? '').split(' ').map((p) => p.split(',').map(Number))
  const kutu = zemin ? { x0: nok[0]?.[0] ?? NaN, y0: nok[0]?.[1] ?? NaN, x1: nok[2]?.[0] ?? NaN, y1: nok[2]?.[1] ?? NaN } : null
  const yazilar = Array.from(container.querySelectorAll('text')).map((t) => (t.textContent ?? '').replace(/\u00A0/g, ' '))
  return { container, fanlar, kutu, yazilar, n: oneri?.n ?? 0, seri: oneri?.aralik?.seri, hareketli: container.querySelectorAll('.ha-akis, .ha-don').length }
}

describe('otopark: çizilen = yazılan, oran ve aralık ölçekli', () => {
  /* boy, en, adet, sıra sayısı: tablo aralığı 15 m (yan) ve 55 ya da 70 m (seri) */
  const UCLAR = [[50, 20, 2, 2], [100, 20, 4, 2], [150, 100, 21, 7], [300, 200, 70, 14]] as const
  for (const mob of [false, true]) it.each(UCLAR)(`%i × %i m: %i fan (${mob ? 375 : 1366})`, (boy, en, adet, sira) => {
    const { fanlar, kutu, yazilar, hareketli } = ciz({ J: hesap('otopark', boy, en), mob })
    expect(fanlar).toHaveLength(adet)
    expect(yazilar).toContain(`${boy} m × ${en} m · ${adet} jet fan`)
    if (kutu === null) throw new Error('zemin yok')
    const gen = kutu.x1 - kutu.x0, yuk = kutu.y1 - kutu.y0, s = gen / boy
    /* oran: iki eksende aynı px/m */
    expect(Math.abs(yuk / en - s)).toBeLessThan(0.3 / en + 0.01)
    /* aralık: girilen ölçünün eşit bölümü, aynı ölçekte */
    const satir = [...new Set(fanlar.map((f) => f.y))]
    expect(satir).toHaveLength(sira)
    const ilkSira = fanlar.filter((f) => f.y === satir[0])
    expect(ilkSira).toHaveLength(adet / sira)
    ilkSira.forEach((f, i) => expect(Math.abs((f.x - kutu.x0) / s - ((i + 0.5) * boy * sira) / adet)).toBeLessThan(0.2 / s + 0.3))
    expect(Math.abs(((satir[1] ?? NaN) - (satir[0] ?? NaN)) / s - en / sira)).toBeLessThan(0.3 / s)
    /* fan boyu gerçek; okunur simgenin altına inmez, üstüne de büyütülmez */
    for (const f of fanlar) expect(Math.abs(f.boy - Math.max(SIMGE_EN_AZ, JET_FAN_BOYU * s))).toBeLessThan(0.1)
    /* simgeler üst üste binmez */
    expect((satir[1] ?? NaN) - (satir[0] ?? NaN)).toBeGreaterThan((fanlar[0]?.boy ?? NaN) * (18 / 38))
    expect(hareketli).toBeGreaterThan(0)
    expect(hareketli).toBeLessThanOrEqual(12)
  })

  it('kat, duvar ve yazılar kabın içinde kalır; en uzun ve en dar kat dahil', () => {
    for (const mob of [false, true]) for (const [boy, en] of [[300, 200], [20, 100], [15000, 10], [15, 200]] as const) {
      const { kutu } = ciz({ J: hesap('otopark', boy, en), mob }), d = mob ? 12 : 20
      if (kutu === null) throw new Error('zemin yok')
      expect(kutu.x0 - d).toBeGreaterThanOrEqual(0); expect(kutu.x1 + d).toBeLessThanOrEqual(mob ? 341 : 696)
      expect(kutu.y0 - d).toBeGreaterThanOrEqual(mob ? 22 : 30); expect(kutu.y1 + d).toBeLessThanOrEqual((mob ? 236 : 540) - 30)
      cleanup()
    }
  })

  it('araç gerçek boydadır; çok küçülünce çizilmez. Rampa ve kolon yoktur (araç sormaz)', () => {
    const { container, kutu } = ciz({ J: hesap('otopark', 50, 20) })
    const araclar = Array.from(container.querySelectorAll('use'))
    expect(araclar.length).toBeGreaterThan(0)
    const s = ((kutu?.x1 ?? NaN) - (kutu?.x0 ?? NaN)) / 50
    for (const a of araclar) expect(Number(/scale\(([\d.]+)\)/.exec(a.getAttribute('transform') ?? '')?.[1])).toBeCloseTo(s, 1)
    cleanup()
    expect(ciz({ J: hesap('otopark', 300, 200), mob: true }).container.querySelectorAll('use')).toHaveLength(0)
  })

  it('ölçek çubuğu katla aynı ölçektedir ve uzunluğunu yazar', () => {
    for (const [boy, en, m] of [[50, 20, 5], [300, 200, 50]] as const) {
      const { container, kutu, yazilar } = ciz({ J: hesap('otopark', boy, en) })
      const g = container.querySelector('[data-ha="olcek"]'), [x0 = NaN, , , x1 = NaN] = (g?.querySelector('path')?.getAttribute('d') ?? '').match(/[\d.]+/g)?.map(Number) ?? []
      expect(Number(g?.getAttribute('data-m'))).toBe(m)
      expect(yazilar).toContain(m + ' m')
      expect(Math.abs((x1 - x0) / m - ((kutu?.x1 ?? NaN) - (kutu?.x0 ?? NaN)) / boy)).toBeLessThan(0.05)
      cleanup()
    }
  })

  it('adedi itki belirleyince de sıralar eşittir: 50 × 20 m, 2.175 araç, hepsi hareketli → 2 sırada 4 fan', () => {
    const { fanlar, yazilar } = ciz({ J: jet({ tip: 'otopark', mod: 'normal', boy: 50, en: 20, yukseklik: 3, kapasite: 2175, trafik: '', pay: 100, mevsim: 'yaz', guc: '30', karsi: 0 }) })
    expect([...new Set(fanlar.map((f) => f.y))].map((y) => fanlar.filter((f) => f.y === y).length)).toEqual([2, 2])
    expect(yazilar).toContain('50 m × 20 m · 4 jet fan')
  })
})

describe('tünel: ölçekli şerit ve kısaltma (HS2-47a)', () => {
  const kesik = (c: HTMLElement) => c.querySelectorAll('[data-ha="kesik"]').length

  it('sığan tünel bütün çizilir: kesik ve kısaltma yazısı yok, "çıkış" yazar', () => {
    const { container, fanlar, n, yazilar } = ciz({ J: hesap('tunel', 300, 20, 'duman') })
    expect(n).toBe(23)
    expect(fanlar).toHaveLength(23)
    expect(kesik(container)).toBe(0)
    expect(yazilar).toContain('çıkış')
    expect(yazilar).not.toContain('egzoz')
    expect(yazilar.join(' ')).not.toContain('kısalt')
    const z = container.querySelector('[data-ha="zemin"]')
    /* zemin kesik payı kadar (iki yanda 4 px) geniş çizilip kırpılır */
    expect((Number(z?.getAttribute('width')) - 8) / Number(z?.getAttribute('height'))).toBeCloseTo(300 / 20, 0)
  })

  for (const mob of [false, true]) it(`2000 m, çok fan: ortası kesilir, görünmeyen fan yazılır, uçlarda aralık gerçektir (${mob ? 375 : 1366})`, () => {
    const { container, fanlar, n, yazilar, hareketli } = ciz({ J: hesap('tunel', 2000, 20, 'duman'), mob })
    expect(n).toBe(41)
    expect(kesik(container)).toBe(2)
    const yazi = yazilar.find((t) => t.startsWith('Kesik yerde')) ?? '', [, m = '', gizli = ''] = /^Kesik yerde ([\d.]+) m ve (\d+) jet fan gösterilmiyor\.$/.exec(yazi) ?? []
    expect(fanlar.length).toBeGreaterThanOrEqual(4)
    expect(fanlar.length + Number(gizli)).toBe(41)
    expect(yazilar).toContain('Tünel kısaltılarak çizildi. Fan aralığı 49 m.')
    /* px/m iki eksende aynı: en 20 m, aralık 2000 ÷ 41 m; görünen boy + yazılan gizli boy = 2000 m */
    const z = Array.from(container.querySelectorAll('[data-ha="zemin"]')), s = Number(z[0]?.getAttribute('height')) / 20
    expect(((fanlar[1]?.x ?? NaN) - (fanlar[0]?.x ?? NaN)) / s).toBeCloseTo(2000 / 41, 0)
    const gorunen = z.reduce((t, r) => t + Number(r.getAttribute('width')) - (mob ? 6 : 8), 0) / s
    expect(Math.abs(gorunen + Number(m.replace('.', '')) - 2000)).toBeLessThan(6)
    expect(hareketli).toBeLessThanOrEqual(12)
  })

  for (const mob of [false, true]) it(`2000 m, az fan: bütün fanlar çizilir, kesikler aralarındadır (${mob ? 375 : 1366})`, () => {
    const { container, fanlar, n, yazilar } = ciz({ J: hesap('tunel', 2000, 20), mob })
    expect(n).toBe(2)
    expect(fanlar).toHaveLength(2)
    expect(kesik(container)).toBe(6)
    expect(yazilar).toContain('Tünel kısaltılarak çizildi. Fan aralığı 1.000 m.')
    expect(yazilar.some((t) => /^Kesik yerlerde 1\.\d{3} m gösterilmiyor\.$/.test(t))).toBe(true)
  })

  it('EN: kısaltma metni ve tekil/çoğul', () => {
    const { yazilar } = ciz({ J: hesap('tunel', 2000, 20, 'duman'), dil: 'en' })
    expect(yazilar.some((t) => /^Tunnel drawn shortened\. Fan spacing \d+ m\.$/.test(t))).toBe(true)
    expect(yazilar.some((t) => /^The break hides [\d.,]+ m and \d+ jet fans\.$/.test(t))).toBe(true)
    cleanup()
    expect(ciz({ J: hesap('tunel', 2000, 20), dil: 'en' }).yazilar.some((t) => /^The breaks hide [\d.,]+ m\.$/.test(t))).toBe(true)
  })
})

describe('şerit yerine yazılan cümle (HS2-50)', () => {
  it.each([
    ['tr', 'Üstten görünüş. Sıralar en çok 15 m, arka arkaya en çok 55 m aralıkla.'],
    ['en', 'Seen from above. Rows are at most 15 m apart, fans in a row at most 55 m apart.'],
  ] as const)('%s: "ölçekli değildir" yok, aralık tablo üst sınırıdır', (dil, cumle) => {
    const kap = document.createElement('div')
    kap.innerHTML = renderToStaticMarkup(
      <HesaplaGovdesi arac="jet" dil={dil === 'en' ? 'EN' : 'TR'} mobil={false} metin={haMetinSuz(sozluk(dil), dil)} serit={{}} urunler={{}} veri={HESAP_VERISI} anasayfaHref="/" teklifHref="/" ilkOneri={null} />,
    )
    expect((kap.querySelector('.ha-pay')?.textContent ?? '').replace(/\u00A0/g, ' ')).toBe(cumle)
  })
})

describe('salt görünüm ve hata yolları', () => {
  it('seçme, sürükleme, klavye öğesi yok', () => {
    for (const J of [hesap('otopark', 150, 100), hesap('tunel', 2000, 20)]) {
      expect(ciz({ J }).container.querySelectorAll('[data-nesne],[tabindex],[role="button"],[aria-pressed]')).toHaveLength(0)
      cleanup()
    }
  })

  it('öneri yok: fan ve hareket yok, ölçü yazısı kalır; ölçü hatasında örnek kat çizilir', () => {
    for (const [J, ad] of [[hesap('otopark', 80, 30), '80 m × 30 m'], [hesap('tunel', 80, 30), '80 m × 30 m'], [{ hata: 'jf.hata-olcu' }, '50 m × 20 m']] as const) {
      const { container, fanlar, yazilar, hareketli } = ciz({ J, ilk: null })
      expect(fanlar).toHaveLength(0)
      expect(container.querySelector('[data-ha="fan"]')).toBeNull()
      expect(hareketli).toBe(0)
      expect(yazilar).toContain(ad)
      cleanup()
    }
  })

  it('uç girdi: NaN, çok büyük adet ve ölçüde çizim sonlu ve sınırlı', () => {
    const J0 = hesap('otopark', 50, 20) as JetSonuc
    for (const tip of ['otopark', 'tunel'] as const) for (const n of [NaN, 1e9, -3]) for (const [L, W] of [[1e9, NaN], [15000, 200], [0.01, 200]] as const) {
      const { container } = ciz({ J: { ...J0, girdi: { ...J0.girdi, tip, L, W } }, ilk: { n, aralik: { yan: 0, seri: 0 }, fanlar: [{ x: 1, y: 1, yon: 0 }, { x: 1, y: 1, yon: 0 }] } })
      expect(container.innerHTML).not.toMatch(/="[^"]*(?:NaN|Infinity)/)
      expect(container.querySelectorAll('polygon,path,rect,use').length).toBeLessThan(3000)
      cleanup()
    }
  })
})
