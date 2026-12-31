'use client'

import React from 'react'
import type { JetHata, JetSonuc } from '@/lib/hesaplayici/hesap'
import { Akis, doldur, type SahneBicim } from './hesapla-sahne-ortak'
import { DP, MUT, ON, SOL, SahneTanim, T, T_, TER, YAZI_STIL, cizici, kabukKesit, type Cizici } from './hesapla-sahne-3b'
import { kameraAdayli, type Kamera, type Nokta2, type Nokta3 } from './hesapla-sahne-olcu'

/**
 * Hesapla aracı: jet fan canlı kesiti, derinlikli görünüm (otopark ya da tünel, girişten bakış; asılı jet fanlar, araçlar, temiz hava oku).
 * TSR-326 PR 2; şartname HS2-35…HS2-50. Görünüm kaynağı: NK cizim-jet (1366 ve 375). Çizim ölçekli değildir (oran sabit, sayılar yazıdadır).
 * Hesap yapmaz: `jet()` sonucu ve ilk önerinin sayısı (yan aralık varsa) props olarak gelir. Yazılar `metin` nesnesindedir.
 */
export interface JetSahneMetin {
  etiket: string
  /** "temiz hava" */
  temizHava: string
  /** "çıkış" (tünel) */
  cikis: string
  /** "egzoz" (otopark) */
  egzoz: string
  /** "{boy} m × {en} m" */
  olcu: string
  /** "{boy} m × {en} m · {n} jet fan" */
  olcuAdet: string
}

export interface JetSahneProps {
  W: number
  H: number
  /** `jet()` sonucu; hata ise örnek plan çizilir, fan çizilmez */
  J: JetSonuc | JetHata
  /** İlk öneri: toplam adet ve (otoparkta) yan aralık; yoksa fan çizilmez */
  ilk: { n: number; aralik?: { yan: number } | null } | null
  fmt: SahneBicim
  /** Dar ekran (telefon) */
  mob?: boolean
  metin: JetSahneMetin
}

const f1 = (v: number): string => (Math.round(v * 10) / 10).toString()
const MAX_SATIR = 14
const MAX_SUTUN = 6

export interface JetGeo {
  tun: boolean
  /** Çizilen genişlik, yükseklik, uzunluk (m; ölçekli değil) */
  Wd: number
  hd: number
  Ld: number
  D: number
  xe: number
  ze: number
}

/** Çizilen oda: otopark (10 × 3,2 × 20 m) ve tünel (14 × 5,2 × 14 m) sabit orandadır; gerçek ölçü yazıda kalır. */
export function jetGeometri(tun: boolean): JetGeo {
  return tun
    ? { tun, Wd: 14, hd: 5.2, Ld: 14, D: 7, xe: 7, ze: 5.2 * 2.3 }
    : { tun, Wd: 10, hd: 3.2, Ld: 20, D: 3.4, xe: 3.5, ze: 3.2 * 2.2 + 0.3 }
}

export function jetKamera(G: JetGeo, W: number, H: number, mob: boolean): Kamera {
  const { Wd, hd, Ld, D, xe, ze } = G
  const pts: Nokta3[] = [[-0.2, 0, -0.22], [Wd + 0.2, 0, -0.22], [-0.2, 0, hd], [Wd + 0.2, 0, hd], [0, Ld, 0], [Wd, Ld, 0], [0, Ld, hd], [Wd, Ld, hd]]
  const kap = mob ? { kx0: 6, kx1: W - 6, ky0: 26, ky1: H - 24 } : { kx0: 14, kx1: W - 14, ky0: 52, ky1: H - 38 }
  return kameraAdayli(pts, [{ D, ze, xe }], kap).kamera
}

/** Fan dizilimi: tünelde tek sütun; otoparkta sütun = ceil(en ÷ yan aralık). Çizilen en çok 14 × 6. */
export function jetDizilim(tun: boolean, B: number, ilk: JetSahneProps['ilk']): { k: number; m: number; adet: number } {
  if (!ilk) return { k: 1, m: 0, adet: 0 }
  const n = Math.max(0, Math.round(ilk.n) || 0)
  let k = 1, m = n
  if (!tun && ilk.aralik && ilk.aralik.yan > 0 && Number.isFinite(B)) { k = Math.max(1, Math.ceil(B / ilk.aralik.yan - 1e-9)); m = Math.max(1, Math.ceil(n / k)) }
  const cizM = Math.min(m, MAX_SATIR), cizK = Math.min(k, MAX_SUTUN)
  return { k: cizK, m: cizM, adet: Math.min(n, cizK * cizM) }
}

function grupla(c: Cizici, basla: number, ad: string): void {
  const ic = c.out.splice(basla)
  c.ek(<g data-ha={ad}>{ic}</g>)
}

/** İki noktalı kümelerin dışbükey zarfı (iki halkayı birleştiren silindir gövdesi). */
function zarf(p: readonly Nokta2[]): Nokta2[] {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: Nokta2, a: Nokta2, b: Nokta2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const alt: Nokta2[] = [], ust: Nokta2[] = []
  for (const q of s) { while (alt.length >= 2 && cross(alt[alt.length - 2] as Nokta2, alt[alt.length - 1] as Nokta2, q) <= 0) alt.pop(); alt.push(q) }
  for (const q of [...s].reverse()) { while (ust.length >= 2 && cross(ust[ust.length - 2] as Nokta2, ust[ust.length - 1] as Nokta2, q) <= 0) ust.pop(); ust.push(q) }
  return [...alt.slice(0, -1), ...ust.slice(0, -1)]
}
const nok = (p: readonly Nokta2[]): string => p.map((a) => f1(a[0]) + ',' + f1(a[1])).join(' ')

/** Asılı jet fan: yer gölgesi/izi, iki askı çubuğu ve kelepçe, silindir gövde, ön halka ve göbek. */
function fanCiz(c: Cizici, G: JetGeo, xc: number, yc: number, len: number, rf: number, mob: boolean): void {
  const { hd, tun } = G
  const zf = hd - (tun ? 1.3 : 0.95)
  if (tun) c.poly([[xc - 0.9, yc - len, 0], [xc + 0.9, yc - len, 0], [xc + 0.6, yc + len, 0], [xc - 0.6, yc + len, 0]], T_(1, '.28'))
  else c.golge(xc, yc, 1.0, Math.min(0.9, len * 0.55))
  const y1 = yc - len / 2, y2 = yc + len / 2
  for (const y of [y1 + len * 0.2, y2 - len * 0.2]) {
    c.ln3([xc, y, zf + rf + 0.1], [xc, y, hd], ON + ' / .95)', mob ? 2.4 : 3.2)
    c.box(xc - 0.16, y - 0.1, zf + rf - 0.02, 0.32, 0.2, 0.12, T(4))
  }
  const A = c.daire(xc, y1, zf, rf, 'y'), B = c.daire(xc, y2, zf, rf, 'y')
  c.ek(<polygon points={nok(zarf([...A, ...B].map((p) => c.q(...p))))} fill="url(#ha-fan)" stroke={DP + ' / .6)'} strokeWidth="0.8" strokeLinejoin="round" />)
  c.poly(A, DP + ' / .9)', TER, 1.6)
  c.poly(c.daire(xc, y1, zf, rf * 0.72, 'y'), T(2))
  c.poly(c.daire(xc, y1, zf, rf * 0.34, 'y'), T(1))
  c.ln3([xc - rf * 0.6, y1, zf + rf * 0.75], [xc - rf * 0.6, y2, zf + rf * 0.75], 'hsl(var(--surface-card) / .6)', 1.1)
}

function aracCiz(c: Cizici, x0: number, y0: number, boy: number, genislik: number, renk: string): void {
  c.box(x0, y0, 0, genislik, boy, 0.5, renk)
  c.box(x0 + genislik * 0.15, y0 + boy * 0.15, 0.5, genislik * 0.7, boy * 0.65, 0.38, T(1))
}

const RENKLER = [SOL, T(1), T(2), T(3)] as const

export function JetSahne({ W, H, J, ilk, fmt, mob = false, metin }: JetSahneProps) {
  const S = J.hata === undefined ? J : null
  const L = S ? S.girdi.L : 50, B = S ? S.girdi.W : 20, tun = S ? S.girdi.tip === 'tunel' : false
  const G = jetGeometri(tun)
  const { Wd, hd, Ld } = G
  const c = cizici(jetKamera(G, W, H, mob))
  const { poly, ln3, R3, q } = c
  const { k, m, adet } = jetDizilim(tun, B, ilk)
  const xv = Wd / 2

  /* Zemin, şeritler ve park yerleri */
  poly([[0, 0, 0], [Wd, 0, 0], [Wd, Ld, 0], [0, Ld, 0]], 'url(#ha-zem)', MUT + ' / .35)', 1)
  if (tun) {
    poly([[0.5, 0, 0], [Wd - 0.5, 0, 0], [Wd - 0.5, Ld, 0], [0.5, Ld, 0]], DP + ' / .42)', MUT + ' / .25)', 1)
    for (let i = 0; i < 6; i++) ln3([xv, 0.8 + 2.2 * i, 0], [xv, 1.9 + 2.2 * i, 0], ON + ' / .55)', 1.6)
    ln3([1.1, 0, 0], [1.1, Ld, 0], ON + ' / .3)', 1.2); ln3([Wd - 1.1, 0, 0], [Wd - 1.1, Ld, 0], ON + ' / .3)', 1.2)
  } else {
    for (let i = 0; i < 14; i++) { ln3([0.4, 1.5 * i, 0], [3, 1.5 * i, 0], ON + ' / .22)', 1); ln3([7, 1.5 * i, 0], [9.6, 1.5 * i, 0], ON + ' / .22)', 1) }
    ln3([3, 0, 0], [3, Ld, 0], ON + ' / .22)', 1); ln3([7, 0, 0], [7, Ld, 0], ON + ' / .22)', 1)
    for (let i = 0; i < 5; i++) ln3([xv, 1.5 + 4 * i, 0], [xv, 3 + 4 * i, 0], ON + ' / .26)', 1.4)
  }

  /* Uzak duvar: otoparkta üst havalandırma, tünelde çıkış kapısı */
  if (tun) {
    const d = (p: readonly Nokta3[]): string => 'M' + p.map((a) => q(...a)).map((a) => f1(a[0]) + ' ' + f1(a[1])).join('L') + 'Z'
    c.ek(<path fillRule="evenodd" fill="url(#ha-arka)" d={d([[0, Ld, 0], [Wd, Ld, 0], [Wd, Ld, hd], [0, Ld, hd]]) + d([[1, Ld, 0], [Wd - 1, Ld, 0], [Wd - 1, Ld, 4.4], [1, Ld, 4.4]])} />)
    poly(R3(1, Wd - 1, 0, 4.4, Ld), DP + ' / .9)', ON + ' / .55)', 1.6)
  } else {
    poly(R3(0, Wd, 0, hd, Ld), 'url(#ha-arka)')
    poly(R3(3, 7, 2, 2.85, Ld), DP + ' / .9)', ON + ' / .55)', 1)
    for (const z of [2.2, 2.42, 2.62]) ln3([3.15, Ld, z], [6.85, Ld, z], SOL, 1.4)
  }
  poly([[0, 0, 0], [0, Ld, 0], [0, Ld, hd], [0, 0, hd]], 'url(#ha-yan)')
  poly([[Wd, 0, 0], [Wd, Ld, 0], [Wd, Ld, hd], [Wd, 0, hd]], 'url(#ha-yan2)')
  ln3([0, Ld, 0], [0, Ld, hd], MUT + ' / .35)', 1); ln3([Wd, Ld, 0], [Wd, Ld, hd], MUT + ' / .35)', 1)
  kabukKesit(c, Wd, Ld - 0, hd)

  /* Araçlar: uzaktan yakına (örtüşme sırası) */
  const bA = c.out.length
  if (tun) {
    ;([[11, 9.6, 1.1, 1.3, 1], [2.6, 8.4, 1.3, 1.2, 2], [2.0, 3.6, 3.2, 1.6, 3], [10.2, 5.2, 1.5, 1.4, 0]] as const).forEach(([x, y, bo, ge, r]) => aracCiz(c, x, y, bo + 1.2, ge, RENKLER[r] ?? SOL))
  } else {
    for (let i = 12; i >= 2; i--) for (const sol of [true, false]) {
      if ((i * 7 + (sol ? 3 : 0)) % 5 === 0) continue
      aracCiz(c, sol ? 0.6 : 7.2, 1.5 * i + 0.2, 1.1, 2.2, RENKLER[(i + (sol ? 1 : 0)) % 4] ?? SOL)
    }
  }
  grupla(c, bA, 'arac')
  poly([[0, 0, hd], [Wd, 0, hd], [Wd, Ld, hd], [0, Ld, hd]], ON + ' / .075)', ON + ' / .55)', 1.2)
  if (tun) c.box(xv - 0.2, 0, hd - 0.15, 0.4, Ld, 0.15, T(2))

  /* Akış çizgileri ve fanlar */
  const sure = 0.8
  if (adet > 0) {
    const bF = c.out.length
    const zf = hd - (tun ? 1.3 : 0.95)
    const akis = (p: readonly Nokta3[]): void => {
      const P = p.map((a) => q(...a)), E = P[P.length - 1] as Nokta2, F = P[P.length - 2] as Nokta2
      const dx = E[0] - F[0], dy = E[1] - F[1], Ln = Math.hypot(dx, dy) || 1, ux = dx / Ln, uy = dy / Ln, bx = E[0] - ux * 11, by = E[1] - uy * 11, hw = mob ? 4.5 : 6
      c.ek(
        <g>
          <Akis d={'M' + P.map((a) => f1(a[0]) + ' ' + f1(a[1])).join('L')} sure={sure} kalin={mob ? 1.8 : 2.4} renk={SOL} ara="11 13" per={24} dur={!ilk} />
          <path d={`M${f1(E[0])} ${f1(E[1])}L${f1(bx - uy * hw)} ${f1(by + ux * hw)}L${f1(bx + uy * hw)} ${f1(by - ux * hw)}Z`} fill={SOL} />
        </g>,
      )
    }
    /* En küçük çizim boyutu: fan silindiri ve halkası adet ve ölçüden bağımsız sabit okunur boyutta (örnekteki gibi); yalnız sıra aralığına sığacak kadar kısalır */
    const len = Math.min(1.7, (0.95 * Ld) / Math.max(1, m)), rf = tun ? 0.62 : 0.52
    const olu: Array<[number, number]> = []
    for (let i = 0; i < m; i++) for (let j = 0; j < k; j++) olu.push([tun ? xv : ((j + 0.5) * Wd) / k, ((i + 0.5) * Ld) / m])
    const cizilecek = olu.slice(0, adet)
    if (tun) {
      const ucu = (x: number): Nokta3[] => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((t) => { const u = t / 8; return [x + (xv - x) * u * u, 0.6 + (Ld - 1.4) * u, 0.05] as Nokta3 })
      for (const x0 of [xv, 3.4, Wd - 3.4]) akis(ucu(x0))
    } else {
      for (let j = 0; j < k; j++) for (const dx of [-0.25, 0.25]) {
        const x = ((j + 0.5) * Wd) / k + dx
        akis([0, 1, 2, 3, 4, 5, 6].map((t) => { const u = t / 6; return [x + (xv + (x - xv) * 0.35 - x) * u, 0.6 + (Ld - 1.4) * u, zf + (2.4 - zf) * u] as Nokta3 }))
      }
    }
    for (const [x, y] of [...cizilecek].sort((a, b) => b[1] - a[1])) fanCiz(c, G, x, y, len, rf, mob)
    grupla(c, bF, 'fan')
  }

  /* Temiz hava oku (zeminde, giriş yönünde) */
  poly([[xv, 2.8, 0.02], [xv + 0.9, 1.75, 0.02], [xv + 0.35, 1.75, 0.02], [xv + 0.35, 0.8, 0.02], [xv - 0.35, 0.8, 0.02], [xv - 0.35, 1.75, 0.02], [xv - 0.9, 1.75, 0.02]], ON + ' / .55)', ON + ' / .9)', 1)

  const pinA = q(xv, 1.0, 0.02), pinB = tun ? q(xv, Ld, 4.4) : q(xv, Ld, 2.85)
  const yazi = (b: number): React.CSSProperties => ({ ...YAZI_STIL, fontWeight: b, fill: b > 600 ? ON + ')' : MUT + ')' })
  const altYazi = doldur(ilk ? metin.olcuAdet : metin.olcu, { boy: fmt(L), en: fmt(B), n: ilk ? ilk.n : 0 })
  return (
    <>
      <SahneTanim />
      {c.out}
      <g aria-hidden="true">
        <path d={`M${f1(pinA[0] - 14)} ${f1(pinA[1])}H${f1(pinA[0])}`} stroke={ON + ' / .7)'} strokeWidth="1" fill="none" />
        <circle cx={f1(pinA[0])} cy={f1(pinA[1])} r="2.4" fill={ON + ' / .9)'} />
        <text x={f1(pinA[0] - 20)} y={f1(pinA[1] + 4)} textAnchor="end" style={yazi(500)}>{metin.temizHava}</text>
        <path d={`M${f1(pinB[0])} ${f1(pinB[1] - 10)}V${f1(pinB[1] - 3)}`} stroke={ON + ' / .7)'} strokeWidth="1" fill="none" />
        <circle cx={f1(pinB[0])} cy={f1(pinB[1])} r="2.4" fill={ON + ' / .9)'} />
        <text x={f1(pinB[0])} y={f1(pinB[1] - 14)} textAnchor="middle" style={yazi(500)}>{tun ? metin.cikis : metin.egzoz}</text>
      </g>
      <text x={f1(W / 2)} y={f1(mob ? H - 10 : H - 18)} textAnchor="middle" style={yazi(700)}>{altYazi}</text>
    </>
  )
}

