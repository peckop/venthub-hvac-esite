'use client'

import React from 'react';

/* FloatingNav — mobil yüzen "Filtrele" düğmesi (Recep 10-30: yer adı ve seri geçişi kalktı; gezinme alt çubuktaki Ürünler → ürün menüsü). Petrol, 48 px, köşe 24, gölge; alt çubuğun üstünde, ortalı.
 * Seçili filtre sayısı beyaz rozette. onFiltrele yoksa çizilmez (filtresiz sayfa). alttan: alt çubuk gizlenince çağıran 16 verir; 200 ms kayar. gizli: soluklaşır, basılmaz. */
export interface FloatingNavProps {
  onFiltrele?: () => void;
  filtreSayisi?: number;
  gizli?: boolean;
  /** true: ekrana sabit. false: akışta (kart önizlemesi). */
  sabit?: boolean;
  /** Alttan uzaklık px (varsayılan ALT_CUBUK_USTU = 96). Alt çubuk gizliyken 16. */
  alttan?: number;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. Eksik anahtar ⟦anahtar⟧ çizilir. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}
/* TSR-150 AR-34: alt çubuk 64 px + 12 px kenar boşluğu = 76; ortadaki Teklif düğmesi çubuğun 11 px üstüne taşıyor (58 px, üst kenar alttan 87). 76'da Filtrele Teklif'in
 * ortasını örtüyordu (375 px ölçümü: Teklif merkezi Filtrele'ye düşüyor). 96 = Teklif'in üst kenarı + 9 px aralık; Filtrele ve Teklif ayrı basılır. */
export const ALT_CUBUK_USTU = 96;
export function FloatingNav({ onFiltrele, filtreSayisi = 0, gizli = false, sabit = true, alttan = ALT_CUBUK_USTU, metin, style }: FloatingNavProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; };
  if (!onFiltrele) return null; /* Recep 10-30: gezinme alt çubukta (Ürünler → ürün menüsü); yüzen düğme yalnız Filtrele */
  return (
    <div style={{ position: sabit ? 'fixed' : 'relative', left: sabit ? '12px' : undefined, right: sabit ? '12px' : undefined, bottom: sabit ? alttan + 'px' : undefined, zIndex: 50, display: 'flex', justifyContent: 'center', pointerEvents: 'none', opacity: gizli ? 0 : 1, transform: gizli ? 'translateY(12px)' : 'none', transition: 'opacity 200ms var(--hareket-egri), transform 200ms var(--hareket-egri), bottom 200ms var(--hareket-egri)', ...style }}>
      <button data-ds-ozel="ozel" type="button" onClick={onFiltrele} style={{ pointerEvents: gizli ? 'none' : 'auto', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', height: 'var(--bosluk-48)', padding: '0 var(--bosluk-20, 20px)', border: 0, borderRadius: 'var(--radius-kart-buyuk)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', boxShadow: '0 var(--bosluk-10) var(--bosluk-24) hsl(var(--primary-navy) / 0.35)', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 600, cursor: 'pointer' }}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" style={{ flex: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }}><path d="M4 7h10M18 7h2M4 17h4M12 17h8"></path><circle cx="16" cy="7" r="2"></circle><circle cx="10" cy="17" r="2"></circle></svg>
        {M('ds.filtrele')}
        {filtreSayisi > 0 ? <span style={{ minWidth: 'var(--simge-22)', height: 'var(--simge-22)', padding: '0 var(--bosluk-6)', boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-overline)', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' }}>{filtreSayisi}</span> : null}
      </button>
    </div>
  );
}
