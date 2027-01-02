import { DP, MUT, ON, SOL, T, TER, TINT, T_, tasi, type Cizici } from './hesapla-sahne-3b'
import type { OdaOlcu } from './hesapla-sahne-olcu'

/**
 * Hesapla aracı oda çizimi: mekânların eşyası ve insan (aynı çizim dilinde; kutular, üç ton, yumuşak gölge). TSR-326, OPS-1016; şartname HS2-40.
 * Aynı eşya iki görünüşte de çizilir: `c.plan` ise üstten (`ciziciUst`), değilse perspektif. Ölçü metre; eşya ölçeği `ke` oda küçükse küçülür, büyük odada eşya tekrarlanır.
 * Eşya ve insan yalnız ölçek duygusu verir, hesaba girmez. "Başka yer": eşya yok, yalnız insan.
 */

export type Esya = 'banyo' | 'mutfak' | 'oda' | 'ev' | 'depo' | 'salon' | 'ticari' | null

const f1 = (v: number): string => (Math.round(v * 10) / 10).toString()

/** Üstten insan: omuz ve baş. */
function insanUst(c: Cizici, x: number, y: number, ke: number): void {
  const p = c.q(x, y, 0), r = Math.max(4, 0.25 * ke * c.k(0))
  c.ek(<><ellipse cx={f1(p[0])} cy={f1(p[1])} rx={f1(r)} ry={f1(r * 0.6)} fill={TINT} /><circle cx={f1(p[0])} cy={f1(p[1])} r={f1(r * 0.5)} fill={T(4)} stroke={MUT + ')'} /></>)
}

/** Ayakta insan: önden siluet, boy en az `minPx` px. Pervane gibi sahne ölçeği için `c.k(y)` kullanır. */
export function insanAyakta(c: Cizici, x: number, y: number, minPx: number, ke = 1): void {
  if (c.plan) { insanUst(c, x, y, ke); return }
  const p = c.q(x, y, 0), px = Math.max(1.72 * c.k(y), minPx), s = px / 100
  c.ek(
    <g transform={`translate(${p[0].toFixed(1)} ${p[1].toFixed(1)}) scale(${s.toFixed(4)})`} fill={MUT + ')'}>
      <circle cx="0" cy="-91" r="8.5" />
      <path d="M-11 -78Q0 -83 11 -78Q15 -76 15 -70L13 -42Q12 -39 9.500 -40L8 -4Q8 0 4.500 0Q1.500 0 1 -4L0 -34L-1 -4Q-1.500 0 -4.500 0Q-8 0 -8 -4L-9.500 -40Q-12 -39 -13 -42L-15 -70Q-15 -76 -11 -78Z" />
    </g>,
  )
}

/** Oturan insan (yandan, sola bakar). Ölçek `sf` ayaktakiyle aynı mantık (en az `minPx`). */
function insanOturan(c: Cizici, ox: number, yp: number, minPx: number, ke: number): void {
  if (c.plan) { insanUst(c, ox, yp, ke); return }
  const sf = Math.max(ke, minPx / (1.72 * c.k(yp))), X = (x: number): number => ox + (x - 1.5) * sf, Z = (z: number): number => z * sf
  const uzuv = (p: readonly [number, number], r: readonly [number, number], w: number, renk: string): void => {
    const A = c.q(X(p[0]), yp, Z(p[1])), B = c.q(X(r[0]), yp, Z(r[1])), pw = Math.max(2, w * sf * c.k(yp)), d = `M${f1(A[0])} ${f1(A[1])}L${f1(B[0])} ${f1(B[1])}`
    c.ek(<g fill="none" strokeLinecap="round"><path d={d} stroke={renk} strokeWidth={f1(pw)} /><path d={d} stroke={ON + ' / .22)'} strokeWidth={f1(pw * 0.3)} transform={`translate(${f1(-pw * 0.22)} ${f1(-pw * 0.22)})`} /></g>)
  }
  uzuv([1.06, 0.56], [1.06, 0.11], 0.12, T(2)); uzuv([1.06, 0.11], [0.9, 0.08], 0.08, T(4)); uzuv([1.5, 0.57], [1.06, 0.56], 0.15, T(2)); uzuv([1.5, 0.59], [1.4, 1.06], 0.27, TINT)
  uzuv([1.38, 1.04], [1.2, 0.9], 0.085, SOL); uzuv([1.2, 0.9], [0.82, 0.83], 0.075, SOL); uzuv([1.38, 1.12], [1.36, 1.2], 0.1, MUT + ')')
  const b = c.q(X(1.36), yp, Z(1.3))
  c.ek(<circle cx={f1(b[0])} cy={f1(b[1])} r={f1(0.115 * sf * c.k(yp))} fill={MUT + ')'} />)
}

/** Bir bölmenin eşyası için girdiler. `arka`: bölme arka duvara dayanıyor mu; `kisi`: bu bölmede insan var mı. */
interface Bolme { a: number; b: number; h: number; ke: number; enAz: number; arka: boolean; kisi: boolean }

const CIZIMLER: Readonly<Record<NonNullable<Esya>, (c: Cizici, o: Bolme, S: (x: number) => number) => void>> = {
  oda(c, { a, b, h, ke, enAz, arka, kisi }, S) {
    const yc = b * 0.5, Y = (y: number): number => yc + (y - 1.5) * ke
    if (arka) {
      const wx = a * 0.7, we = a * 0.88, wz = Math.min(2.25, h - 0.3), sx = a * 0.5, sy = b - S(0.4)
      c.poly(c.R3(wx - 0.05, we + 0.05, 0.9, 0.96, b), SOL, DP + ')', 0.8); c.poly(c.R3(wx, we, 0.96, wz, b), 'url(#ha-cam)', MUT + ' / .9)', 1.6); c.ln3([(wx + we) / 2, b, 0.96], [(wx + we) / 2, b, wz], MUT + ' / .7)', 1.4)
      c.box(sx, sy, 0, S(1), S(0.4), Math.min(S(1.85), h - 0.3), T(2)); c.poly(c.R3(sx + 0.05, sx + S(1) - 0.05, 0.06, Math.min(S(1.8), h - 0.35), sy), T_(4, '.9'))
      for (const z of [0.5, 0.95, 1.4]) if (S(z) + 0.1 < h - 0.4) c.poly(c.R3(sx + 0.05, sx + S(1) - 0.05, S(z), S(z) + 0.035, sy), T(1), DP + ' / .5)', 0.6)
    }
    c.golge(S(1.55), yc, S(0.55), S(0.5))
    c.box(S(0.08), Y(2.22), 0, S(0.72), S(0.06), S(0.7), T(1)); c.box(S(0.08), Y(0.72), 0, S(0.72), S(0.06), S(0.7), T(1)); c.box(S(0.05), Y(0.7), S(0.7), S(0.8), S(1.6), S(0.05), SOL)
    c.box(S(0.26), Y(1.35), S(0.75), S(0.24), S(0.3), S(0.02), T(2)); c.box(S(0.36), Y(1.47), S(0.77), S(0.06), S(0.06), S(0.18), T(2)); c.box(S(0.34), Y(1.12), S(0.92), S(0.06), S(0.76), S(0.46), T(4), SOL)
    c.poly([[S(0.405), Y(1.16), S(0.95)], [S(0.405), Y(1.84), S(0.95)], [S(0.405), Y(1.84), S(1.35)], [S(0.405), Y(1.16), S(1.35)]], 'url(#ha-ekran)'); c.box(S(0.55), Y(1.32), S(0.75), S(0.24), S(0.36), S(0.03), SOL)
    c.box(S(1.22), Y(1.22), S(0.44), S(0.5), S(0.56), S(0.06), T(1)); c.box(S(1.66), Y(1.26), S(0.5), S(0.06), S(0.48), S(0.58), T(1))
    if (kisi) insanOturan(c, S(1.5), yc, enAz, ke)
  },
  banyo(c, { a, b, h, ke, enAz }, S) {
    c.golge(a * 0.5, b * 0.6, S(0.9), S(0.5))
    const kx = Math.min(0.15, a * 0.05), zx = a * 0.6, lx = a * 0.82, en = Math.min(S(1.7), a * 0.52), ku = kx + en - S(0.1)
    c.poly(c.R3(lx - 0.1, Math.min(a - 0.03, lx + S(0.3)), S(1.2), Math.min(S(1.95), h - 0.2), b), 'url(#ha-cam)', MUT + ' / .9)', 1.4)
    c.box(kx, b - S(0.75), 0, en, S(0.75), S(0.55), SOL)
    c.poly([[kx + S(0.1), b - S(0.65), S(0.55)], [ku, b - S(0.65), S(0.55)], [ku, b - S(0.1), S(0.55)], [kx + S(0.1), b - S(0.1), S(0.55)]], DP + ' / .55)')
    c.box(zx, b - S(0.2), S(0.4), S(0.38), S(0.2), S(0.4), SOL); c.box(zx, b - S(0.6), 0, S(0.38), S(0.5), S(0.4), SOL)
    c.box(lx, b - S(0.2), 0, S(0.18), S(0.15), S(0.75), T(2)); c.box(lx - S(0.1), b - S(0.45), S(0.75), Math.min(S(0.4), a - lx + S(0.1) - 0.02), S(0.4), S(0.1), SOL)
    insanAyakta(c, a * 0.55, b * 0.28, enAz, ke)
  },
  mutfak(c, { a, b, h, ke, enAz }, S) {
    c.golge(a * 0.5, b * 0.55, S(1.2), S(0.5))
    const fx = 0.1, cx = fx + S(0.75), len = Math.min(S(3), a * 0.62), cy = b - S(0.6), hx = cx + len * 0.62, dz = Math.min(S(1.5), h - 0.65)
    c.box(cx, b - S(0.35), Math.min(S(1.4), h - 0.8), len * 0.45, S(0.35), S(0.7), T(1)); c.box(hx - S(0.4), b - S(0.5), dz, S(0.8), S(0.5), S(0.3), SOL)
    c.box(fx, b - S(0.65), 0, S(0.65), S(0.65), Math.min(S(1.8), h - 0.3), SOL); c.box(cx, cy, 0, len, S(0.6), S(0.88), T(2)); c.box(cx - 0.02, cy - 0.02, S(0.88), len + 0.04, S(0.64), S(0.04), SOL)
    for (const u of [0.25, 0.65]) c.poly(c.daire(cx + len * u, cy + S(0.3), S(0.94), S(0.12), 'z'), DP + ' / .8)', SOL)
    masa(c, a * 0.5, b * 0.3, S); insanAyakta(c, cx + len * 0.3, b - S(1.25), enAz, ke)
  },
  /* Ticari mutfak: pişirme hattı odanın ortasındaki davlumbazın altında (davlumbazı görünüşün kendisi çizer) */
  ticari(c, { a, b, h, ke, enAz }, S) {
    const en = Math.min(1.7, a * 0.42), boy = Math.min(0.8, b * 0.34), x = a / 2 - en / 2, y = b / 2 - boy / 2
    c.golge(a / 2, b / 2, en * 0.65, boy * 0.8)
    c.box(0.1, b - S(0.65), 0, S(0.65), S(0.65), Math.min(S(1.8), h - 0.3), SOL); c.box(0.1 + S(0.75), b - S(0.6), 0, Math.min(S(3), a * 0.62), S(0.6), S(0.88), T(2))
    c.box(x, y, 0, en, boy, S(0.88), T(2)); c.box(x - 0.02, y - 0.02, S(0.88), en + 0.04, boy + 0.04, S(0.04), SOL)
    for (const u of [0.2, 0.5, 0.8]) c.poly(c.daire(x + en * u, b / 2, S(0.94), Math.min(S(0.14), boy * 0.3), 'z'), DP + ' / .8)', SOL)
    insanAyakta(c, a * 0.18, b * 0.32, enAz, ke)
  },
  ev(c, { a, b, h, ke, enAz }, S) {
    const ex = a * 0.12, kilim = Math.min(S(2.4), a * 0.7), ky = Math.min(S(1.6), b * 0.4)
    c.poly(c.R3(a * 0.72, Math.min(a - 0.05, a * 0.72 + S(0.95)), 0, Math.min(S(2.05), h - 0.2), b), DP + ' / .85)', MUT + ' / .8)', 1.6)
    c.poly([[a * 0.2, b * 0.2, 0], [a * 0.2 + kilim, b * 0.2, 0], [a * 0.2 + kilim, b * 0.2 + ky, 0], [a * 0.2, b * 0.2 + ky, 0]], 'hsl(var(--p2-tint) / .10)', ON + ' / .22)')
    c.golge(ex + S(1), b - S(0.4), S(1.2), S(0.5))
    c.box(ex, b - S(0.2), S(0.42), S(2), S(0.2), S(0.45), T(2)); c.box(ex, b - S(0.9), 0, S(2), S(0.9), S(0.42), T(2)); c.box(ex, b - S(0.9), S(0.42), S(0.18), S(0.7), S(0.2), T(1)); c.box(ex + S(1.82), b - S(0.9), S(0.42), S(0.18), S(0.7), S(0.2), T(1))
    insanOturan(c, ex + S(1), b - S(0.45), enAz, ke)
    c.box(ex + S(0.4), b * 0.45, 0, S(1), S(0.55), S(0.4), SOL); c.box(0.08, b * 0.3, 0, S(0.4), S(1.4), S(0.5), T(1)); c.box(0.16, b * 0.3 + S(0.2), S(0.55), S(0.06), S(1), S(0.6), T(4), SOL)
  },
  salon(c, { a, b, ke, enAz, kisi }, S) {
    masa(c, a * 0.5 - S(0.4), b * 0.5 - S(0.4), S)
    if (kisi) insanOturan(c, a * 0.5 + S(1.1), b * 0.5, enAz, ke)
  },
  depo(c, { a, b, h, ke, enAz, kisi }, S) {
    const rx = a * 0.12, L = Math.min(a * 0.6, S(3.6)), dp = S(0.5), yb = b - dp, zS = [0.55, 1.25, 1.95].map((z) => Math.min(S(z), h - 0.3)), renk = [T(2), TER, T(1), SOL, TINT], n = c.hafif ? 2 : 4
    c.golge(rx + L / 2, yb, L / 2, S(0.4)); c.golge(a * 0.66, b * 0.45, S(0.9), S(0.8))
    for (const u of [0, L / 3, (2 * L) / 3, L]) c.box(rx + u - S(0.03), yb, 0, S(0.06), dp, zS[2] ?? 1.5, T(3))
    zS.forEach((z, j) => {
      c.box(rx, yb, z, L, dp, S(0.04), SOL)
      for (let i = 0; i < n; i++) c.box(rx + (L * i) / n + S(0.05), yb + S(0.06), z + S(0.04), L / n - S(0.1), dp - S(0.12), S(0.3) - (i % 2) * S(0.07), renk[(i + j) % 5] ?? SOL)
    })
    if (kisi) insanAyakta(c, a * 0.4, b * 0.6, enAz, ke)
    c.box(a * 0.66 - S(0.5), b * 0.45 - S(0.6), 0, S(1), S(1.2), S(0.14), SOL); c.box(a * 0.66 + S(0.05), b * 0.45 - S(0.1), S(0.14), S(0.4), S(0.5), S(0.35), T(1)); c.box(a * 0.66 - S(0.4), b * 0.45 - S(0.5), S(0.14), S(0.5), S(0.5), S(0.4), T(2))
  },
}
function masa(c: Cizici, x: number, y: number, S: (x: number) => number): void {
  c.golge(x + S(0.4), y + S(0.4), S(0.9), S(0.6))
  for (const [u, v] of c.hafif ? [[0.38, 0.38] as const] : [[0.04, 0.72], [0.72, 0.72], [0.04, 0.04], [0.72, 0.04]] as const) c.box(x + S(u), y + S(v), 0, S(0.04), S(0.04), S(0.72), T(2))
  c.box(x - S(0.5), y + S(0.2), 0.05, S(0.35), S(0.35), S(0.42), T(1)); c.box(x + S(0.95), y + S(0.2), 0.05, S(0.35), S(0.35), S(0.42), T(1)); c.box(x, y, S(0.72), S(0.8), S(0.8), S(0.04), SOL)
}

/** Tekrarlanan eşyanın bölme ölçüsü: en ve boy (m), en çok sütun ve sıra. */
const BOLME: Readonly<Partial<Record<NonNullable<Esya>, readonly [number, number, number, number]>>> = { oda: [4.6, 4, 7, 5], salon: [3.4, 3, 8, 6], depo: [6.5, 5, 5, 4] }
const adet = (x: number, bolme: number, enCok: number): number => Math.max(1, Math.min(enCok, Math.floor(x / bolme)))

/** Mekânın eşyası: arkadan öne, kameraya uzak sütundan yakına çizilir (örtüşme doğru kalır). */
export function esyaCiz(c: Cizici, tur: Esya, oda: OdaOlcu, minPx: number): void {
  if (tur === null) { insanAyakta(c, oda.a * 0.5, oda.b * 0.5, minPx); return }
  const B = BOLME[tur], nx = B ? adet(oda.a, B[0], B[2]) : 1, ny = B ? adet(oda.b, B[1], B[3]) : 1, a = oda.a / nx, b = oda.b / ny
  const ke = Math.max(0.4, Math.min(1.15, a / 4.2, b / 3)), uzak = (i: number): number => Math.abs((i + 0.5) * a - c.kam.xe)
  const sutun = Array.from({ length: nx }, (_, i) => i).sort((p, r) => uzak(r) - uzak(p))
  c.hafif = nx * ny > 12
  for (let j = ny - 1; j >= 0; j--) for (const i of sutun) CIZIMLER[tur](tasi(c, i * a, j * b), { a, b, h: oda.h, ke, enAz: minPx, arka: j === ny - 1, kisi: (i + 2 * j) % 3 === 0 }, (x) => x * ke)
}
