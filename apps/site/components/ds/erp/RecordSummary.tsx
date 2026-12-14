'use client'

import React from 'react'

/* RecordSummary · Özet şeridi — kayıt kartı kalıbının üst sayıları (RH derin inceleme §5 · Recep 11-05).
 * 3–5 kutu: ad (küçük) · değer (büyük, sabit genişlikli rakam) · alt (tutar ya da açıklama). Basılan kutu ilgili listeye ya da sekmeye götürür.
 * Cari, proje, ürün, teklif aynı parçayı kullanır; sayfa kendi kutusunu çizmez. */
export interface RecordSummaryItem {
  ad: string
  deger: string
  /** Tutar ya da kısa açıklama. */
  alt?: string
  /** Dikkat isteyen değer (risk aşımı): kiremit. */
  uyari?: boolean
  /** 0–1: değerin altında ince kullanım çubuğu. Verilmezse çizilmez. */
  oran?: number
  onClick?: () => void
}
export interface RecordSummaryProps {
  ogeler: RecordSummaryItem[]
  etiket?: string
  /** Şerit kipi: tek kutu, ince ayırıcı, alçak; bölmeler eşit. */
  serit?: boolean
  /** Gösterge kipi (f-93): ad gövde boyunda koyu, değer H1. Şerit kipinde etkisiz. */
  iri?: boolean
  style?: React.CSSProperties
}

const uyariRenk = 'hsl(var(--uyari-renk, var(--action-terracotta-deep)))'

function Cubuk({ oran, uyari }: { oran: number; uyari?: boolean }) {
  return <span aria-hidden="true" data-ozet-cubuk="" style={{ alignSelf: 'stretch', height: 'var(--bosluk-4)', borderRadius: 'var(--bosluk-2)', background: 'hsl(var(--surface-inset))', overflow: 'hidden' }}><span style={{ display: 'block', height: '100%', width: Math.round(Math.max(0, Math.min(1, oran)) * 100) + '%', background: uyari ? uyariRenk : 'hsl(var(--primary-navy))' }}></span></span>
}

export function RecordSummary({ ogeler = [], etiket, serit = false, iri = false, style }: RecordSummaryProps) {
  const grup = etiket ? { role: 'group', 'aria-label': etiket } : {}
  if (serit) return (
    <div data-kayit-ozet="" data-ozet-serit="" {...grup} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, var(--kolon-mini, 120px)), 1fr))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))', overflow: 'hidden', fontFamily: 'var(--font-sans)', ...style }}>
      {ogeler.map((o, i) => {
        const tek: React.CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }
        const ic = <><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', ...tek }}>{o.ad}</span><b style={{ fontSize: 'var(--size-body)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: o.uyari ? uyariRenk : 'hsl(var(--text-strong))' }}>{o.deger}</b>{o.alt ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums', ...tek }}>{o.alt}</span> : null}{o.oran != null ? <Cubuk oran={o.oran} uyari={o.uyari} /> : null}</>
        const k: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 'var(--bosluk-2)', minWidth: 0, minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-6) var(--bosluk-12)', boxSizing: 'border-box', border: 0, boxShadow: 'calc(-1 * var(--cizgi-ince)) 0 0 hsl(var(--border-row))', background: 'transparent', fontFamily: 'inherit', textAlign: 'left', color: 'inherit' }
        return o.onClick ? <button data-ds-ozel="ozel" key={i} type="button" title={o.alt || undefined} onClick={o.onClick} style={{ ...k, cursor: 'pointer' }}>{ic}</button> : <div key={i} title={o.alt || undefined} style={k}>{ic}</div>
      })}
    </div>
  )
  return (
    <div data-kayit-ozet="" {...grup} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,180px),1fr))', gap: 'var(--bosluk-12)', fontFamily: 'var(--font-sans)', ...style }}>
      {ogeler.map((o, i) => {
        const ic = <>
          <span style={{ fontSize: iri ? 'var(--size-body)' : 'var(--size-caption)', fontWeight: iri ? 600 : undefined, color: iri ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))' }}>{o.ad}</span>
          <b style={{ fontSize: iri ? 'var(--size-h1)' : 'var(--size-h3)', lineHeight: iri ? 1.15 : undefined, fontWeight: iri ? 700 : undefined, fontVariantNumeric: 'tabular-nums', color: o.uyari ? uyariRenk : 'hsl(var(--text-strong))' }}>{o.deger}</b>
          {o.alt ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{o.alt}</span> : null}
          {o.oran != null ? <Cubuk oran={o.oran} uyari={o.uyari} /> : null}
        </>
        const kutu: React.CSSProperties = { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: iri ? 'var(--bosluk-6)' : 'var(--bosluk-4)', ...(iri ? { boxShadow: 'var(--shadow-ince)' } : {}), minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-14) var(--bosluk-16)', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', fontFamily: 'inherit', textAlign: 'left', color: 'inherit' }
        return o.onClick
          ? <button data-ds-ozel="ozel" data-uyari={o.uyari ? 'true' : undefined} key={i} type="button" onClick={o.onClick} style={{ ...kutu, cursor: 'pointer', transition: 'border-color var(--hareket-normal) var(--hareket-egri)' }} onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'hsl(var(--primary-navy))' }} onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'hsl(var(--border-hairline))' }}>{ic}</button>
          : <div key={i} data-uyari={o.uyari ? 'true' : undefined} style={kutu}>{ic}</div>
      })}
    </div>
  )
}
