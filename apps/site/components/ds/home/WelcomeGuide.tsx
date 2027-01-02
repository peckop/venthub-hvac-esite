'use client'

import React from 'react'
import { guvenliAdres } from '../listing/guvenliAdres'
import { ProductCard, type ProductCardProps } from '../listing/ProductCard'
import { MedyaImg } from '../photo/MedyaImg'
import { tarayiciyaBirak } from './kartBaglanti'

/* WelcomeGuide — ana sayfa kimlik bandı (derin petrol): mekân sekmeleri · üst satır · kimlik cümlesi (h1) · açıklama · aşağı iniş listesi ·
 * rol hapları · sağda ürün fotoğrafı · kısa yollar (sabitYol: bandın alt kenarından taşan köprü kartlar). Bant ekrandan çıkınca header altında yapışan mekân şeridi.
 * Seçim ve sıra çağırandan. Mekân ve mekan seçenekleri gerçek bağlantıdır (SEO); onClick verilirse gezinme kesilir, sayfa yerinde döner.
 * Arşivde sekmeler role="tablist" idi; tabpanel ve ok tuşu olmadığı için bağlantı listesi (aria-current) oldu. */
export interface WelcomeGuideRol {
  id: string
  ad: string
  alt?: string
  ikon?: string
  secili?: boolean
  onClick?: () => void
}
export interface WelcomeGuideKisaYol {
  ad: string
  alt?: string
  /** Mobil karede ve dar bantta kısa ad. */
  kisa?: string
  /** Mobilde gösterilmez. */
  mobilYok?: boolean
  ikon?: string
  href?: string
  onClick?: (e: React.MouseEvent) => void
}
export interface WelcomeGuideSecenek {
  id: string
  ad: string
  href?: string
  secili?: boolean
  onClick?: (e: React.MouseEvent) => void
}
export interface WelcomeGuideProps {
  ust?: string
  baslik: string
  alt?: string
  rolEtiket?: string
  gorsel?: string
  /** `gorsel`in doğal ölçüsü (piksel): <img> width/height alır, ayrılan yer görsel gelmeden bellidir (kural 10, CLS). Yoksa ölçü yazılmaz. */
  gorselOlcu?: { g: number; y: number }
  /** Bandın arka plan fotoğrafı; verilince sağdaki ürün fotoğrafı çizilmez. */
  arkaPlan?: string
  /** gorsel beyaz zeminli katalog fotoğrafıysa: beyaz ürün kartında çizilir. */
  gorselKart?: boolean
  roller?: WelcomeGuideRol[]
  sabitYol?: boolean
  kisaYollar?: WelcomeGuideKisaYol[]
  mahaller?: WelcomeGuideSecenek[]
  mahalEtiket?: string
  mekanlar?: { etiket?: string; liste: WelcomeGuideSecenek[] }
  /** Kapakta kısa hikâye (bağlantısız): başlık 1 satır, metin 2 satır. Yalnız atlaBicim="serit" iken çizilir (prototip: liste biçiminde hikâye yok). */
  hikaye?: { baslik: string; metin?: string }
  /** Atlama kısayollarının biçimi: 'liste' (varsayılan; iki sütun düz liste) · 'serit' (tek satır hap + hikâye kutusu). */
  atlaBicim?: 'liste' | 'serit'
  atla?: { etiket?: string; liste: Array<{ ad: string; href?: string; onClick?: () => void }>; tumu?: { ad: string; href?: string; onClick?: (e: React.MouseEvent) => void } }
  /** Bandın altında dizilen ürünler (en çok 4). */
  urunler?: ProductCardProps[]
  mobil?: boolean
  style?: React.CSSProperties
}

const KIRP = (n: number): React.CSSProperties => ({ display: '-webkit-box', WebkitLineClamp: n, WebkitBoxOrient: 'vertical', overflow: 'hidden' })
const HEDEF = <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>
const HEDEF_EN = <span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 'max(100%, var(--hedef-min))', transform: 'translateX(-50%)' }}></span>
const BEYAZ: React.CSSProperties = { filter: 'brightness(0) invert(1)' }
const CIZGI = 'var(--cizgi-ince) solid hsl(var(--text-on-dark) / 0.14)'
const ALCAK = '(max-height: 628px)'
const alcakAbone = (f: () => void) => {
  const q = window.matchMedia?.(ALCAK)
  q?.addEventListener('change', f)
  return () => q?.removeEventListener('change', f)
}
const alcakOku = () => !!window.matchMedia?.(ALCAK).matches

/** Seçilen sekmeyi şeridin başına yakın kaydırır (yön duyarlı). */
function kaydirSek(k: Element, el: Element, eskiI: number, yumusak: boolean) {
  const L = [...k.children] as HTMLElement[]
  const j = L.indexOf(el as HTMLElement)
  const geri = eskiI >= 0 && j < eskiI
  const hedef = geri ? L[Math.max(0, j - 2)] : L[Math.max(0, j - 1)]
  if (!hedef) return
  const pl = parseFloat(getComputedStyle(k).paddingLeft) || 0
  k.scrollTo?.({ left: Math.max(0, hedef.offsetLeft - (k as HTMLElement).offsetLeft - pl + (geri || j === 0 ? 0 : hedef.offsetWidth - 36)), behavior: yumusak ? 'smooth' : 'auto' })
}
const seciliSira = (k: Element) => [...k.children].findIndex((x) => x.hasAttribute('data-secili'))

/** Gerçek bağlantı (aria-current); adres yoksa düğme (aria-pressed). */
function Secenek({ o, stil, sekme, onSecildi, children }: { o: WelcomeGuideSecenek; stil: React.CSSProperties; sekme?: number; onSecildi?: (el: HTMLElement) => void; children: React.ReactNode }) {
  const adres = guvenliAdres(o.href)
  const tik = (e: React.MouseEvent<HTMLElement>) => {
    if (!o.onClick || (adres && tarayiciyaBirak(e))) return
    e.preventDefault()
    onSecildi?.(e.currentTarget)
    o.onClick(e)
  }
  const ortak = { onClick: tik, tabIndex: sekme, style: stil, 'data-secili': o.secili ? '' : undefined }
  return adres
    ? <a {...ortak} href={adres} aria-current={o.secili ? 'true' : undefined}>{children}</a>
    : <button {...ortak} type="button" aria-pressed={!!o.secili}>{children}</button>
}

export function WelcomeGuide({ ust, baslik, alt, rolEtiket, roller = [], kisaYollar = [], sabitYol = false, gorsel, gorselOlcu, gorselKart = false, arkaPlan, mahaller, mahalEtiket, mekanlar, hikaye, atlaBicim = 'liste', atla, urunler, mobil = false, style }: WelcomeGuideProps) {
  const [hv, setHv] = React.useState<string | null>(null)
  const kokR = React.useRef<HTMLElement>(null)
  const [dar, setDar] = React.useState(false)
  React.useEffect(() => {
    const el = kokR.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setDar(el.clientWidth < 1000))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const MK = !!mahaller?.length
  const KOP = !!(sabitYol && kisaYollar.length)
  const SH = mobil ? 52 : 72
  const [yapis, setYapis] = React.useState(false)
  React.useEffect(() => {
    const el = kokR.current
    if (!el || !MK || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => { if (e) setYapis(!e.isIntersecting && e.boundingClientRect.top < 0) }, { threshold: 0, rootMargin: '-64px 0px 0px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [MK])
  const ySekR = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const k = ySekR.current
    if (!yapis || !k) return
    const el = k.querySelector('[data-secili]')
    if (el) kaydirSek(k, el, -1, false)
  }, [yapis])
  const sekR = React.useRef<HTMLDivElement>(null)
  const seciliId = mahaller?.find((m) => m.secili)?.id
  React.useEffect(() => {
    const k = sekR.current
    if (!mobil || !k) return
    const el = k.querySelector<HTMLElement>('[data-secili]')
    if (!el) return
    const pl = parseFloat(getComputedStyle(k).paddingLeft) || 0
    k.scrollTo?.({ left: Math.max(0, el.offsetLeft - k.offsetLeft - pl - (el.previousElementSibling ? 36 : 0)), behavior: 'auto' })
  }, [mobil, seciliId])
  /* yapışan şeritten seçilince o mekânın içeriğinin başına */
  const basaGit = () => {
    const el = kokR.current
    if (!el) return
    let p = el.parentElement
    while (p && p !== document.body && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement
    const ustBosluk = (parseFloat(getComputedStyle(el).getPropertyValue('--kabuk-ust')) || 0) + 44
    const altSinir = el.getBoundingClientRect().bottom
    if (p && p !== document.body) p.scrollTo?.({ top: p.scrollTop + altSinir - p.getBoundingClientRect().top - ustBosluk, behavior: 'smooth' })
    else window.scrollTo?.({ top: window.scrollY + altSinir - ustBosluk, behavior: 'smooth' })
  }
  const kayR = React.useRef<{ x: number; y: number } | null>(null)
  /* kapak en kısa boyda bölüm listesi 4 satırdan 3 satıra */
  const alcak = React.useSyncExternalStore(alcakAbone, alcakOku, () => false)
  const listeSatir = !mobil && alcak ? 3 : 4

  const SABIT = MK /* sekmeler arasında yükseklik oynamasın: her yuva sabit boy */
  const atlaVar = !!atla?.liste.length
  const hap = (on: boolean): React.CSSProperties => ({ position: 'relative', flex: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--rozet-boy-genis)', padding: '0 var(--bosluk-14)', boxSizing: 'border-box', borderRadius: 'var(--radius-hap)', border: 'var(--cizgi-ince) solid ' + (on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-on-dark) / 0.45)'), background: on ? 'hsl(var(--surface-card))' : 'transparent', color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, whiteSpace: 'nowrap', textDecoration: 'none', cursor: 'pointer' })
  const mekanEl = mekanlar?.liste.length ? (
    <div role="group" aria-label={mekanlar.etiket || mahalEtiket} style={{ display: 'flex', flexWrap: 'nowrap', alignItems: 'center', gap: 'var(--bosluk-8)', overflowX: 'auto', scrollbarWidth: 'none', margin: 0 /* 12-21 kabul: kap (mahaller sarmalı) zaten kenara taşıyor; burada ikinci eksi kenar boşluğu 375'te sayfayı 391 px yapıyordu */, padding: mobil ? 'var(--bosluk-8) var(--space-page-mobile) 0' : 'var(--bosluk-10) 0 0' }}>
      {mekanlar.etiket ? <span style={{ flex: 'none', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-on-dark-muted))' }}>{mekanlar.etiket}</span> : null}
      {mekanlar.liste.map((m) => <Secenek key={m.id} o={m} stil={hap(!!m.secili)}>{HEDEF}{m.ad}</Secenek>)}
    </div>
  ) : null

  const satirStili: React.CSSProperties = { position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)', minHeight: 'var(--rozet-boy-genis)', padding: 0, border: 0, borderBottom: CIZGI, background: 'transparent', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, textAlign: 'left', textDecoration: 'none', cursor: 'pointer' }
  const satirIc = (ad: string) => (
    <>
      {HEDEF}
      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ad}</span>
      <span aria-hidden="true" style={{ flex: 'none', color: 'hsl(var(--text-on-dark-muted))' }}>↓</span>
    </>
  )
  const tumu = atla?.tumu
  const listeEl = atlaVar || SABIT ? (
    <nav aria-label={atlaVar ? atla?.etiket : undefined} aria-hidden={atlaVar ? undefined : true} style={{ visibility: atlaVar ? 'visible' : 'hidden', boxSizing: 'border-box', height: mobil ? undefined : 'calc(var(--size-caption) * 1.4 + ' + listeSatir + ' * var(--rozet-boy-genis) + ' + (listeSatir - 1) + ' * var(--bosluk-4) + 2 * var(--bosluk-8))', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', maxWidth: '560px', marginTop: 'var(--bosluk-4)' }}>
      <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.4, fontWeight: 600, color: 'hsl(var(--text-on-dark-muted))' }}>{atla?.etiket}</span>
      <div style={{ display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'repeat(2, minmax(0,1fr))', columnGap: 'var(--bosluk-24)', rowGap: 'var(--bosluk-4)' }}>
        {(atla?.liste ?? []).slice(0, (listeSatir - 1) * 2).map((x) => {
          const adres = guvenliAdres(x.href)
          return adres
            ? <a key={x.ad} href={adres} onClick={x.onClick ? (e) => { if (tarayiciyaBirak(e)) return; e.preventDefault(); x.onClick?.() } : undefined} style={satirStili}>{satirIc(x.ad)}</a>
            : <button data-ds-ozel="ozel" key={x.ad} type="button" onClick={x.onClick} style={satirStili}>{satirIc(x.ad)}</button>
        })}
      </div>
      {tumu ? <a href={guvenliAdres(tumu.href) || '#'} onClick={tumu.onClick ? (e) => { if (tarayiciyaBirak(e)) return; e.preventDefault(); tumu.onClick?.(e) } : undefined} style={{ position: 'relative', alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--rozet-boy-genis)', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-body-small)', fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: '3px' }}>{HEDEF}{tumu.ad}</a> : null}
    </nav>
  ) : null

  const hikayeVar = !!hikaye?.baslik
  const hikayeEl = hikayeVar || SABIT ? (
    <div data-hikaye="" aria-hidden={hikayeVar ? undefined : true} style={{ visibility: hikayeVar ? 'visible' : 'hidden', boxSizing: 'border-box', height: 'calc(var(--size-body) * 1.4 + var(--size-body-small) * 3 + var(--bosluk-4) + 2 * var(--bosluk-12))', overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', padding: 'var(--bosluk-12) var(--bosluk-16)', borderLeft: 'var(--cizgi-vurgu) solid hsl(var(--action-terracotta))', borderRadius: '0 var(--radius-kart) var(--radius-kart) 0', background: 'hsl(var(--text-on-dark) / 0.08)', maxWidth: '52ch' }}>
      <b style={{ fontSize: 'var(--size-body)', lineHeight: 1.4, fontWeight: 700, ...KIRP(1) }}>{hikaye?.baslik}</b>
      {hikaye?.metin ? <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-on-dark-muted))', ...KIRP(2) }}>{hikaye.metin}</span> : null}
    </div>
  ) : null
  const seritHap: React.CSSProperties = { ...hap(false), minHeight: 'var(--rozet-no)', padding: '0 var(--bosluk-10)', fontSize: 'var(--size-caption)', background: 'hsl(var(--text-on-dark) / 0.10)', border: 0 }
  const seritEl = atlaVar || SABIT ? (
    <nav aria-label={atlaVar ? atla?.etiket : undefined} aria-hidden={atlaVar ? undefined : true} style={{ visibility: atlaVar ? 'visible' : 'hidden', boxSizing: 'border-box', height: 'calc(var(--rozet-no) + var(--bosluk-14) + var(--bosluk-4) + var(--bosluk-6))', display: 'flex', flexWrap: 'nowrap', overflowX: 'auto', scrollbarWidth: 'none', alignItems: 'center', gap: 'var(--bosluk-6)', marginTop: 'var(--bosluk-4)', paddingTop: 'var(--bosluk-14)', borderTop: CIZGI }}>
      {atlaVar && atla?.etiket ? <span style={{ flex: 'none', marginRight: 'var(--bosluk-4)', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-on-dark-muted))' }}>{atla.etiket}</span> : null}
      {(atla?.liste ?? []).map((x) => {
        const adres = guvenliAdres(x.href)
        const icerik = <>{HEDEF}{x.ad}<span aria-hidden="true" style={{ marginLeft: 'var(--bosluk-6)' }}>↓</span></>
        return adres
          ? <a key={x.ad} href={adres} onClick={x.onClick ? (e) => { if (tarayiciyaBirak(e)) return; e.preventDefault(); x.onClick?.() } : undefined} style={seritHap}>{icerik}</a>
          : <button data-ds-ozel="ozel" key={x.ad} type="button" onClick={x.onClick} style={seritHap}>{icerik}</button>
      })}
      {tumu ? <a href={guvenliAdres(tumu.href) || '#'} onClick={tumu.onClick ? (e) => { if (tarayiciyaBirak(e)) return; e.preventDefault(); tumu.onClick?.(e) } : undefined} style={{ ...hap(false), border: 0, textDecoration: 'underline', textUnderlineOffset: '3px' }}>{HEDEF}{tumu.ad}</a> : null}
    </nav>
  ) : null

  const arka = guvenliAdres(arkaPlan)
  const urunFoto = guvenliAdres(gorsel)
  const fotoVar = !!(urunFoto || MK) && !arka && !mobil
  const yapisan = mahaller?.length ? (
    <div data-vh-serit="" aria-hidden={!yapis} inert={!yapis} style={{ position: 'fixed', left: 0, right: 0, top: 'var(--kabuk-ust, 0px)', zIndex: 35, background: 'hsl(var(--surface-card))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', boxShadow: '0 4px 12px hsl(var(--primary-navy) / 0.08)', transform: yapis ? 'none' : 'translateY(-110%)', opacity: yapis ? 1 : 0, pointerEvents: yapis ? 'auto' : 'none', transition: 'transform var(--hareket-normal) var(--hareket-egri), opacity var(--hareket-normal) var(--hareket-egri), top var(--hareket-normal) var(--hareket-egri)', fontFamily: 'var(--font-sans)' }}>
      <div ref={ySekR} role="group" aria-label={mahalEtiket || baslik} style={{ maxWidth: 'var(--icerik-max, 1440px)', margin: '0 auto', boxSizing: 'border-box', display: 'flex', gap: mobil ? 'var(--bosluk-16)' : 'var(--bosluk-24)', overflowX: 'auto', scrollbarWidth: 'none', padding: mobil ? '0 var(--space-page-mobile)' : '0 var(--space-page)' }}>
        {mahaller.map((m) => (
          <Secenek key={m.id} o={m} sekme={yapis ? undefined : -1} onSecildi={(el) => { const k = el.parentElement; if (k) kaydirSek(k, el, seciliSira(k), true); basaGit() }} stil={{ position: 'relative', flex: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', textDecoration: 'none', background: 'transparent', border: 0, borderBottom: 'var(--cizgi-kalin) solid ' + (m.secili ? 'hsl(var(--primary-navy))' : 'transparent'), color: m.secili ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: m.secili ? 700 : 500, whiteSpace: 'nowrap' }}>{HEDEF_EN}{m.ad}</Secenek>
        ))}
      </div>
    </div>
  ) : null

  const cokMekan = mobil && !!mahaller && mahaller.length > 1
  /* bantta parmakla sola/sağa: sonraki/önceki mekân */
  const dokunBas = (e: React.TouchEvent) => {
    const t = e.touches[0]
    kayR.current = !t || (e.target as Element).closest?.('a,button') ? null : { x: t.clientX, y: t.clientY }
  }
  const dokunBit = (e: React.TouchEvent) => {
    const bas = kayR.current, t = e.changedTouches[0]
    kayR.current = null
    if (!bas || !t || !mahaller) return
    const dx = t.clientX - bas.x, dy = t.clientY - bas.y
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    const i = mahaller.findIndex((m) => m.secili)
    const j = Math.min(mahaller.length - 1, Math.max(0, (i < 0 ? 0 : i) + (dx < 0 ? 1 : -1)))
    if (j !== i) (sekR.current?.children[j] as HTMLElement | undefined)?.click()
  }

  const yolTik = (y: WelcomeGuideKisaYol) => (y.onClick ? (e: React.MouseEvent) => { if (tarayiciyaBirak(e)) return; e.preventDefault(); y.onClick?.(e) } : undefined)
  const yolIkon = (y: WelcomeGuideKisaYol, boy: string, zemin: string, stil?: React.CSSProperties) => (y.ikon ? <span aria-hidden="true" style={{ flex: 'none', width: boy, height: boy, borderRadius: '50%', background: zemin, display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background-color var(--hareket-hizli) var(--hareket-egri)' }}><img src={guvenliAdres(y.ikon)} alt="" width={20} height={20} style={stil} /></span> : null)
  const uzerinde = (k: string) => ({ onMouseEnter: () => setHv(k), onMouseLeave: () => setHv(null) })

  const kopruler = kisaYollar.filter((y) => !(dar && y.mobilYok))
  const yollar = mobil && KOP ? (
    <nav aria-label={rolEtiket || baslik} style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 'var(--bosluk-8)', transform: 'translateY(38px)', position: 'relative', zIndex: 1 }}>
      {kisaYollar.filter((y) => !y.mobilYok).slice(0, 4).map((y) => (
        <a key={y.ad} href={guvenliAdres(y.href) || '#'} onClick={yolTik(y)} aria-label={y.kisa && !y.ad.toLocaleLowerCase('tr').includes(y.kisa.toLocaleLowerCase('tr')) ? y.kisa + ', ' + y.ad : y.ad} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-8)', minHeight: '76px', padding: 'var(--bosluk-12) var(--bosluk-4)', boxSizing: 'border-box', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', boxShadow: '0 4px 14px hsl(var(--primary-navy) / 0.10)', color: 'hsl(var(--text-strong))', textDecoration: 'none' }}>
          {yolIkon(y, '36px', 'hsl(var(--p2-tint))')}
          <span style={{ fontSize: 'var(--size-caption)', fontWeight: 600, lineHeight: 1.2, textAlign: 'center' }}>{y.kisa || y.ad}</span>
        </a>
      ))}
    </nav>
  ) : KOP ? (
    <nav aria-label={rolEtiket || baslik} style={{ display: 'grid', gridTemplateColumns: 'repeat(' + kopruler.length + ',minmax(0,1fr))', gap: dar ? 'var(--bosluk-8)' : 'var(--bosluk-12)', transform: 'translateY(36px)', position: 'relative', zIndex: 1 }}>
      {kopruler.map((y, i) => {
        const h = hv === 'y' + i
        return (
          <a key={y.ad} href={guvenliAdres(y.href) || '#'} onClick={yolTik(y)} {...uzerinde('y' + i)} style={{ display: 'flex', alignItems: 'center', gap: dar ? 'var(--bosluk-8)' : 'var(--bosluk-12)', minHeight: '72px', padding: dar ? '0 var(--bosluk-10)' : '0 var(--bosluk-16)', boxSizing: 'border-box', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', boxShadow: h ? '0 8px 22px hsl(var(--primary-navy) / 0.16)' : '0 4px 14px hsl(var(--primary-navy) / 0.10)', color: 'hsl(var(--text-strong))', textDecoration: 'none', transition: 'box-shadow var(--hareket-hizli) var(--hareket-egri)' }}>
            {yolIkon(y, '36px', 'hsl(var(--p2-tint))')}
            <b style={{ flex: 1, minWidth: 0, fontSize: dar ? 'var(--size-caption)' : 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.25 }}>{dar && y.kisa ? y.kisa : y.ad}</b>
            <span aria-hidden="true" style={{ flex: 'none', color: 'hsl(var(--primary-navy))', transform: h ? 'translateX(4px)' : 'none', transition: 'transform var(--hareket-normal) var(--hareket-egri)' }}>→</span>
          </a>
        )
      })}
    </nav>
  ) : (roller.some((r) => r.secili) || sabitYol) && kisaYollar.length ? (
    <nav aria-label={roller.find((r) => r.secili)?.ad || rolEtiket || baslik} style={{ display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'repeat(' + kisaYollar.length + ',minmax(0,1fr))', borderTop: CIZGI }}>
      {kisaYollar.map((y, i) => {
        const h = hv === 'y' + i
        return (
          <a key={y.ad} href={guvenliAdres(y.href) || '#'} onClick={yolTik(y)} {...uzerinde('y' + i)} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-14)', minHeight: mobil ? '56px' : '80px', padding: mobil ? 'var(--bosluk-10) var(--bosluk-6) var(--bosluk-10) 0' : 'var(--bosluk-16) var(--bosluk-20) var(--bosluk-8) ' + (i ? 'var(--bosluk-20)' : 0), borderLeft: !mobil && i ? CIZGI : 0, borderBottom: mobil && i < kisaYollar.length - 1 ? CIZGI : 0, color: 'hsl(var(--text-on-dark))', textDecoration: 'none' }}>
            {yolIkon(y, '40px', h ? 'hsl(var(--text-on-dark) / 0.16)' : 'hsl(var(--text-on-dark) / 0.08)', BEYAZ)}
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
              <b style={{ fontSize: 'var(--size-body)', fontWeight: 600, lineHeight: 1.25 }}>{y.ad}</b>
              {y.alt ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.4, color: 'hsl(var(--text-on-dark-muted))' }}>{y.alt}</span> : null}
            </span>
            <span aria-hidden="true" style={{ flex: 'none', transform: h ? 'translateX(4px)' : 'none', transition: 'transform var(--hareket-normal) var(--hareket-egri)' }}>→</span>
          </a>
        )
      })}
    </nav>
  ) : null

  return (
    <>
      {yapisan}
      <section ref={kokR} onTouchStart={cokMekan ? dokunBas : undefined} onTouchEnd={cokMekan ? dokunBit : undefined} style={{ position: 'relative', overflow: KOP ? 'visible' : 'hidden', isolation: 'isolate', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', borderRadius: mobil ? (KOP ? '0 0 var(--radius-kart-buyuk) var(--radius-kart-buyuk)' : 0) : 'var(--radius-kart-buyuk)', margin: mobil ? '0 calc(-1 * var(--space-page-mobile)) ' + (KOP ? '38px' : '0') : '0 0 ' + (KOP ? '36px' : '0'), padding: mobil ? (MK ? '0' : 'var(--bosluk-28)') + ' var(--space-page-mobile) ' + (KOP ? '0' : 'var(--bosluk-20)') : (MK ? '0' : 'var(--bosluk-56, 56px)') + ' var(--bosluk-56, 56px) ' + (KOP ? '0' : 'var(--bosluk-32)'), display: 'flex', flexDirection: 'column', gap: mobil || MK ? 'var(--bosluk-24)' : 'var(--bosluk-40)', fontFamily: 'var(--font-sans)', boxSizing: 'border-box', height: mobil ? undefined : 'var(--kapak-boy)', ...style }}>
        {arka ? (
          <>
            <MedyaImg src={arka} alt="" aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -2, width: '100%', height: '100%', objectFit: 'cover' }} />
            <span aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -1, background: mobil ? 'linear-gradient(0deg, hsl(var(--surface-deep) / 0.96) 0%, hsl(var(--surface-deep) / 0.82) 55%, hsl(var(--surface-deep) / 0.55) 100%)' : 'linear-gradient(90deg, hsl(var(--surface-deep) / 0.95) 0%, hsl(var(--surface-deep) / 0.88) 45%, hsl(var(--surface-deep) / 0.74) 75%, hsl(var(--surface-deep) / 0.66) 100%)' }}></span>
          </>
        ) : null}
        <span aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: -1, overflow: 'hidden', borderRadius: 'inherit', pointerEvents: 'none' }}>
          <span style={{ display: arka ? 'none' : undefined, position: 'absolute', zIndex: -1, right: mobil ? '-40%' : '-8%', top: mobil ? '-30%' : '-35%', width: mobil ? '120%' : '70%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(closest-side, hsl(var(--text-on-dark) / 0.10) 0%, hsl(var(--text-on-dark) / 0.04) 45%, transparent 100%)', pointerEvents: 'none' }}></span>
        </span>
        {mahaller?.length ? (
          <div style={{ position: 'relative', margin: mobil ? '0 calc(-1 * var(--space-page-mobile)) calc(-1 * var(--bosluk-8))' : '0 calc(-1 * var(--bosluk-56, 56px)) 0', background: 'hsl(var(--pq-ton-4))', boxShadow: 'inset 0 -1px 0 hsl(var(--pq-ton-1) / 0.35)', borderRadius: mobil ? 0 : 'var(--radius-kart-buyuk) var(--radius-kart-buyuk) 0 0' }}>
            <nav aria-label={mahalEtiket || baslik}>
              <div ref={sekR} style={{ display: 'flex', flexWrap: mobil ? 'nowrap' : 'wrap', columnGap: mobil || dar ? 'var(--bosluk-16)' : 'var(--bosluk-24)', rowGap: 0, overflowX: mobil ? 'auto' : 'visible', scrollbarWidth: 'none', margin: 0, padding: mobil ? '4px var(--space-page-mobile)' : '14px var(--bosluk-56, 56px)', boxSizing: 'border-box', minHeight: SH + 'px' }}>
                {mahaller.map((m) => (
                  <Secenek key={m.id} o={m} onSecildi={(el) => { const k = el.parentElement; if (mobil && k) kaydirSek(k, el, seciliSira(k), true) }} stil={{ position: 'relative', textDecoration: 'none', flex: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', padding: 0, border: 0, borderBottom: 'var(--cizgi-kalin) solid ' + (m.secili ? 'hsl(var(--text-on-dark))' : 'transparent'), marginBottom: 'calc(-1 * var(--cizgi-ince))', background: 'transparent', color: m.secili ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-on-dark-muted))', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: m.secili ? 700 : 500, whiteSpace: 'nowrap', cursor: 'pointer', transition: 'color var(--hareket-hizli) var(--hareket-egri)' }}>{HEDEF_EN}{m.ad}</Secenek>
                ))}
              </div>
            </nav>
            {mekanEl ? <div style={{ padding: mobil ? '0 0 var(--bosluk-8)' : '0 var(--bosluk-56, 56px) var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid hsl(var(--text-on-dark) / 0.10)' }}>{mekanEl}</div> : null}
            <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '100%', height: '32px', background: 'linear-gradient(180deg, hsl(var(--pq-ton-4)), hsl(var(--pq-ton-4) / 0))', pointerEvents: 'none' }}></span>
          </div>
        ) : null}
        <div style={{ display: 'grid', gridTemplateColumns: fotoVar ? 'minmax(0,7fr) minmax(0,5fr)' : 'minmax(0,1fr)', gap: 'var(--bosluk-40)', alignItems: mobil ? 'center' : 'safe center', gridTemplateRows: mobil ? undefined : 'minmax(0,1fr)', flex: mobil ? undefined : '1 1 0', minHeight: 0, paddingBottom: !mobil && KOP ? 'var(--bosluk-32)' : undefined }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: mobil ? 'var(--bosluk-14)' : 'var(--bosluk-18)', minWidth: 0 }}>
            {ust && !mobil && !MK ? <span style={{ lineHeight: 1.4, fontFamily: 'var(--font-mono)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'hsl(var(--text-on-dark-muted))' }}>{ust}</span> : null}
            <h1 style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-h1-mobil)' : 'var(--size-h1)', fontWeight: 'var(--weight-h1)', letterSpacing: '-0.025em', lineHeight: 1.08, textWrap: 'balance', maxWidth: fotoVar ? '24ch' : '28ch', ...(SABIT ? (mobil ? { height: 'calc(3 * 1.08em)', ...KIRP(3) } : { minHeight: 'calc(2 * 1.08em)' } /* URN-422 (2): 768'de başlık 3 satır; masaüstünde iki satır yeri tutulur, kırpma yok */) : {}) }}>{baslik}</h1>
            {mobil && !arka && (urunFoto || MK) ? (
              <div aria-hidden="true" style={{ position: 'relative', height: '160px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 'var(--bosluk-4)' }}>
                <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'radial-gradient(closest-side, hsl(var(--pq-ton-1) / 0.55), hsl(var(--pq-ton-1) / 0.15) 60%, transparent 100%)' }}></span>
                {urunFoto ? <MedyaImg src={urunFoto} alt="" style={{ position: 'relative', maxWidth: '78%', maxHeight: '88%', objectFit: 'contain', filter: 'drop-shadow(0 16px 20px hsl(var(--surface-deep) / 0.5))' }} /> : null}
              </div>
            ) : null}
            {alt && !mobil ? <p style={{ margin: 0, ...(SABIT ? { height: 'calc(2 * 1.55em)', ...KIRP(2) } : {}), fontSize: 'var(--size-editorial)', lineHeight: 1.55, color: 'hsl(var(--text-on-dark-muted))', textWrap: 'pretty', maxWidth: '46ch' }}>{alt}</p> : null}
            {atlaBicim === 'liste' ? listeEl : <>{hikayeEl}{seritEl}</>}
            {roller.length ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', marginTop: mobil ? 'var(--bosluk-6)' : 'var(--bosluk-14)' }}>
                {rolEtiket ? <span style={{ fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-on-dark-muted))' }}>{rolEtiket}</span> : null}
                <div role="group" aria-label={rolEtiket || baslik} style={{ display: 'flex', flexWrap: 'wrap', gap: dar && !mobil ? 'var(--bosluk-6)' : 'var(--bosluk-8)' }}>
                  {roller.map((r) => {
                    const on = !!r.secili, h = hv === 'r' + r.id
                    return (
                      <button key={r.id} type="button" aria-pressed={on} title={r.alt || undefined} onClick={r.onClick} {...uzerinde('r' + r.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-8)', height: 'var(--hedef-min)', padding: dar && !mobil ? '0 var(--bosluk-12) 0 var(--bosluk-10)' : '0 var(--bosluk-16) 0 var(--bosluk-12)', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid ' + (on ? 'hsl(var(--text-on-dark))' : h ? 'hsl(var(--text-on-dark) / 0.5)' : 'hsl(var(--text-on-dark) / 0.24)'), borderRadius: 'var(--radius-dugme)', background: on ? 'hsl(var(--surface-card))' : h ? 'hsl(var(--text-on-dark) / 0.08)' : 'transparent', color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer', transition: 'background-color var(--hareket-hizli) var(--hareket-egri), border-color var(--hareket-hizli) var(--hareket-egri), color var(--hareket-hizli) var(--hareket-egri)' }}>
                        {r.ikon ? <img src={guvenliAdres(r.ikon)} alt="" aria-hidden="true" width={18} height={18} style={on ? undefined : BEYAZ} /> : null}
                        {r.ad}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}
          </div>
          {fotoVar ? (
            <div aria-hidden="true" style={{ position: 'relative', aspectRatio: SABIT ? undefined : '1 / 0.82', alignSelf: SABIT ? 'stretch' : undefined, minHeight: 0, height: SABIT ? '100%' : undefined, maxHeight: SABIT ? '100%' : undefined, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ position: 'absolute', inset: '-20% -15%', background: 'radial-gradient(closest-side, hsl(var(--pq-ton-1) / 0.55), hsl(var(--pq-ton-1) / 0.15) 60%, transparent 100%)' }}></span>
              {!urunFoto ? null : gorselKart ? (
                <span style={{ position: 'relative', width: '78%', maxHeight: '100%', aspectRatio: '1', borderRadius: 'var(--radius-kart-buyuk)', background: 'hsl(var(--surface-card))', boxShadow: '0 24px 48px hsl(var(--surface-deep) / 0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                  <MedyaImg src={urunFoto} alt="" style={{ width: '82%', height: '82%', objectFit: 'contain' }} />
                </span>
              ) : <MedyaImg src={urunFoto} alt="" fetchPriority="high" {...(gorselOlcu === undefined ? {} : { width: gorselOlcu.g, height: gorselOlcu.y })} style={{ position: 'relative', maxWidth: '86%', maxHeight: '100%', ...(gorselOlcu === undefined ? {} : { height: 'auto' }), objectFit: 'contain', filter: 'drop-shadow(0 24px 32px hsl(var(--surface-deep) / 0.6))' }} />}
            </div>
          ) : null}
        </div>
        {urunler?.length ? (
          <div style={{ display: 'grid', gridAutoFlow: mobil ? 'column' : 'row', gridAutoColumns: mobil ? '46%' : undefined, gridTemplateColumns: mobil ? undefined : 'repeat(' + Math.min(urunler.length, 4) + ',minmax(0,1fr))', gap: mobil ? 'var(--bosluk-10)' : 'var(--bosluk-16)', overflowX: mobil ? 'auto' : 'visible', scrollbarWidth: 'none', margin: mobil ? '0 calc(-1 * var(--space-page-mobile))' : 0, padding: mobil ? '0 var(--space-page-mobile) var(--bosluk-4)' : 0, color: 'hsl(var(--text-strong))' }}>
            {urunler.slice(0, 4).map((u) => <ProductCard key={u.urun.sku} {...u} />)}
          </div>
        ) : null}
        {yollar}
      </section>
    </>
  )
}
