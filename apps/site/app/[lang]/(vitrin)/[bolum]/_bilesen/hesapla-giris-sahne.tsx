import React from 'react'
import { cizici, SahneTanim, SOL, T, T_, TER, type Cizici } from './hesapla-sahne-3b'
import { insanAyakta } from './hesapla-sahne-esya'
import type { Nokta3 } from './hesapla-sahne-olcu'

/**
 * Hesapla giriş ekranı: beş ihtiyaç çizimi ve beş adım çizimi (TSR-331; şartname HS3-50…HS3-53, kaynak örnek `giris.html` satır 103-168).
 * SUNUCU bileşenidir: çizim sunucuda üretilir, istemciye JS inmez (HS3-51); hareket yoktur. İlkeller TSR-326'nın `cizici` (çokgen, kesit, kutu, gölge) ve
 * `insanAyakta` işlevlerinden ÇAĞRILIR (HS3-50); ikinci bir çizici yazılmadı. Burada yalnız örnekte olup o çizicide bulunmayan üç parça var: yukarıdan görünen
 * kutunun ALT yüzü (`kutu`), kesikli ok (`ok`) ve durağan pervane (`pervane`). Renk yalnız jeton (HS3-52).
 *
 * Gradyan ve tarama tanımı (`SahneTanim`, kimlik `ha-hat`) sayfada BİR kez yazılır (`GirisSahneTanim`); beş çizim ona başvurur, kimlik çakışmaz (HS3-53).
 */

const W = 300
const H = 190

/** `hsl(var(--x) / o)`: örnekteki `DP(o)`, `ON(o)`, `MUT(o)`. */
const dp = (o?: string): string => `hsl(var(--surface-deep) / ${o ?? '1'})`
const on = (o?: string): string => `hsl(var(--text-on-dark) / ${o ?? '1'})`
const mut = (o?: string): string => `hsl(var(--text-on-dark-muted) / ${o ?? '1'})`
/** Isınan hava okunun rengi: örnekteki açık turuncunun jetonu yok; en yakın jeton `--action-terracotta` (HS3-52; fark kabul ölçümünde yazılır). */
const SICAK = TER

const f = (v: number): string => (Math.round(v * 10) / 10).toString()

/** Çizici + örneğe özgü üç parça. `kutu` mevcut `box`ın üstüne gözün altında kalan kutunun alt yüzünü ekler. */
interface GirisCizici extends Cizici {
  kutu: (x0: number, y0: number, z0: number, dx: number, dy: number, dz: number, taban: string, kenar?: string) => void
  ok: (p: readonly Nokta3[], renk?: string, kalin?: number) => void
  pervane: (x: number, y: number, z: number, r: number) => void
  bitir: () => React.ReactElement
}

function girisCizici(a: number, b: number, h: number): GirisCizici {
  const D = b * 1.7
  const s = Math.min(262 / a, 146 / h)
  const xe = a / 2
  const ze = h * 0.62
  const c = cizici({ D, ze, xe, s, ox: W / 2, oy: (H + h * s) / 2 - ze * s })
  const kutu: GirisCizici['kutu'] = (x0, y0, z0, dx, dy, dz, taban, kenar) => {
    c.box(x0, y0, z0, dx, dy, dz, taban, kenar)
    if (ze < z0) {
      const x1 = x0 + dx
      const y1 = y0 + dy
      const alt: Nokta3[] = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]
      c.poly(alt, taban, kenar ?? dp('.6'), 0.8)
      c.poly(alt, dp('.35'))
    }
  }
  const ok: GirisCizici['ok'] = (p, renk, kalin) => {
    const r = renk ?? on()
    const w = kalin ?? 2.5
    const d = p.map((n, i) => (i ? 'L' : 'M') + c.q(...n).map(f).join(' ')).join('')
    const u = c.q(...(p[p.length - 1] as Nokta3))
    const v = c.q(...(p[p.length - 2] as Nokta3))
    const g = (Math.atan2(u[1] - v[1], u[0] - v[0]) * 180) / Math.PI
    c.ek(
      <>
        <path d={d} fill="none" stroke={r} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="9 6" />
        <path transform={`translate(${u.map(f).join(' ')}) rotate(${f(g)})`} d="M7 0L-3 -5V5Z" fill={r} />
      </>,
    )
  }
  const pervane: GirisCizici['pervane'] = (x, y, z, r) => {
    const p = c.q(x, y, z)
    const k = r * c.k(y)
    c.ek(
      <g transform={`translate(${p.map(f).join(' ')}) scale(${f(k)})`}>
        <circle r="1.14" fill={T(4)} stroke={SOL} strokeWidth=".18" />
        {[0, 90, 180, 270].map((w) => (
          <path key={w} transform={`rotate(${w}) scale(1.3)`} d="M0 0C.15 -.35 .1 -.75 .52 -.66C.74 -.5 .45 -.1 0 0Z" fill={SOL} stroke={TER} strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        <circle r=".2" fill={TER} />
      </g>,
    )
  }
  const bitir = (): React.ReactElement => (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      {c.out}
    </svg>
  )
  /* Oda kabuğu: ön kesit taramalı, zemin, yan, arka, tavan (örnek G:129-135). */
  const e = 0.045 * a
  c.kesit(c.R3(-e, a + e, -e, h + e, 0))
  c.poly(c.R3(0, a, 0, h, 0), dp())
  c.poly([[0, 0, h], [a, 0, h], [a, b, h], [0, b, h]], T(3))
  c.poly([[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0]], T_(1, '.55'))
  c.poly([[0, 0, 0], [0, b, 0], [0, b, h], [0, 0, h]], T(3))
  c.poly([[a, 0, 0], [a, b, 0], [a, b, h], [a, 0, h]], T_(2, '.6'))
  c.poly(c.R3(0, a, 0, h, b), T_(2, '.85'))
  return { ...c, kutu, ok, pervane, bitir }
}

function otomobil(c: GirisCizici, x: number, y: number, renk: string): void {
  c.golge(x + 0.9, y + 1.4, 1.3, 1.9)
  c.kutu(x, y, 0.28, 1.8, 3.2, 0.55, renk)
  c.kutu(x + 0.18, y + 0.7, 0.83, 1.44, 1.8, 0.52, T(4), SOL)
  c.kutu(x + 0.02, y - 0.02, 0, 0.3, 0.3, 0.3, dp())
  c.kutu(x + 1.48, y - 0.02, 0, 0.3, 0.3, 0.3, dp())
  c.kutu(x + 0.12, y - 0.02, 0.5, 0.3, 0.02, 0.14, SOL)
  c.kutu(x + 1.38, y - 0.02, 0.5, 0.3, 0.02, 0.14, SOL)
}

function OdaSahnesi() {
  const c = girisCizici(5, 3.4, 2.8)
  c.poly(c.R3(0.6, 1.9, 1, 2.2, 3.4), 'hsl(var(--p2-tint) / .3)', mut(), 1.8)
  c.poly(c.R3(1.24, 1.26, 1, 2.2, 3.4), mut())
  c.golge(1.6, 2, 1.3, 0.7)
  c.kutu(0.7, 1.6, 0, 0.08, 0.7, 0.7, T(1))
  c.kutu(2.3, 1.6, 0, 0.08, 0.7, 0.7, T(1))
  c.kutu(0.6, 1.5, 0.7, 1.9, 0.9, 0.06, SOL)
  c.kutu(1.2, 2.1, 0.76, 0.8, 0.06, 0.5, T(4), SOL)
  c.golge(3.3, 2.1, 0.4, 0.25)
  insanAyakta(c, 3.3, 2.1, 0)
  c.pervane(4.2, 3.4, 2.25, 0.32)
  c.ok([[0.4, 1.2, 0.35], [1.9, 1.1, 0.4], [3.4, 1.6, 0.9], [4.05, 2.9, 1.75]])
  return c.bitir()
}

function OtoparkSahnesi() {
  const c = girisCizici(8.4, 9, 3.9)
  c.kutu(2.55, 7, 0, 0.4, 0.4, 3.9, SOL)
  c.kutu(5.45, 7, 0, 0.4, 0.4, 3.9, SOL)
  otomobil(c, 3.3, 5, T(1))
  otomobil(c, 0.45, 2.6, T(2))
  otomobil(c, 6.15, 2.6, SOL)
  c.kutu(2.55, 1.8, 0, 0.4, 0.4, 3.9, SOL)
  c.kutu(5.45, 1.8, 0, 0.4, 0.4, 3.9, SOL)
  c.kutu(3.2, 2.4, 2.75, 0.75, 0.6, 0.62, T(1))
  c.kutu(3.95, 2.35, 2.69, 0.5, 0.7, 0.74, SOL, TER)
  c.kutu(4.45, 2.4, 2.75, 0.75, 0.6, 0.62, T(1))
  c.ok([[6, 2.4, 3.05], [8, 2.6, 2.9]])
  c.ok([[0.3, 2.4, 3.05], [2.4, 2.4, 3.05]])
  return c.bitir()
}

function KapiSahnesi() {
  const c = girisCizici(5, 3, 3)
  c.poly(c.R3(1.4, 3.6, 0, 2.2, 3), 'hsl(var(--p2-tint) / .55)', mut(), 2)
  c.poly(c.R3(1.4, 1.62, 0, 2.2, 3), SOL, dp('.5'))
  c.poly(c.R3(3.38, 3.6, 0, 2.2, 3), SOL, dp('.5'))
  c.kutu(1.25, 2.55, 2.28, 2.5, 0.45, 0.34, SOL, TER)
  c.poly([[1.4, 2.7, 2.28], [3.6, 2.7, 2.28], [3.75, 2.5, 0], [1.25, 2.5, 0]], on('.2'))
  for (const x of [1.7, 2.15, 2.85, 3.3]) c.ok([[x, 2.6, 2.1], [x, 2.5, 0.35]])
  c.golge(4.2, 1.6, 0.4, 0.25)
  insanAyakta(c, 4.2, 1.6, 0)
  return c.bitir()
}

function IsiSahnesi() {
  const c = girisCizici(5, 3.2, 2.8)
  c.kutu(0.5, 2.6, 1.75, 1.3, 0.5, 0.7, SOL)
  for (const z of [1.88, 2.02, 2.16, 2.3]) c.kutu(0.62, 2.58, z, 1.06, 0.02, 0.05, TER, TER)
  c.ok([[1.95, 2.4, 1.9], [2.7, 2.2, 1.5], [3.4, 2, 0.7]], SICAK)
  c.ok([[1.7, 2.4, 1.55], [2.2, 2, 1], [2.5, 1.7, 0.45]], SICAK)
  c.golge(4.1, 2, 0.6, 0.4)
  c.kutu(3.7, 1.8, 0.08, 0.8, 0.5, 1.15, T(1))
  c.kutu(3.82, 1.78, 0.75, 0.56, 0.02, 0.32, T(4), SOL)
  for (const [x, z] of [[3.75, 1.65], [4.15, 1.95], [4.5, 1.6]] as const) {
    const p = c.q(x, 2, z)
    c.ek(<path transform={`translate(${p.map(f).join(' ')})`} d="M0 -8Q6 0 6 4A6 6 0 0 1 -6 4Q-6 0 0 -8Z" fill={on('.85')} stroke={T(2)} />)
  }
  return c.bitir()
}

function EndustriyelSahne() {
  const c = girisCizici(6, 4, 3.4)
  c.kutu(3.2, 2.6, 2.9, 2.8, 0.35, 0.35, SOL)
  c.golge(2.7, 2.5, 1.5, 0.8)
  c.kutu(1.6, 2.1, 0, 2.2, 1, 0.9, T(1))
  c.kutu(1.8, 2.08, 0.25, 0.7, 0.02, 0.4, T(4), SOL)
  c.kutu(3.1, 2.08, 0.45, 0.2, 0.02, 0.2, TER, TER)
  c.kutu(2.52, 2.6, 2.2, 0.36, 0.35, 1.05, SOL)
  c.kutu(2.52, 2.6, 2.9, 0.9, 0.35, 0.35, SOL)
  c.poly([[1.5, 2, 1.75], [3.9, 2, 1.75], [2.95, 2.55, 2.35], [2.45, 2.55, 2.35]], T(2), dp('.7'))
  c.poly([[1.5, 2, 1.65], [3.9, 2, 1.65], [3.9, 2, 1.77], [1.5, 2, 1.77]], SOL, dp('.6'))
  for (const x of [2.1, 2.7, 3.3]) c.ok([[x, 2.2, 1], [x, 2.2, 1.5]])
  c.golge(4.9, 2, 0.45, 0.28)
  insanAyakta(c, 4.9, 2, 0)
  return c.bitir()
}

export type GirisSahneKimligi = 'oda' | 'otopark' | 'kapi' | 'isi' | 'end'

const SAHNELER: Readonly<Record<GirisSahneKimligi, () => React.ReactElement>> = {
  oda: OdaSahnesi,
  otopark: OtoparkSahnesi,
  kapi: KapiSahnesi,
  isi: IsiSahnesi,
  end: EndustriyelSahne,
}

/** Bir ihtiyaç kartının çizimi (HS3-50). */
export function GirisSahnesi({ kimlik }: { kimlik: GirisSahneKimligi }) {
  const Sahne = SAHNELER[kimlik]
  return <Sahne />
}

/** Taramalı kesit ve gradyan tanımları: sayfada BİR kez (HS3-53). Boyutsuz, ekran okuyucuya kapalı. */
export function GirisSahneTanim() {
  return (
    <svg className="ha-giris-tanim" width="0" height="0" aria-hidden="true" focusable="false">
      <SahneTanim />
    </svg>
  )
}

/** Beş adım çizimi (G:94-98, 200×96): girdiler, çizim, sonuç, uygun modeller, detaylı seçim. */
export function AdimCizimi({ no }: { no: 1 | 2 | 3 | 4 | 5 }) {
  const kenar = 'hsl(var(--border-control))'
  const lacivert = 'hsl(var(--primary-navy))'
  const ton1 = 'hsl(var(--pq-ton-1))'
  const ton2 = 'hsl(var(--pq-ton-2))'
  const kart = 'hsl(var(--surface-card))'
  const cizim = (() => {
    switch (no) {
      case 1:
        return (
          <>
            <g fill="none" stroke={kenar} strokeWidth="2">
              <rect x="40" y="16" width="56" height="26" rx="7" />
              <rect x="104" y="16" width="56" height="26" rx="7" />
              <rect x="40" y="54" width="120" height="26" rx="7" />
            </g>
            <path d="M52 29H76M116 29H134M52 67H100" stroke={lacivert} strokeWidth="5" strokeLinecap="round" />
          </>
        )
      case 2:
        return (
          <>
            <rect x="36" y="10" width="128" height="76" rx="8" fill="hsl(var(--surface-deep))" />
            <rect x="52" y="24" width="96" height="48" fill={ton2} stroke={ton1} strokeWidth="5" />
            <g fill="hsl(var(--pq-soluk))" stroke="hsl(var(--action-terracotta))" strokeWidth="2">
              <rect x="64" y="42" width="18" height="11" rx="4" />
              <rect x="106" y="42" width="18" height="11" rx="4" />
            </g>
            <path d="M85 47.500H100M127 47.500H142" stroke="hsl(var(--text-on-dark))" strokeWidth="2.500" strokeDasharray="5 3" />
          </>
        )
      case 3:
        return (
          <>
            <rect x="40" y="16" width="120" height="64" rx="10" fill="hsl(var(--p2-tint))" />
            <path d="M54 36H92" stroke={lacivert} strokeWidth="10" strokeLinecap="round" />
            <path d="M54 54H140M54 66H116" stroke={ton1} strokeWidth="5" strokeLinecap="round" />
          </>
        )
      case 4:
        return (
          <>
            <g fill={kart} strokeWidth="2">
              <rect x="40" y="10" width="120" height="22" rx="7" stroke={lacivert} />
              <rect x="40" y="37" width="120" height="22" rx="7" stroke={kenar} />
              <rect x="40" y="64" width="120" height="22" rx="7" stroke={kenar} />
            </g>
            <g fill={ton2}>
              <rect x="48" y="16" width="16" height="10" rx="3" />
              <rect x="48" y="43" width="16" height="10" rx="3" />
              <rect x="48" y="70" width="16" height="10" rx="3" />
            </g>
            <path d="M74 21H126M74 48H116M74 75H122" stroke={ton1} strokeWidth="4" strokeLinecap="round" />
          </>
        )
      default:
        return (
          <>
            <rect x="40" y="16" width="120" height="64" rx="10" fill="none" stroke={kenar} strokeWidth="2" />
            <path d="M54 30V66H146" fill="none" stroke={ton1} strokeWidth="2" />
            <path d="M54 36Q104 36 142 62" fill="none" stroke={lacivert} strokeWidth="3.500" />
            <path d="M54 66Q100 62 134 30" fill="none" stroke="hsl(var(--action-terracotta))" strokeWidth="2.500" strokeDasharray="6 4" />
          </>
        )
    }
  })()
  return (
    <svg viewBox="0 0 200 96" aria-hidden="true" focusable="false">
      {cizim}
    </svg>
  )
}

