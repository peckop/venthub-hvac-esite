import React from 'react';

/* SectionPanel — bölüm paneli (Recep 10-26 · kural C): birden çok kartı bir grup olarak toplayan tonlu yüzey. Tek öğe kartı değildir (o Card).
 * Zemin --p2-tint, köşe --radius-kart, dolgu 14 (mobil 12). Çizgi yok: içindeki beyaz kartlar tondan ayrılır. İçerik children'dan. */

/** Arşivdeki `...rest` kalıbı: kök öğeye geçen ek öznitelikler. */
type SectionPanelEk = Omit<React.HTMLAttributes<HTMLDivElement>, 'style' | 'children'>

export interface SectionPanelProps extends SectionPanelEk {
  children?: React.ReactNode;
  mobil?: boolean;
  style?: React.CSSProperties;
}

export function SectionPanel({ children, mobil = false, style, ...rest }: SectionPanelProps) {
  return <div style={{ background: 'hsl(var(--p2-tint))', borderRadius: 'var(--radius-kart)', padding: mobil ? '12px' : '14px', boxSizing: 'border-box', minWidth: 0, ...style }} {...rest}>{children}</div>;
}
