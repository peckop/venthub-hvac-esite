'use client';

import React from 'react';

/**
 * Adet kontrolü — oval, 44 px dokunma hedefi; − değer +. Sınırda düğme --text-muted (opaklık yok).
 */
export interface QuantityStepperProps extends Omit<React.ComponentPropsWithoutRef<'div'>, "style" | "children"> {
  /** Verilirse kontrollü. */
  deger?: number;
  /** Kontrolsüz başlangıç değeri, varsayılan 1. */
  varsayilan?: number;
  min?: number;
  max?: number;
  adim?: number;
  onDegisim?: (deger: number) => void;
  /** Erişilebilir ad, varsayılan "Adet". */
  etiket?: string;
  /** Ürün adı: düğme etiketleri "Adedi azalt · {ad}" / "Adedi artır · {ad}" (11-21). */
  ad?: string;
  /** Sözlük (t.adedi-azalt, t.adedi-artir). */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}


/* Adet kontrolü: oval, yükseklik --adet-boy (masaüstü 44, mobil 36); −/+ genişlik --adet-boy, basma alanı dikeyde 44 (--hedef-min, kutudan taşar). Kenar 1 px --border-control.
 * Sınırda düğme devre dışı: --text-muted (5.93) — opaklık kullanılmaz. Değer tabular-nums. */
export function QuantityStepper({ deger, varsayilan = 1, min = 1, max = 999, adim = 1, onDegisim, etiket = 'Adet', ad, metin, style, ...rest }: QuantityStepperProps) {
  /* 11-21 OPS ek6 2: düğme etiketi sözlükten ve ürün adıyla ("Adedi azalt · {ad}"); her adet kontrolü bu parçadan */
  const T = (k: string, y: string) => (metin && metin[k]) || y, ek = ad ? ' · ' + ad : '', azL = T('t.adedi-azalt', 'Adedi azalt') + ek, arL = T('t.adedi-artir', 'Adedi artır') + ek;
  const [ic, setIc] = React.useState(varsayilan);
  const kontrollu = typeof deger === 'number';
  const v = kontrollu ? deger : ic;
  const yaz = (n: number) => { const y = Math.min(max, Math.max(min, n)); if (!kontrollu) setIc(y); if (onDegisim) onDegisim(y); };
  const dugme = (pasif: boolean): React.CSSProperties => ({
    position: 'relative', width: 'var(--adet-boy, 44px)', height: 'var(--hedef-min)', margin: 'calc((var(--adet-boy, 44px) - var(--hedef-min)) / 2) 0', flexShrink: 0, border: 0, borderRadius: 'var(--radius-dugme)', background: 'transparent',
    color: pasif ? 'hsl(var(--text-muted))' : 'hsl(var(--primary-navy))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-h3, 18px)', fontWeight: 500,
    lineHeight: 1, cursor: pasif ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', WebkitAppearance: 'none'
  });
  return (
    <div role="group" aria-label={etiket} style={{ display: 'inline-flex', alignItems: 'center', height: 'var(--adet-boy, 44px)', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', ...style }} {...rest}>
      <button data-etkin="genel" type="button" aria-label={azL} title={azL} disabled={v <= min} onClick={() => yaz(v - adim)} style={dugme(v <= min)}><span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 'var(--hedef-min)', transform: 'translateX(-50%)' }}></span>−</button>
      <input aria-label={etiket} inputMode="numeric" value={v} onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ''), 10); if (!isNaN(n)) yaz(n); }}
        style={{ width: 'var(--hedef-min)', minWidth: 0, height: '100%' /* 11-06 basma alanı kararı: sayı alanı da basılır (yazılır); hedef genişlik */, boxSizing: 'border-box', padding: 0, border: 0, background: 'transparent', textAlign: 'center', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body)', fontWeight: 600, color: 'hsl(var(--text-strong))', fontVariantNumeric: 'tabular-nums', outlineOffset: 'calc(-1 * var(--odak-pay))' /* 12-21 odak halkası: global kural çizer, içeride (kap taşırmaz) */ }} />
      <button data-etkin="genel" type="button" aria-label={arL} title={arL} disabled={v >= max} onClick={() => yaz(v + adim)} style={dugme(v >= max)}><span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 'var(--hedef-min)', transform: 'translateX(-50%)' }}></span>+</button>
    </div>
  );
}
