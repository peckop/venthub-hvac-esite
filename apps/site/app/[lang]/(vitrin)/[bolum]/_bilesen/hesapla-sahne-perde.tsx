'use client'

import React from 'react'
import type { PerdeCephe, PerdeCihaz, PerdeSonuc } from '@/lib/hesaplayici/hesap'
import { Akis, doldur, kis, type SahneBicim } from './hesapla-sahne-ortak'
import { DP, KART, MUT, ON, SOL, SahneTanim, T, T_, TER, YAZI_STIL, cizici, kabukKesit, type Cizici } from './hesapla-sahne-3b'
import { insanAyakta } from './hesapla-sahne-esya'
import { kameraAdayli, yaziGenisligi, type Kamera, type Nokta3 } from './hesapla-sahne-olcu'

/**
 * Hesapla aracı: hava perdesi canlı kesiti, derinlikli kapı görünüşü (duvar kesiti, kapı boşluğu, dışarısı, perde birimleri, zemine inen jet, rüzgâr, insan).
 * TSR-326 PR 2; şartname HS2-35…HS2-50. Görünüm kaynağı: NK cizim-perde (1366 ve 375), "Oda için fan" ile aynı çizim dili (perspektif, üç ton, taramalı kesit).
 * Hesap yapmaz: `perde()` sonucu ve `perdeOner()`'nin sınadığı cihaz props olarak gelir. Yazılar `metin` nesnesindedir (sözlükten).
 */
export interface PerdeSahneMetin {
  etiket: string
  /** "rüzgâr" */
  ruzgar: string
  /** "m/s çıkış" */
  cikisHiz: string
  /** "m/s zemin" */
  zeminHiz: string
  /** "≈ {n}" (zemindeki hız; çıkış hızı katalog değeridir, işaretsiz yazılır) */
  yaklasik: string
  /** "{en} m × {boy} m" */
  olcu: string
  /** "{en} m × {boy} m · {n} perde" */
  olcuAdet: string
}

export interface PerdeSahneProps {
  W: number
  H: number
  /** `perde()` sonucu; hata ise (ölçü yok) örnek kapı çizilir, jet ve hız yazısı çizilmez */
  P: { hata: string } | { hata?: undefined; girdi: Pick<PerdeSonuc['girdi'], 'W' | 'H'> }
  /** Kapıda sınanan cihaz (`perdeOner()`): kaç birim, gerçek boyu (TSR-334), katalog çıkış hızı ve zemindeki hızı (TSR-338). Yoksa kapı eninde tek örnek birim çizilir; adet ve hız yazılmaz, jet durur */
  ilk: Pick<PerdeCihaz, 'n' | 'govdeM' | 'cikisHiz' | 'zeminHiz'> | null
  /** Cephenin rüzgâra açıklığı; rüzgâr yoksa null */
  ruzgar: PerdeCephe | null
  fmt: SahneBicim
  /** Dar ekran (telefon): üst yazı bandı yok, hız ve rüzgâr yazıları şeritte */
  mob?: boolean
  metin: PerdeSahneMetin
}

/** Cephe açıklığına göre akış sayısı, görünürlük, çizgi kalınlığı ve ilk akışın süresi (çizimdeki değerler). */
const RUZGAR: Readonly<Record<PerdeCephe, { n: number; opa: number; kal: number; sure: number }>> = {
  korunakli: { n: 3, opa: 0.67, kal: 3.4, sure: 0.98 },
  kismen: { n: 5, opa: 0.83, kal: 4.4, sure: 0.86 },
  acik: { n: 7, opa: 1, kal: 5.4, sure: 0.74 },
}

/** Rüzgâr akışı şablonları (kapı boşluğuna göre 0-1): başlangıç, inişin sonu, kıvrım denetim noktası, uç (u yatay, v dikey). */
const RUZGAR_SABLON: ReadonlyArray<readonly [number, number, number, number, number, number, number, number]> = [
  [0.183, 0.473, 0.133, 0.148, 0.128, 0.114, 0.395, 0.053],
  [0.583, 0.553, 0.699, 0.262, 0.709, 0.231, 0.445, 0.171],
  [0.336, 0.634, 0.349, 0.376, 0.35, 0.348, 0.619, 0.289],
  [0.736, 0.714, 0.915, 0.49, 0.93, 0.464, 0.669, 0.407],
  [0.489, 0.795, 0.565, 0.603, 0.572, 0.581, 0.843, 0.525],
  [0.241, 0.875, 0.215, 0.717, 0.213, 0.697, -0.057, 0.643],
  [0.642, 0.955, 0.781, 0.831, 0.793, 0.814, 1.068, 0.761],
]

/** Duvar kesiti oranları: masaüstü ve telefon (kapının sağında kalan pay, kapı üstü pay, kutu derinliği, bakış uzaklığı çarpanı, göz yatay oranı). */
const GEO = {
  masa: { sag: 1.08, ust: 0.75, b: 0.66, kD: 1.1875, xe: 0.3 },
  tel: { sag: 0.76, ust: 0.55, b: 0.5, kD: 1.875, xe: 0.7 },
} as const

const f1 = (v: number): string => (Math.round(v * 10) / 10).toString()
/** Sonlu pozitif sayı; değilse varsayılan (çizim döngüsüne ve yazıya NaN girmesin). */
const poz = (x: number, vars: number, enfazla: number): number => (Number.isFinite(x) && x > 0 ? Math.min(x, enfazla) : vars)

export interface PerdeGeo {
  W0: number
  H0: number
  mob: boolean
  /** Kutu (duvar) genişliği, derinliği ve yüksekliği, m */
  a: number
  b: number
  h: number
  /** Kapı boşluğunun sol ve sağ kenarı (x, m) */
  xd0: number
  xd1: number
  D: number
  xe: number
}

/** Yan yana birimlerin arası, m; en çok çizilen birim sayısı. */
const BIRIM_ARA = 0.06
const BIRIM_ENFAZLA = 16

/**
 * Çizilen ölçüler: kapı gerçek ölçüsünde (insanla aynı ölçek), çevresi sabit paylarla. Testte doğrudan okunur.
 * `birimEn` (TSR-334): yan yana birimlerin gerçek toplam boyu, m. Birimler kapıya ortalanır; kapıdan taşıyorsa cihaz küçülmez, duvar genişler.
 */
export function perdeGeometri(W0g: number, H0g: number, mob: boolean, birimEn = 0): PerdeGeo {
  const g = mob ? GEO.tel : GEO.masa
  const W0 = poz(W0g, 1.5, 20), H0 = poz(H0g, 2.5, 20)
  const tasma = Math.max(0, (birimEn - W0) / 2) + 0.1
  const sol = Math.max(0.3, tasma)
  const a = sol + W0 + Math.max(g.sag - 0.3, tasma)
  return { W0, H0, mob, a, b: g.b, h: H0 + g.ust, xd0: sol, xd1: sol + W0, D: g.kD * kis(W0, 2.5, 12), xe: g.xe * a }
}

/** Kamera: kabuk köşeleri kaba en çok doldurarak sığar (taşma yok); göz yüksekliği aday kümesinden seçilir. */
export function perdeKamera(G: PerdeGeo, W: number, H: number): Kamera {
  const { a, b, h, D, xe, H0, mob } = G
  const pts: Nokta3[] = [[-0.2, 0, -0.22], [a + 0.2, 0, -0.22], [-0.2, 0, h], [a + 0.2, 0, h], [-0.2, b + 0.2, h], [a + 0.2, b + 0.2, h], [0, b, 0], [a, b, 0]]
  const kap = mob ? { kx0: 6, kx1: W - 11, ky0: 6, ky1: H - 24 } : { kx0: 14, kx1: W - 14, ky0: 40, ky1: H - 38 }
  return kameraAdayli(pts, [0.85, 1.05, 1.25, 1.45, 1.65].map((k) => ({ D, ze: k * H0, xe })), kap).kamera
}

/** Parçaları bir sarmalayıcı altında toplar (`c.out` sonuna eklenen çizimleri tek grupta toplar). */
function grupla(c: Cizici, basla: number, ozellik: React.SVGProps<SVGGElement>): void {
  const ic = c.out.splice(basla)
  c.ek(<g {...ozellik}>{ic}</g>)
}

/** Ok başı: taban orta noktası (px), yön (px vektörü), kalınlık; ucu yönde, tabanı yöne dik. */
function okBasi(bx: number, by: number, dx: number, dy: number, w: number): string {
  const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, len = 2.14 * w, hw = 1.91 * w
  return `M${f1(bx + ux * len)} ${f1(by + uy * len)}L${f1(bx - uy * hw)} ${f1(by + ux * hw)}L${f1(bx + uy * hw)} ${f1(by - ux * hw)}Z`
}

export function PerdeSahne({ W, H, P, ilk, ruzgar, fmt, mob = false, metin }: PerdeSahneProps) {
  const S = P.hata === undefined ? P : null
  const nn = ilk ? Math.max(1, Math.round(ilk.n) || 1) : 1
  const nc = Math.min(nn, BIRIM_ENFAZLA)
  /* TSR-334: cihaz gerçek boyunda; boyu bilinmiyorsa (öneri yok) birimler kapı enini paylaşır */
  const govde = ilk ? poz(ilk.govdeM, 0, 5) : 0
  const birimEn = govde > 0 ? nc * govde + (nc - 1) * BIRIM_ARA : 0
  const G = perdeGeometri(S ? S.girdi.W : 1.5, S ? S.girdi.H : 2.5, mob, birimEn)
  const { W0, H0, a, b, h, xd0, xd1 } = G
  const cw = govde > 0 ? govde : (W0 - (nc - 1) * BIRIM_ARA) / nc
  const bx0 = xd0 + (W0 - (birimEn || W0)) / 2
  const kamera = perdeKamera(G, W, H)
  const c = cizici(kamera)
  const { poly, ln3, R3, q } = c
  const rz = ruzgar ? RUZGAR[ruzgar] : { n: 0, opa: 0, kal: 0, sure: 0 }
  const hiz = S && ilk ? ilk.cikisHiz : 0
  const xc = xd0 + W0 / 2
  const minPx = mob ? 18 : 26
  const k = mob ? 0.79 : 1

  /* Kabuk: zemin, ızgara, arka duvar (kapının duvarı), iki yan duvar, kenar ve süpürgelik çizgileri */
  poly([[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0]], 'url(#ha-zem)', MUT + ' / .35)', 1)
  for (let i = 1; i < Math.min(Math.floor(a), 40); i++) ln3([i, 0, 0], [i, b, 0], ON + ' / .07)', 1)
  poly(R3(0, a, 0, h, b), 'url(#ha-arka)')
  poly(R3(0, a, 0, h, b), DP + ' / .38)')
  poly([[0, 0, 0], [0, b, 0], [0, b, h], [0, 0, h]], 'url(#ha-yan)')
  poly([[a, 0, 0], [a, b, 0], [a, b, h], [a, 0, h]], 'url(#ha-yan2)')
  ln3([0, b, 0], [0, b, h], MUT + ' / .35)', 1); ln3([a, b, 0], [a, b, h], MUT + ' / .35)', 1)
  ln3([0, 0, 0.07], [0, b, 0.07], MUT + ' / .22)', 1); ln3([0, b, 0.07], [xd0, b, 0.07], MUT + ' / .22)', 1)
  ln3([xd1, b, 0.07], [a, b, 0.07], MUT + ' / .22)', 1); ln3([a, b, 0.07], [a, 0, 0.07], MUT + ' / .22)', 1)

  /* Dışarısı: yalnız kapı boşluğundan görünür (kırpma); gökyüzü, zemin, ızgara ve rüzgâr */
  const delik = [q(xd0, b, 0), q(xd1, b, 0), q(xd1, b, H0), q(xd0, b, H0)]
  c.ek(<clipPath id="ha-delik"><polygon points={delik.map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ')} /></clipPath>)
  const bas = c.out.length
  const yn = b + 0.21, yf = yn + 3.05
  poly([[-1, yf, 0], [a + 1, yf, 0], [a + 1, yf, H0 * 2.2], [-1, yf, H0 * 2.2]], 'url(#ha-gun)')
  poly([[-1, yn, 0], [a + 1, yn, 0], [a + 1, yf, 0], [-1, yf, 0]], T_(1, '.78'))
  for (let i = 1; i <= 4; i++) ln3([-1, yn + 0.68 * i, 0], [a + 1, yn + 0.68 * i, 0], ON + ' / .22)', 1)
  for (let i = 0; i <= Math.min(Math.floor(a), 40); i++) ln3([i, yn, 0], [i, yf, 0], ON + ' / .22)', 1)
  const bRz = c.out.length
  for (let i = 0; i < rz.n; i++) {
    const t = RUZGAR_SABLON[i]
    if (!t) break
    const pt = (u: number, v: number): readonly [number, number] => q(xd0 + u * W0, b, v * H0)
    const S0 = pt(t[0], t[1]), L0 = pt(t[2], t[3]), C0 = pt(t[4], t[5]), E0 = pt(t[6], t[7])
    const pts: Array<readonly [number, number]> = []
    for (let j = 0; j <= 12; j++) { const u = j / 12, e = 0.571 * u + 0.429 * u * u; pts.push([S0[0] + (L0[0] - S0[0]) * e, S0[1] + (L0[1] - S0[1]) * e]) }
    const d = 'M' + pts.map((p) => f1(p[0]) + ' ' + f1(p[1])).join('L') + `Q${f1(C0[0])} ${f1(C0[1])} ${f1(E0[0])} ${f1(E0[1])}`
    const w = rz.kal * k, m5 = pts[5] as readonly [number, number], m6 = pts[6] as readonly [number, number]
    const renk = DP + ` / ${rz.opa})`
    c.ek(
      <g>
        <Akis d={d} sure={rz.sure + 0.04 * i} kalin={w} renk={renk} ara="12 9" per={21} dur={!S} />
        <path d={okBasi(m5[0], m5[1], m6[0] - m5[0], m6[1] - m5[1], w)} fill={renk} />
        <path d={okBasi(E0[0], E0[1], E0[0] - C0[0], E0[1] - C0[1], w)} fill={renk} />
      </g>,
    )
  }
  if (rz.n > 0) grupla(c, bRz, { 'data-ha': 'ruzgar' } as React.SVGProps<SVGGElement>)
  grupla(c, bas, { clipPath: 'url(#ha-delik)' })

  /* Kapı boşluğunun iç yüzleri (duvar kalınlığı 0,2 m): sol ve sağ pervaz, eşik, üst (göz kapının altındaysa) */
  const t = 0.2
  poly([[xd0, b, 0], [xd0, b + t, 0], [xd0, b + t, H0], [xd0, b, H0]], SOL, DP + ' / .6)', 0.8)
  const sag: Nokta3[] = [[xd1, b, 0], [xd1, b + t, 0], [xd1, b + t, H0], [xd1, b, H0]]
  poly(sag, SOL, DP + ' / .6)', 0.8); poly(sag, DP + ' / .22)')
  poly([[xd0, b, 0], [xd1, b, 0], [xd1, b + t, 0], [xd0, b + t, 0]], T_(2, '.55'), DP + ' / .5)', 0.8)
  if (kamera.ze < H0) poly([[xd0, b, H0], [xd1, b, H0], [xd1, b + t, H0], [xd0, b + t, H0]], T(3), DP + ' / .6)', 0.8)
  poly([[xd0 + 0.15, 0, 0], [xd1 - 0.15, 0, 0], [xd1 - 0.15, 0.534, 0], [xd0 + 0.15, 0.534, 0]], 'hsl(var(--p2-tint) / .10)', ON + ' / .22)', 1)
  ln3([xd0, b, H0], [xd1, b, H0], MUT + ' / .8)', 1.6); ln3([xd0, b, 0], [xd0, b, H0], MUT + ' / .8)', 1.6); ln3([xd1, b, 0], [xd1, b, H0], MUT + ' / .8)', 1.6)
  kabukKesit(c, a, b, h)

  /* İnsan (kapıyla aynı ölçek) ve gölgesi */
  c.golge(a - 0.15, 0.35, 0.5, 0.19)
  insanAyakta(c, a - 0.15, 0.35, minPx)

  /* Jet: perdeden zemine inen akış çizgileri (hız çıkış hızını izler), zeminde iki yana yayılan kesikli çizgiler */
  const yT = 0.515, yB = 0.635
  const pin = q(xc, yB, 0.04)
  if (S) {
    /* Üst uç cihazın altından başlar (cihaz kapıdan kısaysa kapı kenarına dek açılır), alt uç kapı enini örter */
    const jx0 = Math.max(xd0, bx0), jx1 = Math.min(xd1, bx0 + (birimEn || W0))
    const perUst = [q(jx0, yT, H0), q(jx1, yT, H0), q(xd1, yB, 0.04), q(xd0, yB, 0.04)]
    c.ek(<polygon points={perUst.map((p) => f1(p[0]) + ',' + f1(p[1])).join(' ')} fill={ON + ' / .16)'} />)
    const bJ = c.out.length
    const n = Math.round(kis(W0 / 0.36, 5, 24))
    const sure0 = kis(3.3 / Math.max(hiz, 0.1), 0.12, 1.6)
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, x = xd0 + u * W0, A = q(jx0 + u * (jx1 - jx0), yT, H0 - 0.02), B = q(x, yB, 0.04)
      c.ek(<Akis d={`M${f1(A[0])} ${f1(A[1])}L${f1(B[0])} ${f1(B[1])}`} sure={sure0 * (i % 3 === 0 ? 1 : i % 3 === 1 ? 1.09 : 1.17)} kalin={mob ? 1.8 : 2.2} renk={ON + ' / .92)'} ara="15 11" per={26} dur={hiz <= 0} />)
    }
    grupla(c, bJ, { 'data-ha': 'jet' } as React.SVGProps<SVGGElement>)
    const yay = (p1: Nokta3, p2: Nokta3): void => {
      const A = q(xc, yB, 0.04), C = q(...p1), E = q(...p2)
      c.ek(<path d={`M${f1(A[0])} ${f1(A[1])}Q${f1(C[0])} ${f1(C[1])} ${f1(E[0])} ${f1(E[1])}`} fill="none" stroke={T(1)} strokeWidth="2" strokeLinecap="round" strokeDasharray="3 8" opacity=".85" />)
    }
    yay([xc, b, 0], [xc + 0.01, 0.145, 0]); yay([xc + 0.05, 1.31, 0], [xc, 1.31, 0])
  }

  /* Perde birimleri: kapı üstünde, jetin hemen önünde (kart dolgulu kutular, kiremit alt çizgi) */
  const bB = c.out.length
  for (let i = 0; i < nc; i++) {
    const x0 = bx0 + i * (cw + BIRIM_ARA)
    c.box(x0, 0.5, H0 + 0.075, cw, 0.25, 0.31, KART)
    ln3([x0 + 0.08, 0.5, H0 + 0.145], [x0 + cw - 0.08, 0.5, H0 + 0.145], TER, 2.6)
  }
  grupla(c, bB, { 'data-ha': 'birim' } as React.SVGProps<SVGGElement>)

  /* Kapı yüksekliği ölçü çizgisi ve yazıları */
  const r0 = q(xd0 - 0.2, b, 0), r1 = q(xd0 - 0.2, b, H0)
  const yaziH = fmt(H0, 1) + ' m', mid = (r0[1] + r1[1]) / 2
  const ust = q(xc, 0.5, H0 + 0.385), kapi0 = q(xd0, b, 0), kapi1 = q(xd0, b, H0)
  const olcuYazi = doldur(ilk ? metin.olcuAdet : metin.olcu, { en: fmt(W0, 1), boy: fmt(H0, 1), n: nn })
  const yaziUz = yaziGenisligi(yaziH)
  return (
    <>
      <SahneTanim />
      {c.out}
      <g aria-hidden="true">
        <path d={`M${f1(r0[0])} ${f1(r0[1])}L${f1(r1[0])} ${f1(r1[1])}`} stroke={MUT + ' / .8)'} strokeWidth="1" fill="none" />
        <path d={`M${f1(r0[0] - 4)} ${f1(r0[1])}H${f1(r0[0] + 4)}M${f1(r1[0] - 4)} ${f1(r1[1])}H${f1(r1[0] + 4)}`} stroke={MUT + ' / .9)'} strokeWidth="1.2" fill="none" />
        <text transform={`translate(${f1(r0[0] - 6)} ${f1(mid + yaziUz / 2)}) rotate(-90)`} x="0" y="0" style={{ ...YAZI_STIL, fontWeight: 500, fill: MUT + ')' }}>{yaziH}</text>
      </g>
      {S && ilk && !mob ? (
        <g>
          <path d={`M${f1(pin[0])} ${f1(pin[1] + 4)}V${f1(pin[1] + 11)}`} stroke={ON + ' / .7)'} strokeWidth="1" fill="none" />
          <circle cx={f1(pin[0])} cy={f1(pin[1])} r="2.4" fill={ON + ' / .9)'} />
          <text x={f1(pin[0])} y={f1(ust[1] - 17)} textAnchor="middle" style={{ ...YAZI_STIL, fontWeight: 700, fill: ON + ')' }}>{fmt(ilk.cikisHiz, 1) + ' ' + metin.cikisHiz}</text>
          <text x={f1(pin[0])} y={f1(pin[1] + 24)} textAnchor="middle" style={{ ...YAZI_STIL, fontWeight: 700, fill: ON + ')' }}>{doldur(metin.yaklasik, { n: fmt(ilk.zeminHiz, 2) }) + ' ' + metin.zeminHiz}</text>
        </g>
      ) : null}
      {rz.n > 0 && !mob ? <text x={f1(kapi0[0] + 11)} y={f1(kapi0[1] - 0.437 * (kapi0[1] - kapi1[1]))} style={{ ...YAZI_STIL, fontWeight: 500, fill: ON + ')' }}>{metin.ruzgar}</text> : null}
      <text x={f1(W / 2)} y={f1(mob ? H - 10 : H - 18)} textAnchor="middle" style={{ ...YAZI_STIL, fontWeight: 700, fill: ON + ')' }}>{olcuYazi}</text>
    </>
  )
}
