/**
 * Hesapla aracı derinlikli kesit: saf sayısal parçalar (oran sıkıştırması, kamera seçimi, izdüşüm). TSR-326; şartname HS2-39.
 * React, DOM, sözlük yok: yalnız sayı. Plan: docs/plans/hesapla-cizim-3b-girdi-tablosu-2026-12-30.md §3.
 */

export type Nokta3 = readonly [number, number, number]
export type Nokta2 = readonly [number, number]

/** Aralıkta x aynen; dışında lo·(x/lo)^p ya da hi·(x/hi)^p (görünür oran, gerçek ölçü yazıda kalır). */
export const sik = (x: number, lo: number, hi: number, p: number): number => (x < lo ? lo * Math.pow(x / lo, p) : x > hi ? hi * Math.pow(x / hi, p) : x)

export const ALAN_SINIR = { lo: 8, hi: 60, p: 0.5 } as const
export const YUKSEKLIK_SINIR = { lo: 2.4, hi: 3.4, p: 0.35 } as const

export interface OdaOlcu {
  /** Genişlik (x), derinlik (y), tavan (z), m: çizilen ölçü */
  a: number
  b: number
  h: number
}

/** Alan (m²) ve tavandan (m) çizilen oda ölçüsü. */
/** Sonlu üst sınır: adresten gelen aşırı değer çizim döngüsünü şişirmesin (güvenlik, TSR-326). */
export const ALAN_ENFAZLA = 10000
export const TAVAN_ENFAZLA = 50
const sonlu = (x: number, varsayilan: number, enfazla: number): number => (Number.isFinite(x) && x > 0 ? Math.min(x, enfazla) : varsayilan)

export function odaOlcusu(alanGirdi: number, tavanGirdi: number): OdaOlcu {
  const alan = sonlu(alanGirdi, 20, ALAN_ENFAZLA)
  const tavan = sonlu(tavanGirdi, 2.7, TAVAN_ENFAZLA)
  const Ad = sik(alan, ALAN_SINIR.lo, ALAN_SINIR.hi, ALAN_SINIR.p)
  const h = sik(tavan, YUKSEKLIK_SINIR.lo, YUKSEKLIK_SINIR.hi, YUKSEKLIK_SINIR.p)
  const a = Math.sqrt(Ad * 1.4)
  return { a, b: Ad / a, h }
}

export interface Kamera {
  D: number
  ze: number
  xe: number
  /** px/m (ön düzlemde) */
  s: number
  ox: number
  oy: number
}

export interface Kap { kx0: number; kx1: number; ky0: number; ky1: number }
export interface Sinir { x0: number; y0: number; x1: number; y1: number }

export const izdusum = (k: Kamera, p: Nokta3): Nokta2 => {
  const d = p[1] + k.D
  return [k.ox + ((p[0] - k.xe) * k.s * k.D) / d, k.oy - ((p[2] - k.ze) * k.s * k.D) / d]
}

/** Kamera adayı: bakış uzaklığı `D`, göz yüksekliği `ze`, göz yatay konumu `xe` (m). */
export interface KameraAday { D: number; ze: number; xe: number }

/** Aday kümesi: kabı en çok dolduran kamerayı seçer (eşitlikte ilk aday kazanır); kapsanan noktalar kabın dışına taşmaz. */
export function kameraAdayli(noktalar: readonly Nokta3[], adaylar: readonly KameraAday[], kap: Kap): { kamera: Kamera; sinir: Sinir } {
  const aw = Math.max(1, kap.kx1 - kap.kx0), ah = Math.max(1, kap.ky1 - kap.ky0)
  let en: { skor: number; D: number; ze: number; xe: number; sc: number; w: number; hh: number; x0: number; y0: number } | null = null
  for (const { D, ze, xe } of adaylar) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
    for (const [x, y, z] of noktalar) {
      const px = (x - xe) / (y + D), py = -(z - ze) / (y + D)
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py)
    }
    const w = (x1 - x0) * D, hh = (y1 - y0) * D
    const sc = Math.min(aw / w, ah / hh)
    const skor = ((w * sc) / aw) * ((hh * sc) / ah)
    if (!en || skor > en.skor) en = { skor, D, ze, xe, sc, w, hh, x0: x0 * D, y0: y0 * D }
  }
  const e = en as NonNullable<typeof en>
  const ox = kap.kx0 + (aw - e.w * e.sc) / 2 - e.x0 * e.sc
  const oy = kap.ky0 + (ah - e.hh * e.sc) / 2 - e.y0 * e.sc
  const kamera: Kamera = { D: e.D, ze: e.ze, xe: e.xe, s: e.sc, ox, oy }
  return { kamera, sinir: { x0: kap.kx0 + (aw - e.w * e.sc) / 2, y0: kap.ky0 + (ah - e.hh * e.sc) / 2, x1: kap.kx0 + (aw + e.w * e.sc) / 2, y1: kap.ky0 + (ah + e.hh * e.sc) / 2 } }
}

/** Oda kesiti (fan sahnesi) adayları: göz odanın üstünden bakar (`ze` > tavan). */
export function kameraSec(noktalar: readonly Nokta3[], a: number, h: number, kap: Kap): { kamera: Kamera; sinir: Sinir } {
  const adaylar: KameraAday[] = []
  for (const D of [2, 2.4, 2.8, 3.4]) for (const zk of [1.15, 1.45, 1.8, 2.2]) for (const fr of [0.35, 0.45, 0.55, 0.7, 0.85]) adaylar.push({ D, ze: h * zk + 0.3, xe: a * fr })
  return kameraAdayli(noktalar, adaylar, kap)
}

/** Sabit font-metrik tablosuyla yazı genişliği (px, 13 px, yerleşim için; ölçülen değil tahmindir, %4 pay içerir). */
export function yaziGenisligi(t: string, kalin = false): number {
  let w = 0
  for (const c of t) {
    if ('iljtfrI|!'.includes(c)) w += 0.32
    else if ('.,:;'.includes(c) || c === ' ' || c === '\u00A0' || c === '·') w += c === '·' ? 0.32 : 0.28
    else if (c >= '0' && c <= '9') w += 0.6
    else if (c === '%') w += 0.82
    else if ('mwMW'.includes(c)) w += 0.86
    else if (c === 'Ø') w += 0.74
    else if (c === '²') w += 0.38
    else if (c.toUpperCase() === c && c.toLowerCase() !== c) w += 0.66
    else w += 0.55
  }
  return w * 13 * (kalin ? 1.07 : 1) * 1.04
}
