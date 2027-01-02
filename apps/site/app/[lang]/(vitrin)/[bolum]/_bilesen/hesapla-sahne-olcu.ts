/**
 * Hesapla aracı derinlikli kesit: saf sayısal parçalar (kamera seçimi, izdüşüm, yazı genişliği). TSR-326. Oda çiziminin verisi ve bakışları: `hesapla-oda-veri.ts` (OPS-1016).
 * React, DOM, sözlük yok: yalnız sayı. Plan: docs/plans/hesapla-cizim-3b-girdi-tablosu-2026-12-30.md §3.
 */

export type Nokta3 = readonly [number, number, number]
export type Nokta2 = readonly [number, number]

export interface OdaOlcu {
  /** Genişlik (x), derinlik (y), tavan (z), m: çizilen ölçü */
  a: number
  b: number
  h: number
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
