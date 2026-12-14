'use client'

import React from 'react'
import { PhotoStage } from '../photo/PhotoStage'
import { guvenliAdres } from './guvenliAdres'

/* Bağlantı satırı · LinkRow — alt seviyeye giden tek satır: isteğe bağlı küçük fotoğraf · ad (+ alt satır) · sağda sayı · ›. Her zaman gerçek <a href> (SEO).
 * Tek kaynak: CategoryCard alt satırları ve ürün grubu tür listesinin seri satırları (Recep 10-28 D). */
export interface LinkRowProps {
  ad: React.ReactNode
  /** Alt satır ("Vortice · 12 model"). Verilirse satır iki satırlı, ad koyu. */
  alt?: React.ReactNode
  /** Sağda sayı. */
  sag?: React.ReactNode
  /** Fotoğraf (null = boş kutu; verilmezse sütun yok). */
  foto?: string | null
  href?: string
  onClick?: (e: React.MouseEvent) => void
  /** 'kucuk' 44×36 (kart içi) · 'orta' 48×48 (liste). */
  fotoBoy?: 'kucuk' | 'orta'
  /** Sağda › oku. */
  ok?: boolean
  /** Çizgi üstte (kart içi, varsayılan) ya da altta (liste). */
  cizgi?: 'ust' | 'alt' | 'yok'
  style?: React.CSSProperties
}

export function LinkRow({ ad, alt, sag, foto, href, onClick, fotoBoy = 'kucuk', ok = false, cizgi = 'ust', style }: LinkRowProps) {
  const [hv, setHv] = React.useState(false)
  const iki = alt != null && alt !== ''
  return (
    <a href={guvenliAdres(href) || '#'} onClick={(e) => { if (onClick) { e.stopPropagation(); e.preventDefault(); onClick(e) } }} onKeyDown={(e) => e.stopPropagation()} onMouseEnter={() => setHv(true)} onMouseLeave={() => setHv(false)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: iki ? 'var(--bosluk-12)' : 'var(--bosluk-10)', minHeight: iki ? 'var(--bosluk-56)' : 'var(--bosluk-48)', padding: iki ? 'var(--bosluk-6) 0' : '0', boxSizing: 'border-box', borderTop: cizgi === 'ust' ? 'var(--cizgi-ince) solid hsl(var(--border-row))' : 0, borderBottom: cizgi === 'alt' ? 'var(--cizgi-ince) solid hsl(var(--border-row))' : 0, fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', color: iki ? 'hsl(var(--text-strong))' : 'hsl(var(--primary-navy))', background: hv ? 'hsl(var(--surface-subtle))' : 'transparent', textDecoration: 'none', cursor: 'pointer', transition: 'background-color 200ms ease', ...style }}>
      {foto !== undefined ? (foto ? <PhotoStage src={foto} alt="" boy="satir" genislik={fotoBoy === 'orta' ? '48px' : '44px'} yukseklik={fotoBoy === 'orta' ? 48 : 36} kose="var(--radius-kucuk)" /> : <span aria-hidden="true" style={{ flex: 'none', width: fotoBoy === 'orta' ? '48px' : '44px', height: fotoBoy === 'orta' ? '48px' : '36px', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))' }}></span>) : null}
      <span style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
        <span style={iki ? { fontSize: 'var(--size-body)', fontWeight: 600, lineHeight: 1.3 } : undefined}>{ad}</span>
        {iki ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.4, color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{alt}</span> : null}
      </span>
      {sag != null ? <span style={{ flex: 'none', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{sag}</span> : null}
      {ok ? <span aria-hidden="true" style={{ flex: 'none', fontSize: 'var(--size-h3)', lineHeight: 1, color: 'hsl(var(--primary-navy))' }}>›</span> : null}
    </a>
  )
}
