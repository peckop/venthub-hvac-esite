import React from 'react'
import { catiZ, kameraKur, kesitEt, kis, olcekBuyuk, type CizimMenfez, type CizimVerisi } from './hesapla-oda-veri'
import { boru, cizici, DP, KART, MUT, ON, Pervane3, SahneTanim, SOL, T, T_, TER, YAZI_STIL, type Cizici } from './hesapla-sahne-3b'
import { esyaCiz } from './hesapla-sahne-esya'
import { yaziGenisligi, type Nokta2, type Nokta3 } from './hesapla-sahne-olcu'
import { Akis, type SahneBicim } from './hesapla-sahne-ortak'

/**
 * Oda için fan, 3 BOYUTLU görünüş (OPS-1016; TSR-326 çizim dili): eşyalı oda, tavan arasındaki menfez, kol, ara ve ana kanal, fan, dış cephe; duvardan çıkışta fan duvarda.
 * Hesap yapmaz: bütün ölçüler ve sayılar `CizimVerisi`ndendir, üstten görünüş (`hesapla-sahne-oda.tsx`) aynısını okur. Bu görünüş ölçekli DEĞİLDİR (perspektif).
 * `p` 0 → 3/4 bakış, 1 → üstten görünüşe yaklaşan bakış (görünüş değişirken).
 */
export interface FanSahneProps {
  W: number
  H: number
  /** Dar kap (telefon) */
  dar: boolean
  v: CizimVerisi
  p: number
  fmt: SahneBicim
  /** Fana tıklanınca (model listesine git) */
  git: () => void
}

interface Etiket { x: number; y: number; t: string; son?: boolean }
const f1 = (v: number): string => (Math.round(v * 10) / 10).toString()
/** Kanal yalnız bu görünürlükten sonra adını taşır (geçişte yazı yarım çizim üstünde durmaz). */
const YAZI_ESIGI = 0.9

export function FanSahne({ W, H, dar, v, p, fmt, git }: FanSahneProps) {
  const c = cizici(kameraKur(v, W, H, dar, p)), { a, b, h } = v, ym = b / 2, etiket: Etiket[] = []
  kabuk(c, v)
  esyaCiz(c, v.esya, v, dar ? 16 : 22)
  const dav = v.davlumbaz, davZ = Math.min(2, h - 0.6)
  if (dav && v.kanalO > 0.01) {
    const d = cizici(c.kam)
    boru(d, [a / 2, ym, davZ + 0.4], [a / 2, ym, h], v.anaEnMm / 2000, 3)
    d.box(a / 2 - dav.en / 2, ym - dav.boy / 2, davZ, dav.en, dav.boy, 0.4, SOL)
    c.ek(<g data-ha="davlumbaz" opacity={v.kanalO.toFixed(2)}>{d.out}</g>)
  }
  odaAkisi(c, v, dar, v.duvarO > 0.5 ? [[a - 0.05, ym, h * 0.62]] : v.men.filter((m) => m.o > 0.5).map((m): Nokta3 => [m.x, b - m.y, dav ? davZ : h]))
  c.poly([[0, 0, h], [a, 0, h], [a, b, h], [0, b, h]], ON + ' / .075)', ON + ' / .55)', 1.2)
  if (v.kanalO > 0.01) kanalHatti(c, v, { W, dar, git, etiket })
  if (v.duvarO > 0.01) duvarFani(c, v, { dar, git, etiket })

  const e = kesitEt(v), d0 = c.q(-e * 1.9, 0, 0), d1 = c.q(-e * 1.9, 0, h), tavan = v.tavan === null ? null : fmt(v.tavan, v.tavan % 1 ? 1 : 0) + ' m'
  return (
    <>
      <SahneTanim />
      {c.out}
      {tavan === null ? null : (
        <g aria-hidden="true" data-ha="tavan">
          <path d={`M${f1(d0[0])} ${f1(d0[1])}V${f1(d1[1])}M${f1(d0[0] - 4)} ${f1(d0[1])}h8M${f1(d1[0] - 4)} ${f1(d1[1])}h8`} stroke={MUT + ')'} fill="none" />
          <text textAnchor="middle" transform={`translate(${f1(Math.max(13, d0[0] - 6))} ${f1((d0[1] + d1[1]) / 2)}) rotate(-90)`} style={{ ...YAZI_STIL, fontWeight: 500, fill: MUT + ')' }}>{tavan}</text>
        </g>
      )}
      <g aria-hidden="true">
        {etiket.map((y, i) => <text key={i} data-ha="cap" x={f1(y.x)} y={f1(y.y)} textAnchor={y.son ? 'end' : 'middle'} style={{ ...YAZI_STIL, fontWeight: 700, fill: ON + ')' }}>{y.t}</text>)}
      </g>
    </>
  )
}

interface Ek { dar: boolean; git: () => void; etiket: Etiket[] }

/** Basma alanı: fanın çevresinde en az 44 px. */
const fanKutusu = (git: () => void, o: Nokta2, r: number, ic: React.ReactNode): React.ReactNode => {
  const k = Math.max(22, r)
  return <g data-ha="fan" onClick={git} style={{ cursor: 'pointer' }}><rect x={f1(o[0] - k)} y={f1(o[1] - k)} width={f1(k * 2)} height={f1(k * 2)} fill="transparent" />{ic}</g>
}

/** Tavan: menfezler, kollar, ara kanallar, ana kanal, fan, dışarıdaki uç. Kanal derinliğe göre arkadan öne çizilir. */
function kanalHatti(ana: Cizici, v: CizimVerisi, { W, dar, git, etiket }: Ek & { W: number }): void {
  const c = cizici(ana.kam), { a, b, h } = v, { q, poly, ln3 } = c, ym = b / 2, zd = h + 0.04 + v.bosluk / 2, xS = a + v.dis, ince = dar ? 3 : 4, menler = v.men.filter((m) => m.o > 0.02)
  for (const m of menler) {
    const y = b - m.y, w = (m.en / 2) * m.o, d = (m.boy / 2) * m.o
    if (w === 0) { if (!v.davlumbaz) poly(c.daire(m.x, y, h, Math.max(0.05, m.capMm / 2000), 'z'), DP + ' / .7)', MUT + ' / .9)', 1.2); continue }
    const k = cizici(c.kam)
    k.poly([[m.x - w, y - d, h], [m.x + w, y - d, h], [m.x + w, y + d, h], [m.x - w, y + d, h]], KART, T(3), 1.4)
    for (const u of [-0.5, 0, 0.5]) k.ln3([m.x - w * 0.85, y + d * u, h], [m.x + w * 0.85, y + d * u, h], T(3), 1)
    c.ek(<g data-menfez="">{k.out}</g>)
  }
  const en = v.anaEnMm / 1000, boy = v.anaBoyMm / 1000, r = Math.max(en, boy) / 2
  poly(c.daire(a, ym, zd, Math.max(0.1, r * 1.5), 'x'), DP + ' / .7)', MUT + ' / .6)')
  /* Kol: menfezden yukarı, sonra ana kanala. Tek menfezde yalnız dikey parça (ana kanal hattın koludur). */
  const kol = (m: CizimMenfez): void => {
    const y = b - m.y, yr = (m.capMm / 2000) * m.o, k = cizici(c.kam), yatay = Math.abs(y - ym) > 0.02
    boru(k, [m.x, y, h + 0.02], [m.x, y, zd], yr, ince)
    if (yatay) boru(k, [m.x, y, zd], [m.x, ym, zd], yr, ince)
    c.ek(<g data-kanal={yatay ? 'kol' : undefined} data-cap={yatay ? Math.round(m.capMm) : undefined}>{k.out}</g>)
  }
  const sirali = [...menler].sort((m, n) => Math.abs(n.x - c.kam.xe) - Math.abs(m.x - c.kam.xe))
  sirali.filter((m) => m.y < ym - 1e-3).forEach(kol)
  for (const k of v.ara) if (k.o > 0.02) {
    const d = cizici(c.kam)
    boru(d, [k.x0, ym, zd], [k.x1, ym, zd], (k.capMm / 2000) * k.o, ince)
    c.ek(<g data-kanal="ara" data-cap={Math.round(k.capMm)}>{d.out}</g>)
  }
  if (v.anaO > 0.5) {
    const d = cizici(c.kam)
    if (v.anaDik) d.box(v.anaX, ym - en / 2, zd - boy / 2, xS - v.anaX, en, boy, T(1))
    else boru(d, [v.anaX, ym, zd], [xS, ym, zd], r, ince)
    c.ek(<g data-kanal="ana" data-cap={Math.round(v.anaEnMm)}>{d.out}</g>)
  }
  sirali.filter((m) => m.y >= ym - 1e-3).forEach(kol)

  /* Fanın yeri tipine göre: kanal tipi hattın içinde, duvar tipi cephede, çatı tipi dışarıdaki uçta (üstten görünüşle aynı kural) */
  const fr = Math.max(r * 1.45, 0.17), fl = Math.max(fr * 1.3, Math.min(fr * 2.4, (a - v.anaX) * 0.8)), fx = v.fanTip === 'cati' ? xS : v.fanTip === 'duvar' ? a : (v.anaX + a) / 2
  const A = q(fx - fl / 2, ym - fr, zd + fr), B = q(fx + fl / 2, ym - fr, zd - fr), fo = q(fx, ym - fr, zd), pr = Math.max(5, Math.min((B[1] - A[1]) * 0.36, (B[0] - A[0]) * 0.36))
  c.ek(fanKutusu(git, fo, Math.max(B[0] - A[0], B[1] - A[1]) / 2, (
    <>
      <rect x={f1(A[0])} y={f1(A[1])} width={f1(B[0] - A[0])} height={f1(B[1] - A[1])} rx="5" fill="url(#ha-fan)" stroke={TER} strokeWidth="1.4" />
      <circle cx={f1(fo[0])} cy={f1(fo[1])} r={f1(pr * 1.2)} fill={DP + ')'} stroke={ON + ' / .8)'} />
      <Pervane3 c={c} x={fx} y={ym - fr} z={zd} r={pr} sx={1} sure={v.donSure} />
    </>
  )))
  if (v.fanTip !== 'cati' && v.anaO > 0.5) {
    const pk = Math.max(r * 1.25, 0.1), de = Math.max(0.08, r * 0.3)
    c.box(xS, ym - pk, zd - pk, de, pk * 2, pk * 2, SOL)
    for (const k of [-0.6, -0.2, 0.2, 0.6]) ln3([xS, ym - pk, zd + pk * k], [xS + de, ym - pk, zd + pk * k], DP + ' / .6)', 1.4)
  }
  const M = (x: number, y: number): string => { const P = q(x, y, zd); return f1(P[0]) + ' ' + f1(P[1]) }, ilk = Math.min(v.anaX, ...v.ara.map((k) => k.x0))
  const kollar = menler.filter((m) => m.o > 0.5 && Math.abs(m.y - ym) > 0.02).map((m) => `M${M(m.x, b - m.y)}L${M(m.x, ym)}`).join('')
  const hat = [[ilk, Math.min(fx - fl / 2, xS)], [fx + fl / 2, xS]].filter(([x = 0, y = 0]) => y > x).map(([x = 0, y = 0]) => `M${M(x, ym)}L${M(y, ym)}`).join('')
  c.ek(
    <g data-ha="akis">
      {kollar === '' ? null : <Akis d={kollar} sure={v.kanalSure * 1.3} kalin={dar ? 1.6 : 2} renk={T(4)} ara="8 12" per={40} />}
      {v.anaO > 0.5 ? <Akis d={hat} sure={v.kanalSure} kalin={dar ? 2 : 2.6} renk={T(4)} ara="8 12" per={40} /> : null}
    </g>,
  )
  ana.ek(<g opacity={v.kanalO.toFixed(2)}>{c.out}</g>)

  if (v.kanalO <= YAZI_ESIGI) return
  const ust = (x: number, yr: number): Nokta2 => { const P = q(x, ym, zd); return [P[0], P[1] - Math.max(ince / 2, yr * c.k(ym)) - 7] }
  if (v.anaYazi !== '') { const P = ust(a + v.dis * 0.45, v.fanTip === 'kanal' || v.fanTip === null ? r : fr); etiket.push({ x: Math.min(P[0], W - yaziGenisligi(v.anaYazi, true) / 2 - 4), y: P[1], t: v.anaYazi }) }
  const on = enOndeki(v)
  if (on) { const P = q(on.x, (b - on.y + ym) / 2, zd); etiket.push({ x: P[0] - Math.max(3, (on.capMm / 2000) * c.k(0)) - 5, y: P[1] + 5, t: on.yazi, son: true }) }
  for (const k of v.ara) {
    const E = q(k.x0, ym, zd), F = q(k.x1, ym, zd)
    if (k.yazi !== '' && F[0] - E[0] > 48) { const P = ust((k.x0 + k.x1) / 2, k.capMm / 2000); etiket.push({ x: P[0], y: P[1], t: k.yazi }) }
  }
}

/** Kol çapının yazıldığı kol: kameraya en yakın sıranın en solundaki. İki görünüş de bunu okur. */
export function enOndeki(v: CizimVerisi): CizimMenfez | null {
  if (!v.kollu) return null
  return v.men.filter((m) => m.yazi !== '' && Math.abs(m.y - v.b / 2) > 0.02).reduce<CizimMenfez | null>((x, y) => (x === null || y.y > x.y + 1e-6 || (Math.abs(y.y - x.y) < 1e-6 && y.x < x.x) ? y : x), null)
}

/** Duvardan çıkış: oda içinde kanal yok, fan karşı duvarda. */
function duvarFani(ana: Cizici, v: CizimVerisi, { dar, git, etiket }: Ek): void {
  const c = cizici(ana.kam), { a, b, h } = v, { q } = c, ym = b / 2, e = kesitEt(v), kc = Math.max(0.2, (Math.max(v.anaEnMm, v.anaBoyMm) / 2000) * 1.3), zf = Math.max(kc + 0.1, Math.min(h - kc - 0.1, h * 0.62)), d = Math.max(0.25, kc * 0.7), P = q(a, ym, zf)
  const k = cizici(c.kam)
  k.poly(k.daire(a, ym, zf, kc * 1.15, 'x'), DP + ' / .9)', TER, 1.8); k.box(a + e, ym - kc, zf - kc, d, kc * 2, kc * 2, T(1))
  c.ek(fanKutusu(git, P, kc * c.k(ym), <>{k.out}<Pervane3 c={c} x={a - 0.02} y={ym} z={zf} r={kc * c.k(ym) * 0.95} sx={0.45} sure={v.donSure} /></>))
  for (const i of [-1, 1]) {
    const A = q(a + e + d + 0.05, ym, zf + i * kc * 0.4), B = q(a + v.dis + 0.3 * olcekBuyuk(v), ym, zf + i * kc * 0.4)
    c.ek(<Akis d={`M${f1(A[0])} ${f1(A[1])}L${f1(B[0])} ${f1(B[1])}`} sure={v.kanalSure * 1.3} kalin={dar ? 1.6 : 2} renk={ON + ' / .85)'} ara="6 9" per={30} />)
  }
  ana.ek(<g data-ha="duvar-fan" data-cap={Math.round(v.anaEnMm)} opacity={v.duvarO.toFixed(2)}>{c.out}</g>)
  if (v.duvarO > YAZI_ESIGI && v.anaYazi !== '') etiket.push({ x: P[0] - 4, y: P[1] - kc * c.k(ym) * 1.2 - 8, t: v.anaYazi, son: true })
}

/** Oda içi hava: her menfeze (duvarda fana, ticari mutfakta davlumbaza) toplanan çizgiler. */
function odaAkisi(c: Cizici, v: CizimVerisi, dar: boolean, hedefler: readonly Nokta3[]): void {
  const { a, b, h } = v, tekli = hedefler.length === 1, bx = a / (tekli ? 1 : Math.ceil(hedefler.length / 2)), by = tekli ? b : b / 2
  const kollar = tekli ? [[-0.38, -0.3], [-0.2, 0.15], [0.05, -0.36], [0.22, 0.2], [0.36, -0.2]] : hedefler.length > 12 ? [[0.25, -0.25]] : [[-0.3, -0.2], [0.28, 0.15]]
  hedefler.slice(0, 24).forEach((H3, i) => kollar.slice(0, dar ? 4 : 5).forEach(([u = 0, w = 0], j) => {
    const s: Nokta3 = [kis((tekli ? a / 2 : H3[0]) + u * bx, 0.1, a - 0.1), kis((tekli ? b / 2 : H3[1]) + w * by, 0.1, b - 0.1), h * (0.3 + 0.07 * j)]
    const ara = (k: 0 | 1, t: number): number => s[k] + (H3[k] - s[k]) * t
    const p1: Nokta3 = [s[0], s[1], s[2] + (H3[2] - s[2]) * 0.75], p2: Nokta3 = [ara(0, 0.7), ara(1, 0.7), H3[2] - h * 0.06]
    const d = Array.from({ length: 13 }, (_, n) => {
      const t = n / 12, r = 1 - t, K = (m: 0 | 1 | 2): number => r * r * r * s[m] + 3 * r * r * t * p1[m] + 3 * r * t * t * p2[m] + t * t * t * H3[m], P = c.q(K(0), K(1), K(2))
      return f1(P[0]) + ' ' + f1(P[1])
    }).join('L')
    c.ek(<Akis d={'M' + d} sure={v.odaSure * (1 + 0.06 * ((i + j) % 5))} kalin={dar ? 1.6 : 2.2} renk={SOL} ara="11 13" per={48} />)
  }))
}

/** Oda kabuğu: zemin, ızgara, arka ve yan duvarlar, tavan arası, kesit çerçeveleri. */
function kabuk(c: Cizici, v: CizimVerisi): void {
  const { a, b, h } = v, { poly, ln3, R3, kesit } = c, e = kesitEt(v), zr = catiZ(v), aralik = Math.max(a, b) > 20 ? 5 * Math.ceil(Math.max(a, b) / 200) : 1
  poly([[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0]], 'url(#ha-zem)', MUT + ' / .35)')
  for (let i = aralik; i < a; i += aralik) ln3([i, 0, 0], [i, b, 0], ON + ' / .07)')
  for (let j = aralik; j < b; j += aralik) ln3([0, j, 0], [a, j, 0], ON + ' / .07)')
  poly(R3(0, a, 0, h, b), 'url(#ha-arka)'); poly(R3(0, a, h, zr, b), T_(4, '.96'))
  for (const [x, g] of [[0, 'yan'], [a, 'yan2']] as const) {
    poly([[x, 0, 0], [x, b, 0], [x, b, h], [x, 0, h]], `url(#ha-${g})`); poly([[x, 0, h], [x, b, h], [x, b, zr], [x, 0, zr]], T_(4, '.96')); ln3([x, b, 0], [x, b, zr], MUT + ' / .35)')
  }
  kesit(R3(-e, a + e, -e, 0, 0)); kesit(R3(-e, 0, 0, zr, 0)); kesit(R3(a, a + e, 0, zr, 0))
  kesit([[-e, 0, zr], [0, 0, zr], [0, b + e, zr], [-e, b + e, zr]]); kesit([[a, 0, zr], [a + e, 0, zr], [a + e, b + e, zr], [a, b + e, zr]]); kesit([[0, b, zr], [a, b, zr], [a, b + e, zr], [0, b + e, zr]])
}
