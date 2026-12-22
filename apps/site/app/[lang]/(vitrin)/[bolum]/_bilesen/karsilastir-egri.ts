/**
 * Karşılaştır sayfası debi–basınç eğrisi geometrisi (TSR-165, KS-16). Prototip `templates/karsilastir/Karsilastir.dc.html` satır 103-106:
 * tuval 520×260, sol 56, sağ 18, üst 14, alt 52; y ekseni en büyük basıncın 1,08 katı; 5 x ve 3 y işareti. Saf hesap, DOM yok.
 * Kayıtlı eğrisi 2+ noktalı olan en az 2 model yoksa `null` döner (bölüm çizilmez; uydurma eğri yok).
 */
export type EgriNokta = readonly [debi: number, basinc: number]

export interface EgriGirdisi {
  ad: string
  noktalar: readonly EgriNokta[]
}

export interface EgriGeometri {
  seriler: Array<{ ad: string; nokta: string; cizgi: number; kesik: string | undefined }>
  xIsaretleri: Array<{ x: string; yazi: string }>
  yIsaretleri: Array<{ y: string; yaziY: string; yazi: string }>
}

const GENISLIK = 520
const YUKSEKLIK = 260
const SOL = 56
const SAG = 18
const UST = 14
const ALT = 52
/** Seri başına çizgi biçimi (renk bileşende): ikinci ve dördüncü eğri kesik, kalınlık dönüşümlü. */
const KESIK: ReadonlyArray<string | undefined> = [undefined, '7 4', undefined, '2 3']

export const EGRI_TUVAL = { genislik: GENISLIK, yukseklik: YUKSEKLIK, solX: SOL, sagX: GENISLIK - SAG, etiketX: SOL - 8, xAdX: 279, xAdY: 252, xIsaretY: 226 } as const

export function egriGeometrisi(girdi: readonly EgriGirdisi[], sayi: (n: number) => string): EgriGeometri | null {
  const seri = girdi.filter((g) => g.noktalar.length >= 2).slice(0, 4)
  if (seri.length < 2) return null
  const xs = seri.flatMap((g) => g.noktalar.map((q) => q[0]))
  const ys = seri.flatMap((g) => g.noktalar.map((q) => q[1]))
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const y1 = Math.max(...ys) * 1.08 || 1
  const X = (x: number) => SOL + ((x - x0) / (x1 - x0 || 1)) * (GENISLIK - SOL - SAG)
  const Y = (y: number) => UST + (1 - y / y1) * (YUKSEKLIK - UST - ALT)
  return {
    seriler: seri.map((g, i) => ({
      ad: g.ad,
      nokta: g.noktalar.map((q) => `${X(q[0]).toFixed(1)},${Y(q[1]).toFixed(1)}`).join(' '),
      cizgi: i % 2 === 1 ? 2 : 3,
      kesik: KESIK[i],
    })),
    xIsaretleri: [0, 1, 2, 3, 4].map((i) => {
      const a = x0 + ((x1 - x0) * i) / 4
      return { x: X(a).toFixed(1), yazi: sayi(Math.round(a)) }
    }),
    yIsaretleri: [0, 0.5, 1].map((f) => {
      const a = y1 * f
      return { y: Y(a).toFixed(1), yaziY: (Y(a) + 4).toFixed(1), yazi: sayi(Math.round(a)) }
    }),
  }
}
