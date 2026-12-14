'use client'

import React from 'react'
import { Button } from '../button/Button'

/* SimilarRecords · Benzer kayıtlar (11-07, borç P5): "Bu kayıt zaten var olabilir" kutusu.
 * Tek kaynak: hızlı cari (PartyQuickAdd), hızlı yer (SiteQuickAdd), Cari kartı.
 * Yazı tutmaz: başlık ve eylem adı çağırandan (sözlük). Kayıt yoksa çizilmez. */
export interface SimilarRecord { id: string; ad: string; /** "C-0012 · vergi no aynı". */ alt?: string }
export interface SimilarRecordsProps {
  baslik?: string
  kayitlar: SimilarRecord[]
  /** Satır eylemi adı. */
  eylem?: string
  onSec?: (id: string) => void
  style?: React.CSSProperties
}

export function SimilarRecords({ baslik, kayitlar, eylem, onSec, style }: SimilarRecordsProps) {
  if (!kayitlar || !kayitlar.length) return null
  return (
    <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-12) var(--bosluk-14)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-inset))', ...style }}>
      {baslik ? <b style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>{baslik}</b> : null}
      {kayitlar.map((k) => <div key={k.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-4) var(--bosluk-12)' }}>
        <span style={{ minWidth: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}><b>{k.ad}</b>{k.alt ? <span style={{ color: 'hsl(var(--text-body))' }}>{' ' + k.alt}</span> : null}</span>
        {onSec && eylem ? <Button tur="baglanti" onClick={() => onSec(k.id)}>{eylem}</Button> : null}
      </div>)}
    </div>
  )
}
