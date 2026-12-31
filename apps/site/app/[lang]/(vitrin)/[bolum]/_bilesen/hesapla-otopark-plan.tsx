'use client'

import React from 'react'
import { havaYolu, etkiKutusu, type Kapsama, type Kip } from '@/lib/hesaplayici/otopark'
import { acikMesafe, kolonlar, koseler, parkYerleri, rampaKutusu, tasi, yonVektoru, type Fan, type Kat, type Kose, type Nokta, type Saftlar, type Yon } from '@/lib/hesaplayici/otopark-geometri'
import { DP, KART, MUT, ON, SOL, T, T_, TER } from './hesapla-sahne-3b'
import type { HesaplaMetinFn } from './hesapla-ortak'

/**
 * Otopark kat planı çizimi (TSR-332; şartname HS3-149…HS3-171; örnek O:506-647). Saf SVG, renk yalnız jeton (HS3-162).
 * Hesap metre koordinatında kalır; dar kapta (< 560 px) enine kat ekranda 90° döner (HS3-153), yön ve uzaklık adları ekrana göre yazılır.
 * Hareket CSS'tedir (`.ha-akis`, `.ha-don`): telefonda 5 hava yolu + 1 jet çizgisi + 1 pervane = 7 öğe, fan sayısından bağımsız (HS3-160).
 */
export type Nesne = { tur: 'fan'; i: number } | { tur: 'taze' } | { tur: 'egzoz' }

export interface PlanProps {
  A: HesaplaMetinFn
  /** Sayı biçimi (dile göre) */
  f: (x: number, ondalik?: number) => string
  mob: boolean
  kat: Kat
  saft: Saftlar
  fanlar: readonly Fan[]
  /** Seçili modelin tablo mesafesi; uygun model yoksa null */
  ar: { yan: number; seri: number } | null
  kap: Kapsama
  kip: Kip
  akis: boolean
  /** Egzoz etiketindeki debi, iki kip için (genişlik uzun olana göre: kip değişince etiket kımıldamaz, HS3-149); hatada null */
  debi: Readonly<Record<Kip, string>> | null
  /** Girdi hatalı: son geçerli kat çizili kalır, üstünde uyarı yazar (HS3-120) */
  hatali: boolean
  secim: Nesne | null
  onSec: (n: Nesne | null) => void
  onFanlar: (f: Fan[]) => void
  onSaft: (hangi: keyof Saftlar, n: Nokta) => void
  onDondur: (i: number) => void
  onSil: (i: number) => void
  /** Hareket bitti (sesli duyuru) */
  onBitti: () => void
}

/** Dar kap eşiği (HS3-153). */
export const DAR_ESIK = 560
/** Katın ekranda dönüp dönmediği: sonuç tablosu ve kutu adları da bunu okur. */
export const donukMu = (en: number, kat: Pick<Kat, 'W' | 'B'>): boolean => en < DAR_ESIK && kat.W > kat.B
/** Fanın ekrandaki yeri ve yönü (HS3-171, HS3-189): soldan ve üstten metre, ekran yönü. */
export function ekranYeri(kat: Kat, n: Nokta, dik: boolean): { sol: number; ust: number } {
  return dik ? { sol: kat.B - n.y, ust: n.x } : { sol: n.x, ust: n.y }
}
const YON_ANAHTARI: Readonly<Record<Yon, string>> = { 0: 'ha.ot-yon-sag', 90: 'ha.ot-yon-asagi', 180: 'ha.ot-yon-sol', 270: 'ha.ot-yon-ust' }
export const yonAdi = (A: HesaplaMetinFn, yon: Yon, dik: boolean): string => A(YON_ANAHTARI[((yon + (dik ? 90 : 0)) % 360) as Yon])

interface Olcek { w: number; h: number; sw: number; sh: number; dar: boolean; dik: boolean; s: number; ox: number; oy: number }
function olcekBul(kat: Kat, sw: number, sh: number): Olcek {
  const dar = sw < DAR_ESIK, dik = donukMu(sw, kat), w = dik ? sh : sw, h = dik ? sw : sh, mx = dar ? 34 : 58, my = dar ? 28 : 46
  const s = Math.max(0.1, Math.min((w - 2 * mx) / kat.W, (h - 2 * my) / kat.B))
  return { w, h, sw, sh, dar, dik, s, ox: (w - kat.W * s) / 2, oy: (h - kat.B * s) / 2 }
}
const f1 = (x: number): string => (Math.round(x * 10) / 10).toString()
const kis = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x))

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

/** Duvar, zemin, park yeri, rampa ve kolonlar: yalnız ölçü ya da kap değişince yeniden çizilir (HS3-154). */
const SabitKat = React.memo(function SabitKat({ kat, sw, sh, kimlik }: { kat: Kat; sw: number; sh: number; kimlik: string }) {
  const G = olcekBul(kat, sw, sh), X = (x: number): number => G.ox + x * G.s, Y = (y: number): number => G.oy + y * G.s
  const K = koseler(kat), yuz = G.dar ? 7 : 12, kes = G.dar ? 5 : 8, r = rampaKutusu(kat)
  const pt = (k: Kose, t: number): string => `${f1(X(k[0]) + k[2] * t)},${f1(Y(k[1]) + k[3] * t)}`
  const cok = (t: number): string => K.map((k) => pt(k, t)).join(' ')
  const yerler = parkYerleri(kat)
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
      <rect x={f1(rx)} y={f1(ry)} width={f1(rw)} height={f1(rh)} fill={T(4)} stroke={MUT + ')'} strokeWidth="1.4" />
      <path d={ok} fill="none" stroke={MUT + ')'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </>
  )
})

/** Kolonlar: gölge, merkeze bakan yan yüz, üst yüz. */
const Kolonlar = React.memo(function Kolonlar({ kat, sw, sh }: { kat: Kat; sw: number; sh: number }) {
  const G = olcekBul(kat, sw, sh), a = Math.max(0.5 * G.s, 5) / 2, k2 = f1(2 * a)
  let golge = '', yan = '', ust = ''
  for (const n of kolonlar(kat)) {
    const px = G.ox + n.x * G.s, py = G.oy + n.y * G.s, dx = kis((px - G.w / 2) * 0.022, -9, 9), dy = kis((py - G.h / 2) * 0.03, -9, 9), sx = dx > 0 ? -a : a, sy = dy > 0 ? -a : a
    golge += `M${f1(px - a + 3)} ${f1(py - a + 4)}h${k2}v${k2}h-${k2}Z`
    yan += `M${f1(px + sx)} ${f1(py - a)}L${f1(px + sx + dx)} ${f1(py - a + dy)}V${f1(py + a + dy)}L${f1(px + sx)} ${f1(py + a)}ZM${f1(px - a)} ${f1(py + sy)}L${f1(px - a + dx)} ${f1(py + sy + dy)}H${f1(px + a + dx)}L${f1(px + a)} ${f1(py + sy)}Z`
    ust += `M${f1(px - a + dx)} ${f1(py - a + dy)}h${k2}v${k2}h-${k2}Z`
  }
  return (
    <g pointerEvents="none">
      <path d={golge} fill={DP + ' / .4)'} />
      <path d={yan} fill={T(3)} stroke={DP + ' / .6)'} strokeWidth=".8" />
      <path d={ust} fill={SOL} stroke={DP + ' / .8)'} strokeWidth=".8" />
    </g>
  )
})

/** Taze havadan egzoza hava yolları: dar kapta 5, genişte 7 (HS3-160). Yön okları durağandır, azaltılmış harekette de yön görünür (HS3-161). */
const HavaYollari = React.memo(function HavaYollari({ kat, saft, fanlar, ar, sw, sh }: Pick<PlanProps, 'kat' | 'saft' | 'fanlar'> & { ar: { yan: number; seri: number }; sw: number; sh: number }) {
  const G = olcekBul(kat, sw, sh)
  const yollar = (G.dar ? [-1.1, -0.55, 0, 0.55, 1.1] : [-1.35, -0.9, -0.45, 0, 0.45, 0.9, 1.35]).map((a) => havaYolu({ kat, saft }, fanlar, ar, a).map((n) => ({ x: G.ox + n.x * G.s, y: G.oy + n.y * G.s })))
  return (
    <>
      {yollar.map((y, i) => <path key={i} className="ha-akis" strokeWidth="2.5" strokeDasharray="14 10" d={y.map((n, j) => `${j === 0 ? 'M' : 'L'}${f1(n.x)} ${f1(n.y)}`).join('')} />)}
      <path strokeWidth="2.5" d={yollar.map(okUcu).join('')} />
    </>
  )
})

/** Kabın gerçek ölçüsü; ilk (sunucu) çizimi masaüstünde 844 × 560, telefon varyantında 343 × 580. Ekran dışında ve sekme gizliyken hareket durur. */
export function useKap(mob: boolean): { ref: React.RefObject<HTMLDivElement | null>; sw: number; sh: number; dur: boolean } {
  const ref = React.useRef<HTMLDivElement>(null)
  const [olcu, setOlcu] = React.useState<readonly [number, number] | null>(null)
  const [gorunur, setGorunur] = React.useState(true)
  const [gizli, setGizli] = React.useState(false)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const oku = (): void => { if (el.clientWidth > 0 && el.clientHeight > 0) setOlcu((o) => (o !== null && o[0] === el.clientWidth && o[1] === el.clientHeight ? o : [el.clientWidth, el.clientHeight])) }
    oku()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(oku)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  React.useEffect(() => {
    const el = ref.current
    const gz = (): void => setGizli(document.hidden)
    document.addEventListener('visibilitychange', gz)
    const io = el && typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((k) => setGorunur(k[k.length - 1]?.isIntersecting ?? true)) : null
    if (el) io?.observe(el)
    return () => { document.removeEventListener('visibilitychange', gz); io?.disconnect() }
  }, [])
  const [sw, sh] = olcu ?? (mob ? [343, 580] : [844, 560])
  return { ref, sw, sh, dur: !gorunur || gizli }
}

interface Suruk { id: number; nesne: Nesne; px: number; py: number; bas: Nokta; son: Nokta; fanlar: readonly Fan[]; oynadi: boolean; kare: number }
const ayniMi = (a: Nesne | null, b: Nesne): boolean => a !== null && a.tur === b.tur && (a.tur !== 'fan' || b.tur !== 'fan' || a.i === b.i)
const OK: Readonly<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

export function OtoparkPlani({ kapRef, sw, sh, dur, ...p }: PlanProps & { kapRef: React.RefObject<HTMLDivElement | null>; sw: number; sh: number; dur: boolean }) {
  const { A, f, kat, saft, fanlar, ar, kap, kip, secim } = p
  const G = olcekBul(kat, sw, sh), X = (x: number): number => G.ox + x * G.s, Y = (y: number): number => G.oy + y * G.s
  const E = (x: number, y: number): readonly [number, number] => (G.dik ? [G.sw - y, x] : [x, y])
  const ters = G.dik ? ' rotate(-90)' : ''
  const kimlik = 'ot' + React.useId().replace(/[^a-zA-Z0-9]/g, '')
  const suruk = React.useRef<Suruk | null>(null)

  /* Parmak bir nesnenin (fan, rampa, egzoz) üstünde başladıysa hareket sayfayı kaydırmaz (HS3-164). CSS `touch-action: none` SVG alt öğelerinde
     tarayıcıya göre güvenilmez (CI'da gerçek dokunmada sayfa 47 px kaydı); `touchmove`'u pasif olmayan dinleyiciyle iptal etmek her yerde çalışır.
     Planın boş yerinden başlayan hareket dokunulmaz: sayfa kaydırılabilir kalır. */
  React.useEffect(() => {
    const el = kapRef.current
    if (el === null) return
    let nesnede = false
    const basla = (e: TouchEvent): void => { nesnede = e.target instanceof Element && e.target.closest('[data-nesne]') !== null }
    const tasi = (e: TouchEvent): void => { if (nesnede && e.cancelable) e.preventDefault() }
    const bitir = (): void => { nesnede = false }
    el.addEventListener('touchstart', basla, { passive: true })
    el.addEventListener('touchmove', tasi, { passive: false })
    el.addEventListener('touchend', bitir, { passive: true })
    el.addEventListener('touchcancel', bitir, { passive: true })
    return () => {
      el.removeEventListener('touchstart', basla)
      el.removeEventListener('touchmove', tasi)
      el.removeEventListener('touchend', bitir)
      el.removeEventListener('touchcancel', bitir)
    }
  }, [kapRef])
  const [suruyor, setSuruyor] = React.useState(false)

  const nesneBul = (el: Element | null): Nesne | null => {
    const g = el?.closest<SVGGElement>('[data-nesne]')
    const ad = g?.dataset.nesne
    return ad === undefined ? null : ad === 'taze' || ad === 'egzoz' ? { tur: ad } : { tur: 'fan', i: Number(ad) }
  }
  const yer = (n: Nesne): Nokta | undefined => (n.tur === 'fan' ? fanlar[n.i] : saft[n.tur])
  const yaz = (n: Nesne, taban: readonly Fan[], y: Nokta): void => {
    if (n.tur === 'fan') p.onFanlar(taban.map((q, i) => (i === n.i ? { ...q, x: y.x, y: y.y } : q)))
    else p.onSaft(n.tur, y)
  }

  /* —— Fare, kalem, dokunma (HS3-164): 3 px eşik, kare başına bir hesap —— */
  const basildi = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (e.button !== 0 || suruk.current !== null) return
    const n = nesneBul(e.target as Element)
    p.onSec(n)
    const o = n === null ? undefined : yer(n)
    if (n === null || o === undefined) return
    e.preventDefault()
    ;(e.target as Element).closest<SVGGElement>('[data-nesne]')?.focus({ preventScroll: true })
    suruk.current = { id: e.pointerId, nesne: n, px: e.clientX, py: e.clientY, bas: o, son: o, fanlar, oynadi: false, kare: 0 }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setSuruyor(true)
  }
  const oynadi = (e: React.PointerEvent<SVGSVGElement>): void => {
    const s = suruk.current
    if (s === null || e.pointerId !== s.id) return
    const dx = e.clientX - s.px, dy = e.clientY - s.py
    if (!s.oynadi && Math.hypot(dx, dy) < 3) return
    s.oynadi = true
    s.son = tasi(kat, s.son, s.bas.x + (G.dik ? dy : dx) / G.s, s.bas.y + (G.dik ? -dx : dy) / G.s)
    if (s.kare === 0) s.kare = requestAnimationFrame(() => { s.kare = 0; yaz(s.nesne, s.fanlar, s.son) })
  }
  const birakti = (e: React.PointerEvent<SVGSVGElement>): void => {
    const s = suruk.current
    if (s === null || e.pointerId !== s.id) return
    if (s.kare !== 0) cancelAnimationFrame(s.kare)
    suruk.current = null
    setSuruyor(false)
    if (s.oynadi) { yaz(s.nesne, s.fanlar, s.son); p.onBitti() }
  }
  /* —— Klavye (HS3-163…HS3-166): yön EKRANA göredir —— */
  const tus = (e: React.KeyboardEvent<SVGSVGElement>): void => {
    const n = nesneBul(e.target as Element), o = n === null ? undefined : yer(n), ok = OK[e.key]
    if (n === null || o === undefined) return
    if (ok !== undefined) {
      const m = e.shiftKey ? 5 : 1, [dx, dy] = G.dik ? [ok[1], -ok[0]] : ok
      yaz(n, fanlar, tasi(kat, o, o.x + dx * m, o.y + dy * m))
      p.onBitti()
    } else if (e.key === 'Escape') p.onSec(null)
    else if (n.tur === 'fan' && (e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey) p.onDondur(n.i)
    else if (n.tur === 'fan' && (e.key === 'Delete' || e.key === 'Backspace')) p.onSil(n.i)
    else return
    e.preventDefault()
  }

  const akisRengi = kip === 'yangin' ? TER : MUT + ')'
  const jet = ar === null ? [] : fanlar.map((q) => { const [c, s] = yonVektoru(q.yon), uc = Math.max(26, (acikMesafe(kat, q, ar.seri / 2 - 1) - 0.5) * G.s); return { x: X(q.x), y: Y(q.y), c, s, uc } })
  const rmp = rampaKutusu(kat), kd = G.dar ? 12 : 20
  const [ax, ay] = E(X(0), Y(0)), [bx, by] = E(X(kat.W), Y(kat.B)), ob = (v: number): string => f(v, v % 1 ? 1 : 0) + '\u00A0m'
  const etiket = (n: Nokta, y: string, dy: number, uzun = y): React.ReactNode => {
    const w = uzun.length * 7.4 + 16, [ex, ey] = E(X(n.x), Y(n.y)), cx = kis(ex, w / 2 + 4, G.sw - w / 2 - 4), cy = ey + dy
    return (
      <>
        <rect x={f1(cx - w / 2)} y={f1(cy - 10)} width={f1(w)} height="20" rx="10" fill={DP + ' / .88)'} />
        <text x={f1(cx)} y={f1(cy + 4.5)} textAnchor="middle" fill={ON + ')'}>{y}</text>
      </>
    )
  }
  const debiYazi = (k: Kip): string => (p.debi === null ? A('ha.ot-egzoz') : A('ha.ot-sahne-egzoz', { q: p.debi[k] }))
  const enUzun = [debiYazi('gunluk'), debiYazi('yangin')].reduce((a, b) => (b.length > a.length ? b : a))
  const saftAdi = (ad: string, n: Nokta): string => { const e = ekranYeri(kat, n, G.dik); return A('ha.ot-saft-ad', { ad: A(ad), x: f(e.sol), y: f(e.ust) }) }
  const halka = <rect className="ha-ot-halka" x="-22" y="-22" width="44" height="44" rx="12" fill="none" stroke={ON + ')'} />

  return (
    <div ref={kapRef} className="ha-ot-ic ha-sahne-ic" data-dur={dur ? '' : undefined} data-dik={G.dik ? '' : undefined}>
      <svg
        width={sw} height={sh} viewBox={`0 0 ${sw} ${sh}`} role="group" aria-label={A('ha.ot-plan')} className={suruyor ? 'suruk' : undefined}
        onPointerDown={basildi} onPointerMove={oynadi} onPointerUp={birakti} onPointerCancel={birakti} onKeyDown={tus}
        onFocus={(e) => { const n = nesneBul(e.target); if (n !== null && suruk.current === null && !ayniMi(secim, n)) p.onSec(n) }}
      >
        <defs>
          <pattern id={kimlik + '-hat'} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line y2="6" stroke={DP + ' / .5)'} strokeWidth="1.2" /></pattern>
          <pattern id={kimlik + '-bos'} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform={`scale(${(1 / G.s).toFixed(5)}) rotate(45)`}><rect width="9" height="9" fill="hsl(var(--action-terracotta) / .62)" /><line y2="9" stroke={DP + ' / .75)'} strokeWidth="3" /></pattern>
          <linearGradient id={kimlik + '-fan'} x2="0" y2="1"><stop stopColor={SOL} /><stop offset=".4" stopColor={T(1)} /><stop offset="1" stopColor={T(3)} /></linearGradient>
          <linearGradient id={kimlik + '-zem'} x2="0" y2="1"><stop stopColor={T(3)} /><stop offset="1" stopColor="hsl(var(--surface-dark-inset))" /></linearGradient>
          <clipPath id={kimlik + '-kat'}><polygon points={koseler(kat).map((k) => `${f1(X(k[0]))},${f1(Y(k[1]))}`).join(' ')} /></clipPath>
          <g id={kimlik + '-oto'}>
            <rect x="-.98" y="-2.12" width="1.96" height="4.4" rx=".5" fill={DP + ' / .35)'} />
            <rect x="-.9" y="-2.15" width="1.8" height="4.3" rx=".5" fill={T(2)} />
            <path d="M-.72 -.95Q0 -1.3 .72 -.95L.6 -.35H-.6ZM-.6 1.2H.6L.7 1.65Q0 1.85 -.7 1.65Z" fill={T(4)} />
            <rect x="-.6" y="-.35" width="1.2" height="1.55" rx=".15" fill={T(1)} />
          </g>
        </defs>
        <g transform={G.dik ? `translate(${sw} 0) rotate(90)` : undefined}>
          <SabitKat kat={kat} sw={sw} sh={sh} kimlik={kimlik} />
          <g clipPath={`url(#${kimlik}-kat)`} pointerEvents="none">
            {ar === null ? null : fanlar.map((q, i) => { const e = etkiKutusu(q.yon, ar); return <rect key={i} data-etki="" x={f1(X(q.x - e.a) + 1.5)} y={f1(Y(q.y - e.b) + 1.5)} width={f1(Math.max(0, 2 * e.a * G.s - 3))} height={f1(Math.max(0, 2 * e.b * G.s - 3))} rx="6" fill={T_(1, '.26')} stroke={MUT + ')'} strokeOpacity=".85" strokeWidth="1.4" strokeDasharray="6 5" /> })}
            {ar === null || kap.yol === '' ? null : <path data-havasiz="" d={kap.yol} fill={`url(#${kimlik}-bos)`} transform={`translate(${f1(G.ox)} ${f1(G.oy)}) scale(${G.s.toFixed(4)})`} />}
          </g>
          {p.akis && ar !== null ? (
            <g data-akis="" fill="none" stroke={akisRengi} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
              <path className="ha-akis" strokeWidth="2" strokeDasharray="14 10" d={jet.map((j) => `M${f1(j.x + j.c * 22)} ${f1(j.y + j.s * 22)}L${f1(j.x + j.c * j.uc)} ${f1(j.y + j.s * j.uc)}`).join('')} />
              <HavaYollari kat={kat} saft={saft} fanlar={fanlar} ar={ar} sw={sw} sh={sh} />
            </g>
          ) : null}
          <Kolonlar kat={kat} sw={sw} sh={sh} />
          {fanlar.map((q, i) => {
            const e = ekranYeri(kat, q, G.dik), uc = ar === null ? 24 : Math.max(24, acikMesafe(kat, q, ar.seri / 2) * G.s - 4), ya = ar === null ? 6 : Math.min((ar.yan / 4) * G.s, 24)
            return (
              <g
                key={i} id={`ot-fan-${i}`} data-nesne={i} tabIndex={0} role="button" aria-pressed={ayniMi(secim, { tur: 'fan', i })} aria-describedby="ot-yardim"
                aria-label={A('ha.ot-fan-ad', { n: i + 1, x: f(e.sol), y: f(e.ust), yon: yonAdi(A, q.yon, G.dik) })} transform={`translate(${f1(X(q.x))} ${f1(Y(q.y))})`}
              >
                <rect x="-24" y="-24" width="48" height="48" fill="transparent" />
                <circle className="ha-ot-halka" r="23" fill="none" stroke={ON + ')'} />
                <g transform={`rotate(${q.yon})${G.dar ? ' scale(.8)' : ''}`}>
                  <path d={`M19 0L${f1(G.dar ? uc / 0.8 : uc)} ${f1(-ya)}V${f1(ya)}Z`} fill={T(1)} opacity=".4" pointerEvents="none" />
                  <rect x="-17" y="-4" width="36" height="14" rx="7" fill={DP + ' / .4)'} />
                  <rect x="-19" y="-7.5" width="38" height="15" rx="5" fill={`url(#${kimlik}-fan)`} stroke={DP + ' / .7)'} strokeWidth=".8" />
                  <rect x="-5" y="-9" width="10" height="18" rx="2" fill={SOL} stroke={TER} strokeWidth="2" />
                  <path d="M12 -7V7M-12 -7V7" stroke={DP + ' / .6)'} strokeWidth="1.2" />
                </g>
                <g transform={(q.yon % 180 === 0 ? `translate(0 ${G.dar ? -15 : -19})` : `translate(${G.dik ? -16 : G.dar ? 16 : 19} 0)`) + ters}>
                  <circle r="9" fill={KART} />
                  <text className="ha-ot-no" textAnchor="middle" y="4.5" fill="hsl(var(--text-strong))">{i + 1}</text>
                </g>
              </g>
            )
          })}
          {(['taze', 'egzoz'] as const).map((k) => (
            <g
              key={k} id={'ot-' + k} data-nesne={k} tabIndex={0} role="button" aria-pressed={ayniMi(secim, { tur: k })} aria-describedby="ot-yardim" aria-label={saftAdi(k === 'taze' ? 'ha.ot-taze' : 'ha.ot-egzoz', saft[k])}
              transform={`translate(${f1(X(saft[k].x))} ${f1(Y(saft[k].y))})${ters}${G.dar ? ' scale(.85)' : ''}`}
            >
              <rect x="-29" y="-29" width="58" height="58" fill="transparent" />
              {halka}
              <rect x="-14" y="-12" width="32" height="32" rx="6" fill={DP + ' / .45)'} />
              {k === 'taze' ? <TazeSimgesi /> : <EgzozSimgesi don={p.akis} />}
            </g>
          ))}
        </g>
        <g className="ha-ot-yazi" pointerEvents="none">
          <text x={f1((ax + bx) / 2)} y={f1(Math.max(ay, by) + kd + (G.dar ? 16 : 22))} textAnchor="middle" fill={MUT + ')'}>{ob(G.dik ? kat.B : kat.W)}</text>
          <text transform={`translate(${f1(Math.min(ax, bx) - kd - (G.dar ? 5 : 14))} ${f1((ay + by) / 2)}) rotate(-90)`} textAnchor="middle" fill={MUT + ')'}>{ob(G.dik ? kat.W : kat.B)}</text>
          {/* Dar kapta şaft adları lejanttadır: etiket fanı örtmesin (HS3-155). */}
          {G.dar ? null : <>{etiket(saft.taze, A('ha.ot-taze'), 29)}{etiket(saft.egzoz, debiYazi(kip), 29, enUzun)}</>}
          {rmp.w * G.s > 50 ? etiket({ x: rmp.x + rmp.w / 2, y: rmp.y + rmp.h / 2 }, A('ha.ot-sahne-rampa'), 0) : null}
        </g>
      </svg>
      {p.hatali ? <p className="ha-ot-duzelt" role="status">{A('ha.ot-olcu-duzelt')}</p> : null}
    </div>
  )
}

/** Yolun ortasına yakın durağan ok ucu. */
function okUcu(y: readonly Nokta[]): string {
  const i = Math.floor(y.length * 0.55), a = y[i - 2], b = y[i]
  if (a === undefined || b === undefined) return ''
  const w = Math.atan2(b.y - a.y, b.x - a.x), u = (k: number): string => `${f1(b.x - 9 * Math.cos(w + k))} ${f1(b.y - 9 * Math.sin(w + k))}`
  return `M${u(0.5)}L${f1(b.x)} ${f1(b.y)}L${u(-0.5)}`
}
