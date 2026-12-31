'use client'

import React from 'react'
import type { Kapsama, Kip } from '@/lib/hesaplayici/otopark'
import { kolonlar, koseler, rampaKutusu, tasi, type Fan, type Kat, type Nokta, type Saftlar, type Yon } from '@/lib/hesaplayici/otopark-geometri'
import { ayniDeger, CizimTanimi, EgzozSimgesi, EtkiKutulari, f1, FanGovdesi, HavaYollari, JetCizgileri, SabitKat, sigdir, TazeSimgesi, yelpaze, type CizimOlcegi } from './hesapla-otopark-cizim'
import { DP, KART, MUT, ON, SOL, T, TER } from './hesapla-sahne-3b'
import type { HesaplaMetinFn } from './hesapla-ortak'

/**
 * Otopark kat planı çizimi (TSR-332; şartname HS3-149…HS3-171; örnek O:506-647). Saf SVG, renk yalnız jeton (HS3-162).
 * Burada düzenleme (seçim, sürükleme, klavye), kolonlar ve yazı durur; zemin, fan, etki alanı ve akış `hesapla-otopark-cizim.tsx`tedir (Jet fan aracıyla ortak, TSR-335).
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

interface Olcek extends CizimOlcegi { sw: number; sh: number; dik: boolean }
function olcekBul(kat: Kat, sw: number, sh: number): Olcek {
  const dar = sw < DAR_ESIK, dik = donukMu(sw, kat), w = dik ? sh : sw, h = dik ? sw : sh, my = dar ? 28 : 46
  return { w, h, sw, sh, dar, dik, ...sigdir(kat, w, h, { x: dar ? 34 : 58, ust: my, alt: my }, 0.1) }
}
const kis = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x))

/** Kolonlar: gölge, merkeze bakan yan yüz, üst yüz. */
const Kolonlar = React.memo(function Kolonlar({ kat, G }: { kat: Kat; G: CizimOlcegi }) {
  const a = Math.max(0.5 * G.s, 5) / 2, k2 = f1(2 * a)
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
}, ayniDeger)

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
  const E =(x: number, y: number): readonly [number, number] => (G.dik ? [G.sw - y, x] : [x, y])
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
          <CizimTanimi kimlik={kimlik} />
          <pattern id={kimlik + '-bos'} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform={`scale(${(1 / G.s).toFixed(5)}) rotate(45)`}><rect width="9" height="9" fill="hsl(var(--action-terracotta) / .62)" /><line y2="9" stroke={DP + ' / .75)'} strokeWidth="3" /></pattern>
          <clipPath id={kimlik + '-kat'}><polygon points={koseler(kat).map((k) => `${f1(X(k[0]))},${f1(Y(k[1]))}`).join(' ')} /></clipPath>
        </defs>
        <g transform={G.dik ? `translate(${sw} 0) rotate(90)` : undefined}>
          <SabitKat kat={kat} G={G} kimlik={kimlik} />
          <g clipPath={`url(#${kimlik}-kat)`} pointerEvents="none">
            {ar === null ? null : <EtkiKutulari fanlar={fanlar} ar={ar} G={G} />}
            {ar === null || kap.yol === '' ? null : <path data-havasiz="" d={kap.yol} fill={`url(#${kimlik}-bos)`} transform={`translate(${f1(G.ox)} ${f1(G.oy)}) scale(${G.s.toFixed(4)})`} />}
          </g>
          {p.akis && ar !== null ? (
            <g data-akis="" fill="none" stroke={akisRengi} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
              <JetCizgileri kat={kat} fanlar={fanlar} ar={ar} G={G} bas={22} />
              <HavaYollari kat={kat} saft={saft} fanlar={fanlar} ar={ar} G={G} />
            </g>
          ) : null}
          <Kolonlar kat={kat} G={G} />
          {fanlar.map((q, i) => {
            const e = ekranYeri(kat, q, G.dik), { uc, ya } = ar === null ? { uc: 24, ya: 6 } : yelpaze(kat, q, ar, G.s, 24)
            return (
              <g
                key={i} id={`ot-fan-${i}`} data-nesne={i} tabIndex={0} role="button" aria-pressed={ayniMi(secim, { tur: 'fan', i })} aria-describedby="ot-yardim"
                aria-label={A('ha.ot-fan-ad', { n: i + 1, x: f(e.sol), y: f(e.ust), yon: yonAdi(A, q.yon, G.dik) })} transform={`translate(${f1(X(q.x))} ${f1(Y(q.y))})`}
              >
                <rect x="-24" y="-24" width="48" height="48" fill="transparent" />
                <circle className="ha-ot-halka" r="23" fill="none" stroke={ON + ')'} />
                <g transform={`rotate(${q.yon})${G.dar ? ' scale(.8)' : ''}`}>
                  <FanGovdesi kimlik={kimlik} uc={G.dar ? uc / 0.8 : uc} ya={ya} />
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