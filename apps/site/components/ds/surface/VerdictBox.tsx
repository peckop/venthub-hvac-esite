import React from 'react';

/* Hüküm kutusu (kılavuz G · K31; karar 21 Ekim: S5 ile 4 px): 4 px sol kural + etiket; zemin --surface-subtle, köşe 0 12 12 0.
 * yeter: petrol · sinirda: amber kural · yetmez: kiremit-deep kural + etiket · bilgi: petrol.
 * Yeni renk yok, kiremit dolu zemin olmaz. Verisi olmayan modelde hüküm verilmez. */
type Hal = 'yeter' | 'sinirda' | 'yetmez' | 'bilgi'
const KURAL: Record<Hal, string> = { yeter: '--primary-navy', sinirda: '--warn-amber', yetmez: '--action-terracotta-deep', bilgi: '--primary-navy' };
const ETIKET: Record<Hal, string> = { yeter: 'Yeter', sinirda: 'Sınırda', yetmez: 'Yetmez', bilgi: 'Bilgi' };

/** Arşivdeki `...rest` kalıbı: kök öğeye geçen ek öznitelikler. */
type VerdictBoxEk = Omit<React.HTMLAttributes<HTMLDivElement>, 'style' | 'children'>

export interface VerdictBoxProps extends VerdictBoxEk {
  hal?: Hal;
  /** Etiket metni. Varsayılan hâlin adı (YETER, SINIRDA, YETMEZ, BİLGİ). null verilirse etiket çizilmez. */
  etiket?: string | null;
  children: React.ReactNode;
  /** Büyük harfe dönüşen öğelerin dili (lang): 'TR' → tr (İ), 'EN' → en (I). Varsayılan 'TR'. */
  dil?: 'TR' | 'EN';
  style?: React.CSSProperties;
}

export function VerdictBox({ hal = 'bilgi', etiket, children, dil = 'TR', style, ...rest }: VerdictBoxProps) {
  const k = KURAL[hal] || KURAL.bilgi;
  const e = etiket === undefined ? ETIKET[hal] : etiket;
  return (
    <div role={hal === 'yetmez' || hal === 'sinirda' ? 'alert' : 'status'} lang={dil === 'EN' ? 'en' : 'tr'} style={{
      borderLeft: 'var(--bosluk-4) solid hsl(var(' + k + '))', background: 'hsl(var(--surface-subtle))', borderRadius: '0 var(--radius-kucuk) var(--radius-kucuk) 0',
      padding: '11px var(--bosluk-14)', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-strong))', ...style
    }} {...rest}>
      {e ? <b lang={dil === 'EN' ? 'en' : 'tr'} style={{ textTransform: 'uppercase', color: hal === 'yetmez' ? 'hsl(var(--action-terracotta-deep))' : 'hsl(var(--text-strong))' }}>{e}</b> : null}
      {e ? ' · ' : null}{children}
    </div>
  );
}
