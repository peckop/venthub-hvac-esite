import React from 'react';

/**
 * OrderRow · Sıra satırı — sıralanan listenin satırı (<li>): sıra no + içerik; düğmeler (↑ ↓ kaldır) çağırandan children içinde. <ol> içinde kullanılır.
 */
export interface OrderRowProps {
  no: number | string;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}


/* OrderRow · Sıra satırı (11-07, borç P2): sıralanan listenin satırı — sıra no + içerik + (çağıranın) ↑ ↓ / kaldır düğmeleri.
 * Tek kaynak: Katalog içerik (bölüm sırası, öne çıkanlar), Ürün kartı › Görseller. Önce üç yerde aynı stil elle yazılıydı. */
export function OrderRow({ no, children, style }: OrderRowProps) {
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-4) 0', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', ...style }}>
      <span style={{ flex: 'none', width: 'var(--bosluk-24)', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: 'hsl(var(--primary-navy))' }}>{no}</span>
      {children}
    </li>
  );
}
