'use client'

import React from 'react'

/* Görünüm düğmesi · ViewToggle — Liste / Kart (44 px oval, seçili dolu petrol). Tek kaynak: ListToolbar ve ürün grubu "Ne tür…" başlığı bunu kullanır (Recep 10-28 D).
 * Seçim adresi değiştirmez (SEO: tek adres); hatırlama çağıranda (localStorage). */
export interface ViewToggleProps {
  deger?: 'liste' | 'kart'
  onDegisim?: (v: 'liste' | 'kart') => void
  /** Sözlük: t.gorunum, t.liste, t.kart. */
  metin?: Record<string, string | null>
  mobil?: boolean
  style?: React.CSSProperties
}

const IKON: React.CSSProperties = { stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }

export function ViewToggle({ deger, onDegisim, metin, style }: ViewToggleProps) {
  const M = (k: string): string => { const s = metin && metin[k]; return s == null ? (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* sözlük yüklenirken boş */ : s }
  const [ic, setIc] = React.useState<'liste' | 'kart'>('liste')
  const V = deger ?? ic
  const b = (id: 'liste' | 'kart', ad: string) => {
    const on = V === id
    return (
      <button data-etkin="genel" key={id} type="button" title={ad} aria-label={ad} aria-pressed={on} onClick={() => { if (deger === undefined) setIc(id); onDegisim?.(id) }} style={{ width: 'var(--hedef-min)', height: 'var(--hedef-min)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))', cursor: 'pointer', transition: 'background var(--hareket-hizli),color var(--hareket-hizli)' }}>
        {id === 'liste'
          ? <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" style={IKON}><path d="M9 6h11M9 12h11M9 18h11"></path><circle cx="4.5" cy="6" r="1.2"></circle><circle cx="4.5" cy="12" r="1.2"></circle><circle cx="4.5" cy="18" r="1.2"></circle></svg>
          : <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" style={IKON}><rect x="4" y="4" width="7" height="7" rx="2"></rect><rect x="13" y="4" width="7" height="7" rx="2"></rect><rect x="4" y="13" width="7" height="7" rx="2"></rect><rect x="13" y="13" width="7" height="7" rx="2"></rect></svg>}
      </button>
    )
  }
  return <div role="group" aria-label={M('t.gorunum')} style={{ display: 'flex', gap: 'var(--bosluk-6)', flex: 'none', ...style }}>{[b('liste', M('t.liste')), b('kart', M('t.kart'))]}</div>
}
