'use client'

import React from 'react'
import { guvenliAdres, guvenliGorselCss } from '../listing/guvenliAdres'
import { ucusHedefi } from '../shell/KiyasBaglam'
import { tarayiciyaBirak } from './kartBaglanti'

/* HomeHero — ana sayfa üst sahnesi: ürün grupları yarım çemberde döner; öndeki grubun adı, sırası, üç ürün türü; "Teklif iste" (tek dolu kiremit, K5) + "İncele →".
 * Masaüstü 500 px sürüklenir (170 px = bir grup), 4 sn'de bir döner; mobil 420 px, parmakla döner, görünür olduktan 2 sn sonra bir adım, sonra 6 sn'de bir.
 * Üstüne gelince ya da odak içerideyken dönmez; "hareketi azalt"ta dönmez, perde ve uçuş yok. Açılış perdesi salt CSS'tir (JS'siz de açılır).
 * Metin `metin`den; grup adı ve türler veriden. Sayfa geneline kural yazmaz. */
export interface HomeHeroUrun {
  id: string
  ad: string
  /** Sahnedeki görsel (zeminsiz PNG). */
  foto: string
  /** İlk üç ürün türü adı. */
  alt?: string[]
  /** Başlıktaki vurgulu sözcük; verilmezse sözlükten ds.sahne-kelime-<id>. */
  kelime?: string
  /** Uçuş geçişinin hedefi: header'da bu yazıyı taşıyan bağlantı. */
  kisaAd?: string
  olcek?: number
  hava?: number
  golge?: [number, number]
  /** Grup sayfası; verilirse "İncele" gerçek bağlantıdır (sunucudan da verilebilir). */
  href?: string
  /** Öndeki gruba ya da "İncele"ye basınca (geçişten sonra). */
  onAc?: (id: string) => void
}
export interface HomeHeroProps {
  urunler: HomeHeroUrun[]
  kip?: 'teklif' | 'satis'
  onTeklif?: () => void
  /** Teklif (satışta sepet) sayfası; verilirse düğme bağlantıdır. */
  teklifHref?: string
  mobil?: boolean
  metin?: Record<string, string | null>
  style?: React.CSSProperties
}

const T = (v: string, a?: string | number) => 'hsl(var(' + v + ')' + (a != null ? ' / ' + a : '') + ')'
const SAHNE_CSS =
  '[data-vh-sahne] [data-sahne-urun]:hover{background:transparent !important}' +
  '@keyframes vhPerdeSol{to{transform:translateX(-101%)}}@keyframes vhPerdeSag{to{transform:translateX(101%)}}' +
  '[data-vh-perde]{animation:1100ms cubic-bezier(.7,0,.2,1) 400ms forwards}[data-vh-perde="sol"]{animation-name:vhPerdeSol}[data-vh-perde="sag"]{animation-name:vhPerdeSag}' +
  '@media (prefers-reduced-motion:reduce){[data-vh-perde]{display:none}}'
const yumus = (t: number) => t * t * (3 - 2 * t)
const rel = (i: number, f: number, n: number) => { let x = ((i - f) % n + n) % n; if (x > n / 2) x -= n; return x }

/** Çember üzerindeki yer: konum, ölçek, saydamlık, bulanıklık, gölge. */
function yer(dd: number, n: number, mob: boolean, komsu: number, kendi: boolean) {
  const th = dd / n * Math.PI * 2, sn = Math.sin(th), dep = (Math.cos(th) + 1) / 2, rx = 36, cx = mob ? 50 : 59
  const sc = (mob ? 0.62 * (0.22 + 0.78 * dep * dep) : 0.84 * (0.32 + 0.68 * dep)) * (1 - 0.38 * yumus(Math.min(1, Math.abs(dd))) * Math.max(mob ? komsu : 0, kendi ? 1 : 0))
  const gizli = mob && Math.abs(dd) > 1.6, xp = cx + rx * sn, kenar = mob ? 1 : Math.max(0, Math.min(1, (99 - xp) / 5))
  return {
    x: xp.toFixed(2) + '%',
    y: Math.round((mob ? 120 : 64) + (1 - dep) * (mob ? 40 : 74)) + 'px',
    donus: 'perspective(900px) rotateY(' + (-sn * 38).toFixed(1) + 'deg)',
    olcek: sc,
    op: gizli ? '0' : ((0.3 + 0.7 * dep) * kenar).toFixed(2),
    z: Math.round(dep * 100),
    vis: gizli ? 'hidden' as const : 'visible' as const,
    fl: dep < 0.55 ? 'blur(' + ((0.55 - dep) * 3).toFixed(1) + 'px) saturate(' + (0.6 + dep).toFixed(2) + ')' : 'none',
    gol: (0.08 + 0.26 * dep * dep).toFixed(2),
    gol2: (0.06 + 0.24 * dep * dep).toFixed(2),
  }
}

const SORGU = '(prefers-reduced-motion: reduce)'
const hareketAbone = (f: () => void) => {
  const q = window.matchMedia?.(SORGU)
  q?.addEventListener('change', f)
  return () => q?.removeEventListener('change', f)
}
const hareketOku = () => !!window.matchMedia?.(SORGU).matches

/** Uçuşun ikinci yarısını PageCover okur. */
const ucusYaz = (foto: string, ad: string) => { try { sessionStorage.setItem('vh-ucus', JSON.stringify({ foto, ad, t: Date.now() })) } catch { /* yoksay */ } }

type Durum = { dI: number; dF: number | null; dDur: boolean; dmI: number; dmF: number | null; gec: string | null }
type Ic = {
  drag: { x: number; f: number; mv: boolean; el: Element; id: number } | null
  dragM: { x: number; y: number; f: number; yon: 'x' | 'y' | null } | null
  sonEl: number
  yut: boolean
  fare: boolean
  odakta: boolean
  gecT: ReturnType<typeof setTimeout> | undefined
  yutT: ReturnType<typeof setTimeout> | undefined
  klon: HTMLElement | null
  olu: boolean
}

export function HomeHero({ urunler = [], kip = 'teklif', onTeklif, teklifHref, mobil = false, metin, style }: HomeHeroProps) {
  const M = (k: string): string => { const s = metin && metin[k]; return s == null ? (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* sözlük yüklenirken boş */ : s }
  const G = urunler
  const n = G.length || 1
  const azalt = React.useSyncExternalStore(hareketAbone, hareketOku, () => false)
  const [s, setS] = React.useState<Durum>({ dI: 0, dF: null, dDur: false, dmI: 0, dmF: null, gec: null })
  const [surukle, setSurukle] = React.useState(false)
  const sR = React.useRef(s)
  React.useLayoutEffect(() => { sR.current = s }, [s])
  const set = (x: Partial<Durum>) => setS((o) => ({ ...o, ...x }))
  const R = React.useRef<Ic>({ drag: null, dragM: null, sonEl: 0, yut: false, fare: false, odakta: false, gecT: undefined, yutT: undefined, klon: null, olu: false })

  React.useEffect(() => {
    const r = R.current
    r.olu = false
    const birak = () => { r.drag = null; setSurukle(false) }
    window.addEventListener('pointerup', birak)
    return () => {
      r.olu = true
      window.removeEventListener('pointerup', birak)
      clearTimeout(r.gecT)
      clearTimeout(r.yutT)
      r.klon?.remove()
    }
  }, [])

  /* kendiliğinden dönme ve yumuşak geçiş; hareketi azaltta hiçbiri kurulmaz */
  React.useEffect(() => {
    if (azalt || n < 2) return
    const r = R.current
    let tik = 0
    let gorT: number | null = null
    let tur = false
    let adimT = 0
    const yak = (f: number | null, t: number) => { if (f == null) return t; let d = ((t - f) % n + n) % n; if (d > n / 2) d -= n; return Math.abs(d) < 0.004 ? t : ((f + d * 0.09) % n + n) % n }
    const orb = setInterval(() => {
      const o = sR.current
      const a = r.drag ? o.dF : yak(o.dF, o.dI)
      const b = r.dragM ? o.dmF : yak(o.dmF, o.dmI)
      if (a !== o.dF || b !== o.dmF) setS((y) => ({ ...y, dF: a, dmF: b }))
    }, 16)
    const iv = setInterval(() => {
      const o = sR.current
      tik++
      if (mobil) {
        const now = Date.now()
        if (r.fare || r.odakta || o.gec) return
        if (gorT == null) { if (tik * 40 >= 1500 && !document.querySelector('[data-vh-acilis]')) gorT = now; return }
        if (!tur) { if (now - gorT >= 2000) { tur = true; adimT = now; if (!r.sonEl) setS((y) => ({ ...y, dmI: (y.dmI + 1) % n })) } return }
        if (now - adimT >= 6000 && now - r.sonEl > 6000) { adimT = now; setS((y) => ({ ...y, dmI: (y.dmI + 1) % n })) }
        return
      }
      if (tik % 100 !== 0 || r.drag || o.gec || r.fare || r.odakta) return
      if (!o.dDur) setS((y) => ({ ...y, dI: (y.dI + 1) % n }))
      else if (Date.now() - r.sonEl > 6000) setS((y) => ({ ...y, dDur: false }))
    }, 40)
    return () => { clearInterval(orb); clearInterval(iv) }
  }, [azalt, mobil, n])

  const ilk = G[0]
  if (!ilk) return null

  /* geçiş: fotoğraf header'daki grup simgesine uçar, sonra onAc */
  const git = (g: HomeHeroUrun, kaynak: Element | null) => {
    const r = R.current
    const { onAc } = g
    const ad = g.kisaAd || g.ad
    if (sR.current.gec) return
    if (!onAc) {
      const adres = guvenliAdres(g.href)
      if (adres) { ucusYaz(g.foto, ad); window.location.assign(adres) }
      return
    }
    const bitir = () => {
      if (r.olu) return
      ucusYaz(g.foto, ad)
      onAc(g.id)
      r.gecT = setTimeout(() => set({ gec: null }), 400)
    }
    set({ gec: g.id })
    clearTimeout(r.gecT)
    let kac = 0
    try { kac = Number(sessionStorage.getItem('vh-sahne-gec') || 0); sessionStorage.setItem('vh-sahne-gec', String(kac + 1)) } catch { /* yoksay */ }
    if (azalt) { onAc(g.id); r.gecT = setTimeout(() => set({ gec: null }), 50); return }
    const img = kaynak?.querySelector('[data-sahne-foto]') ?? null
    const k = document.createElement('div')
    if (!img || typeof k.animate !== 'function') { r.gecT = setTimeout(bitir, 500); return }
    const kisa = kac >= 1
    const b = img.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight
    const t = ucusHedefi(ad, 'urunler') || { left: vw / 2 - 12, top: 8, width: 24, height: 24 }
    Object.assign(k.style, { position: 'fixed', left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', backgroundImage: guvenliGorselCss(g.foto), backgroundPosition: 'center', backgroundSize: 'contain', backgroundRepeat: 'no-repeat', zIndex: '9999', pointerEvents: 'none', transformOrigin: '50% 50%', filter: 'drop-shadow(0 var(--bosluk-18) var(--bosluk-24) ' + T('--text-strong', '.22') + ')' })
    r.klon = k
    document.body.appendChild(k)
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2, mx = vw / 2, my = Math.min(vh * 0.5, cy), S = 1.3
    const son = 'translate(' + (t.left + t.width / 2 - cx) + 'px,' + (t.top + t.height / 2 - cy) + 'px) scale(' + Math.max(t.width, t.height) / Math.max(b.width, b.height, 1) + ')'
    const orta = 'translate(' + (mx - cx) + 'px,' + (my - cy) + 'px) scale(' + S + ')'
    const bas = { transform: 'translate(0,0) scale(1)', opacity: 1 }
    const a = k.animate(kisa ? [bas, { transform: son, opacity: 0.35 }] : [bas, { transform: orta, opacity: 1, offset: 0.45 }, { transform: orta, opacity: 1, offset: 0.55 }, { transform: son, opacity: 0.35 }], { duration: kisa ? 480 : 820, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards' })
    a.onfinish = () => { k.remove(); r.gecT = setTimeout(bitir, kisa ? 60 : 160) }
  }

  const gd = G[s.dI] ?? ilk, gdm = G[s.dmI] ?? ilk
  const SAT = kip === 'satis'
  const tOn = M(SAT ? 'ds.sahne-on-satis' : 'ds.sahne-on-teklif'), tSon = M(SAT ? 'ds.sahne-son-satis' : 'ds.sahne-son-teklif')
  const tTeklif = SAT ? M('t.sepetim') : M('tx.teklifIsteKisa'), tIncele = M('tx.incele')
  const kel = (g: HomeHeroUrun) => g.kelime || M('ds.sahne-kelime-' + g.id)
  const sira = (i: number) => String(i + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0')
  const etiketSt: React.CSSProperties = { fontFamily: 'var(--font-sans)', fontSize: 'var(--size-overline)', letterSpacing: '0.08em', color: T('--text-body') }

  const teklif = (stil: React.CSSProperties) => {
    const adres = guvenliAdres(teklifHref)
    const s2: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', borderRadius: 'var(--radius-kart-buyuk)', background: T('--action-terracotta-deep'), color: T('--surface-card'), font: 'inherit', fontWeight: 600, textDecoration: 'none', cursor: 'pointer', whiteSpace: 'nowrap', ...stil }
    return adres
      ? <a href={adres} onClick={onTeklif ? (e) => { if (tarayiciyaBirak(e)) return; e.preventDefault(); onTeklif() } : undefined} style={s2}>{tTeklif}</a>
      : <button data-ds-ozel="ozel" type="button" onClick={() => onTeklif?.()} style={s2}>{tTeklif}</button>
  }
  const incele = (g: HomeHeroUrun, stil: React.CSSProperties) => {
    const adres = guvenliAdres(g.href)
    const s2: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', border: 'var(--cizgi-orta) solid ' + T('--primary-navy'), borderRadius: 'var(--radius-kart-buyuk)', background: T('--surface-card'), color: T('--primary-navy'), font: 'inherit', fontWeight: 600, textDecoration: 'none', cursor: 'pointer', whiteSpace: 'nowrap', ...stil }
    /* sahnedeki öndeki fotoğraf uçuşun başlangıcıdır */
    const kaynak = (e: React.MouseEvent) => e.currentTarget.closest('[data-vh-sahne]')?.querySelector(`[data-sahne-urun="${G.indexOf(g)}"]`) ?? null
    if (!adres) return <button data-ds-ozel="ozel" type="button" onClick={(e) => git(g, kaynak(e))} style={s2}>{tIncele}</button>
    return (
      <a href={adres} onClick={(e) => { if (tarayiciyaBirak(e)) return; if (!g.onAc) { ucusYaz(g.foto, g.kisaAd || g.ad); return } e.preventDefault(); git(g, kaynak(e)) }} style={s2}>{tIncele}</a>
    )
  }
  const noktalar = (sel: number, mob: boolean) => G.map((g, i) => {
    const a = i === sel
    return (
      <button key={g.id} type="button" onClick={() => { R.current.sonEl = Date.now(); set(mob ? { dmI: i, dmF: null } : { dI: i, dF: azalt ? null : s.dF, dDur: true }) }} aria-label={g.ad} aria-current={a ? 'true' : undefined} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 'var(--hedef-min)', padding: mob ? '0 3px' : '0 4px', border: 0, background: 'transparent', cursor: 'pointer' }}>
        <span style={{ display: 'block', width: a ? (mob ? '18px' : '22px') : (mob ? '6px' : '8px'), height: mob ? '6px' : '8px', borderRadius: mob ? '3px' : '4px', background: a ? T('--text-strong') : T('--border-control'), transition: 'width 200ms ease' }}></span>
      </button>
    )
  })
  const sahne = (mob: boolean, f: number, sel: number) => G.map((g, i) => {
    const pI = G.findIndex((x) => x.id === 'perde')
    const komsu = pI < 0 ? 0 : yumus(Math.max(0, 1 - Math.abs(rel(pI, f, n))))
    const o = yer(rel(i, f, n), n, mob, komsu, g.id === 'perde')
    const on = i === sel
    const hava = g.hava || 0
    const [gl, gr] = g.golge || [15, 85]
    return (
      <button
        key={g.id}
        type="button"
        data-sahne-urun={i}
        onClick={(e) => { if (on) git(g, e.currentTarget); else set(mob ? { dmI: i } : { dI: i, dDur: true }) }}
        aria-label={g.ad}
        tabIndex={mob ? (on ? 0 : -1) : undefined}
        aria-hidden={mob && !on ? true : undefined}
        style={{ position: 'absolute', left: o.x, bottom: o.y, width: mob ? 'var(--kart-min-220)' : '280px', height: mob ? '200px' : '250px', marginLeft: mob ? '-110px' : '-140px', padding: 0, border: 0, background: 'transparent', WebkitTapHighlightColor: 'transparent', cursor: 'inherit', pointerEvents: mob && !on ? 'none' : 'auto', transformOrigin: '50% 100%', transform: o.donus + ' scale(' + (o.olcek * (g.olcek || 1)).toFixed(3) + ')', opacity: s.gec ? '0' : o.op, zIndex: o.z, visibility: o.vis, filter: o.fl, transition: s.gec && s.gec !== g.id ? 'opacity 300ms ease' : 'none' }}
      >
        <span aria-hidden="true" style={mob
          ? { position: 'absolute', left: '12%', right: '12%', bottom: 'calc(-1 * var(--bosluk-8))', height: 'var(--simge-20)', borderRadius: '50%', opacity: hava ? 0.45 : 1, background: 'radial-gradient(closest-side,' + T('--text-strong', o.gol) + ',' + T('--text-strong', '0') + ')' }
          : { position: 'absolute', left: gl + '%', width: (gr - gl) + '%', bottom: (hava ? -14 - hava * 0.2 : -8) + 'px', height: hava ? '16px' : '22px', borderRadius: '50%', background: 'radial-gradient(closest-side,' + T('--text-strong', o.gol) + ',' + T('--text-strong', '0') + ')', filter: 'blur(' + (hava ? 6 : 2) + 'px)' }}></span>
        <span data-sahne-foto="" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: Math.round(mob ? hava * 1.1 : hava) + 'px', backgroundImage: guvenliGorselCss(g.foto), backgroundPosition: 'center bottom', backgroundSize: 'contain', backgroundRepeat: 'no-repeat', filter: 'drop-shadow(0 ' + (mob ? 'var(--bosluk-16) var(--bosluk-14) ' : 'var(--bosluk-12) var(--bosluk-10) ') + T('--text-strong', o.gol2) + ')' }}></span>
      </button>
    )
  })
  const perde = (
    <>
      <div aria-hidden="true" data-vh-perde="sol" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: '50%', background: T('--text-strong'), zIndex: 400, pointerEvents: 'none' }}></div>
      <div aria-hidden="true" data-vh-perde="sag" style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: '50%', background: T('--text-strong'), zIndex: 400, pointerEvents: 'none' }}></div>
    </>
  )
  const duvar = (mob: boolean) => {
    const yukseklik = mob ? '290px' : '56%'
    const cizgi = 'repeating-linear-gradient(90deg,' + T('--text-strong', '0.05') + ' 0 1px,transparent 1px ' + (mob ? '60px' : '90px') + ')'
    const kat: React.CSSProperties[] = [
      { left: 0, right: 0, top: 0, height: yukseklik, background: 'linear-gradient(180deg,' + T('--sahne-ton-6') + ' 0%,' + T('--sahne-ton-7') + ' 70%,' + T('--sahne-ton-8') + ' 100%)' },
      { left: 0, right: 0, top: 0, height: yukseklik, background: 'radial-gradient(34% 120% at ' + (mob ? '50%' : '59%') + ' 0%,' + T('--surface-card', '0.95') + ' 0%,' + T('--surface-card', '0') + ' 72%)' },
      { left: 0, right: 0, top: 'calc(' + yukseklik + ' - 46px)', height: '92px', background: 'linear-gradient(180deg,' + T('--sahne-ton-8', '0') + ' 0%,' + T('--sahne-ton-9') + ' 50%,' + T('--sahne-ton-9', '0') + ' 100%)' },
      { top: 0, bottom: 0, left: 0, width: mob ? '5%' : '6%', transformOrigin: '0 50%', transform: 'perspective(900px) rotateY(58deg)', background: 'linear-gradient(90deg,' + T('--sahne-ton-4') + ' 0%,' + T('--sahne-ton-5') + ' 100%)' },
      { top: 0, bottom: 0, right: 0, width: mob ? '5%' : '6%', transformOrigin: '100% 50%', transform: 'perspective(900px) rotateY(-58deg)', background: 'linear-gradient(270deg,' + T('--sahne-ton-4') + ' 0%,' + T('--sahne-ton-5') + ' 100%)' },
      { left: 0, right: 0, top: 0, height: 'var(--bosluk-18)', background: 'linear-gradient(180deg,' + T('--sahne-ton-10') + ',' + T('--sahne-ton-10', '0') + ')' },
      { left: mob ? '-20%' : '-10%', right: mob ? '-20%' : '-10%', bottom: mob ? '90px' : 'calc(-1 * var(--bosluk-40))', height: mob ? '200px' : '290px', transform: 'rotateX(68deg)', transformOrigin: '50% 100%', background: cizgi + ',radial-gradient(' + (mob ? '45% 60% at 50% 40%' : '42% 60% at 62% 38%') + ',' + T('--surface-card') + ' 0%,' + T('--sahne-ton-11') + ' 70%,' + T('--sahne-ton-12') + ' 100%)' },
    ]
    return kat.map((k, i) => <div key={i} aria-hidden="true" style={{ position: 'absolute', ...k }}></div>)
  }
  const odak = {
    onFocus: () => { R.current.odakta = true },
    onBlur: (e: React.FocusEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget)) R.current.odakta = false },
  }
  const zemin = (dur: string) => 'linear-gradient(180deg,' + T('--sahne-ton-1') + ' 0%,' + T('--sahne-ton-2') + ' ' + dur + ',' + T('--sahne-ton-3') + ' 100%)'

  if (!mobil) {
    const f = azalt || s.dF == null ? s.dI : s.dF
    const pd = (e: React.PointerEvent<HTMLDivElement>) => {
      R.current.sonEl = Date.now()
      if (e.button !== 0 || (e.target as Element).closest?.('[data-sabit]')) return
      R.current.drag = { x: e.clientX, f, mv: false, el: e.currentTarget, id: e.pointerId }
      setSurukle(true)
    }
    const pm = (e: React.PointerEvent) => {
      const D = R.current.drag
      if (!D) return
      const dx = e.clientX - D.x
      if (!D.mv && Math.abs(dx) > 6) { D.mv = true; try { D.el.setPointerCapture(D.id) } catch { /* yoksay */ } set({ dDur: true }) }
      if (!D.mv) return
      const ff = ((D.f - dx / 170) % n + n) % n
      set({ dF: ff, dI: Math.round(ff) % n })
    }
    const pu = () => {
      R.current.sonEl = Date.now()
      const D = R.current.drag
      if (!D) return
      R.current.drag = null
      R.current.yut = D.mv
      setSurukle(false)
      if (D.mv) set({ dI: Math.round(sR.current.dF ?? sR.current.dI) % n })
    }
    return (
      <div
        data-vh-sahne=""
        onPointerDown={pd}
        onPointerMove={pm}
        onPointerUp={pu}
        onPointerCancel={pu}
        onMouseEnter={() => { R.current.fare = true }}
        onMouseLeave={() => { R.current.fare = false; R.current.drag = null; setSurukle(false) }}
        {...odak}
        onClickCapture={(e) => { if (R.current.yut) { R.current.yut = false; e.stopPropagation(); e.preventDefault() } }}
        style={{ position: 'relative', height: '500px', overflow: 'hidden', borderRadius: 'var(--radius-kart-buyuk)', cursor: surukle ? 'grabbing' : 'grab', userSelect: 'none', touchAction: 'pan-y', background: zemin('56%'), perspective: '1100px', ...style }}
      >
        <style>{SAHNE_CSS}</style>
        {duvar(false)}
        {sahne(false, f, s.dI)}
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 280, pointerEvents: 'none', background: 'radial-gradient(60% 70% at 50% 55%,' + T('--surface-card') + ' 0%,' + T('--sahne-ton-13') + ' 100%)', opacity: s.gec ? '0.85' : '0', transition: 'opacity 500ms ease' }}></div>
        <div data-sabit="1" style={{ opacity: s.gec ? 0 : 1, transition: 'opacity 250ms ease', textShadow: '0 0 var(--bosluk-18) ' + T('--sahne-ton-3', '0.95') + ',0 0 4px ' + T('--sahne-ton-3', '0.9'), position: 'absolute', left: 'var(--bosluk-40)', top: 'var(--bosluk-40)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', width: 'min(520px,44%)', zIndex: 200, cursor: 'auto' }}>
          <span style={etiketSt}>{sira(s.dI) + ' · ' + gd.ad}</span>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h1)', fontWeight: 'var(--weight-h1)', letterSpacing: '-0.03em', lineHeight: 1.05, color: T('--text-strong') }}>
            <span style={{ display: 'block' }}>{tOn}</span>{' '}
            <span style={{ display: 'block', whiteSpace: 'nowrap', color: T('--primary-navy') }}>{kel(gd)}</span>{' '}
            <span style={{ display: 'block' }}>{tSon}</span>
          </h1>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)' }}>{(gd.alt || []).slice(0, 3).map((c) => <span key={c} style={{ display: 'block', fontSize: 'var(--size-body-small)', lineHeight: 1.4, color: T('--text-body') }}>{c}</span>)}</div>
        </div>
        <div data-sabit="1" style={{ opacity: s.gec ? 0 : 1, transition: 'opacity 250ms ease', position: 'absolute', left: 'var(--bosluk-40)', bottom: 'var(--bosluk-28)', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-28)', zIndex: 200, cursor: 'auto' }}>
          <div style={{ display: 'flex', gap: 'var(--bosluk-10)' }}>
            {teklif({ minHeight: 'var(--bosluk-48)', padding: '0 var(--bosluk-24)', border: 0, fontSize: 'var(--size-body)' })}
            {incele(gd, { minHeight: 'var(--bosluk-48)', padding: '0 var(--simge-22)', fontSize: 'var(--size-body)' })}
          </div>
          <div style={{ display: 'flex', gap: 'var(--bosluk-6)' }}>{noktalar(s.dI, false)}</div>
        </div>
        {perde}
      </div>
    )
  }

  const fm = azalt || s.dmF == null ? s.dmI : s.dmF
  /* mobil sahne parmağa yapışır; dikey kaydırma sayfaya kalır */
  const ts = (e: React.TouchEvent<HTMLElement>) => {
    const t = e.touches[0]
    if (e.touches.length !== 1 || !t) { R.current.dragM = null; return }
    R.current.sonEl = Date.now()
    if ((e.target as Element).closest?.('[data-sabit]')) return
    R.current.dragM = { x: t.clientX, y: t.clientY, f: fm, yon: null }
  }
  const tm = (e: React.TouchEvent) => {
    const D = R.current.dragM, t = e.touches[0]
    if (!D || !t) return
    const dx = t.clientX - D.x, dy = t.clientY - D.y
    if (!D.yon) { if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; D.yon = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y' }
    if (D.yon !== 'x') { R.current.dragM = null; return }
    const ff = ((D.f - dx / 120) % n + n) % n
    set({ dmF: ff, ...(azalt ? { dmI: Math.round(ff) % n } : null) })
  }
  const te = () => {
    const D = R.current.dragM
    R.current.dragM = null
    R.current.sonEl = Date.now()
    if (!D || D.yon !== 'x') return
    R.current.yut = true
    R.current.yutT = setTimeout(() => { R.current.yut = false }, 350)
    set({ dmI: Math.round(sR.current.dmF ?? sR.current.dmI) % n })
  }
  return (
    <div data-vh-sahne="" onTouchStart={ts} onTouchMove={tm} onTouchEnd={te} onTouchCancel={te} {...odak} onClickCapture={(e) => { if (R.current.yut) { R.current.yut = false; e.stopPropagation(); e.preventDefault() } }} style={{ position: 'relative', width: '100%', height: '420px', overflow: 'hidden', borderRadius: 'var(--radius-kart-buyuk)', background: zemin('50%'), perspective: '900px', touchAction: 'pan-y', ...style }}>
      <style>{SAHNE_CSS}</style>
      {duvar(true)}
      {sahne(true, fm, s.dmI)}
      <div style={{ position: 'absolute', left: 'var(--bosluk-18)', right: 'var(--bosluk-18)', top: 'var(--simge-20)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', zIndex: 200 }}>
        <span style={etiketSt}>{sira(s.dmI) + ' · ' + gdm.ad}</span>
        <h1 style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h1-mobil)', fontWeight: 'var(--weight-h1)', letterSpacing: '-0.02em', lineHeight: 1.08, color: T('--text-strong') }}>{tOn + ' '}<span style={{ color: T('--primary-navy') }}>{kel(gdm)}</span>{' ' + tSon}</h1>
      </div>
      <div style={{ position: 'absolute', left: 'var(--bosluk-18)', right: 'var(--bosluk-18)', bottom: 'var(--bosluk-14)', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 'var(--bosluk-6)', zIndex: 200 }}>
        <div style={{ display: 'flex', gap: 'var(--bosluk-6)', justifyContent: 'center' }}>{noktalar(s.dmI, true)}</div>
        <div data-sabit="1" style={{ display: 'flex', gap: 'var(--bosluk-8)' }}>
          {teklif({ flex: '1 1 0', minWidth: 0, minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', border: 'var(--cizgi-orta) solid ' + T('--action-terracotta-deep'), fontSize: 'var(--size-caption)' })}
          {incele(gdm, { flex: '1 1 0', minWidth: 0, minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', fontSize: 'var(--size-caption)' })}
        </div>
      </div>
      {perde}
    </div>
  )
}
