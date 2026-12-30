import { DP, MUT, ON, SOL, T, TER, TINT, T_, type Cizici } from './hesapla-sahne-3b'
import type { OdaOlcu } from './hesapla-sahne-olcu'

/**
 * Hesapla aracı derinlikli kesit: altı mekânın eşyası ve insan (aynı çizim dilinde; kutular, üç ton, yumuşak gölge). TSR-326; şartname HS2-40.
 * Ölçü metre; eşya ölçeği `ke` oda küçükse küçülür (0,55-1,15). "Başka yer": eşya yok, yalnız insan.
 */

export type Esya = 'banyo' | 'mutfak' | 'oda' | 'ev' | 'depo' | null

/** Ayakta insan: önden siluet, boy en az `minPx` px. Pervane gibi sahne ölçeği için `c.k(y)` kullanır. */
export function insanAyakta(c: Cizici, x: number, y: number, minPx: number): void {
  const p = c.q(x, y, 0), px = Math.max(1.72 * c.k(y), minPx), s = px / 100
  c.ek(
    <g transform={`translate(${p[0].toFixed(1)} ${p[1].toFixed(1)}) scale(${s.toFixed(4)})`} fill={MUT + ')'}>
      <circle cx="0" cy="-91" r="8.5" />
      <path d="M-11 -78Q0 -83 11 -78Q15 -76 15 -70L13 -42Q12 -39 9.500 -40L8 -4Q8 0 4.500 0Q1.500 0 1 -4L0 -34L-1 -4Q-1.500 0 -4.500 0Q-8 0 -8 -4L-9.500 -40Q-12 -39 -13 -42L-15 -70Q-15 -76 -11 -78Z" />
    </g>,
  )
}

/** Oturan insan (yandan): `yon` -1 ise sola (soldaki masaya/televizyona) bakar. Olcek `sf` ayaktakiyle aynı mantık (en az `minPx`). */
export function insanOturan(c: Cizici, ox: number, yp: number, yon: 1 | -1, minPx: number, ke: number): void {
  const sf = Math.max(ke, minPx / (1.72 * c.k(yp)))
  const X = (xn: number): number => ox + (xn - 1.5) * -yon * sf
  const Z = (zn: number): number => zn * sf
  const limb = (p0: readonly [number, number], p1: readonly [number, number], w: number, col: string): void => {
    const A = c.q(X(p0[0]), yp, Z(p0[1])), B = c.q(X(p1[0]), yp, Z(p1[1])), pw = Math.max(2, w * sf * c.k(yp))
    const d = `M${A[0].toFixed(1)} ${A[1].toFixed(1)}L${B[0].toFixed(1)} ${B[1].toFixed(1)}`
    c.ek(<g fill="none" strokeLinecap="round"><path d={d} stroke={col} strokeWidth={pw.toFixed(1)} /><path d={d} stroke={ON + ' / .22)'} strokeWidth={(pw * 0.3).toFixed(1)} transform={`translate(${(-pw * 0.22).toFixed(1)} ${(-pw * 0.22).toFixed(1)})`} /><path d={d} stroke={DP + ' / .28)'} strokeWidth={(pw * 0.28).toFixed(1)} transform={`translate(${(pw * 0.26).toFixed(1)} ${(pw * 0.26).toFixed(1)})`} /></g>)
  }
  const hip = [1.5, 0.57] as const, omuz = [1.4, 1.1] as const, diz = [1.06, 0.56] as const, bilek = [1.06, 0.11] as const
  limb(diz, bilek, 0.12, T(2)); limb(bilek, [0.9, 0.08], 0.08, T(4)); limb(hip, diz, 0.15, T(2))
  limb([hip[0], hip[1] + 0.02], [omuz[0], omuz[1] - 0.04], 0.27, TINT)
  limb([omuz[0] - 0.02, omuz[1] - 0.06], [1.2, 0.9], 0.085, SOL); limb([1.2, 0.9], [0.82, 0.83], 0.075, SOL)
  limb([omuz[0] - 0.02, omuz[1] + 0.02], [omuz[0] - 0.04, omuz[1] + 0.1], 0.1, MUT + ')')
  const hc = c.q(X(1.36), yp, Z(1.3)), hr = 0.115 * sf * c.k(yp)
  c.ek(<circle cx={hc[0].toFixed(1)} cy={hc[1].toFixed(1)} r={hr.toFixed(1)} fill={MUT + ')'} />)
}

/** Mekânın eşyası. Dönen: insanın duracağı (x, y, oturan mı). */
export function esyaCiz(c: Cizici, tur: Esya, oda: OdaOlcu, minPx: number): void {
  const { a, b, h } = oda
  const ke = Math.max(0.55, Math.min(1.15, Math.min(a / 4.2, b / 3.0)))
  const S = (v: number): number => v * ke
  const kutu = (x: number, y: number, z: number, dx: number, dy: number, dz: number, renk: string, st?: string): void => c.box(x, y, z, dx, dy, dz, renk, st)
  if (tur === 'oda') {
    const yc = b * 0.5, Y = (yn: number): number => yc + (yn - 1.5) * ke
    const wx = a * 0.7, wxe = a * 0.88
    c.poly(c.R3(wx - 0.05, wxe + 0.05, 0.9, 0.96, b), SOL, DP + ')', 0.8)
    c.poly(c.R3(wx, wxe, 0.96, Math.min(2.25, h - 0.3), b), 'url(#ha-cam)', MUT + ' / .9)', 1.6)
    c.ln3([(wx + wxe) / 2, b, 0.96], [(wx + wxe) / 2, b, Math.min(2.25, h - 0.3)], MUT + ' / .7)', 1.4)
    const sx0 = a * 0.5, sy = b - S(0.4)
    c.golge(S(1.55), yc, S(0.55), S(0.5))
    kutu(sx0, sy, 0, S(1), S(0.4), Math.min(S(1.85), h - 0.3), T(2))
    c.poly(c.R3(sx0 + 0.05, sx0 + S(1) - 0.05, 0.06, Math.min(S(1.8), h - 0.35), sy), T_(4, '.9'), undefined)
    ;[0.5, 0.95, 1.4].forEach((z) => { if (S(z) + 0.1 < h - 0.4) c.poly(c.R3(sx0 + 0.05, sx0 + S(1) - 0.05, S(z), S(z) + 0.035, sy), T(1), DP + ' / .5)', 0.6) })
    kutu(S(0.08), Y(0.72), 0, S(0.72), S(0.06), S(0.7), T(1)); kutu(S(0.08), Y(2.22), 0, S(0.72), S(0.06), S(0.7), T(1)); kutu(S(0.05), Y(0.7), S(0.7), S(0.8), S(1.6), S(0.05), SOL)
    kutu(S(0.26), Y(1.35), S(0.75), S(0.24), S(0.3), S(0.02), T(2)); kutu(S(0.36), Y(1.47), S(0.77), S(0.06), S(0.06), S(0.18), T(2)); kutu(S(0.34), Y(1.12), S(0.92), S(0.06), S(0.76), S(0.46), T(4), SOL)
    c.poly([[S(0.405), Y(1.16), S(0.95)], [S(0.405), Y(1.84), S(0.95)], [S(0.405), Y(1.84), S(1.35)], [S(0.405), Y(1.16), S(1.35)]], 'url(#ha-ekran)')
    kutu(S(0.55), Y(1.32), S(0.75), S(0.24), S(0.36), S(0.03), SOL)
    kutu(S(1.2), Y(1.2), S(0.06), S(0.55), S(0.06), S(0.04), T(2)); kutu(S(1.2), Y(1.74), S(0.06), S(0.55), S(0.06), S(0.04), T(2)); kutu(S(1.44), Y(1.2), S(0.06), S(0.06), S(0.6), S(0.04), T(2))
    kutu(S(1.22), Y(1.22), S(0.44), S(0.5), S(0.56), S(0.06), T(1)); kutu(S(1.66), Y(1.26), S(0.5), S(0.06), S(0.48), S(0.58), T(1))
    insanOturan(c, S(1.5), yc, -1, minPx, ke)
    return
  }
  if (tur === 'banyo') {
    c.golge(a * 0.5, b * 0.6, S(0.9), S(0.5))
    const kx = 0.15
    kutu(kx, b - S(0.75), 0, S(1.7), S(0.75), S(0.55), SOL)
    c.poly([[kx + S(0.1), b - S(0.65), S(0.55)], [kx + S(1.6), b - S(0.65), S(0.55)], [kx + S(1.6), b - S(0.1), S(0.55)], [kx + S(0.1), b - S(0.1), S(0.55)]], DP + ' / .55)')
    const zx = a * 0.6
    kutu(zx, b - S(0.6), 0, S(0.38), S(0.5), S(0.4), SOL); kutu(zx, b - S(0.2), S(0.4), S(0.38), S(0.2), S(0.4), SOL)
    const lx = a * 0.82
    kutu(lx, b - S(0.2), 0, S(0.18), S(0.15), S(0.75), T(2)); kutu(lx - S(0.1), b - S(0.45), S(0.75), S(0.4), S(0.4), S(0.1), SOL)
    c.poly(c.R3(lx - 0.1, lx + S(0.3), S(1.2), Math.min(S(1.95), h - 0.2), b), 'url(#ha-cam)', MUT + ' / .9)', 1.4)
    c.ln3([0, b * 0.3, S(1.5)], [0, b * 0.3 + S(0.4), S(1.5)], MUT + ' / .8)', 1.8)
    insanAyakta(c, lx + S(0.1), b - S(1.2), minPx)
    return
  }
  if (tur === 'mutfak') {
    c.golge(a * 0.5, b * 0.55, S(1.2), S(0.5))
    const fx = 0.15, cx0 = fx + S(0.75), len = Math.min(S(3), a * 0.62), cy = b - S(0.6)
    kutu(fx, b - S(0.65), 0, S(0.65), S(0.65), Math.min(S(1.8), h - 0.3), SOL)
    kutu(cx0, cy, 0, len, S(0.6), S(0.88), T(2)); kutu(cx0 - 0.02, cy - 0.02, S(0.88), len + 0.04, S(0.64), S(0.04), SOL)
    const hx = cx0 + len * 0.62
    ;[0.25, 0.65].forEach((u) => c.poly(c.daire(cx0 + len * u, cy + S(0.3), S(0.94), S(0.12), 'z'), DP + ' / .8)', SOL, 1))
    kutu(cx0, b - S(0.35), Math.min(S(1.4), h - 0.8), len * 0.45, S(0.35), S(0.7), T(1))
    kutu(hx - S(0.4), b - S(0.5), Math.min(S(1.5), h - 0.65), S(0.8), S(0.5), S(0.3), SOL)
    kutu(hx - S(0.12), b - S(0.3), Math.min(S(1.8), h - 0.35), S(0.24), S(0.3), Math.max(0.1, h - Math.min(S(1.8), h - 0.35)), SOL)
    const tx = a * 0.5, ty = b * 0.3
    kutu(tx, ty, S(0.72), S(0.8), S(0.8), S(0.04), SOL)
    ;[[0.04, 0.04], [0.72, 0.04], [0.04, 0.72], [0.72, 0.72]].forEach(([u, v]) => kutu(tx + S(u ?? 0), ty + S(v ?? 0), 0, S(0.04), S(0.04), S(0.72), T(2)))
    kutu(tx - S(0.5), ty + S(0.2), 0.05, S(0.35), S(0.35), S(0.42), T(1)); kutu(tx + S(0.95), ty + S(0.2), 0.05, S(0.35), S(0.35), S(0.42), T(1))
    insanAyakta(c, cx0 + len * 0.3, b - S(1.25), minPx)
    return
  }
  if (tur === 'ev') {
    const ex = a * 0.12
    c.poly(c.R3(a * 0.72, a * 0.72 + S(0.95), 0, Math.min(S(2.05), h - 0.2), b), DP + ' / .85)', MUT + ' / .8)', 1.6)
    c.poly([[a * 0.2, b * 0.2, 0], [a * 0.2 + S(2.4), b * 0.2, 0], [a * 0.2 + S(2.4), b * 0.2 + S(1.6), 0], [a * 0.2, b * 0.2 + S(1.6), 0]], 'hsl(var(--p2-tint) / .10)', ON + ' / .22)', 1)
    c.golge(ex + S(1), b - S(0.4), S(1.2), S(0.5))
    kutu(ex, b - S(0.9), 0, S(2.0), S(0.9), S(0.42), T(2)); kutu(ex, b - S(0.2), S(0.42), S(2.0), S(0.2), S(0.45), T(2))
    kutu(ex, b - S(0.9), S(0.42), S(0.18), S(0.7), S(0.2), T(1)); kutu(ex + S(1.82), b - S(0.9), S(0.42), S(0.18), S(0.7), S(0.2), T(1))
    kutu(ex + S(0.4), b * 0.45, 0, S(1.0), S(0.55), S(0.4), SOL)
    kutu(0.08, b * 0.3, 0, S(0.4), S(1.4), S(0.5), T(1)); kutu(0.16, b * 0.3 + S(0.2), S(0.55), S(0.06), S(1.0), S(0.6), T(4), SOL)
    kutu(a * 0.58, b - S(1.7), 0, S(0.12), S(1.0), S(1.0), T(1))
    c.ln3([a * 0.5, b - S(0.3), 0], [a * 0.5, b - S(0.3), Math.min(S(1.5), h - 0.4)], MUT + ' / .8)', 1.6)
    c.poly(c.daire(a * 0.5, b - S(0.3), Math.min(S(1.5), h - 0.4), S(0.18), 'z'), SOL, DP + ' / .5)', 0.6)
    insanOturan(c, ex + S(1.0), b - S(0.45), -1, minPx, ke)
    return
  }
  if (tur === 'depo') {
    const rx = a * 0.12, L = Math.min(a * 0.6, S(3.6)), dp = S(0.5), yb = b - dp
    c.golge(rx + L / 2, yb, L / 2, S(0.4)); c.golge(a * 0.66, b * 0.45, S(0.9), S(0.8))
    const zS = [S(0.55), S(1.25), S(1.95)].map((z) => Math.min(z, h - 0.3))
    ;[0, L / 3, (2 * L) / 3, L].forEach((u) => kutu(rx + u - S(0.03), yb, 0, S(0.06), dp, zS[2] ?? 1.5, T(3)))
    zS.forEach((z) => kutu(rx, yb, z, L, dp, S(0.04), SOL))
    const renk = [T(2), TER, T(1), SOL, TINT]
    zS.forEach((z, j) => { for (let i = 0; i < 4; i++) { const w = L / 4 - S(0.1); kutu(rx + (L * i) / 4 + S(0.05), yb + S(0.06), z + S(0.04), w, dp - S(0.12), S(0.3) - (i % 2) * S(0.07), renk[(i + j) % 5] ?? SOL) } })
    kutu(a * 0.66 - S(0.5), b * 0.45 - S(0.6), 0, S(1.0), S(1.2), S(0.14), SOL)
    kutu(a * 0.66 - S(0.4), b * 0.45 - S(0.5), S(0.14), S(0.5), S(0.5), S(0.4), T(2)); kutu(a * 0.66 + S(0.05), b * 0.45 - S(0.1), S(0.14), S(0.4), S(0.5), S(0.35), T(1)); kutu(a * 0.66 - S(0.3), b * 0.45 - S(0.4), S(0.54), S(0.45), S(0.45), S(0.3), SOL)
    kutu(0.08, b * 0.25, 0, S(0.6), S(1.4), S(0.9), T(1)); kutu(0.1, b * 0.25 + S(0.5), S(0.9), S(0.14), S(0.2), S(0.12), T(4))
    const ry0 = b * 0.28, ry1 = ry0 + S(1.8), rz = Math.min(S(2.3), h - 0.15)
    c.poly([[a, ry0, 0], [a, ry1, 0], [a, ry1, rz], [a, ry0, rz]], T_(2, '.8'), MUT + ' / .8)', 1.2)
    for (let z = S(0.15); z < rz; z += S(0.15)) c.ln3([a, ry0, z], [a, ry1, z], DP + ' / .4)', 1)
    insanAyakta(c, a * 0.44, b * 0.62, minPx)
    return
  }
  insanAyakta(c, a * 0.5, b * 0.5, minPx)
}

