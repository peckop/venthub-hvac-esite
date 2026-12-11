'use client'
import React from 'react';

/* PhotoDots — fotoğraf noktaları (DESIGN-MENU ds-cevap 10-23b madde 1 · Kart Dili Akış). PageCover ve CategoryCard içinde kullanılır.
 * Görünen nokta 6 px (seçili 18×6 petrol hap); diğerleri border-control. Düğme 22×32, basma alanı dolgu + eksi kenar boşluğuyla 44 px yükseklik.
 * Fotoğraf kendiliğinden dönmez; noktanın üzerine gelince ya da basınca seçilir (geçiş çağıranda, 280 ms). */
/* Arşivde PhotoDots.d.ts yok: tip kullanımdan çıkarıldı. */
export interface PhotoDotsProps {
  adet?: number;
  secili?: number;
  onSec?: (i: number) => void;
  etiketler?: string[];
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. Eksik anahtar ⟦anahtar⟧ çizilir. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}
export function PhotoDots({ adet, secili = 0, onSec, etiketler = [], metin, style }: PhotoDotsProps) {
  const M = (k: string, v?: Record<string, string | number>) => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  if (!adet || adet < 2) return null;
  return (
    <div role="group" aria-label={M('ds.fotograflar')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', ...style }}>
      {Array.from({ length: adet }, (_, i) => {
        const on = i === secili;
        const sec = (e: React.SyntheticEvent) => { e.stopPropagation(); if (e.preventDefault && e.type === 'click') e.preventDefault(); onSec?.(i); };
        return (
          <button key={i} type="button" aria-label={etiketler[i] || M('ds.n-fotograf', { n: i + 1 })} aria-pressed={on} onClick={sec} onMouseEnter={sec} onFocus={sec} style={{ position: 'relative', flex: 'none', width: 'var(--simge-22)', height: 'var(--hedef-min)', margin: 'calc(-1 * var(--bosluk-6)) 0', padding: 'var(--bosluk-6) 0', boxSizing: 'border-box', border: 0, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', WebkitAppearance: 'none' }}><span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 'var(--hedef-min)', transform: 'translateX(-50%)' }}></span>
            <span aria-hidden="true" style={{ display: 'block', width: on ? '18px' : '6px', height: 'var(--bosluk-6)', borderRadius: '3px', background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))', transition: 'width var(--hareket-acilis) var(--hareket-egri), background-color var(--hareket-acilis) var(--hareket-egri)' }}></span>
          </button>
        );
      })}
    </div>
  );
}
/* 280 ms geçiş: önce soluklaşır, sonra yeni fotoğraf gelir. */
export function usePhotoCycle(n: number) {
  const [gi, setGi] = React.useState(0);
  const [op, setOp] = React.useState(1);
  const t = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const sec = (i: number) => {
    if (i === gi || i < 0 || i >= n) return;
    if (t.current != null) clearTimeout(t.current); setOp(0);
    t.current = setTimeout(() => { setGi(i); setOp(1); }, 140);
  };
  React.useEffect(() => () => { if (t.current != null) clearTimeout(t.current); }, []);
  return { gi: Math.min(gi, Math.max(0, n - 1)), sec, stil: { opacity: op, transition: 'opacity 140ms var(--hareket-egri)' } };
}
