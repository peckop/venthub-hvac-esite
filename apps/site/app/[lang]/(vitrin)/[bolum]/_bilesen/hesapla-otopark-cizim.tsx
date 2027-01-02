'use client'

import React from 'react'
import { KAYNAK } from '@/lib/hesaplayici/kaynak'
import { etkiKutusu, havaYolu } from '@/lib/hesaplayici/otopark'
import { acikMesafe, koseler, parkYerleri, rampaKutusu, yonVektoru, type Fan, type Kat, type Kose, type Nokta, type Saftlar } from '@/lib/hesaplayici/otopark-geometri'
import { DP, KART, MUT, SOL, T, T_, TER } from './hesapla-sahne-3b'

/**
 * Otopark üst bakış çiziminin ORTAK parçaları (TSR-332'de yazıldı, TSR-335'te ayrıldı): zemin, duvar, park yeri, fan, etki alanı, hava akışı.
 * Üç kullanan var: düzenlenebilir kat planı (`hesapla-otopark-plan.tsx`), Jet fan aracının (`hesapla-sahne-jet.tsx`) ve oda fanı aracının (`hesapla-sahne-oda.tsx`) salt görünüm sahneleri.
 * Seçim, sürükleme, klavye ve yazı burada YOKTUR. Saf SVG, renk yalnız jeton (HS3-162).
 */
export interface Aralik { yan: number; seri: number }

/** Metreden piksele: `w × h` çizim alanı, `s` px/m, `ox oy` katın sol üst köşesi. */
export interface CizimOlcegi { w: number; h: number; dar: boolean; s: number; ox: number; oy: number }

/** Katı verilen boşluklarla alana ortalar; en ve boy AYNI ölçektedir. */
export function sigdir(kat: Pick<Kat, 'W' | 'B'>, w: number, h: number, pay: { x: number; ust: number; alt: number }, enAz: number): Pick<CizimOlcegi, 's' | 'ox' | 'oy'> {
  const s = Math.max(enAz, Math.min((w - 2 * pay.x) / kat.W, (h - pay.ust - pay.alt) / kat.B))
  return { s, ox: (w - kat.W * s) / 2, oy: pay.ust + (h - pay.ust - pay.alt - kat.B * s) / 2 }
}

/** Çizim girdileri değerce aynı mı (düz nesne, dizi, sayı). Ağır parçalar buna göre yeniden çizilir: üst bileşen her çizimde yeni nesne kursa da kat ve yol yeniden hesaplanmaz (HS3-154). */
export function ayniDeger(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  const x = Object.entries(a), y = Object.entries(b)
  return x.length === y.length && x.every(([k, v], i) => y[i]?.[0] === k && ayniDeger(v, y[i]?.[1]))
}

export const f1 =(x: number): string => (Math.round(x * 10) / 10).toString()
/** Duvarın iç yüzü ve taralı kesiti, px. */
export const duvarKalinligi = (dar: boolean): { yuz: number; kes: number } => (dar ? { yuz: 7, kes: 5 } : { yuz: 12, kes: 8 })
/** Park yerleri bundan sık düşerse çizilmez (px): araç seçilmez, yalnız leke olur. */
const PARK_EN_AZ = 2.5
/** Fan simgesinin çizildiği boy, px (ölçek 1). */
export const FAN_SIMGE_BOYU = 38

const KANAT = 'M0 0C.15 -.35 .1 -.75 .52 -.66C.74 -.5 .45 -.1 0 0Z'
/** Dört kanatlı ana egzoz fanı simgesi (plan, lejant, sonuç kartı). */
export function EgzozSimgesi({ don = false }: { don?: boolean }) {
  return (
    <>
      <rect x="-16" y="-16" width="32" height="32" rx="6" fill={KART} stroke={TER} strokeWidth="2" />
      <g transform="scale(14)"><g className={don ? 'ha-don' : undefined} fill={T(3)}>{[0, 90, 180, 270].map((a) => <path key={a} transform={`rotate(${a})`} d={KANAT} />)}</g></g>
      <circle r="2.6" fill={TER} />
    </>
  )
}
export function TazeSimgesi() {
  return (
    <>
      <rect x="-16" y="-16" width="32" height="32" rx="6" fill={KART} stroke={T(1)} strokeWidth="2" />
      <path d="M-9 -7H9M-9 0H9M-9 7H9" stroke={T(3)} strokeWidth="3" strokeLinecap="round" />
    </>
  )
}

/** Ortak tanımlar: duvar taraması, fan ve zemin gradyanı, araç (birim metre). `<defs>` içine konur. */
export function CizimTanimi({ kimlik }: { kimlik: string }) {
  return (
    <>
      <pattern id={kimlik + '-hat'} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="6" stroke={DP + ' / .5)'} strokeWidth="1.2" /></pattern>
      <linearGradient id={kimlik + '-fan'} x2="0" y2="1"><stop stopColor={SOL} /><stop offset=".4" stopColor={T(1)} /><stop offset="1" stopColor={T(3)} /></linearGradient>
      <linearGradient id={kimlik + '-zem'} x2="0" y2="1"><stop stopColor={T(3)} /><stop offset="1" stopColor="hsl(var(--surface-dark-inset))" /></linearGradient>
      <g id={kimlik + '-oto'}>
        <rect x="-.98" y="-2.12" width="1.96" height="4.4" rx=".5" fill={DP + ' / .35)'} />
        <rect x="-.9" y="-2.15" width="1.8" height="4.3" rx=".5" fill={T(2)} />
        <path d="M-.72 -.95Q0 -1.3 .72 -.95L.6 -.35H-.6ZM-.6 1.2H.6L.7 1.65Q0 1.85 -.7 1.65Z" fill={T(4)} />
        <rect x="-.6" y="-.35" width="1.2" height="1.55" rx=".15" fill={T(1)} />
      </g>
    </>
  )
}

/** Duvar, zemin, park yeri ve (kat planında) rampa: yalnız ölçü ya da kap değişince yeniden çizilir (HS3-154). `rampali` değilse rampa çizilmez ve yeri park yerlerine kalır; `parkli` değilse park yeri de çizilmez (oda planı, TSR-336). */
export const SabitKat = React.memo(function SabitKat({ kat, G, kimlik, rampali = true, parkli = true }: { kat: Kat; G: CizimOlcegi; kimlik: string; rampali?: boolean; parkli?: boolean }) {
  const X = (x: number): number => G.ox + x * G.s, Y = (y: number): number => G.oy + y * G.s
  const K = koseler(kat), { yuz, kes } = duvarKalinligi(G.dar), r = rampaKutusu(kat)
  const pt = (k: Kose, t: number): string => `${f1(X(k[0]) + k[2] * t)},${f1(Y(k[1]) + k[3] * t)}`
  const cok = (t: number): string => K.map((k) => pt(k, t)).join(' ')
  const yerler = !parkli || KAYNAK.otParkEn.deger * G.s < PARK_EN_AZ ? [] : parkYerleri(kat, rampali)
  const cizgi = yerler.map((y) => y.cizgi.map(([a, b]) => `M${f1(X(a.x))} ${f1(Y(a.y))}L${f1(X(b.x))} ${f1(Y(b.y))}`).join('')).join('')
  const rx = X(r.x), ry = Y(r.y), rw = r.w * G.s, rh = r.h * G.s, d = (r.sag ? 1 : -1) * rh * 0.22
  const ok = [1, 2, 3, 4].map((i) => { const c = rx + (rw * i) / 5; return `M${f1(c - d)} ${f1(ry + rh * 0.25)}L${f1(c + d)} ${f1(ry + rh / 2)}L${f1(c - d)} ${f1(ry + rh * 0.75)}` }).join('')
  return (
    <>
      <polygon points={cok(yuz + kes)} fill={DP + ' / .5)'} transform="translate(0 6)" />
      <polygon points={cok(yuz + kes)} fill={T(1)} stroke={DP + ')'} />
      <polygon points={cok(yuz + kes)} fill={`url(#${kimlik}-hat)`} />
      {K.map((k, i) => {
        const n = K[(i + 1) % K.length]
        if (n === undefined) return null
        const yatay = k[1] === n[1], ust = yatay && n[0] > k[0], sag = !yatay && n[1] > k[1]
        return <polygon key={i} points={`${pt(k, 0)} ${pt(n, 0)} ${pt(n, yuz)} ${pt(k, yuz)}`} fill={ust ? T(2) : yatay ? T(4) : sag ? 'hsl(var(--surface-dark-inset))' : T(3)} stroke={DP + ' / .7)'} strokeWidth=".8" />
      })}
      <polygon points={cok(0)} fill={`url(#${kimlik}-zem)`} />
      <path d={cizgi} fill="none" stroke={MUT + ')'} strokeOpacity=".55" strokeWidth="1.2" />
      {yerler.map((y, i) => (y.dolu ? <use key={i} href={`#${kimlik}-oto`} transform={`translate(${f1(X(y.x))} ${f1(Y(y.y))}) rotate(${y.aci}) scale(${G.s.toFixed(3)})`} /> : null))}
      {rampali ? (
        <>
          <rect x={f1(rx)} y={f1(ry)} width={f1(rw)} height={f1(rh)} fill={T(4)} stroke={MUT + ')'} strokeWidth="1.4" />
          <path d={ok} fill="none" stroke={MUT + ')'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : null}
    </>
  )
}, ayniDeger)

/** Her fanın etki alanı (HS3-129). Kutu çok küçülünce kesikli kenar leke olur, yalnız dolgu kalır. */
export function EtkiKutulari({ fanlar, ar, G }: { fanlar: readonly Fan[]; ar: Aralik; G: CizimOlcegi }) {
  return (
    <>
      {fanlar.map((q, i) => {
        const e = etkiKutusu(q.yon, ar), en = Math.max(0, 2 * e.a * G.s - 3), boy = Math.max(0, 2 * e.b * G.s - 3)
        return <rect key={i} data-etki="" x={f1(G.ox + (q.x - e.a) * G.s + 1.5)} y={f1(G.oy + (q.y - e.b) * G.s + 1.5)} width={f1(en)} height={f1(boy)} rx="6" fill={T_(1, '.26')} {...(Math.min(en, boy) < 14 ? {} : { stroke: MUT + ')', strokeOpacity: '.85', strokeWidth: '1.4', strokeDasharray: '6 5' })} />
      })}
    </>
  )
}

/** Fan gövdesi ve üfleme yelpazesi; merkez 0,0 ve yön sağa, dışarıdaki `<g>` döndürür ve ölçekler. `uc` yelpazenin boyu, `ya` ucundaki yarı eni (ölçeklenmiş birim). */
export function FanGovdesi({ kimlik, uc, ya }: { kimlik: string; uc: number; ya: number }) {
  return (
    <>
      <path d={`M19 0L${f1(uc)} ${f1(-ya)}V${f1(ya)}Z`} fill={T(1)} opacity=".4" pointerEvents="none" />
      <rect x="-17" y="-4" width="36" height="14" rx="7" fill={DP + ' / .4)'} />
      <rect x="-19" y="-7.5" width="38" height="15" rx="5" fill={`url(#${kimlik}-fan)`} stroke={DP + ' / .7)'} strokeWidth=".8" />
      <rect x="-5" y="-9" width="10" height="18" rx="2" fill={SOL} stroke={TER} strokeWidth="2" />
      <path d="M12 -7V7M-12 -7V7" stroke={DP + ' / .6)'} strokeWidth="1.2" />
    </>
  )
}
/** Yelpazenin ekrandaki boyu ve yarı eni, px. */
export const yelpaze = (kat: Kat, q: Fan, ar: Aralik, s: number, enAz: number): { uc: number; ya: number } => ({ uc: Math.max(enAz, acikMesafe(kat, q, ar.seri / 2) * s - 4), ya: Math.min((ar.yan / 4) * s, enAz) })

/** Bütün fanların jet çizgisi TEK yoldur: hareketli öğe sayısı fan sayısından bağımsız (HS3-160). `bas` çizginin fan merkezinden başladığı yer, px. */
export function JetCizgileri({ kat, fanlar, ar, G, bas }: { kat: Kat; fanlar: readonly Fan[]; ar: Aralik; G: CizimOlcegi; bas: number }) {
  const d = fanlar.map((q) => {
    const [c, s] = yonVektoru(q.yon), uc = Math.max(bas + 4, (acikMesafe(kat, q, ar.seri / 2 - 1) - 0.5) * G.s), x = G.ox + q.x * G.s, y = G.oy + q.y * G.s
    return `M${f1(x + c * bas)} ${f1(y + s * bas)}L${f1(x + c * uc)} ${f1(y + s * uc)}`
  }).join('')
  return <path className="ha-akis" strokeWidth="2" strokeDasharray="14 10" d={d} />
}

/** Hava yolu sezgisi bu büyüklükteki kat için kuruldu (kat planının üst sınırı); daha büyük kat aynı oranda küçültülüp hesaplanır, sonra geri büyütülür. */
const YOL_BOYU = 150
/** Taze havadan egzoza hava yolları: dar kapta 5, genişte 7 (HS3-160). Yön okları durağandır, azaltılmış harekette de yön görünür (HS3-161). */
export const HavaYollari = React.memo(function HavaYollari({ kat, saft, fanlar, ar, G }: { kat: Kat; saft: Saftlar; fanlar: readonly Fan[]; ar: Aralik; G: CizimOlcegi }) {
  const r = Math.max(1, kat.W / YOL_BOYU, kat.B / YOL_BOYU), kuc = <N extends Nokta>(n: N): N => ({ ...n, x: n.x / r, y: n.y / r })
  const k: Kat = { ...kat, W: kat.W / r, B: kat.B / r, k1: kat.k1 / r, k2: kat.k2 / r }, s: Saftlar = { taze: kuc(saft.taze), egzoz: kuc(saft.egzoz) }
  const kf = fanlar.map(kuc), kar: Aralik = { yan: ar.yan / r, seri: ar.seri / r }, os = G.s * r
  const yollar = (G.dar ? [-1.1, -0.55, 0, 0.55, 1.1] : [-1.35, -0.9, -0.45, 0, 0.45, 0.9, 1.35]).map((a) => havaYolu({ kat: k, saft: s }, kf, kar, a).map((n) => ({ x: G.ox + n.x * os, y: G.oy + n.y * os })))
  return (
    <>
      {yollar.map((y, i) => <path key={i} className="ha-akis" strokeWidth="2.5" strokeDasharray="14 10" d={y.map((n, j) => `${j === 0 ? 'M' : 'L'}${f1(n.x)} ${f1(n.y)}`).join('')} />)}
      <path strokeWidth="2.5" d={yollar.map(okUcu).join('')} />
    </>
  )
}, ayniDeger)

/** Yolun ortasına yakın durağan ok ucu. */
function okUcu(y: readonly Nokta[]): string {
  const i = Math.floor(y.length * 0.55), a = y[i - 2], b = y[i]
  if (a === undefined || b === undefined) return ''
  return okBasi(b.x, b.y, Math.atan2(b.y - a.y, b.x - a.x))
}
export function okBasi(x: number, y: number, yon: number): string {
  const u = (k: number): string => `${f1(x - 9 * Math.cos(yon + k))} ${f1(y - 9 * Math.sin(yon + k))}`
  return `M${u(0.5)}L${f1(x)} ${f1(y)}L${u(-0.5)}`
}
