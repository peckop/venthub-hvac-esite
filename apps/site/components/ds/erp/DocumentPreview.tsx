'use client'

import React from 'react'
import { MedyaImg } from '../photo/MedyaImg'
import { Button } from '../button/Button'
import { kaydirmaKilit } from '../shell/KiyasBaglam'
import { useOdakTuzagi } from './odakTuzagi'

/* DocumentPreview · Belge önizleme (C-2 2. adım · 11-07): müşteriye gidecek belge, gönderimden önce. Teklif · Sipariş · İrsaliye · Fatura aynı parça.
 * DocumentSheet · yalnız A4 sayfa (müşteri onay sayfası C-3 de bunu kullanır).
 * Düzen DESIGN-BELGE Teklif v3; türe göre ne çizileceği çağırandan (belge.js EKRAN), parça yalnız çizer.
 * Sütunlar veriyle: irsaliye fiyatsız, fatura KDV sütunlu. Boş bölüm çizilmez. Ölçüler token'dan (tipografi.css).
 * Yazdır: tarayıcı PDF; yazdırırken yalnız sayfa basılır (panel.css [data-belge-sayfa]). Esc kapatır. */
export interface DocColumn {
  id: string
  ad: string
  /** Sağa yaslı (sayı). */
  sag?: boolean
  /** CSS genişlik, ör. "16%". */
  gen?: string
  koyu?: boolean
  soluk?: boolean
}
/** Kalem satırı ya da bölüm başlığı (bolum verilirse başlık satırı). */
export interface DocRow {
  bolum?: string
  no?: number
  /** Hücreler: sütun id → değer. İlk sütun ad. */
  h?: Record<string, React.ReactNode>
  /** İlk sütunun altında soluk satır (kod · alternatif). */
  alt?: string
  /** Ürün görseli, 44 px, adın solunda. */
  gorsel?: string
  /** Temel teknik değerler tek satır. */
  teknik?: string
}
export interface DocField { ad: string; deger?: string; alt?: string }
export interface DocumentSheetProps {
  /** Belge türü adı: Teklif · Sipariş · İrsaliye · Fatura. */
  tur: string
  durum?: string
  firma: string
  firmaAlt?: string
  kunye?: DocField[]
  taraflar?: DocField[]
  kalemBaslik?: string
  sutunlar: DocColumn[]
  satirlar: DocRow[]
  toplamlar?: { ad: string; tutar: string }[]
  /** Yoksa toplam kutusu çizilmez (irsaliye). */
  genel?: { ad: string; tutar: string }
  /** Fatura: "Yalnız …". */
  yaziIle?: string
  kosulBaslik?: string
  kosullar?: { ad: string; metin: string }[]
  not?: string
  /** 0–2 imza kutusu. */
  imzalar?: { ad: string; isim?: string; alt: string }[]
  alt?: string
  /** Ekler listesi: belgeyle gönderilen teknik föyler. Boşsa çizilmez. */
  ekler?: { baslik: string; liste: { ad: string; alt?: string }[] }
}
export interface DocumentPreviewProps extends DocumentSheetProps {
  acik: boolean
  baslik: string
  /** Araç çubuğunda kısa not. */
  aracNot?: string
  yazdirAd: string
  kapatAd: string
  /** Yoksa tarayıcı yazdır (PDF). */
  onYazdir?: () => void
  onKapat: () => void
}

const cizgiK = 'var(--cizgi-orta) solid hsl(var(--primary-navy))', cizgiI = 'var(--cizgi-ince) solid hsl(var(--border-hairline))'
const soluk: React.CSSProperties = { fontSize: 'var(--belge-ekran-kucuk)', color: 'hsl(var(--text-body))' }
const hucre: React.CSSProperties = { padding: 'var(--belge-hucre)', borderBottom: cizgiI, verticalAlign: 'top' }
const bolumBaslik: React.CSSProperties = { fontFamily: 'var(--font-baslik)', fontSize: 'var(--belge-ara)' }

export function DocumentSheet({ tur, durum, firma, firmaAlt, kunye = [], taraflar = [], kalemBaslik, sutunlar = [], satirlar = [], toplamlar = [], genel, yaziIle, kosulBaslik, kosullar = [], not, imzalar = [], alt, ekler }: DocumentSheetProps) {
  const n = sutunlar.length + 1
  return (
    <article data-belge-sayfa="" style={{ boxSizing: 'border-box', width: '100%', maxWidth: 'var(--belge-sayfa-gen)', margin: '0 auto', padding: 'var(--belge-kenar)', background: 'hsl(var(--surface-card))', boxShadow: 'var(--shadow-overlay)', fontFamily: 'var(--font-sans)', fontSize: 'var(--belge-ekran-yazi)', lineHeight: 1.45, color: 'hsl(var(--text-strong))', fontVariantNumeric: 'tabular-nums' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--bosluk-24)', paddingBottom: 'var(--bosluk-14)', borderBottom: cizgiK }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0 }}><b style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--belge-firma)' }}>{firma}</b>{firmaAlt ? <span style={soluk}>{firmaAlt}</span> : null}</div>
        <div style={{ textAlign: 'right' }}><b style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--belge-tur)', textTransform: 'uppercase', letterSpacing: '.02em' }}>{tur}</b>{durum ? <div style={soluk}>{durum}</div> : null}</div>
      </header>
      {kunye.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(var(--belge-kunye-min),1fr))', gap: 'var(--bosluk-12) var(--bosluk-16)', padding: 'var(--bosluk-14) 0', borderBottom: cizgiI }}>{kunye.map((x, i) => <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}><span style={soluk}>{x.ad}</span><b style={{ overflowWrap: 'anywhere' }}>{x.deger || '–'}</b></div>)}</div> : null}
      {taraflar.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(var(--belge-taraf-min),1fr))', gap: 'var(--bosluk-16) var(--bosluk-32)', padding: 'var(--bosluk-16) 0', borderBottom: cizgiI }}>{taraflar.map((x, i) => <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}><span style={soluk}>{x.ad}</span><b>{x.deger || '–'}</b>{x.alt ? <span style={{ ...soluk, whiteSpace: 'pre-line' }}>{x.alt}</span> : null}</div>)}</div> : null}
      {kalemBaslik ? <h2 style={{ margin: 'var(--bosluk-20) 0 var(--bosluk-8)', ...bolumBaslik }}>{kalemBaslik}</h2> : null}
      <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--belge-ekran-kucuk)' }}>
        <thead><tr><th style={{ ...hucre, borderBottom: cizgiK, textAlign: 'right', width: 'var(--belge-sira-gen)' }}>#</th>{sutunlar.map((s) => <th key={s.id} style={{ ...hucre, borderBottom: cizgiK, textAlign: s.sag ? 'right' : 'left', width: s.gen || 'auto' }}>{s.ad}</th>)}</tr></thead>
        <tbody>{satirlar.map((r, i) => r.bolum != null
          ? <tr key={i}><td colSpan={n} style={{ padding: 'var(--bosluk-12) var(--belge-hucre) var(--bosluk-4)', fontSize: 'var(--belge-ekran-kucuk)', fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{r.bolum}</td></tr>
          : <tr key={i}><td style={{ ...hucre, textAlign: 'right', color: 'hsl(var(--text-body))' }}>{r.no}</td>{sutunlar.map((s, j) => <td key={s.id} style={{ ...hucre, textAlign: s.sag ? 'right' : 'left', whiteSpace: s.sag ? 'nowrap' : 'normal', fontWeight: s.koyu ? 600 : 400, color: s.soluk ? 'hsl(var(--text-body))' : 'inherit' }}>{j === 0 ? <div style={{ display: 'flex', gap: 'var(--bosluk-8)', alignItems: 'flex-start' }}>{r.gorsel ? <MedyaImg src={r.gorsel} alt="" style={{ flex: 'none', width: 'var(--gorsel-44)', height: 'var(--gorsel-44)', objectFit: 'contain', mixBlendMode: 'multiply' }} /> : null}<div style={{ minWidth: 0 }}><div>{r.h?.[s.id]}</div>{r.alt ? <div style={soluk}>{r.alt}</div> : null}{r.teknik ? <div style={soluk}>{r.teknik}</div> : null}</div></div> : r.h?.[s.id]}</td>)}</tr>)}</tbody>
      </table></div>
      {genel ? <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 'var(--bosluk-12)' }}><div style={{ width: '100%', maxWidth: 'var(--belge-toplam-gen)', display: 'flex', flexDirection: 'column' }}>
        {toplamlar.map((x, i) => <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-12)', padding: 'var(--belge-hucre)', borderBottom: cizgiI }}><span style={{ color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}>{x.ad}</span><span style={{ whiteSpace: 'nowrap' }}>{x.tutar}</span></div>)}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-8) var(--belge-hucre)', borderBottom: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))', fontWeight: 700, fontSize: 'var(--belge-genel)' }}><span style={{ whiteSpace: 'nowrap' }}>{genel.ad}</span><span style={{ whiteSpace: 'nowrap' }}>{genel.tutar}</span></div>
        {yaziIle ? <div style={{ ...soluk, paddingTop: 'var(--bosluk-4)', textAlign: 'right' }}>{yaziIle}</div> : null}
      </div></div> : null}
      {kosullar.length ? <><h2 style={{ margin: 'var(--bosluk-24) 0 var(--bosluk-8)', ...bolumBaslik }}>{kosulBaslik}</h2><div style={{ display: 'grid', gridTemplateColumns: 'var(--belge-kosul-ad) minmax(0,1fr)', gap: 'var(--bosluk-6) var(--bosluk-16)', fontSize: 'var(--belge-ekran-kucuk)' }}>{kosullar.map((x, i) => <React.Fragment key={i}><b>{x.ad}</b><span style={{ whiteSpace: 'pre-line' }}>{x.metin}</span></React.Fragment>)}</div></> : null}
      {ekler && ekler.liste && ekler.liste.length ? <><h2 style={{ margin: 'var(--bosluk-24) 0 var(--bosluk-8)', ...bolumBaslik }}>{ekler.baslik}</h2><ol style={{ margin: 0, paddingLeft: 'var(--bosluk-20)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', fontSize: 'var(--belge-ekran-kucuk)' }}>{ekler.liste.map((x, i) => <li key={i}>{x.ad}{x.alt ? <span style={soluk}>{' · ' + x.alt}</span> : null}</li>)}</ol></> : null}
      {not ? <p style={{ margin: 'var(--bosluk-16) 0 0', fontSize: 'var(--belge-ekran-kucuk)', whiteSpace: 'pre-line' }}>{not}</p> : null}
      {imzalar.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(var(--belge-taraf-min),1fr))', gap: 'var(--bosluk-24)', paddingTop: 'var(--bosluk-32)' }}>{imzalar.map((x, i) => <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', minHeight: 'var(--belge-imza-boy)', padding: 'var(--bosluk-14)', border: cizgiI, borderRadius: 'var(--radius-kart)' }}><span style={soluk}>{x.ad}</span>{x.isim ? <b>{x.isim}</b> : null}<span style={{ flex: 1 }}></span><span style={{ ...soluk, borderTop: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', paddingTop: 'var(--bosluk-4)' }}>{x.alt}</span></div>)}</div> : null}
      {alt ? <footer style={{ ...soluk, marginTop: 'var(--bosluk-24)', paddingTop: 'var(--bosluk-8)', borderTop: cizgiI, whiteSpace: 'pre-line' }}>{alt}</footer> : null}
    </article>
  )
}

export function DocumentPreview({ acik, baslik, aracNot, yazdirAd, kapatAd, onYazdir, onKapat, ...belge }: DocumentPreviewProps) {
  const pencere = React.useRef<HTMLDivElement>(null)
  useOdakTuzagi(pencere, acik, onKapat)
  React.useEffect(() => (acik ? kaydirmaKilit() : undefined), [acik])
  /* 11-14 tur 9 bulgu 13: kapatma tıklaması arkadaki satıra geçmez. Dinleyici 250 ms sonra ya da sökülürken kaldırılır. */
  const yutR = React.useRef<(() => void) | null>(null)
  React.useEffect(() => () => yutR.current?.(), [])
  const kapat = (e: React.MouseEvent) => {
    e.stopPropagation(); e.preventDefault()
    yutR.current?.()
    const yut = (c: Event) => { c.stopPropagation(); c.preventDefault() }
    document.addEventListener('click', yut, { capture: true, once: true })
    const t = setTimeout(() => yutR.current?.(), 250)
    yutR.current = () => { clearTimeout(t); document.removeEventListener('click', yut, { capture: true }); yutR.current = null }
    onKapat()
  }
  if (!acik) return null
  return (
    <div ref={pencere} tabIndex={-1} role="dialog" aria-modal="true" aria-label={baslik} data-belge-onizleme="" style={{ position: 'fixed', inset: 0, zIndex: 80, display: 'flex', flexDirection: 'column', background: 'hsl(var(--surface-subtle))' }}>
      <div data-onizleme-arac="" style={{ flex: 'none', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-12)', minHeight: 'var(--kontrol-56)', padding: '0 var(--bosluk-16)', borderBottom: cizgiI, background: 'hsl(var(--surface-card))' }}>
        <b style={{ flex: 1, minWidth: 0, fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)' }}>{baslik}</b>
        {aracNot ? <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{aracNot}</span> : null}
        <Button tur="cerceveli" onClick={onYazdir || (() => window.print())}>{yazdirAd || '⎙'}</Button>
        <Button tur="kapat" aria-label={kapatAd || '×'} onClick={kapat}>×</Button>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 'var(--bosluk-24) var(--bosluk-12)' }}><DocumentSheet {...belge} /></div>
    </div>
  )
}
