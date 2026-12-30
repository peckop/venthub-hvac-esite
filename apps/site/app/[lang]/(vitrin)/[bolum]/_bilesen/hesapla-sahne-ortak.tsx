'use client'

import React from 'react'
import { cogulCoz } from './hesapla-ortak'

/**
 * Hesapla aracı canlı kesit: üç sahnenin (fan, perde, jet) ortak parçaları (TSR-311 dilim 2a; şartname HS2-35…HS2-50).
 * Kaynak: çizim `sahne.jsx` satır 1-26 (renk tablosu, `kis`, `T`, `Akis`, `Ok`, `Pervane`, `Insan`, `Esya`). Gövdeler çizimle aynı.
 * Saf SVG; hesap yapmaz. Renk ve boyut yalnız jeton (`hsl(var(--…))`, `var(--size-…)`). Kullanıcıya görünen yazı
 * bu dosyada YOKTUR: sahne metinleri `metin` nesnesi olarak dışarıdan gelir (dilim 2b sözlükten besler), sayı biçimi `fmt`tir.
 */

/** Sayı biçimleyici: sayfanın `fmt(x, ondalik)` işlevi (geçersiz → "–"). */
export type SahneBicim = (x: number | null | undefined, ondalik?: number) => string

/** Sahne renk tablosu: yalnız jeton. */
export const C = {
  yazi: 'hsl(var(--text-on-dark))',
  soluk: 'hsl(var(--text-on-dark-muted))',
  oda: 'hsl(var(--surface-dark-inset))',
  koyu: 'hsl(var(--surface-deep))',
  petrol: 'hsl(var(--primary-navy))',
  hava: 'hsl(var(--pq-ton-1))',
  nokta: 'hsl(var(--action-terracotta))',
  kart: 'hsl(var(--surface-card))',
} as const

/** Değeri [a, b] aralığına sıkıştırır. */
export const kis = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x))

/** Metin şablonunda `{ad}` yer tutucularını doldurur (sözlükten gelen şablon). */
export const doldur = (sablon: string, v: Readonly<Record<string, string | number>>): string => {
  let s = sablon
  for (const k of Object.keys(v)) s = s.split('{' + k + '}').join(String(v[k]))
  return cogulCoz(s, v.n)
}

export interface TProps extends Omit<React.SVGProps<SVGTextElement>, 'x' | 'y' | 'children'> {
  x: number
  y: number
  children?: React.ReactNode
  orta?: boolean
  son?: boolean
  kalin?: boolean
  soluk?: boolean
  /** Yazı boyu jetonu: `var(--size-<boy>)` */
  boy?: string
}

/** Sahne yazısı: hizalama bayrakları ve jetonlu boyut. */
export function T({ x, y, children, orta, son, kalin, soluk, boy = 'caption', ...r }: TProps) {
  return (
    <text x={x} y={y} textAnchor={orta ? 'middle' : son ? 'end' : 'start'} style={{ fontSize: 'var(--size-' + boy + ')', fontWeight: kalin ? 700 : 500, fill: soluk ? C.soluk : C.yazi }} {...r}>
      {children}
    </text>
  )
}

export interface AkisProps {
  d: string
  /** Akış süresi, sn (`animation-duration`) */
  sure: number
  kalin?: number
  renk?: string
  /** `stroke-dasharray` (varsayılan "1 11") */
  ara?: string
}

/** Akan hava çizgisi: kesikli çizgi, hareket `.ha-akis` ile. */
export function Akis({ d, sure, kalin = 2.5, renk = C.hava, ara }: AkisProps) {
  return <path className="ha-akis" d={d} fill="none" stroke={renk} strokeWidth={kalin} strokeLinecap="round" strokeDasharray={ara || '1 11'} style={{ animationDuration: sure + 's' }} />
}

export interface OkProps { x: number; y: number; yon?: number; renk?: string; b?: number }

/** Yön oku (açı derece). */
export function Ok({ x, y, yon = 0, renk = C.hava, b = 6 }: OkProps) {
  return <path d={`M${-b} ${-b * 0.8}L0 0L${-b} ${b * 0.8}`} transform={`translate(${x} ${y}) rotate(${yon})`} fill="none" stroke={renk} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
}

export interface PervaneProps {
  x: number
  y: number
  r?: number
  /** Dönüş süresi, sn */
  sure?: number
  /** true: dönmez */
  dur?: boolean
}

/** Pervane: üç kanat, `.ha-don` ile döner (HS2-36). */
export function Pervane({ x, y, r = 17, sure = 1.4, dur }: PervaneProps) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r + 5} fill={C.nokta} opacity="0.25" />
      <circle r={r} fill={C.kart} stroke={C.nokta} strokeWidth="2.5" />
      <g className={dur ? undefined : 'ha-don'} style={{ animationDuration: sure + 's' }}>
        {[0, 120, 240].map((a) => (
          <path key={a} transform={`rotate(${a})`} d={`M0 0C${r * 0.15} ${-r * 0.35} ${r * 0.1} ${-r * 0.75} ${r * 0.52} ${-r * 0.66}C${r * 0.74} ${-r * 0.5} ${r * 0.45} ${-r * 0.1} 0 0Z`} fill={C.petrol} />
        ))}
      </g>
      <circle r={r * 0.17} fill={C.petrol} />
    </g>
  )
}

/** İnsan siluetinin ölçeği: yalnız ölçek duygusu (çizimle aynı). */
export function Insan({ x, y, s }: { x: number; y: number; s: number }) {
  const b = kis(1.72 * s, 26, 150), k = b / 100
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`} fill={C.soluk}>
      <circle cx="0" cy="-91" r="8.5" />
      <path d="M-11 -78Q0 -83 11 -78Q15 -76 15 -70L13 -42Q12 -39 9.500 -40L8 -4Q8 0 4.500 0Q1.500 0 1 -4L0 -34L-1 -4Q-1.500 0 -4.500 0Q-8 0 -8 -4L-9.500 -40Q-12 -39 -13 -42L-15 -70Q-15 -76 -11 -78Z" />
    </g>
  )
}

export interface EsyaProps { tur: string | null; x0: number; x1: number; y: number; h: number }

/** Mekân eşyası çizgisi (banyo, mutfak, oda, ev, depo); başka yer → çizilmez. */
export function Esya({ tur, x0, x1, y, h }: EsyaProps) {
  const p = { fill: 'none', stroke: C.soluk, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const w = x1 - x0, k = kis(h / 150, 0.42, 1)
  const g = (dx: number, c: React.ReactNode) => <g transform={`translate(${dx} ${y}) scale(${k})`} {...p}>{c}</g>
  if (tur === 'banyo') return g(x0 + 8, <><path d="M4 -34H86V-20Q86 -6 72 -6H18Q4 -6 4 -20Z" /><path d="M16 -6V0M74 -6V0" /><path d="M12 -34V-86Q12 -98 24 -98Q34 -98 34 -90" /><path d="M27 -88H41" /><path d="M30 -80V-74M34 -78V-70M38 -80V-74" /></>)
  if (tur === 'mutfak') return g(x0 + 8, <><path d="M0 -46H112V0H0Z" /><path d="M38 -46V0M74 -46V0" /><path d="M82 -50H104M46 -58H66V-47H46ZM66 -54H74" /><path d="M42 -104H70L80 -88H32Z" /></>)
  if (tur === 'oda') return g(x0 + 8, <><path d="M0 -40H84M8 -40V0M76 -40V0" /><path d="M20 -72H54V-48H20ZM37 -48V-40M30 -40H44" /><path d="M100 -52V-24H122V0M100 -24V0" /></>)
  if (tur === 'ev') return <><g {...p}><path d={`M${x0 + w * 0.46} ${y - h}V${y - h * 0.62}M${x0 + w * 0.46} ${y - 4}V${y}`} /></g>{g(x0 + 8, <path d="M4 -30Q4 -44 16 -44H78Q90 -44 90 -30V-8H4ZM4 -22H90M12 -8V0M82 -8V0" />)}</>
  if (tur === 'depo') return g(x0 + 8, <><path d="M0 -110V0M96 -110V0M0 -70H96M0 -34H96M0 -106H96" /><path d="M8 -70V-92H34V-70M42 -70V-86H62V-70M10 -34V-60H44V-34M56 -34V-54H86V-34M14 0V-24H40V0M50 0V-20H82V0" /></>)
  return null
}

export interface SahneProps {
  /** En az yükseklik (px) */
  boy: number
  /** SVG `aria-label` (sözlükten) */
  etiket: string
  /** Gerçek genişlik ve yükseklikte çizer (yazı ölçeklenmez) */
  children: (w: number, h: number) => React.ReactNode
}

/** Sahne kabı: ResizeObserver ile kabın gerçek ölçüsünü okur, sahneyi o ölçüde çizer (çizim `Sahne`). */
export function Sahne({ boy, etiket, children }: SahneProps) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [[w, h], setOlcu] = React.useState<readonly [number, number]>([0, 0])
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const oku = () => setOlcu((o) => (o[0] === el.clientWidth && o[1] === el.clientHeight ? o : [el.clientWidth, el.clientHeight]))
    oku()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(oku)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} className="ha-sahne-ic" style={{ minHeight: boy }}>
      {w && h ? <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={etiket}>{children(w, h)}</svg> : null}
    </div>
  )
}
