import React from 'react';

/* Çip (kılavuz G): tıklanır, oval; 36 px görünür, basılan alan görünmez payla 44 px (basma alanı kuralı, Recep 10-23). Seçilmemiş: --p2-tint zemin + petrol etiket (8.94 civarı).
 * Seçili: dolu petrol + beyaz + ✓ + --shadow-ince. Kiremit çipte yok. */

/** Arşivdeki `...rest` kalıbı: çip öğesine geçen ek öznitelikler. */
type ChipEk = Omit<React.HTMLAttributes<HTMLElement>, 'style' | 'onClick' | 'children'>

export interface ChipProps extends ChipEk {
  children: React.ReactNode;
  secili?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  disabled?: boolean;
  /** Verilirse bağlantı çizilir (gezinme çipi); secili → aria-current. */
  href?: string;
  style?: React.CSSProperties;
}

export function Chip({ children, secili = false, onClick, disabled = false, href, style, ...rest }: ChipProps) {
  /* href: gezinme çipi (11-07, borç P2: Ürün grubu/Tür "Kullanıldığı yer" elle yazılı 36 px bağlantıydı) */
  const Etiket = href ? 'a' : 'button';
  const tipi = href ? { href, onClick, 'aria-current': secili ? 'page' as const : undefined } : { type: 'button' as const, 'aria-pressed': secili, onClick, disabled };
  return (
    <Etiket {...tipi} data-etkin="cip" /* üstüne gelme · basma · odak: tokens/taban.css */ style={{ textDecoration: 'none',
      position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-14)', boxSizing: 'border-box',
      border: 0, borderRadius: 'var(--radius-dugme)',
      background: secili ? 'hsl(var(--primary-navy))' : disabled ? 'hsl(var(--surface-inset))' : 'hsl(var(--p2-tint))',
      color: secili ? 'hsl(var(--text-on-dark))' : disabled ? 'hsl(var(--text-muted))' : 'hsl(var(--primary-navy))',
      boxShadow: secili ? 'var(--shadow-ince)' : 'none',
      fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 600, lineHeight: 1.2, whiteSpace: 'nowrap',
      cursor: disabled ? 'not-allowed' : 'pointer',
      WebkitAppearance: 'none', ...style
    }} {...rest}>
      <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>
      {secili ? <span aria-hidden="true">✓</span> : null}
      {children}
    </Etiket>
  );
}
