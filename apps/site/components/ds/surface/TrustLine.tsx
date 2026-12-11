'use client'

import React from 'react';

/* Güven satırı · TrustLine — ürün ve seri kapağında ana eylemin altında kısa güven bilgileri (Recep 10-28 · Amazon ilkesi "güven ürünün yanında").
 * Öğeler veriden (kiracı tablosu: stok kuralı, garanti, yetkili distribütör markaları); verisi olmayan öğe çizilmez. Stok Türkiye alışkanlığıyla "sorunuz": bağlantı WhatsApp ya da iletişim. */
type Tur = 'stok' | 'garanti' | 'yetkili' | 'teslim' | 'sure'
const IK: Record<Tur, React.ReactNode> = {
  stok: <path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8"></path>,
  garanti: <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4"></path>,
  yetkili: <path d="M5 12l4 4 10-10"></path>,
  teslim: <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z"></path>,
  sure: <path d="M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2"></path> /* teslim süresi (Mağaza ayarları 11-03) */
};

export interface TrustLineOge {
  tur: Tur;
  metin: string;
  href?: string;
  onClick?: (e: React.MouseEvent) => void;
}

export interface TrustLineProps {
  ogeler: TrustLineOge[];
  mobil?: boolean;
  style?: React.CSSProperties;
}

export function TrustLine({ ogeler = [], mobil = false, style }: TrustLineProps) {
  const L = ogeler.filter((o) => o && o.metin);
  if (!L.length) return null;
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 'var(--bosluk-10) 0 0', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', display: 'flex', flexWrap: 'wrap', gap: mobil ? 'var(--bosluk-6) var(--bosluk-14)' : 'var(--bosluk-8) var(--bosluk-20)', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', lineHeight: 1.4, color: 'hsl(var(--text-body))', ...style }}>
      {L.map((o, i) => {
        const ic = <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" style={{ flex: 'none', stroke: 'hsl(var(--primary-navy))', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }}>{IK[o.tur] || IK.yetkili}</svg>;
        const ic2 = <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', minHeight: o.href || o.onClick ? 'var(--hedef-min)' : 'var(--bosluk-24)' }}>{ic}<span>{o.metin}</span></span>;
        return <li key={i} style={{ display: 'flex' }}>{o.href || o.onClick ? <a data-etkin="genel" href={o.href || '#'} onClick={o.onClick ? (e) => { e.preventDefault(); o.onClick?.(e); } : undefined} target={o.href && /^https?:/.test(o.href) ? '_blank' : undefined} rel="noopener" style={{ color: 'hsl(var(--primary-navy))', fontWeight: 600, textDecoration: 'none' }}>{ic2}</a> : ic2}</li>;
      })}
    </ul>
  );
}
