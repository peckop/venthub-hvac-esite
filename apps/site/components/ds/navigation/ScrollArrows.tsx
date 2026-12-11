'use client'

import React from 'react';

/* ScrollArrows — yatay şeridin ‹ › düğmeleri (Recep 10-26: ana sayfada 3 yerde aynı kod → bileşen). 44 px daire, --border-control, kart zemini. */
export interface ScrollArrowsProps {
  onOnceki?: (e: React.MouseEvent) => void;
  onSonraki?: (e: React.MouseEvent) => void;
  /** Erişilebilir ad (sözlükten). */
  oncekiEtiket?: string;
  sonrakiEtiket?: string;
  style?: React.CSSProperties;
}
export function ScrollArrows({ onOnceki, onSonraki, oncekiEtiket, sonrakiEtiket, style }: ScrollArrowsProps) {
  const d: React.CSSProperties = { width: 'var(--hedef-min)', height: 'var(--hedef-min)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: '999px', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', fontSize: 'var(--size-h3)', lineHeight: 1, cursor: 'pointer', fontFamily: 'var(--font-sans)' };
  return (
    <div style={{ display: 'flex', gap: 'var(--bosluk-6)', flex: 'none', ...style }}>
      <button data-etkin="genel" type="button" onClick={onOnceki} aria-label={oncekiEtiket} style={d}>‹</button>
      <button data-etkin="genel" type="button" onClick={onSonraki} aria-label={sonrakiEtiket} style={d}>›</button>
    </div>
  );
}
