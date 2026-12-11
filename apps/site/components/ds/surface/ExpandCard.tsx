'use client'

import React from 'react';
import { MedyaImg } from '../photo/MedyaImg';

/* ExpandCard — açılır kart: başlık satırına basınca içerik açılır. Tek kaynak: karşılaştırma tablosu, kesit görünümü ve benzeri bütün açılır kartlar bunu kullanır (bileşen kararı 10-26).
 * Kart: hairline, --radius-kart, beyaz. Satır en az 64: isteğe bağlı 96×64 önizleme · başlık 16/600 + alt 14 · sağda 36 px ok (açıkken dolu petrol). Açıkken satır zemini surface-subtle.
 * acik verilirse denetimli; verilmezse kendi durumu (varsayilanAcik). */
export interface ExpandCardProps {
  baslik: React.ReactNode;
  alt?: React.ReactNode;
  /** 96×64 önizleme görseli. */
  gorsel?: string;
  /** Verilirse denetimli. */
  acik?: boolean;
  varsayilanAcik?: boolean;
  /** kart (varsayılan): kutulu · cizgi: form içi katlı bölüm — kutu yok, üst/alt çizgi, içerik sütunla aynı hizada; alt etiket yanında "· alt". */
  tur?: 'kart' | 'cizgi';
  onAcik?: (acik: boolean) => void;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}

export function ExpandCard({ baslik, alt, gorsel, acik, varsayilanAcik = false, onAcik, tur = 'kart', children, style }: ExpandCardProps) {
  const C = tur === 'cizgi'; /* form içi katlı bölüm: kutu yok, üst/alt çizgi; içerik form sütunuyla aynı hizada (10-27) */
  const [ic, setIc] = React.useState(varsayilanAcik);
  const A = acik ?? ic;
  const koy = () => { if (acik === undefined) setIc(!A); onAcik?.(!A); };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', ...(C ? { borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' } : { border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', overflow: 'hidden' }), fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      <button data-etkin="genel" type="button" aria-expanded={A} onClick={koy} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-14)', minHeight: C ? '56px' : '64px', padding: C ? '8px 0' : gorsel ? '8px 18px 8px 8px' : '12px 18px', boxSizing: 'border-box', border: 0, background: A && !C ? 'hsl(var(--surface-subtle))' : 'transparent', transition: 'background-color var(--hareket-normal) var(--hareket-egri)', font: 'inherit', textAlign: 'left', cursor: 'pointer', color: 'inherit' }}>
        {gorsel ? <span style={{ flex: 'none', width: '96px', height: 'var(--bosluk-64)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}><MedyaImg src={gorsel} alt="" style={{ maxWidth: '92%', maxHeight: '92%' }} /></span> : null}
        {C ? <span style={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0 var(--bosluk-6)' }}><span style={{ whiteSpace: 'nowrap', fontSize: 'var(--size-body)', fontWeight: 600 }}>{baslik}</span>{alt ? <span style={{ whiteSpace: 'nowrap', fontSize: 'var(--size-overline)', fontWeight: 500, color: 'hsl(var(--text-muted))' }}>{'· ' + alt}</span> : null}</span> : <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><span style={{ fontSize: 'var(--size-body)', fontWeight: 600 }}>{baslik}</span>{alt ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{alt}</span> : null}</span>}
        <span aria-hidden="true" style={{ flex: 'none', width: 'var(--kontrol-36)', height: 'var(--kontrol-36)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid ' + (A && !C ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), borderRadius: 'var(--radius-kart)', background: A && !C ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: A && !C ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))', transition: 'background-color var(--hareket-normal) var(--hareket-egri), border-color var(--hareket-normal) var(--hareket-egri), color var(--hareket-normal) var(--hareket-egri)' }}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" style={{ display: 'block', stroke: 'currentColor', strokeWidth: 1.5, transform: A ? 'rotate(180deg)' : 'none', transition: 'transform var(--hareket-acilis) var(--hareket-egri)' }}><path d="M6 9l6 6 6-6"></path></svg>
        </span>
      </button>
      {A ? children : null}
    </div>
  );
}
