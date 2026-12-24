'use client'

import React from 'react'
import { OlcuBaglam } from '../shell/KiyasBaglam'
import { Card } from '../surface/Card'

/* StepCard — numaralı adım ("Nasıl teklif alınır"). Card + numara dairesi + metin.
 * durum: bitti → ✓ cyan-ink · simdi (varsayılan) → petrol dolu · sonra → çerçeveli daire, soluk kart. */
export interface StepCardProps {
  no: number | string
  /** Kalın başlık satırı; verilirse metin altında açıklama olur. */
  baslik?: React.ReactNode
  metin?: React.ReactNode
  durum?: 'bitti' | 'simdi' | 'sonra'
  /** bitti adımında ✓ yerine ekran okuyucuya okunan yazı ("Tamamlandı"). */
  durumEtiketi?: string
  style?: React.CSSProperties
}

const RENK = {
  bitti: { bg: 'hsl(var(--brand-cyan-ink))', fg: 'hsl(var(--text-on-dark))', bd: 'transparent' },
  simdi: { bg: 'hsl(var(--primary-navy))', fg: 'hsl(var(--text-on-dark))', bd: 'transparent' },
  sonra: { bg: 'hsl(var(--surface-card))', fg: 'hsl(var(--primary-navy))', bd: 'hsl(var(--border-control))' },
}

export function StepCard({ no, baslik, metin, durum = 'simdi', durumEtiketi, style }: StepCardProps) {
  const MOB = React.useContext(OlcuBaglam)
  const D = RENK[durum]
  const boy = MOB ? '28px' : '40px'
  const etiket = durum === 'bitti' ? durumEtiketi : undefined
  return (
    <Card dolgu={MOB ? '12px 14px' : '18px 20px'} style={{ display: 'grid', gridTemplateColumns: boy + ' minmax(0,1fr)', gap: MOB ? '10px' : '14px', alignItems: 'start', ...(durum === 'sonra' ? { background: 'hsl(var(--surface-subtle))' } : {}), ...style }}>
      <span role={etiket ? 'img' : undefined} aria-label={etiket} style={{ width: boy, height: boy, boxSizing: 'border-box', borderRadius: '999px', background: D.bg, color: D.fg, border: 'var(--cizgi-orta) solid ' + D.bd, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--size-editorial)' /* TL-32 (kabul D2, 375): prototipte numara telefonda da 17 px (28 px daire); önceden telefonda 13 px'ti */, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{durum === 'bitti' ? '✓' : no}</span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0 }}>
        {baslik ? <span style={{ fontSize: 'var(--size-body)', fontWeight: 600, lineHeight: 1.4 }}>{baslik}</span> : null}
        {metin ? <span style={{ fontSize: baslik || MOB ? 'var(--size-body-small)' : 'var(--size-body)', lineHeight: MOB ? 1.4 : 1.5, color: baslik ? 'hsl(var(--text-body))' : undefined, textWrap: 'pretty' }}>{metin}</span> : null}
      </span>
    </Card>
  )
}
