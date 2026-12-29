'use client'

import React from 'react'
import { LevelIcon, LevelLabel, type EtiketSeviye } from '../hierarchy/LevelIcon'
import { guvenliAdres, guvenliGorselCss } from '../listing/guvenliAdres'
import { MedyaImg } from '../photo/MedyaImg'
import { PhotoDots, usePhotoCycle } from '../photo/PhotoDots'
import { PhotoStage } from '../photo/PhotoStage'
import { adBagla } from '../data/olcu'
import { BaslikBaglam, ucusHedefi } from '../shell/KiyasBaglam'

/* PageCover — sayfa kapağı (foto-ve-kart-kurali §2 · Foto Dili Akış 2·3·4). Kategori, alt kategori, seri, ürün aynı yapıdan.
 * Kapak kutu (köşe 24, 1 px hairline), iki sütun, dikey ortalı. Fotoğraf multiply, gölgesiz (zemin 'beyaz' varsayılan).
 * Sol: başlık → petrol çizgi + açıklama satırı → en çok 4 çip + "Tümü ↓" ya da sayfanın tek eylemi. Sağ: PhotoStage.
 * gezinti: fotoğrafın altında noktalar (PhotoDots) + seçilenin adı →; kendiliğinden dönmez. Mobil: fotoğraf üstte; `cekmece` ürün sayfası sahnesi.
 * Konum satırı kapakta çizilmez (yalnız SectionRail). */
export interface PageCoverBag {
  ad: string
  href?: string
  onClick?: (e: React.MouseEvent) => void
}
export interface PageCoverFoto {
  src?: string | null
  alt?: string
  zemin?: 'otomatik' | 'zeminsiz' | 'beyaz' | 'dolu'
  ust?: React.ReactNode
  /** Basınca tam ekran (ImageViewer). */
  onAc?: () => void
  /** Parmakla yatay kaydırma (galeri): +1 / -1. */
  onKaydir?: (yon: 1 | -1) => void
}
export interface PageCoverProps {
  /** Debi (m³/h): verilirse fotoğrafın üstünde hava akışı çizgileri, hız debiyle. */
  akis?: number
  /** Kapak etiketi (simge + yazı). 'urunler' etiket yazmaz, simge h1'in başında. */
  seviye?: EtiketSeviye
  /** Seri ve model etiketinde: "ÜRÜN · VORTICE". */
  marka?: string
  markaLogo?: string
  markaHref?: string
  /** Çiplerin üstündeki küçük başlık. */
  cipBaslik?: string
  baslik?: React.ReactNode
  /** h1'in içini ezmek için (SeriesHeader logo + gizli marka metni). */
  baslikIcerik?: React.ReactNode
  /** Yalnız görsel başlık: etiket h1 yerine `div aria-hidden` (aynı sayfada başka kolda gerçek h1 çizilir; kaynakta tek h1). */
  gorselBaslik?: boolean
  altSatir?: React.ReactNode
  /** Değer satırı (Çap · Debi · Basınç · Motor). */
  ozet?: Array<{ ad: string; v: React.ReactNode }>
  /** Sade kapak: gezinti ve fotoğraf yok. */
  sade?: boolean
  /** Gösterilen en çok çip (varsayılan 4). */
  enCokCip?: number
  cipler?: PageCoverBag[]
  tumu?: PageCoverBag
  /** Çip yoksa sayfanın tek eylemi. */
  eylem?: React.ReactNode
  foto?: PageCoverFoto | null
  fotoBoy?: 'kapak' | 'seri' | 'urun' | 'buyuk'
  fotoTaraf?: 'sag' | 'sol'
  gezinti?: Array<{ ad: string; foto?: string | null; href?: string; onClick?: (e: React.MouseEvent) => void }>
  /** Fotoğrafın altında küçük resimler: masaüstü 72×60 düğme, mobil noktalar. 2'den azsa çizilmez. */
  kucukler?: { gorseller: string[]; secili?: number; onSec?: (i: number) => void; adlar?: string[] } | null
  fotoEk?: React.ReactNode
  kutulu?: boolean
  fotoCerceve?: boolean
  mobil?: boolean
  /** Mobil ürün sayfası: fotoğraf kenardan kenara sahnede, bilgi çekmecede. */
  cekmece?: boolean
  children?: React.ReactNode
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. Eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>
  dil?: 'TR' | 'EN'
  /** Masaüstü h1 boyu (CSS). */
  baslikBoy?: string
  /** Masaüstü iki sütun (grid-template-columns, kaynak sırasıyla). */
  sutunlar?: string
  style?: React.CSSProperties
}

/** Fotoğraf uçuşu: ana sayfa sahnesinden gelen kayıt (sessionStorage 'vh-ucus'). */
type Ucus = { foto: string; ad: string; t: number }
const ucusOku = (): Ucus | null => {
  try {
    const v: unknown = JSON.parse(sessionStorage.getItem('vh-ucus') || 'null')
    if (v && typeof v === 'object' && 'foto' in v && 'ad' in v && 't' in v && typeof v.foto === 'string' && typeof v.ad === 'string' && typeof v.t === 'number') return { foto: v.foto, ad: v.ad, t: v.t }
  } catch { /* erişim yoksa uçuş yok */ }
  return null
}

const GORUNMEZ_HEDEF: React.CSSProperties = { position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }

export function PageCover({ akis, cekmece = false, baslikBoy, sutunlar, seviye, marka, markaLogo, markaHref, cipBaslik, baslik, baslikIcerik, gorselBaslik = false, altSatir, cipler = [], enCokCip = 4, ozet, sade = false, dil = 'TR', tumu, eylem, foto, fotoBoy = 'kapak', fotoTaraf = 'sag', fotoEk, kucukler, gezinti, mobil = false, kutulu = false, fotoCerceve = true, children, metin, style }: PageCoverProps) {
  const BaslikEtiketi = gorselBaslik ? 'div' : 'h1'
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s }

  /* Küçük resimler (ürün ve seri kapağı): masaüstü düğme, mobil noktalar + tarayıcının kendi yatay kaydırması (scroll-snap). */
  const KU = kucukler && kucukler.gorseller.length > 1 ? kucukler : null
  const kayR = React.useRef<HTMLDivElement>(null)
  const kayT = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const seciliKucuk = KU ? KU.secili || 0 : -1
  React.useEffect(() => {
    const el = kayR.current
    if (!el || seciliKucuk < 0) return
    const x = seciliKucuk * el.clientWidth
    if (Math.abs(el.scrollLeft - x) > 4) el.scrollTo?.({ left: x, behavior: 'smooth' })
  }, [seciliKucuk])
  React.useEffect(() => () => clearTimeout(kayT.current), [])
  const kayDeg = () => {
    const el = kayR.current
    if (!el || !KU) return
    clearTimeout(kayT.current)
    kayT.current = setTimeout(() => {
      const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
      if (i !== (KU.secili || 0)) KU.onSec?.(i)
    }, 80)
  }
  const kucukEl = KU ? (
    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: mobil ? 'var(--bosluk-16)' : 'var(--bosluk-10)', alignItems: 'center', minWidth: 0, maxWidth: '100%' }}>
      {mobil ? <PhotoDots adet={KU.gorseller.length} secili={KU.secili || 0} onSec={KU.onSec} metin={metin} /> : KU.gorseller.map((s, i) => {
        const on = i === (KU.secili || 0)
        return (
          <button key={i} type="button" onClick={() => KU.onSec?.(i)} aria-label={KU.adlar?.[i] || M('ds.n-fotograf', { n: i + 1 }) || String(i + 1)} aria-pressed={on} style={{ width: 'var(--gorsel-72)', height: 'var(--gorsel-60)', padding: 0, boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', border: on ? 'var(--cizgi-kalin) solid hsl(var(--primary-navy))' : 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'var(--foto-sahne-zemin)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', overflow: 'hidden' }}>
            <MedyaImg src={s} alt="" style={{ maxWidth: '84%', maxHeight: '84%', objectFit: 'contain', mixBlendMode: 'multiply' }} />
          </button>
        )
      })}
    </div>
  ) : null

  const gorCip = cipler.slice(0, enCokCip)
  const G = sade ? [] : (gezinti || []).flatMap((g) => (g.foto ? [{ ...g, foto: g.foto }] : []))
  const fg = usePhotoCycle(G.length)
  const secG = G.length ? G[fg.gi] : undefined
  const F: PageCoverFoto | null | undefined = sade ? null : secG ? { src: secG.foto, alt: secG.ad } : foto
  const fotoSrc = F?.src || undefined
  const gezEk = G.length > 1 && secG ? (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--bosluk-4)' }}>
      <PhotoDots adet={G.length} secili={fg.gi} onSec={fg.sec} etiketler={G.map((g) => g.ad)} metin={metin} />
      <a href={guvenliAdres(secG.href) || '#'} onClick={secG.onClick} style={{ minHeight: 'var(--hedef-min)', display: 'inline-flex', alignItems: 'center', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', textDecoration: 'none', whiteSpace: 'nowrap' }}>{secG.ad + ' →'}</a>
    </div>
  ) : null

  const cip = (c: PageCoverBag, i: number | string) => {
    const s: React.CSSProperties = { position: 'relative', flex: 'none', display: 'inline-flex', alignItems: 'center', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-14)', boxSizing: 'border-box', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', textDecoration: 'none', cursor: 'pointer' }
    const hedef = <span aria-hidden="true" style={GORUNMEZ_HEDEF}></span>
    const adres = guvenliAdres(c.href)
    return adres ? <a key={i} href={adres} onClick={c.onClick} style={s}>{hedef}{c.ad}</a> : <button data-ds-ozel="ozel" key={i} type="button" onClick={c.onClick} style={{ ...s, WebkitAppearance: 'none' }}>{hedef}{c.ad}</button>
  }

  const logoAdres = guvenliAdres(markaLogo)
  const markaAdres = guvenliAdres(markaHref)
  const logoImg = logoAdres ? <img draggable={false} src={logoAdres} alt={marka || ''} style={{ display: 'block', height: mobil ? '20px' : '24px', width: 'auto', maxWidth: '160px', objectFit: 'contain' }} /> : null
  const etiketli = seviye && seviye !== 'urunler' ? seviye : undefined
  const doluOzet = (ozet || []).filter((o) => o && o.v != null && String(o.v).trim() !== '')

  const sol = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', minWidth: 0, alignSelf: mobil ? 'start' : 'stretch', paddingTop: mobil ? 0 : 'var(--kapak-ic-ust)', paddingBottom: mobil ? 0 : 'var(--kapak-ic-ust)', boxSizing: 'border-box' }}>
      {logoImg ? (
        <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-12)' }}>
          {markaAdres ? <a href={markaAdres} style={{ display: 'flex', alignItems: 'center', minHeight: 'var(--hedef-min)', margin: 'calc((var(--bosluk-20) - var(--hedef-min)) / 2) 0' }}>{logoImg}</a> : logoImg}
          {etiketli ? (
            <>
              <span aria-hidden="true" style={{ width: 'var(--cizgi-ince)', height: 'var(--simge-16)', background: 'hsl(var(--border-control))' }}></span>
              <LevelLabel seviye={etiketli} metin={metin} dil={dil} />
            </>
          ) : null}
        </span>
      ) : etiketli ? <LevelLabel seviye={etiketli} marka={etiketli === 'seri' || etiketli === 'model' || etiketli === 'urun-ailesi' ? marka : undefined} metin={metin} dil={dil} /> : null}
      <BaslikEtiketi {...(gorselBaslik ? { 'aria-hidden': true } : {})} style={{ margin: 0, display: seviye === 'urunler' ? 'flex' : undefined, alignItems: 'center', gap: '0.28em', fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-h1-mobil)' : (baslikBoy || 'var(--size-h1)'), fontWeight: 'var(--weight-h1)', letterSpacing: '-0.03em', lineHeight: 1.02, color: 'hsl(var(--text-strong))', textWrap: 'balance' }}>
        {seviye === 'urunler' ? <LevelIcon seviye="urunler" style={{ width: '0.82em', height: '0.82em' }} /> : null}
        {baslikIcerik ?? (typeof baslik === 'string' ? adBagla(baslik) /* URN-422 (22): "…LL TP HCS" son satırda tek kalmaz */ : baslik)}
      </BaslikEtiketi>
      {altSatir ? (
        <span style={{ display: 'flex', alignSelf: 'stretch', alignItems: 'flex-start', gap: mobil ? '10px' : '12px', textWrap: 'pretty', fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-body)' : 'var(--size-h3)', fontWeight: 500, lineHeight: 1.2, color: 'hsl(var(--primary-navy))' }}>
          <span aria-hidden="true" style={{ flex: 'none', width: mobil ? '22px' : '28px', height: 'var(--bosluk-2)', marginTop: '0.6em', background: 'hsl(var(--primary-navy))' }}></span>
          <span style={{ flex: '1 1 auto', minWidth: 0 }}>{altSatir}</span>
        </span>
      ) : null}
      {children}
      {doluOzet.length ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(90px,132px))', justifyContent: 'start', gap: 'var(--bosluk-10) var(--bosluk-24)', paddingTop: 'var(--bosluk-14)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
          {doluOzet.map((o, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
              <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-muted))' }}>{o.ad}</span>
              <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{o.v}</span>
            </div>
          ))}
        </div>
      ) : null}
      {gorCip.length || tumu || eylem ? (
        <div style={{ marginTop: mobil ? 0 : 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
          {cipBaslik && (gorCip.length || tumu) ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--text-body))' }}>{cipBaslik}</span> : null}
          {gorCip.length || tumu ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
              {gorCip.map((c, i) => cip(c, i))}
              {tumu ? cip(tumu, 'tumu') : null}
            </div>
          ) : <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-10)' }}>{eylem}</div>}
        </div>
      ) : null}
    </div>
  )

  /* Küçülen başlık (mobil): kapak yapışkan çubukların arkasına girince küçük foto + ad kabuğa gider (BaslikBaglam). */
  const kapR = React.useRef<HTMLElement>(null)
  const cekR = React.useRef<HTMLDivElement>(null)
  const [kucuk, setKucuk] = React.useState(false)
  React.useEffect(() => {
    if (!mobil || sade || !kapR.current) return
    let raf = 0
    const f = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const k = kapR.current
        if (!k) return
        const rl = document.querySelector('[data-vh-rail]')
        const hd = document.querySelector('header')
        let v: boolean
        if (cekR.current && rl) v = rl.hasAttribute('data-yapisik')
        else {
          const bar = rl ? rl.getBoundingClientRect().bottom : hd ? hd.getBoundingClientRect().bottom : 0
          v = k.getBoundingClientRect().bottom <= bar + 1
        }
        setKucuk(v)
      })
    }
    f()
    document.addEventListener('scroll', f, { capture: true, passive: true })
    window.addEventListener('resize', f)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('scroll', f, { capture: true })
      window.removeEventListener('resize', f)
    }
  }, [mobil, sade])
  const BB = React.useContext(BaslikBaglam)
  const baslikAd = typeof baslik === 'string' ? baslik : F?.alt || ''
  React.useEffect(() => {
    if (!BB || !mobil || sade) return
    BB(kucuk && baslikAd ? { foto: fotoSrc, ad: baslikAd } : null)
  }, [BB, kucuk, mobil, sade, baslikAd, fotoSrc])
  React.useEffect(() => () => { BB?.(null) }, [BB])

  /* Uçuşun ikinci yarısı: ana sayfa sahnesinde seçilen fotoğraf header simgesinden çıkıp kapak fotoğrafının yerine iner. Hareketi azalt açıksa yok. */
  const fotoR = React.useRef<HTMLDivElement>(null)
  const uctu = React.useRef(false)
  const fotoVar = !!fotoSrc
  React.useEffect(() => {
    if (uctu.current || !fotoVar) return
    const v = ucusOku()
    if (!v || Date.now() - v.t > 8000 || !fotoR.current) return
    uctu.current = true
    try { sessionStorage.removeItem('vh-ucus') } catch { /* yoksay */ }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const zamanlar: Array<ReturnType<typeof setTimeout>> = []
    let klon: HTMLDivElement | null = null
    let hedefEl: HTMLDivElement | null = null
    let n = 0
    const bitir = () => { if (hedefEl) hedefEl.style.opacity = '1'; klon?.remove() }
    const dene = () => {
      const hedef = fotoR.current
      if (!hedef) return
      hedefEl = hedef
      const Rb = hedef.getBoundingClientRect()
      const hq = ucusHedefi(v.ad, 'urunler')
      if ((!hq || Rb.width < 40) && n++ < 30) { zamanlar.push(setTimeout(dene, 50)); return }
      const q = hq || { left: Rb.left + Rb.width / 2 - 12, top: 8, width: 24, height: 24 }
      const kf = (x: number, y: number, w: number, h: number, o: number, off?: number): Keyframe => ({ left: x - w / 2 + 'px', top: y - h / 2 + 'px', width: w + 'px', height: h + 'px', opacity: o, ...(off == null ? null : { offset: off }) })
      const ic = { x: q.left + q.width / 2, y: q.top + q.height / 2 }
      const son = { x: Rb.left + Rb.width / 2, y: Rb.top + Rb.height / 2, w: Rb.width * 0.8, h: Rb.height * 0.8 }
      const ux = ic.x + (son.x - ic.x) * 0.3, uy = ic.y + (son.y - ic.y) * 0.15, bw = son.w * 0.55, bh = son.h * 0.55
      const k = document.createElement('div')
      Object.assign(k.style, { position: 'fixed', left: q.left + 'px', top: q.top + 'px', width: q.width + 'px', height: q.height + 'px', backgroundImage: guvenliGorselCss(v.foto), backgroundPosition: 'center', backgroundSize: 'contain', backgroundRepeat: 'no-repeat', zIndex: '9999', pointerEvents: 'none' })
      if (typeof k.animate !== 'function') return
      klon = k
      hedef.style.opacity = '0'
      document.body.appendChild(k)
      const an = k.animate([kf(ic.x, ic.y, q.width, q.height, 0.4), kf(ux, uy, bw * 0.6, bh * 0.6, 0.9, 0.35), kf(son.x, son.y - 20, bw, bh, 1, 0.65), kf(son.x, son.y, son.w, son.h, 0)], { duration: 760, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'forwards' })
      hedef.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: 760, easing: 'linear' })
      an.onfinish = bitir
      zamanlar.push(setTimeout(bitir, 1200)) /* güvence: kapak fotoğrafı görünür kalır */
    }
    zamanlar.push(setTimeout(dene, 120))
    return () => { zamanlar.forEach(clearTimeout); bitir() }
  }, [fotoVar])

  /* Mobil dil 11a: debi (m³/h) verilirse ince hava çizgileri akar; hız debiyle (100 → 2,6 sn · 2.000+ → 0,8 sn). Hareketi azalt açıksa yok. */
  const akisSn = typeof akis === 'number' && akis > 0 ? Math.round((2.6 - 1.8 * Math.min(1, Math.max(0, (Math.log10(akis) - 2) / 1.3))) * 100) / 100 : 0
  const akisEl = akisSn ? (
    <span aria-hidden="true" data-vh-akis="" style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      <style>{'@keyframes vhAkis{from{transform:translateX(-60%)}to{transform:translateX(220%)}}@media (prefers-reduced-motion:reduce){[data-vh-akis]{display:none}}'}</style>
      {[22, 40, 58, 76].map((y, i) => <span key={i} style={{ position: 'absolute', left: 0, top: y + '%', width: '45%', height: 'var(--cizgi-kalin, 2px)', borderRadius: 'var(--bosluk-2)', background: 'linear-gradient(90deg, transparent, hsl(var(--primary-navy) / 0.45), transparent)', animation: 'vhAkis ' + akisSn + 's linear ' + (i * akisSn / 4) + 's infinite' }}></span>)}
    </span>
  ) : null

  const onAc = F?.onAc
  const kaydir = F?.onKaydir || (KU?.onSec ? (y: 1 | -1) => { const n = KU.gorseller.length; KU.onSec?.((((KU.secili || 0) + y) % n + n) % n) } : undefined)
  const sag = F && fotoSrc ? (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--bosluk-12)', minWidth: 0, ...(kutulu && !mobil && fotoCerceve ? { background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', borderRadius: 'var(--bosluk-16)', padding: 'var(--bosluk-24)' } : {}) }}>
      <div ref={fotoR} data-hedef-yok="" onClick={onAc} onKeyDown={onAc ? (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onAc() } } : undefined} role={onAc ? 'button' : undefined} tabIndex={onAc ? 0 : undefined} aria-label={onAc ? M('ds.tam-ekran-ac') : undefined} style={{ position: 'relative', width: '100%', minWidth: 0, cursor: onAc ? 'zoom-in' : undefined }}>
        {mobil && KU ? (
          <div ref={kayR} onScroll={kayDeg} data-vh-kaydir="" style={{ display: 'flex', overflowX: 'auto', overflowY: 'hidden', scrollSnapType: 'x mandatory', scrollbarWidth: 'none', overscrollBehaviorX: 'contain' }}>
            <style>{'[data-vh-kaydir]::-webkit-scrollbar{display:none}'}</style>
            {KU.gorseller.map((s, i) => (
              <div key={i} style={{ flex: '0 0 100%', minWidth: 0, scrollSnapAlign: 'center', scrollSnapStop: 'always' }}>
                <PhotoStage src={s} alt={F.alt || ''} boy={fotoBoy} mobil={mobil} sahneZemini={false} kose="0" zemin={F.zemin || 'beyaz'}>{i === (KU.secili || 0) ? F.ust : null}</PhotoStage>
              </div>
            ))}
          </div>
        ) : (
          <PhotoStage src={fotoSrc} alt={F.alt || ''} boy={fotoBoy} yukseklik={kutulu && !mobil ? 'var(--kapak-foto-kutu)' : undefined} doldur={kutulu && !mobil} mobil={mobil} sahneZemini={false} kose="0" zemin={F.zemin || 'beyaz'} onKaydir={kaydir}>{F.ust}</PhotoStage>
        )}
        {akisEl}
      </div>
      {gezEk}
      {kucukEl}
      {fotoEk}
    </div>
  ) : null

  if (mobil && cekmece) {
    /* Ürün sayfası (Ada 3): fotoğraf kenardan kenara sahnede, bilgi üstüne binen çekmecede. */
    return (
      <header ref={kapR} data-vh-kapak="" style={{ margin: '0 calc(-1 * var(--space-page-mobile))', fontFamily: 'var(--font-sans)', display: 'flex', flexDirection: 'column', ...style, padding: 0 }}>
        <div style={{ position: 'sticky', top: 'var(--kabuk-ust, 0px)', zIndex: 0, padding: 'var(--bosluk-8) 0 var(--hedef-min)', background: 'linear-gradient(180deg, hsl(var(--sahne-ton-1)) 0%, hsl(var(--sahne-ton-3)) 100%)', contain: 'paint' }}>{sag}</div>
        <div ref={cekR} data-vh-cekmece="" style={{ position: 'relative', zIndex: 1, marginTop: 'calc(-1 * var(--bosluk-28))', padding: 'var(--bosluk-10) var(--space-page-mobile) var(--bosluk-20)', borderRadius: 'var(--bosluk-28) var(--bosluk-28) 0 0', background: 'hsl(var(--surface-card))', boxShadow: '0 calc(-1 * var(--bosluk-10)) 30px calc(-1 * var(--bosluk-12)) hsl(var(--primary-navy) / 0.25)' }}>
          <span aria-hidden="true" style={{ display: 'block', width: 'var(--bosluk-40)', height: '5px', margin: '0 auto var(--bosluk-12)', borderRadius: '3px', background: 'hsl(var(--border-control))' }}></span>
          {sol}
        </div>
      </header>
    )
  }
  if (mobil) {
    return (
      <header ref={kapR} data-vh-kapak="" style={{ background: 'var(--kapak-zemin)', padding: 'var(--space-card-loose) 0', borderRadius: 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', overflow: 'hidden', fontFamily: 'var(--font-sans)', display: 'flex', flexDirection: 'column', ...style }}>
        {sag}
        <div style={{ padding: 'var(--space-card) var(--space-page-mobile) var(--space-card-loose)' }}>{sol}</div>
      </header>
    )
  }
  return (
    <header data-vh-kapak="" style={{ width: '100%', boxSizing: 'border-box', minHeight: kutulu ? 'var(--kapak-boy)' : undefined, background: kutulu ? 'linear-gradient(180deg, hsl(var(--surface-card)), hsl(var(--surface-subtle)))' : 'var(--kapak-zemin)', padding: kutulu ? 'var(--bosluk-32) var(--bosluk-36) var(--bosluk-64)' : 'var(--bosluk-28) var(--bosluk-32)', borderRadius: kutulu ? 'var(--bosluk-20)' : 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid hsl(var(--' + (kutulu ? 'border-row' : 'border-hairline') + '))', overflow: 'hidden', fontFamily: 'var(--font-sans)', display: 'grid', gridTemplateColumns: sag ? (sutunlar || 'minmax(0,1fr) minmax(0,1fr)') : 'minmax(0,1fr)', gap: kutulu ? 'var(--bosluk-32) var(--bosluk-48)' : 'var(--bosluk-32)', alignItems: 'center', ...style }}>
      {fotoTaraf === 'sol' && sag ? <>{sag}{sol}</> : <>{sol}{sag}</>}
    </header>
  )
}
