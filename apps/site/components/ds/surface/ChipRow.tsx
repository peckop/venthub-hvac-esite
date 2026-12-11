import React from 'react';

/* ChipRow · Çip şeridi (11-07, borç P2): çip grubunun tek kaynağı. kaydir (varsayılan): tek satır, parmakla yatay kayar, mobilde sayfa kenarına taşar · sar: satıra sığmayan alta iner.
 * Önce Belgeler ve Bilgi merkezinde aynı stil ayrı yazılıydı. */
export interface ChipRowProps {
  /** Erişilebilir ad (aria-label). */
  etiket?: string;
  kaydir?: boolean;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}

export function ChipRow({ etiket, kaydir = true, children, style }: ChipRowProps) {
  return (
    <div role="group" aria-label={etiket} style={kaydir
      ? { display: 'flex', flexWrap: 'nowrap', gap: 'var(--bosluk-8)', overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none', margin: 'calc(-1 * var(--bosluk-4)) calc(-1 * var(--space-page-mobile, 0px))', padding: 'var(--bosluk-4) var(--space-page-mobile, 0px)', ...style } /* 11-09 Recep "Tümü kesiliyor": çipin gölgesi ve odak halkası için üstte/altta 4 px pay; dikey kaydırma çubuğu çıkmaz */
      : { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)', ...style }}>
      {children}
    </div>
  );
}
