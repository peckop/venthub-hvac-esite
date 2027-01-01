import React from 'react'
import { izdusum, yaziGenisligi, type Kamera, type Nokta2, type Nokta3 } from './hesapla-sahne-olcu'

/**
 * Hesapla aracı derinlikli kesit: çizim ilkelleri (tek kaçış noktalı perspektif, saf SVG). TSR-326.
 * Onaylı kare (NK cizim-3b) ilkelleri: çokgen, kutu, kesit (taramalı), yumuşak gölge, 3B daire. Renk yalnız jeton.
 * Bulanıklık süzgeci YOK (telefonda yeniden boyama): gölge üst üste üç elips.
 */

export const ON = 'hsl(var(--text-on-dark)'
export const MUT = 'hsl(var(--text-on-dark-muted)'
export const DP = 'hsl(var(--surface-deep)'
export const T = (n: number): string => `hsl(var(--pq-ton-${n}))`
export const T_ = (n: number, o: string): string => `hsl(var(--pq-ton-${n}) / ${o})`
export const SOL = 'hsl(var(--pq-soluk))'
export const TER = 'hsl(var(--action-terracotta))'
export const KART = 'hsl(var(--surface-card))'
export const TINT = 'hsl(var(--p2-tint))'

const f = (v: number): string => (Math.round(v * 10) / 10).toString()
export const pts2 = (p: readonly Nokta2[]): string => p.map((a) => f(a[0]) + ',' + f(a[1])).join(' ')

export interface Cizici {
  /** Üstten çizen çizici mi (`ciziciUst`) */
  readonly plan: boolean
  /** Çok eşyalı sahnede küçük parçalar ve katmanlı gölge atlanır */
  hafif: boolean
  readonly kam: Kamera
  readonly out: React.ReactNode[]
  q: (x: number, y: number, z: number) => Nokta2
  /** Derinlikteki px/m */
  k: (y: number) => number
  poly: (p: readonly Nokta3[], fill: string, stroke?: string, sw?: number) => void
  ln3: (p0: Nokta3, p1: Nokta3, col: string, sw?: number) => void
  R3: (xa: number, xb: number, za: number, zb: number, y: number) => Nokta3[]
  kesit: (p: readonly Nokta3[]) => void
  box: (x0: number, y0: number, z0: number, dx: number, dy: number, dz: number, base: string, st?: string) => void
  golge: (cx: number, cy: number, rx: number, ry: number) => void
  daire: (cx: number, cy: number, cz: number, r: number, eks: 'x' | 'y' | 'z', n?: number) => Nokta3[]
  ek: (n: React.ReactNode) => void
}

export function cizici(kam: Kamera): Cizici {
  const out: React.ReactNode[] = []
  let sayac = 0
  const key = (): string => 'k' + sayac++
  const q = (x: number, y: number, z: number): Nokta2 => izdusum(kam, [x, y, z])
  const k = (y: number): number => (kam.s * kam.D) / (y + kam.D)
  const poly = (p: readonly Nokta3[], fill: string, stroke?: string, sw = 1): void => {
    out.push(<polygon key={key()} points={pts2(p.map((a) => q(a[0], a[1], a[2])))} fill={fill} stroke={stroke} strokeWidth={stroke ? sw : undefined} strokeLinejoin={stroke ? 'round' : undefined} />)
  }
  const ln3 = (p0: Nokta3, p1: Nokta3, col: string, sw = 1): void => {
    const A = q(...p0), B = q(...p1)
    out.push(<path key={key()} d={`M${f(A[0])} ${f(A[1])}L${f(B[0])} ${f(B[1])}`} fill="none" stroke={col} strokeWidth={sw} strokeLinecap="round" />)
  }
  const R3 = (xa: number, xb: number, za: number, zb: number, y: number): Nokta3[] => [[xa, y, za], [xb, y, za], [xb, y, zb], [xa, y, zb]]
  const kesit = (p: readonly Nokta3[]): void => { poly(p, T(1), DP + ')', 1); poly(p, 'url(#ha-hat)') }
  const box = (x0: number, y0: number, z0: number, dx: number, dy: number, dz: number, base: string, st: string = DP + ' / .6)'): void => {
    const x1 = x0 + dx, y1 = y0 + dy, z1 = z0 + dz
    if (kam.xe > x1) { const yz: Nokta3[] = [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]; poly(yz, base, st, 0.8); poly(yz, DP + ' / .22)') }
    else if (kam.xe < x0) { const yz: Nokta3[] = [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]]; poly(yz, base, st, 0.8); poly(yz, ON + ' / .10)') }
    poly(R3(x0, x1, z0, z1, y0), base, st, 0.8)
    if (kam.ze > z1) { const tp: Nokta3[] = [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]; poly(tp, base, st, 0.8); poly(tp, ON + ' / .26)') }
  }
  const daire = (cx: number, cy: number, cz: number, r: number, eks: 'x' | 'y' | 'z', n = 20): Nokta3[] => {
    const p: Nokta3[] = []
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r
      p.push(eks === 'x' ? [cx, cy + c, cz + s] : eks === 'y' ? [cx + c, cy, cz + s] : [cx + c, cy + s, cz])
    }
    return p
  }
  const golge = (cx: number, cy: number, rx: number, ry: number): void => {
    for (const [c, o] of ci.hafif ? [[0.8, '.3'] as const] : [[1, '.16'], [0.78, '.18'], [0.56, '.22']] as const) poly(daire(cx, cy, 0, 1, 'z', ci.hafif ? 10 : 20).map((a): Nokta3 => [cx + (a[0] - cx) * rx * c, cy + (a[1] - cy) * ry * c, 0]), DP + ` / ${o})`)
  }
  const ci: Cizici = { plan: false, hafif: false, kam, out, q, k, poly, ln3, R3, kesit, box, golge, daire, ek: (n) => { out.push(<React.Fragment key={key()}>{n}</React.Fragment>) } }
  return ci
}

/** Aynı eşyayı üstten çizen çizici (OPS-1016): kutunun üst yüzü ve yatay yüzeyler; dik yüzeyler üstten çizgi kalacağı için atlanır. `X`, `Y` metreden piksele, `s` px/m. */
export function ciziciUst(X: (x: number) => number, Y: (y: number) => number, s: number): Cizici {
  const c = cizici({ D: 1, ze: 99, xe: 0, s, ox: 0, oy: 0 }), q = (x: number, y: number): Nokta2 => [X(x), Y(y)], bos = (): void => undefined
  return {
    ...c, plan: true, q, k: () => s, ln3: bos, golge: bos, kesit: bos,
    poly: (p, fill, stroke, sw = 1) => {
      const z = p[0]?.[2] ?? 0
      if (p.every((a) => Math.abs(a[2] - z) < 1e-6)) c.ek(<polygon points={pts2(p.map((a) => q(a[0], a[1])))} fill={fill} stroke={stroke} strokeWidth={stroke ? sw : undefined} />)
    },
    box: (x0, y0, _z0, dx, dy, _dz, base, st = DP + ' / .6)') => c.ek(<rect x={f(X(x0))} y={f(Y(y0 + dy))} width={f(Math.max(0, dx * s))} height={f(Math.max(0, dy * s))} fill={base} stroke={st} strokeWidth=".8" />),
  }
}

/** Çiziciyi odanın bir bölmesine taşır (büyük odada eşya tekrarı). */
export function tasi(c: Cizici, dx: number, dy: number): Cizici {
  const K = (p: Nokta3): Nokta3 => [p[0] + dx, p[1] + dy, p[2]]
  return {
    ...c, kam: { ...c.kam, xe: c.kam.xe - dx }, q: (x, y, z) => c.q(x + dx, y + dy, z), k: (y) => c.k(y + dy),
    poly: (p, ...r) => c.poly(p.map(K), ...r), ln3: (p, r, ...k) => c.ln3(K(p), K(r), ...k), kesit: (p) => c.kesit(p.map(K)),
    box: (x, y, ...r) => c.box(x + dx, y + dy, ...r), golge: (x, y, ...r) => c.golge(x + dx, y + dy, ...r),
  }
}

/** Yuvarlak kanal: iki ucu kendi derinliğindeki kalınlıkta; kenar, gövde, gölge, ışık. `yr` yarıçap (m), `enAz` en ince çizim (px). */
export function boru(c: Cizici, p: Nokta3, r: Nokta3, yr: number, enAz: number): void {
  const A = c.q(...p), B = c.q(...r), wa = Math.max(enAz / 2, yr * c.k(p[1])), wb = Math.max(enAz / 2, yr * c.k(r[1]))
  const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L
  const parca = (k: number, ka: number, pay: number, renk: string): React.ReactNode => {
    const a = wa * k + pay, b = wb * k + pay, ax = A[0] + ka * wa, ay = A[1] + ka * wa, bx = B[0] + ka * wb, by = B[1] + ka * wb
    return (
      <g fill={renk}>
        <circle cx={f(ax)} cy={f(ay)} r={f(a)} /><circle cx={f(bx)} cy={f(by)} r={f(b)} />
        <polygon points={pts2([[ax + nx * a, ay + ny * a], [bx + nx * b, by + ny * b], [bx - nx * b, by - ny * b], [ax - nx * a, ay - ny * a]])} />
      </g>
    )
  }
  c.ek(<>{parca(1, 0, 1.5, DP + ')')}{parca(1, 0, 0, T(1))}{parca(0.34, 0.5, 0, T(3))}{parca(0.42, -0.26, 0, SOL)}</>)
}

/** Ortak tanımlar: kesit taraması ve yüzey gradyanları (kimlikler tek sahnede tektir). */
export function SahneTanim() {
  return (
    <defs>
      <pattern id="ha-hat" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke={DP + ' / .5)'} strokeWidth="1.2" /></pattern>
      <linearGradient id="ha-zem" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor={T_(1, '.34')} /><stop offset="1" stopColor={T_(2, '.50')} /></linearGradient>
      <linearGradient id="ha-arka" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={T_(2, '.48')} /><stop offset="1" stopColor={T_(2, '.74')} /></linearGradient>
      <linearGradient id="ha-yan" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={T_(3, '.96')} /><stop offset="1" stopColor={T_(2, '.52')} /></linearGradient>
      <linearGradient id="ha-yan2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={T_(2, '.42')} /><stop offset="1" stopColor={T_(3, '.96')} /></linearGradient>
      <linearGradient id="ha-fan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={SOL} /><stop offset=".4" stopColor={T(1)} /><stop offset="1" stopColor={T(3)} /></linearGradient>
      <linearGradient id="ha-cam" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="hsl(var(--p2-tint) / .40)" /><stop offset="1" stopColor="hsl(var(--p2-tint) / .08)" /></linearGradient>
      <linearGradient id="ha-gun" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor={T_(1, '.90')} /><stop offset="1" stopColor={T_(1, '.62')} /></linearGradient>
      <linearGradient id="ha-ekran" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={T(1)} /><stop offset="1" stopColor={T(2)} /></linearGradient>
    </defs>
  )
}

/** Sahne yazısı stili: koyu zemin üstünde çevresi çizgili (okunurluk), boy jetonu. */
export const YAZI_STIL = { fontSize: 'var(--size-caption)', paintOrder: 'stroke', stroke: DP + ')', strokeWidth: 3, strokeLinejoin: 'round' } as const

/** Çap yazısının zemini: iki yanda boşluk ve boy, px. */
const CAP_PAY = 6
const CAP_BOY = 19
/** Çap yazısının zeminiyle birlikte eni, px. */
export const capEni = (t: string): number => yaziGenisligi(t, true) + CAP_PAY * 2

/** Çap yazısı (Ø…), iki görünüşte de aynı biçim (TSR-341): yarı saydam koyu zemin ve çevre çizgisi, kanalın üstüne binse de okunur. `son`: yazı `x`te biter. */
export function CapYazi({ x, y, t, son = false }: { x: number; y: number; t: string; son?: boolean }) {
  const w = capEni(t)
  return (
    <g data-ha="cap-etiket">
      <rect data-ha="cap-zemin" x={f(son ? x + CAP_PAY - w : x - w / 2)} y={f(y - 14)} width={f(w)} height={CAP_BOY} rx="4" fill={DP + ' / .78)'} />
      <text data-ha="cap" x={f(x)} y={f(y)} textAnchor={son ? 'end' : 'middle'} style={{ ...YAZI_STIL, fontWeight: 700, fill: ON + ')' }}>{t}</text>
    </g>
  )
}

/** Kesit çerçeveleri (taramalı): zemin, iki yan, üst üç parça. `zr` üst kesit yüksekliği, `b` kutunun derinliği. */
export function kabukKesit(c: Cizici, a: number, b: number, zr: number): void {
  const { R3, kesit } = c
  kesit(R3(-0.2, a + 0.2, -0.22, 0, 0)); kesit(R3(-0.2, 0, -0.22, zr, 0)); kesit(R3(a, a + 0.2, 0, zr, 0))
  kesit([[-0.2, 0, zr], [0, 0, zr], [0, b + 0.2, zr], [-0.2, b + 0.2, zr]]); kesit([[a, 0, zr], [a + 0.2, 0, zr], [a + 0.2, b + 0.2, zr], [a, b + 0.2, zr]]); kesit([[0, b, zr], [a, b, zr], [a, b + 0.2, zr], [0, b + 0.2, zr]])
}

/** Perspektifte yassılmış pervane: dış `scale(sx, sy)`, iç grup `.ha-don` ile döner (HS2-37). */
export function Pervane3({ c, x, y, z, r, sx, sure, dur }: { c: Cizici; x: number; y: number; z: number; r: number; sx: number; sure: number; dur?: boolean }) {
  const p = c.q(x, y, z)
  const bl = (a: number) => <path key={a} transform={`rotate(${a})`} d="M0 0C.15 -.35 .1 -.75 .52 -.66C.74 -.5 .45 -.1 0 0Z" fill={SOL} stroke={TER} strokeWidth="1" vectorEffect="non-scaling-stroke" />
  return (
    <g transform={`translate(${f(p[0])} ${f(p[1])}) scale(${(r * sx).toFixed(3)} ${r.toFixed(3)})`}>
      <g className={dur ? undefined : 'ha-don'} style={{ animationDuration: sure + 's' }}>{[0, 90, 180, 270].map(bl)}<circle r=".17" fill={TER} /></g>
    </g>
  )
}
