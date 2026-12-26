'use client'

import React from 'react'
import { MedyaImg } from '../photo/MedyaImg'
import { Panel, type PanelEylem } from '../surface/Panel'
import { guvenliAdres } from '../listing/guvenliAdres'
import { sozluk, type Metin } from './metin'
import { useOdakTuzagi } from './odakTuzagi'

/* RelatedStrip · Bağlı kayıtlar (etkileşim şeması › 3 · 11-04): sayılı çipler; basınca o liste bu kayda süzülmüş açılır. Sayı 0 ise ilkAd düğmesi.
 * RecordLink · Kayıt bağlantısı (şema › 2). RecordPeek · Hızlı bakış (şema › 1–2): sağdan tek panel; kendi geçmişi var ("‹ önceki").
 * İçerik çağırandan: başlık, alt, uyarı, özet satırları, bağlı kayıtlar, en sık 2–3 eylem, "Aç ↗". */
export interface RelatedItem { id?: string; ad: string; n?: number; ilkAd?: string; onClick?: () => void }
export interface RelatedStripProps { ogeler: RelatedItem[]; style?: React.CSSProperties }
export interface RecordLinkProps { children: React.ReactNode; onBak?: (e: React.MouseEvent) => void; href?: string; style?: React.CSSProperties }
export interface RecordPeekProps {
  acik?: boolean
  onKapat?: () => void
  /** Panel geçmişinde bir önceki kayıt (verilmezse düğme yok). */
  onGeri?: () => void
  geriAd?: string
  baslik?: string
  alt?: string
  uyari?: React.ReactNode
  /** Görsel adresi (ürün). */
  gorsel?: string
  /** Belgeler: föy, BIM, sertifika (yeni sekmede). Güvensiz adres çizilmez. */
  belgeler?: Array<{ ad: string; href: string }>
  /** [etiket, değer] satırları. */
  ozet?: Array<[string, React.ReactNode]>
  bagli?: RelatedItem[]
  /** En sık 2–3 eylem; ana: dolu. */
  eylemler?: Array<{ ad: string; onClick?: () => void; ana?: boolean; disabled?: boolean }>
  /** Panelin ALTINDA sabit eylem çubuğu (ikincil: Vazgeç gibi sade, ana: dolu); gövdedeki `eylemler`den ayrı yuva. Yalnız panel kipinde (masaüstü sağ çekmece ve telefon alt sayfa). */
  altEylemler?: { ana?: PanelEylem; ikincil?: PanelEylem }
  /** "Aç ↗": tam sayfa sekme. */
  onAc?: () => void
  acAd?: string
  children?: React.ReactNode
  metin?: Metin
  mobil?: boolean
  /** 11-30 d-8: listenin sağında yerleşik panel; başlık yoksa bos yazısı. */
  yerinde?: boolean
  /** yerinde başlığın yanında durum rozeti. */
  rozet?: React.ReactNode
  bolumler?: Array<{ baslik: string; satirlar: Array<{ ad: React.ReactNode; deger?: React.ReactNode }> }>
  bos?: string
  /** d-58: kalıp kartı (uploads/08-pencereler-3.html · UrunOnizlemeKarti); telefonda ve yerinde kipte yok sayılır. */
  kalip?: boolean
}

const bosDeger = (v: React.ReactNode) => v == null || v === '' || v === '–' || v === '—' || v === '-'

export function RelatedStrip({ ogeler = [], style }: RelatedStripProps) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-6)', ...style }}>
      {ogeler.map((o) => {
        const bos = !o.n
        return (
          <button data-ds-ozel="ozel" key={o.id || o.ad} type="button" onClick={o.onClick} disabled={!o.onClick} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', border: bos ? 'var(--cizgi-ince) dashed hsl(var(--border-hairline))' : 0, borderRadius: 'var(--radius-dugme)', background: bos ? 'transparent' : 'hsl(var(--p2-tint))', fontFamily: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, color: o.onClick ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-body))', cursor: o.onClick ? 'pointer' : 'default' }}>
            <span>{bos && o.ilkAd ? o.ilkAd : o.ad}</span>{bos ? null : <>{' '}<span style={{ fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{o.n}</span></>}
          </button>
        )
      })}
    </div>
  )
}

/* Ekranda görünen her kayıt adı; basınca hızlı bakış (onBak), yoksa sayfa (href). Değiştiricili tık tarayıcıya kalır. */
export function RecordLink({ children, onBak, href, style }: RecordLinkProps) {
  const adres = guvenliAdres(href)
  const gorunus: React.CSSProperties = { color: 'hsl(var(--primary-navy))', fontWeight: 600, textDecoration: 'underline', textDecorationColor: 'hsl(var(--primary-navy) / .35)', textUnderlineOffset: '3px', ...style }
  if (!adres) return onBak
    ? <button type="button" data-ds-ozel="baglanti" onClick={onBak} style={{ padding: 0, border: 0, background: 'none', font: 'inherit', cursor: 'pointer', ...gorunus }}>{children}</button>
    : <span style={style}>{children}</span>
  return <a href={adres} onClick={(e) => {
    if (!onBak || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    e.preventDefault(); e.stopPropagation(); onBak(e)
  }} style={gorunus}>{children}</a>
}

export function RecordPeek({ acik = false, onKapat, onGeri, geriAd, baslik, alt, uyari, gorsel, belgeler = [], ozet = [], bagli = [], eylemler = [], altEylemler, onAc, acAd, children, metin, mobil = false, yerinde = false, rozet, bolumler = [], bos, kalip = false }: RecordPeekProps) {
  const M = sozluk(metin)
  const kart = React.useRef<HTMLDivElement>(null)
  useOdakTuzagi(kart, acik && kalip && !mobil && !yerinde, onKapat, { tuzak: false })
  const oz = ozet.filter(([, v]) => !bosDeger(v))
  const bol = bolumler.filter((b) => b && b.satirlar && b.satirlar.length)
  const bel = belgeler.map((b) => ({ ad: b.ad, href: guvenliAdres(b.href) })).filter((b): b is { ad: string; href: string } => !!b.href)
  const acYazi = acAd || M('pn.ac')
  if (kalip && !mobil && !yerinde) {
    if (!acik) return null
    return (
      <div ref={kart} tabIndex={-1} className="vh-kalip pt-acilir-urun-kart" data-kalip="" data-parca="UrunOnizlemeKarti" role="dialog" aria-label={baslik || undefined}>
        <div className="pt-acilir-ust"><span>{baslik}</span><span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>{rozet || null}<button data-vh-kapat="" type="button" className="pt-acilir-kapat" aria-label={M('pn.kapat', null, '×')} onClick={onKapat}>×</button></span></div>
        <div className="pt-acilir-ic">
          {onGeri ? <button data-ds-ozel="ozel" type="button" className="pt-ikincil-dugme" style={{ alignSelf: 'flex-start' }} onClick={onGeri}>‹ {geriAd || M('pn.onceki')}</button> : null}
          {gorsel || alt ? <div className="pt-urun-kart-ust-satir" style={gorsel ? undefined : { gridTemplateColumns: 'minmax(0,1fr)' }}>{gorsel ? <div className="pt-urun-kart-gorsel"><MedyaImg src={gorsel} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} /></div> : null}<div>{alt ? <div className="pt-mini-etiket">{alt}</div> : null}</div></div> : null}
          {uyari ? <div className="pt-son3-satis-kutu" role="status">{uyari}</div> : null}
          {oz.length ? <div className="pt-urun-3-veri">{oz.map(([k2, v], i) => <div key={i} className="pt-mini-bilgi"><div className="pt-mini-etiket">{k2}</div><div className="pt-mini-deger">{v}</div></div>)}</div> : null}
          {bel.length ? <div className="pt-son3-satis-kutu">{bel.map((b, i) => <a key={i} className="pt-son3-satir" href={b.href} target="_blank" rel="noopener noreferrer"><span>{b.ad}</span><span>↗</span></a>)}</div> : null}
          {bagli.length ? <div className="pt-son3-satis-kutu"><div className="pt-mini-etiket">{M('pn.bagli')}</div>{bagli.map((o, i) => <button data-ds-ozel="ozel" key={i} type="button" className="pt-son3-satir" disabled={!o.onClick} onClick={o.onClick}><span>{!o.n && o.ilkAd ? o.ilkAd : o.ad}</span><strong>{o.n || ''}</strong></button>)}</div> : null}
          {bol.map((b, bi) => <div key={bi} className="pt-son3-satis-kutu"><div className="pt-mini-etiket">{b.baslik}</div>{b.satirlar.map((s, si) => <div key={si} className="pt-son3-satir"><span>{s.ad}</span>{s.deger != null && s.deger !== '' ? <strong>{s.deger}</strong> : null}</div>)}</div>)}
          {children}
          {eylemler.length || onAc ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>{eylemler.map((e, i) => <button data-ds-ozel="ozel" key={i} type="button" className="pt-ikincil-dugme" disabled={e.disabled} onClick={e.onClick}>{e.ad}</button>)}{onAc ? <button data-ds-ozel="ozel" type="button" className="pt-ikincil-dugme" onClick={onAc}>{acYazi + ' ↗'}</button> : null}</div> : null}
          {!baslik && bos ? <div className="pt-mini-etiket">{bos}</div> : null}
        </div>
      </div>
    )
  }
  const dugme: React.CSSProperties = { minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', borderRadius: 'var(--radius-dugme)', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 700, cursor: 'pointer' }
  const cerceve = 'var(--cizgi-ince) solid hsl(var(--border-hairline))'
  const icEl = (
    <div data-record-peek="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
      {onGeri ? <button data-ds-ozel="ozel" type="button" onClick={onGeri} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12) 0 var(--bosluk-8)', border: cerceve, borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', fontFamily: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}><span aria-hidden="true">‹</span>{geriAd || M('pn.onceki')}</button> : null}
      {uyari ? <div role="status" style={{ padding: 'var(--bosluk-10) var(--bosluk-12)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-inset))', fontSize: 'var(--size-body-small)', lineHeight: 1.5 }}>{uyari}</div> : null}
      {gorsel ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 'var(--gorsel-hizli, 180px)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-subtle))', overflow: 'hidden' }}><MedyaImg src={gorsel} alt={baslik || ''} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} /></div> : null}
      {oz.length ? <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content minmax(0,1fr)', gap: 'var(--bosluk-6) var(--bosluk-14)', fontSize: 'var(--size-body-small)' }}>{oz.map(([k, v], i) => <React.Fragment key={i}><dt style={{ color: 'hsl(var(--text-body))' }}>{k}</dt><dd style={{ margin: 0, fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}>{v}</dd></React.Fragment>)}</dl> : null}
      {bel.length ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-6) var(--bosluk-16)' }}>{bel.map((b, i) => <a key={i + ':' + b.ad} href={b.href} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', fontSize: 'var(--size-body-small)', fontWeight: 700, color: 'hsl(var(--primary-navy))' }}>{b.ad + ' ↗'}</a>)}</div> : null}
      {bagli.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}><b style={{ fontSize: 'var(--size-body-small)' }}>{M('pn.bagli')}</b><RelatedStrip ogeler={bagli} /></div> : null}
      {bol.map((b, bi) => <section key={bi} className="vh-onz-bolum"><h3 className="vh-onz-baslik">{b.baslik}</h3>{b.satirlar.map((s, si) => <div key={si} className="vh-onz-satir"><span title={typeof s.ad === 'string' ? s.ad : undefined}>{s.ad}</span>{s.deger != null && s.deger !== '' ? <strong>{s.deger}</strong> : null}</div>)}</section>)}
      {children}
      {eylemler.length || onAc ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', paddingTop: 'var(--bosluk-4)' }}>
        {eylemler.map((e, i) => <button data-ds-ozel="ozel" key={i + ':' + e.ad} type="button" onClick={e.onClick} disabled={e.disabled} style={{ ...dugme, border: e.ana ? 0 : cerceve, background: e.ana ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: e.ana ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))' }}>{e.ad}</button>)}
        {onAc ? <button data-ds-ozel="ozel" type="button" onClick={onAc} style={{ ...dugme, border: cerceve, background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))' }}>{acYazi + ' ↗'}</button> : null}
      </div> : null}
    </div>
  )
  if (yerinde) return acik ? <aside className="vh-onz" aria-label={baslik || undefined}><header className="vh-onz-ust"><div className="vh-onz-ad"><strong>{baslik}</strong>{rozet || null}</div>{alt ? <div className="vh-onz-alt">{alt}</div> : null}</header>{baslik ? icEl : <p className="vh-onz-bos">{bos || ''}</p>}</aside> : null
  return <Panel acik={acik} mobil={mobil} genislik={440} onKapat={onKapat} metin={metin} baslik={baslik} alt={alt} eylemler={altEylemler}>{icEl}</Panel>
}
