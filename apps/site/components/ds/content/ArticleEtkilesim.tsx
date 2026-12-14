'use client'

import React from 'react'
import { Button } from '../button/Button'
import { guvenliAdres } from '../listing/guvenliAdres'
import { ImageViewer } from '../photo/ImageViewer'
import { GoruntuBaglam, type GoruntuAc } from '../shell/KiyasBaglam'
import { Chip } from '../surface/Chip'
import type { ArticleBlok } from './ArticleBody'
import { BASLIK_STILI, KUCUK_STILI, Ref, type VhAdres } from './satirIci'

/* Yazı gövdesinin etkileşimli blokları (S5): ayar (çip + kaydırıcı + çubuklar) · cetvel (20–50 dB) · yol (3 ses yolu) · kontrol listesi · şema görseli. */
type Metin = Record<string, string | null> | undefined
interface BlokProps {
  k: ArticleBlok
  metin?: Metin
  vhAdres?: VhAdres
}

const yazi = (metin: Metin, k: string, v: Record<string, string | number> = {}): string => {
  let s = metin && metin[k]
  if (s == null) return metin && Object.keys(metin).length ? '⟦' + k + '⟧' : ''
  for (const x in v) s = s.split('{' + x + '}').join(String(v[x]))
  return s
}
const doldur = (s: string | undefined, v: Record<string, string>): string => {
  let r = s || ''
  for (const x in v) r = r.split('{' + x + '}').join(v[x] ?? '')
  return r
}
const num = (x: unknown) => parseFloat(String(x).replace(',', '.'))
const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('tr-TR', { maximumFractionDigits: 1 })

const KUTU: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', padding: 'var(--space-card)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)' }

function Cipler({ liste, secili, onSec, etiket }: { liste: string[]; secili: number; onSec: (i: number) => void; etiket?: string }) {
  return (
    <div role="group" aria-label={etiket} style={{ display: 'flex', gap: 'var(--bosluk-8)', overflowX: 'auto', scrollbarWidth: 'none' }}>
      {liste.map((x, i) => <Chip key={i} secili={i === secili} onClick={() => onSec(i)}>{x}</Chip>)}
    </div>
  )
}

function Cubuk({ ad, w, v, renk }: { ad: React.ReactNode; w: string; v: string; renk: string }) {
  return (
    <span style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: 'var(--bosluk-4) var(--bosluk-12)', alignItems: 'center' }}>
      <span style={KUCUK_STILI}>{ad}</span>
      <b style={{ fontSize: 'var(--size-caption)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{v}</b>
      <span style={{ gridColumn: '1 / -1', height: '8px', borderRadius: '99px', background: 'hsl(var(--surface-inset))', overflow: 'hidden' }}>
        <span style={{ display: 'block', width: w, height: '100%', borderRadius: 'inherit', background: renk, transition: 'width var(--hareket-normal) var(--hareket-egri)' }}></span>
      </span>
    </span>
  )
}

function Buyut({ onClick, etiket }: { onClick: () => void; etiket: string }) {
  return (
    <Button tur="ikon" type="button" onClick={onClick} aria-label={etiket} title={etiket} style={{ position: 'absolute', top: 'var(--bosluk-8)', right: 'var(--bosluk-8)', width: 'var(--hedef-min)', height: 'var(--hedef-min)', display: 'grid', placeItems: 'center', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', cursor: 'pointer', padding: 0 }}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" /></svg>
    </Button>
  )
}

/** Tam ekran tek kaynak: kabuktaki ImageViewer; kabuk yoksa yerinde ImageViewer. */
function useTam(metin: Metin): [(x: GoruntuAc) => void, React.ReactNode] {
  const GB = React.useContext(GoruntuBaglam)
  const [o, setO] = React.useState<GoruntuAc | null>(null)
  const ac = (x: GoruntuAc) => (GB ? GB.ac(x) : setO(x))
  return [ac, GB ? null : <ImageViewer {...(o || { gorseller: [] })} acik={!!o} onKapat={() => setO(null)} metin={metin} />]
}

export function Gorsel({ k, metin, vhAdres }: BlokProps) {
  const [ac, yer] = useTam(metin)
  const src = guvenliAdres(k.src)
  if (!src) return null
  const buyutAd = yazi(metin, 't.buyut')
  const goster = () => ac({ gorseller: [{ src, alt: k.alt || '' }], baslik: k.baslik })
  return (
    <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <div style={{ position: 'relative', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'hsl(var(--surface-card))', overflow: 'hidden' }}>
        <Button tur="ikon" type="button" onClick={goster} aria-label={buyutAd + (k.alt ? ': ' + k.alt : '')} style={{ display: 'block', width: '100%', padding: 0, border: 0, background: 'transparent', cursor: 'zoom-in' }}>
          <img src={src} alt={k.alt || ''} style={{ display: 'block', width: '100%', height: 'auto' }} />
        </Button>
        <Buyut onClick={goster} etiket={buyutAd} />
      </div>
      {k.baslik ? <figcaption style={KUCUK_STILI}><Ref x={k.baslik} vhAdres={vhAdres} /></figcaption> : null}
      {yer}
    </figure>
  )
}

export function Ayar({ k, vhAdres }: BlokProps) {
  const R = k.s || []
  const [ix, setIx] = React.useState(0)
  const r = R[ix]
  const ilk = R[0]
  if (!r || !ilk) return null
  const mx = [1, 2, 3].map((c) => Math.max(...R.map((x) => num(x[c]))))
  const RN = ['hsl(var(--primary-navy))', 'hsl(var(--brand-cyan-ink))', 'hsl(var(--brand-cyan))']
  const etk = k.etk || (k.b || []).slice(1)
  const birim = k.birim || ['', '', '']
  const fark = (c: number) => f1(num(r[c]) - num(ilk[c]))
  const sonuc = ix ? doldur(k.fark, { ad: ilk[0] ?? '', d: fark(1), u: fark(2), g: fark(3) }) : k.ilk
  const secimAdi = (k.b || [])[0] || k.baslik
  return (
    <div style={KUTU}>
      {k.baslik ? <h3 style={BASLIK_STILI}>{k.baslik}</h3> : null}
      <Cipler liste={R.map((x) => x[0] ?? '')} secili={ix} onSec={setIx} etiket={secimAdi} />
      <input type="range" min={0} max={R.length - 1} step={1} value={ix} onChange={(e) => setIx(Number(e.target.value))} aria-label={secimAdi} aria-valuetext={r[0]} style={{ width: '100%', height: 'var(--hedef-min)', margin: 0, accentColor: 'hsl(var(--primary-navy))', touchAction: 'pan-y' }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>
        {[1, 2, 3].map((c, ci) => (r[c] != null ? <Cubuk key={c} ad={etk[ci]} w={(num(r[c]) / (mx[ci] ?? 1) * 100).toFixed(1) + '%'} v={r[c] + ' ' + (birim[ci] || '')} renk={RN[ci] ?? ''} /> : null))}
      </div>
      {sonuc ? <span style={KUCUK_STILI}><Ref x={sonuc} vhAdres={vhAdres} /></span> : null}
    </div>
  )
}

export function Cetvel({ k, vhAdres }: BlokProps) {
  const R = k.s || []
  const [ix, setIx] = React.useState(0)
  const r = R[ix]
  if (!r) return null
  const C = num(r[2]), D = num(r[3])
  const who = Array.isArray(k.who) && k.who.includes(ix)
  const pos = (v: number) => Math.max(0, Math.min(100, (v - 20) / 30 * 100))
  const tx = (p: number) => (p < 10 ? 'translateX(0)' : p > 90 ? 'translateX(-100%)' : 'translateX(-50%)')
  const SN = [(k.b || [])[2] || 'C', (k.b || [])[3] || 'D']
  const isaretler: Array<{ v: number; sira: number; et: string; renk: string; kesik?: boolean }> = [
    { v: C, sira: 0, et: SN[0] + ' · ' + r[2], renk: 'hsl(var(--primary-navy))' },
    { v: D, sira: 1, et: SN[1] + ' · ' + r[3], renk: 'hsl(var(--brand-cyan-ink))' },
    ...(who ? (k.whoIsaret || []).map((w) => ({ v: w.db, sira: 2, et: w.ad, renk: 'hsl(var(--text-body))', kesik: true })) : []),
  ]
  return (
    <div style={KUTU}>
      {k.baslik ? <h3 style={BASLIK_STILI}>{k.baslik}</h3> : null}
      <Cipler liste={R.map((x) => x[0] ?? '')} secili={ix} onSec={setIx} etiket={(k.b || [])[0] || k.baslik} />
      <div aria-hidden="true" style={{ position: 'relative', height: '150px', margin: '0 var(--bosluk-4)' }}>
        {isaretler.map((m, i) => {
          const p = pos(m.v)
          return (
            <React.Fragment key={i}>
              <span style={{ position: 'absolute', left: p + '%', top: m.sira * 30 + 'px', transform: tx(p), fontSize: 'var(--size-overline)', fontWeight: 600, color: m.renk, whiteSpace: 'nowrap' }}>{m.et}</span>
              <span style={{ position: 'absolute', left: p + '%', top: m.sira * 30 + 20 + 'px', bottom: '30px', borderLeft: '2px ' + (m.kesik ? 'dashed' : 'solid') + ' ' + m.renk, transition: 'left var(--hareket-normal) var(--hareket-egri)' }}></span>
            </React.Fragment>
          )
        })}
        <span style={{ position: 'absolute', left: 0, right: 0, bottom: '24px', height: '6px', borderRadius: '99px', background: 'linear-gradient(90deg, hsl(var(--surface-inset)), hsl(var(--border-control)))' }}></span>
        {[20, 25, 30, 35, 40, 45, 50].map((v) => <span key={v} style={{ position: 'absolute', left: pos(v) + '%', bottom: 0, transform: tx(pos(v)), fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{v + ' dB'}</span>)}
      </div>
      <span style={KUCUK_STILI}><Ref x={r[0] + ' · ' + r[1] + ' · ' + SN[0] + ' ' + r[2] + ' · ' + SN[1] + ' ' + r[3] + (k.kaynak ? ' ' + k.kaynak : '')} vhAdres={vhAdres} /></span>
      {who && k.whoNot ? <span style={KUCUK_STILI}><Ref x={k.whoNot} vhAdres={vhAdres} /></span> : null}
      {k.uyari ? <span style={{ ...KUCUK_STILI, color: 'hsl(var(--text-strong))' }}><Ref x={k.uyari} vhAdres={vhAdres} /></span> : null}
    </div>
  )
}

const NOKTA_YERI: Record<string, [string, string]> = { emis: ['7%', '50%'], govde: ['26%', '17%'], ufleme: ['88%', '50%'] }

export function Yol({ k, kesit, metin, vhAdres }: BlokProps & { kesit?: string }) {
  const [ac, yer] = useTam(metin)
  const O = k.ogeler || []
  const KD = k.kademeler || []
  const [sel, setSel] = React.useState((O.find((x) => x.id === 'ufleme') || O[0])?.id)
  const [ki, setKi] = React.useState(Math.max(0, KD.length - 1))
  const cur = O.find((x) => x.id === sel) || O[0]
  if (!cur) return null
  const mx = Math.max(1, ...O.flatMap((x) => x.lp || []))
  const g = guvenliAdres(k.kesit || kesit)
  const debi = k.debi || []
  const lp = cur.lp || []
  const curIlk = lp[0], curSon = lp[lp.length - 1]
  return (
    <div style={KUTU}>
      {k.baslik ? <h3 style={BASLIK_STILI}>{k.baslik}</h3> : null}
      {g ? (
        <div style={{ position: 'relative', borderRadius: 'var(--radius-kucuk)', background: 'var(--foto-sahne-zemin)', overflow: 'hidden' }}>
          <img src={g} alt={k.kesitAd || ''} style={{ display: 'block', width: '100%', height: 'auto', mixBlendMode: 'multiply' }} />
          {metin ? <Buyut onClick={() => ac({ gorseller: [{ src: g, alt: k.kesitAd || '' }], baslik: k.kesitAd || k.baslik })} etiket={yazi(metin, 't.buyut')} /> : null}
          {O.map((x) => {
            const on = x.id === cur.id
            const n = NOKTA_YERI[x.id ?? ''] ?? NOKTA_YERI.emis ?? ['7%', '50%']
            return <button key={x.id} type="button" aria-pressed={on} onClick={() => setSel(x.id)} style={{ position: 'absolute', left: n[0], top: n[1], transform: 'translate(-50%,-50%)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', borderRadius: '99px', border: '2px solid ' + (on ? 'hsl(var(--surface-card))' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, boxShadow: 'var(--shadow-kart-hover)', cursor: 'pointer' }}>{x.ad}</button>
          })}
        </div>
      ) : null}
      <Cipler liste={KD} secili={ki} onSec={setKi} etiket={k.kademeAd} />
      {debi.length ? <Cubuk ad={k.debiAd || ''} w={(num(debi[ki]) / Math.max(...debi.map(num)) * 100).toFixed(1) + '%'} v={debi[ki] + ' ' + (k.debiBirim || '')} renk="hsl(var(--brand-cyan-ink))" /> : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 'var(--bosluk-8)' }}>
        {O.map((x) => {
          const on = x.id === cur.id
          const v = x.lp?.[ki] ?? 0
          return (
            <button key={x.id} type="button" aria-pressed={on} onClick={() => setSel(x.id)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', padding: 'var(--bosluk-12)', textAlign: 'left', borderRadius: 'var(--radius-kucuk)', border: (on ? '2px' : '1px') + ' solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))'), background: 'hsl(var(--surface-card))', font: 'inherit', cursor: 'pointer' }}>
              <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: 'var(--track-overline, 0.08em)', color: 'hsl(var(--text-body))' }}>{x.kat}</span>
              <Cubuk ad={x.ad} w={(v / mx * 100).toFixed(1) + '%'} v={f1(v) + ' dB(A)'} renk={on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'} />
            </button>
          )
        })}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>
        <b style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>{cur.ad + ' · ' + (cur.kat || '')}</b>
        <span style={KUCUK_STILI}><Ref x={cur.tanim} vhAdres={vhAdres} /></span>
        {curIlk != null && curSon != null ? <span style={KUCUK_STILI}>{cur.ad + ': ' + f1(curIlk) + ' dB(A) · ' + KD[0] + ' → ' + f1(curSon) + ' dB(A) · ' + KD[KD.length - 1]}</span> : null}
      </div>
      {k.olcum ? <span style={{ ...KUCUK_STILI, fontSize: 'var(--size-overline)' }}><Ref x={k.olcum} vhAdres={vhAdres} /></span> : null}
      {yer}
    </div>
  )
}

export function Kontrol({ k, metin, vhAdres }: BlokProps) {
  const L = k.li || []
  const [dn, setDn] = React.useState<Record<number, boolean>>({})
  const n = L.filter((_, i) => dn[i]).length
  return (
    <div style={{ ...KUTU, gap: 0, padding: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-12) var(--bosluk-14)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
        <span aria-hidden="true" style={{ flex: 1, height: '6px', borderRadius: '99px', background: 'hsl(var(--surface-inset))', overflow: 'hidden' }}>
          <span style={{ display: 'block', height: '100%', width: (L.length ? n / L.length * 100 : 0) + '%', background: 'hsl(var(--primary-navy))', transition: 'width var(--hareket-normal) var(--hareket-egri)' }}></span>
        </span>
        <b aria-live="polite" style={{ fontSize: 'var(--size-caption)', fontVariantNumeric: 'tabular-nums' }}>{yazi(metin, 'ds.kl-tamam', { n, N: L.length })}</b>
        {n ? <button data-ds-ozel="baglanti" type="button" onClick={() => setDn({})} style={{ minHeight: 'var(--hedef-min)', border: 0, background: 'transparent', font: 'inherit', fontSize: 'var(--size-caption)', color: 'hsl(var(--primary-navy))', textDecoration: 'underline', cursor: 'pointer' }}>{yazi(metin, 't.temizle')}</button> : null}
      </div>
      {L.map((it, i) => {
        const [bas, x] = Array.isArray(it) ? it : ['', typeof it === 'string' ? it : it.x]
        const on = !!dn[i]
        return (
          <label key={i} style={{ display: 'grid', gridTemplateColumns: '24px minmax(0,1fr)', gap: 'var(--bosluk-12)', alignItems: 'start', padding: 'var(--bosluk-12) var(--bosluk-14)', borderTop: i ? 'var(--cizgi-ince) solid hsl(var(--border-row))' : 0, cursor: 'pointer', minHeight: 'var(--hedef-min)', boxSizing: 'border-box' }}>
            <input type="checkbox" checked={on} onChange={() => setDn((d) => ({ ...d, [i]: !d[i] }))} style={{ width: '22px', height: '22px', margin: '1px 0 0', accentColor: 'hsl(var(--primary-navy))' }} />
            <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: on ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))' }}>
              {bas ? <b style={{ color: 'hsl(var(--text-strong))' }}>{bas + ' '}</b> : null}
              <Ref x={x} vhAdres={vhAdres} />
            </span>
          </label>
        )
      })}
    </div>
  )
}
