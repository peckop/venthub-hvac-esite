import { calismaNoktasi, egriAra, type CalismaNoktasi, type EgriNokta } from '@/components/ds/data/fanEgrisi'
import { hattiKeser } from '@/lib/hesaplayici/fan-hatti'

/**
 * Karşılaştırma grafiğinin saf hesabı (URN-447; şartname OPS-967/1017 örneği "Eğri bölümü"). DOM ve metin yok.
 * Hüküm burada HESAPLANMAZ: çalışma noktası ve oran ürün sayfası ile Hesapla'nın ortak hesabından (`calismaNoktasi`), eğrinin hattı kesip kesmediği Hesapla'nın
 * fan seçimindeki denetimden (`hattiKeser`) gelir. Hız kademesi de onlardaki gibidir: ihtiyaca yeten en düşük kademe, yoksa en yüksek kademe.
 */

export interface EgriKademe {
  ad: string
  pq: EgriNokta[]
}

export type Hukum = 'egriyok' | 'bekle' | 'yok' | 'yeter' | 'buyuk' | 'sinirda' | 'yetmez'
export interface ModelSonucu {
  hukum: Hukum
  nokta?: CalismaNoktasi
}

/** Model başına çizgi biçimi: renk iki tondur, modeller numara ve kesik biçimiyle ayrılır (renk tek başına anlam taşımaz). */
export const EGRI_RENK = ['--primary-navy', '--action-terracotta-deep'] as const
export const EGRI_KESIK: ReadonlyArray<string | undefined> = [undefined, '7 4', '14 4 3 4', '2 3']
export const EGRI_KALIN: readonly number[] = [3, 2, 3, 2]

/** Çizilebilir kademeler: en az iki noktalı, debiye göre artan. */
export function egriHazirla(kademeler: readonly EgriKademe[]): EgriKademe[] {
  return kademeler.filter((k) => k.pq.length >= 2).map((k) => ({ ad: k.ad, pq: [...k.pq].sort((a, b) => a[0] - b[0]) }))
}

export function modelSonucu(kademeler: readonly EgriKademe[], q: number | null, p: number | null): ModelSonucu {
  if (kademeler.length === 0) return { hukum: 'egriyok' }
  if (q === null || p === null) return { hukum: 'bekle' }
  const nokta = calismaNoktasi(kademeler, q, p)
  if (nokta === null || !hattiKeser(nokta.x, q, p)) return { hukum: 'yok' }
  return { hukum: nokta.h as Hukum, nokta }
}

/** Girdi kutusu: boş ve sıfır debi "henüz girilmedi"dir; okunamayan yazı hatadır (sessizce başka sayıya çevrilmez). Binlik ayraç dilin yazımıyla okunur: TR "1.145", EN "1,145". */
export function girdiOku(yazi: string, dil: 'TR' | 'EN', sifirOlur: boolean): { deger: number | null; gecersiz: boolean } {
  const ham = yazi.replace(/\s/g, '')
  if (ham === '') return { deger: null, gecersiz: false }
  const binlik = dil === 'TR' ? /^\d{1,3}(\.\d{3})+(,\d*)?$/ : /^\d{1,3}(,\d{3})+(\.\d*)?$/
  const sade = binlik.test(ham) ? ham.replace(dil === 'TR' ? /\./g : /,/g, '') : ham
  if (!/^\d+([.,]\d*)?$/.test(sade)) return { deger: null, gecersiz: true }
  const n = Number(sade.replace(',', '.'))
  if (!Number.isFinite(n)) return { deger: null, gecersiz: true } // yüzlerce haneli yazı Infinity olup grafiği NaN yapmasın
  return { deger: n > 0 || sifirOlur ? n : null, gecersiz: false }
}

/** Eksen adımı: 1, 2, 2,5 ya da 5 × 10ⁿ; yaklaşık beş aralık. */
export function eksenAdimi(enCok: number): number {
  if (!(enCok > 0)) return 1
  const ham = enCok / 5
  const us = Math.pow(10, Math.floor(Math.log10(ham)))
  const f = ham / us
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * us
}

const SOL = 52
const SAG = 26
const UST = 28
const ALT = 34

export interface GrafikGirdisi {
  /** Modelin numarası (0'dan) ve çizilebilir kademeleri; eğrisi olmayan model verilmez. */
  modeller: ReadonlyArray<{ i: number; kademeler: readonly EgriKademe[]; sonuc: ModelSonucu }>
  q: number | null
  p: number | null
  genislik: number
  yukseklik: number
}

export interface Grafik {
  genislik: number
  yukseklik: number
  sol: number
  sag: number
  ust: number
  alt: number
  /** Eksenin sonundaki debi. */
  enCokQ: number
  xCizgileri: Array<{ x: number; deger: number }>
  yCizgileri: Array<{ y: number; deger: number }>
  /** `dusuk`: model en yükseğin altındaki bir hızda yetiyorsa o hızın eğrisi (ince çizilir). */
  egriler: Array<{ i: number; yol: string; dusuk?: string }>
  rozetler: Array<{ i: number; x: number; y: number }>
  hat?: string
  noktalar: Array<{ i: number; x: number; y: number }>
  ihtiyac?: { x: number; y: number }
  X: (q: number) => number
  Y: (p: number) => number
}

const f1 = (n: number): string => n.toFixed(1)

/** Eğrilerin en büyük debisi ve basıncı (kaydırıcı üst sınırı ve eksen buradan). */
export function egriSinirlari(modeller: ReadonlyArray<{ kademeler: readonly EgriKademe[] }>): { q: number; p: number } {
  const noktalar = modeller.flatMap((m) => m.kademeler.flatMap((k) => k.pq))
  return { q: Math.max(0, ...noktalar.map((n) => n[0])), p: Math.max(0, ...noktalar.map((n) => n[1])) }
}

export function grafikKur({ modeller, q, p, genislik, yukseklik }: GrafikGirdisi): Grafik {
  const sinir = egriSinirlari(modeller)
  const girdiVar = q !== null && p !== null
  const hamQ = Math.max(sinir.q, (q ?? 0) * 1.1)
  const hamP = Math.max(sinir.p, (p ?? 0) * 1.15)
  const adimQ = eksenAdimi(hamQ)
  const adimP = eksenAdimi(hamP)
  const enCokQ = Math.max(1, Math.ceil(hamQ / adimQ)) * adimQ
  const enCokP = Math.max(1, Math.ceil(hamP / adimP)) * adimP
  const X = (v: number): number => SOL + (v / enCokQ) * (genislik - SOL - SAG)
  const Y = (v: number): number => UST + (1 - v / enCokP) * (yukseklik - UST - ALT)
  const yol = (pts: ReadonlyArray<readonly [number, number]>): string => pts.map((n, j) => `${j === 0 ? 'M' : 'L'}${f1(X(n[0]))} ${f1(Y(Math.max(0, n[1])))}`).join(' ')
  const cizgiler = (enCok: number, adim: number): number[] => Array.from({ length: Math.round(enCok / adim) + 1 }, (_, i) => i * adim)

  const noktalar = modeller.flatMap(({ i, sonuc }) => (sonuc.nokta === undefined ? [] : [{ i, x: X(sonuc.nokta.x.q), y: Y(sonuc.nokta.x.p ?? 0) }]))
  const ihtiyac = girdiVar ? { x: X(q), y: Y(p) } : undefined

  // Numara rozeti eğrinin ortasına yakın durur; öteki rozetlerden ve çalışma noktalarından uzak olan veri noktası seçilir.
  const rozetler: Grafik['rozetler'] = []
  const kacin: Array<{ x: number; y: number }> = [...noktalar, ...(ihtiyac === undefined ? [] : [ihtiyac])]
  for (const m of modeller) {
    const pq = m.kademeler.at(-1)?.pq ?? []
    let enIyi: { puan: number; x: number; y: number } | null = null
    const adaylar = pq.length > 2 ? pq.slice(1, -1) : pq.slice(0, 1)
    adaylar.forEach((n, k) => {
      const x = X(n[0])
      const y = Y(Math.max(0, n[1]))
      const uzak = Math.min(60, ...[...rozetler, ...kacin].map((b) => Math.hypot(b.x - x, b.y - y)))
      const puan = uzak - Math.abs((k + 1) / pq.length - 0.45) * 30
      if (enIyi === null || puan > enIyi.puan) enIyi = { puan, x, y }
    })
    const secilen = enIyi as { x: number; y: number } | null
    if (secilen !== null) rozetler.push({ i: m.i, x: secilen.x, y: secilen.y })
  }

  let hat: string | undefined
  if (girdiVar && p > 0) {
    const pts: Array<[number, number]> = []
    for (let j = 0; j <= 60; j++) {
      const qj = (enCokQ * j) / 60
      const pj = p * (qj / q) * (qj / q)
      if (pj > enCokP) break
      pts.push([qj, pj])
    }
    hat = yol(pts)
  }

  return {
    genislik,
    yukseklik,
    sol: SOL,
    sag: genislik - SAG,
    ust: UST,
    alt: yukseklik - ALT,
    enCokQ,
    xCizgileri: cizgiler(enCokQ, adimQ).map((deger) => ({ x: X(deger), deger })),
    yCizgileri: cizgiler(enCokP, adimP).map((deger) => ({ y: Y(deger), deger })),
    egriler: modeller.map(({ i, kademeler, sonuc }) => {
      const dusuk = sonuc.nokta !== undefined && sonuc.nokta.i !== kademeler.length - 1 ? kademeler[sonuc.nokta.i]?.pq : undefined
      return { i, yol: yol(kademeler.at(-1)?.pq ?? []), ...(dusuk === undefined ? {} : { dusuk: yol(dusuk) }) }
    }),
    rozetler,
    ...(hat === undefined ? {} : { hat }),
    noktalar,
    ...(ihtiyac === undefined ? {} : { ihtiyac }),
    X,
    Y,
  }
}

/** En yüksek hız eğrisinin verilen debideki basıncı; eğrinin aralığı dışında `null`. */
export const egridenOku = (kademeler: readonly EgriKademe[], q: number): number | null => egriAra(kademeler.at(-1)?.pq, q)
