'use client'

import React from 'react'
import type { EgriNokta } from './fanEgrisi'

/**
 * FanEgri: Hesapla aracı fan eğrisi (TSR-311 dilim 2a; şartname HS2-56/57, HS2-115). Kaynak: çizim `app.jsx` `Egri` ve `Isaret` (satır 24-49),
 * `hesapla.css` satır 100-112. Salt çizimdir: giriş alanı, hüküm, fareyle okuma yok; veri ve hesap props'tan gelir (kesişim `fanEgrisi.kesisim`).
 * `Performance` genişletilmedi: o bileşen giriş alanları, hüküm kartı, kademe seçimi ve fareyle okumayı kendi durumunda taşır; grafik ayrı bir birim değil,
 * kenar boşlukları (52/26), yazı boyu, kart çerçevesi ve ihtiyaç göstergesi (dikey damla çizgisi) çizimden farklı. Çizimin grafiği (uygun aralık bandı,
 * 128×64 ızgarasız kart modu, boş halka ihtiyaç) o dosyaya sekiz yeni prop eklemeden oturmaz. Hesap `fanEgrisi.ts`'te tek yerde kalır.
 * Renk ve boyut yalnız jeton. Kullanıcıya görünen yazı yoktur: birimler ve erişilebilir ad `metin` ile gelir; sayı biçimi `fmt`.
 */

export interface FanEgriMetin {
  /** SVG erişilebilir adı (çalışma noktası değerleriyle doldurulmuş cümle) */
  etiket: string
  /** "m³/h" */
  birimDebi: string
  /** "Pa" */
  birimBasinc: string
}

export interface FanEgriProps {
  /** Her kademenin basınç-debi noktaları `[debi, basınç]` (sıralanmaz varsayılmaz, burada kopyalanıp sıralanır) */
  kademeler: ReadonlyArray<ReadonlyArray<EgriNokta>>
  /** Vurgulanan (seçili) kademe sırası */
  secili: number
  /** İhtiyaç: debi (m³/h) ve hat direnci (Pa) */
  Q: number
  P: number
  /** Seçili kademenin çalışma noktası (`kesisim` sonucu); yoksa çizilmez */
  calisma: { q: number; p: number | null } | null
  /** Uygun aralığın üst oranı (r ≤ UST, varsayılan 1,3) */
  ust?: number
  /** 128×64 küçük kart (ızgarasız, eksen yazısız) */
  kucuk?: boolean
  /** Büyük modun yüksekliği, px (varsayılan 190) */
  boy?: number
  fmt: (x: number | null | undefined, ondalik?: number) => string
  metin: FanEgriMetin
}

const nice = (m: number): number => {
  if (!(m > 0)) return 1
  const r = m / 5, p = Math.pow(10, Math.floor(Math.log10(r))), f = r / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
}

/** Eksen yazısının tahmini eni, px (`--size-overline` 13 px, eş genişlikli rakam; biraz geniş tutulur). */
const yaziEni = (t: string): number => [...t].reduce((w, c) => w + ('.,/ \u00A0'.includes(c) ? 4 : c === 'm' ? 12 : c === '³' ? 5.5 : 8), 0)
/** İki eksen yazısı arasında en az boşluk, px. */
const YAZI_ARASI = 8

const YAZI = { fontSize: 'var(--size-overline)', fill: 'hsl(var(--text-body))' } as const

export function FanEgri({ kademeler, secili, Q, P, calisma, ust = 1.3, kucuk, boy = 190, fmt, metin }: FanEgriProps) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const [w0, setW] = React.useState(kucuk ? 128 : 330)
  React.useLayoutEffect(() => {
    if (kucuk) return
    const el = ref.current
    if (!el) return
    const oku = () => setW(Math.max(200, Math.round(el.clientWidth)))
    oku()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(oku)
    ro.observe(el)
    return () => ro.disconnect()
  }, [kucuk])
  const K = kademeler.map((k) => k.slice().sort((a, b) => a[0] - b[0]))
  const sec = K[secili]
  if (!sec || sec.length < 2 || !(Q > 0) || !(P >= 0) || !Number.isFinite(Q) || !Number.isFinite(P)) return null
  const W = kucuk ? 128 : w0, H = kucuk ? 64 : boy, mR = kucuk ? 4 : 10, mT = kucuk ? 5 : 22, mB = kucuk ? 3 : 24
  let mL = kucuk ? 2 : 38
  let qM = Math.max(...K.map((k) => k[k.length - 1]?.[0] ?? 0), Q * 1.35), pM = Math.max(...K.map((k) => Math.max(0, ...k.map((p) => p[1]))), P * 1.15)
  const sx = nice(qM), sp = nice(pM)
  if (!kucuk) { qM = Math.ceil(qM / sx) * sx; pM = Math.ceil(pM / sp) * sp; if (pM >= 1000) mL = 46 }
  const X = (q: number) => mL + q / qM * (W - mL - mR), Y = (p: number) => mT + (1 - p / pM) * (H - mT - mB)
  const yol = (L: ReadonlyArray<EgriNokta>) => L.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(Math.max(0, p[1])).toFixed(1)).join('')
  const sis: EgriNokta[] = []
  for (let i = 0; i <= 40; i++) { const q = qM * i / 40, p = P * (q / Q) * (q / Q); if (p > pM) break; sis.push([q, p]) }
  const iz = (M: number, a: number): number[] => { const L: number[] = []; for (let v = 0; v <= M + 1e-9; v += a) L.push(v); return L }
  const xi = iz(qM, sx), yi = iz(pM, sp)
  /* Alt eksen (TSR-341): sayı, aynı satırın sağ ucundaki birime de komşu sayıya da değmez; dar kapta büyük sayılar seyrelir. */
  const birimSol = W - mR - yaziEni(metin.birimDebi) - YAZI_ARASI, enGenis = Math.max(...xi.map((v) => yaziEni(fmt(v)))) + YAZI_ARASI
  const xAdim = Math.max(xi.length < 6 ? 1 : 2, Math.ceil(enGenis / (X(sx) - X(0))))
  const nok = calisma && calisma.p != null ? { q: calisma.q, p: calisma.p } : null
  const etiketler = (
    <>
      {yi.filter((_v, i) => yi.length < 7 || i % 2 === 0).map((v) => (
        <g key={'y' + v}>
          <line x1={mL} x2={W - mR} y1={Y(v)} y2={Y(v)} stroke="hsl(var(--border-row))" />
          <text x={mL - 6} y={Y(v) + 4} textAnchor="end" style={YAZI}>{fmt(v)}</text>
        </g>
      ))}
      {xi.map((v, i) => (
        <g key={'x' + v}>
          <line x1={X(v)} x2={X(v)} y1={mT} y2={H - mB} stroke="hsl(var(--border-row))" />
          {i % xAdim === 0 && X(v) + yaziEni(fmt(v)) / 2 <= birimSol ? <text x={X(v)} y={H - mB + 16} textAnchor="middle" style={YAZI}>{fmt(v)}</text> : null}
        </g>
      ))}
      <text x={W - mR} y={H - 8} textAnchor="end" style={{ ...YAZI, fontWeight: 600 }}>{metin.birimDebi}</text>
      <text x="2" y={10} style={{ ...YAZI, fontWeight: 600 }}>{metin.birimBasinc}</text>
    </>
  )
  return (
    <span
      ref={ref}
      style={kucuk
        ? { flex: 'none', borderRadius: 'var(--radius-kart-panel)', background: 'hsl(var(--surface-card))' }
        : { display: 'block', minWidth: 0 }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={metin.etiket} style={{ display: 'block', fontFamily: 'var(--font-sans)', fontVariantNumeric: 'tabular-nums' }}>
        <rect x={X(Q)} y={mT} width={Math.max(0, X(Math.min(qM, Q * ust)) - X(Q))} height={H - mT - mB} fill="hsl(var(--p2-tint))" />
        {kucuk ? <line x1={mL} x2={W - mR} y1={H - mB} y2={H - mB} stroke="hsl(var(--border-hairline))" /> : etiketler}
        {K.map((k, i) => (i === secili ? null : <path key={i} d={yol(k)} fill="none" stroke="hsl(var(--border-control))" strokeWidth="1.5" strokeLinejoin="round" />))}
        <path d={yol(sec)} fill="none" stroke="hsl(var(--primary-navy))" strokeWidth={kucuk ? 2 : 2.5} strokeLinecap="round" strokeLinejoin="round" />
        <path d={yol(sis)} fill="none" stroke="hsl(var(--text-body))" strokeWidth={kucuk ? 1.1 : 1.5} strokeDasharray={kucuk ? '3 3' : '5 5'} />
        <circle cx={X(Q)} cy={Y(P)} r={kucuk ? 3 : 5} fill="hsl(var(--surface-card))" stroke="hsl(var(--primary-navy))" strokeWidth="2" />
        {nok ? (
          <>
            {kucuk ? null : <circle cx={X(nok.q)} cy={Y(nok.p)} r="11" fill="hsl(var(--action-terracotta) / 0.18)" />}
            <circle cx={X(nok.q)} cy={Y(nok.p)} r={kucuk ? 4 : 6} fill="hsl(var(--action-terracotta))" stroke="hsl(var(--surface-card))" strokeWidth={kucuk ? 1.5 : 2} />
          </>
        ) : null}
      </svg>
    </span>
  )
}

export interface FanEgriIsaretMetin {
  /** "ihtiyaç" */
  ihtiyac: string
  /** "çalışma noktası" */
  calisma: string
  /** "hat direnci" (sade modda gösterilmez) */
  hatDirenci: string
  /** "uygun aralık" */
  uygunAralik: string
}

const ISARET_KAP = { display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-2) var(--bosluk-12)', fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' } as const
const ISARET_ONE = { display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', whiteSpace: 'nowrap' } as const
const NOKTA = { width: 10, height: 10, borderRadius: '50%' } as const

/** Eğri işaret listesi (çizim `Isaret`): ihtiyaç boş halka, çalışma noktası kiremit, hat direnci kesikli, uygun aralık bandı. */
export function FanEgriIsaret({ metin, sade }: { metin: FanEgriIsaretMetin; sade?: boolean }) {
  return (
    <span style={ISARET_KAP}>
      <span style={ISARET_ONE}><i style={{ ...NOKTA, border: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))' }} />{metin.ihtiyac}</span>
      <span style={ISARET_ONE}><i style={{ ...NOKTA, background: 'hsl(var(--action-terracotta))' }} />{metin.calisma}</span>
      {sade ? null : <span style={ISARET_ONE}><i style={{ height: 0, width: 14, borderTop: 'var(--cizgi-kalin) dashed hsl(var(--text-body))' }} />{metin.hatDirenci}</span>}
      <span style={ISARET_ONE}><i style={{ ...NOKTA, borderRadius: 3, background: 'hsl(var(--p2-tint))', border: 'var(--cizgi-ince) solid hsl(var(--border-control))' }} />{metin.uygunAralik}</span>
    </span>
  )
}
