'use client'

import React from 'react';
import { guvenliAdres } from '../listing/guvenliAdres';

/* SeriesPicker — ürün ailesi sayfasında seri seçimi (iş emri #2 · sayfa-sablonu-aile blok 2). "Seri seçin · n seri" + çipler (✓ seçili).
 * Çip 36 px görünür / 44 basılır. Tek serili ailede çizilmez.
 * Bütün serilerin adresi varsa çipler bağlantıdır (seçili aria-current); değilse radyo grubudur (ok tuşları). */

export interface SeriesPickerSeri {
  id: string;
  ad: string;
  /** Serinin adresi (aile sayfası o seri seçili). */
  href?: string;
}
export interface SeriesPickerProps {
  /** Veride olmayan seri konmaz (K7). */
  seriler: SeriesPickerSeri[];
  secili?: string;
  onSec?: (id: string) => void;
  mobil?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}

export function SeriesPicker({ seriler = [], secili, onSec, mobil = false, metin, style }: SeriesPickerProps) {
  const grup = React.useRef<HTMLDivElement>(null);
  const M = (k: string, v?: Record<string, number>) => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : ''); if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; };
  if (seriler.length < 2) return null;
  const L = seriler.map((s) => ({ ...s, adres: guvenliAdres(s.href) }));
  const baglanti = L.every((s) => s.adres !== undefined);
  const odakli = Math.max(0, L.findIndex((s) => s.id === secili));
  const tus = (e: React.KeyboardEvent, i: number) => {
    const yon = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!yon) return;
    e.preventDefault();
    const j = (i + yon + L.length) % L.length;
    const hedef = L[j];
    if (!hedef) return;
    grup.current?.querySelectorAll<HTMLElement>('[role="radio"]')[j]?.focus();
    onSec?.(hedef.id);
  };
  return (
    <div ref={grup} role={baglanti ? 'group' : 'radiogroup'} aria-label={M('ds.seri-secin') || undefined} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', fontFamily: 'var(--font-sans)', ...style }}>
      <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--text-body))' }}>{M('ds.seri-secin-n', { n: L.length })}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: mobil ? '8px' : '8px 10px' }}>
        {L.map((s, i) => {
          const on = s.id === secili;
          const st: React.CSSProperties = { position: 'relative', flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-14)', boxSizing: 'border-box', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', fontFamily: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', textDecoration: 'none', cursor: on ? 'default' : 'pointer' };
          const ic = <><span aria-hidden="true" style={{ position: 'absolute', left: 'min(0px, calc((100% - var(--hedef-dokunma, 44px)) / 2))', right: 'min(0px, calc((100% - var(--hedef-dokunma, 44px)) / 2))', top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{on ? <span aria-hidden="true">✓</span> : null}{s.ad}</>;
          const radyo = baglanti ? {} : { role: 'radio', 'aria-checked': on, tabIndex: i === odakli ? 0 : -1, onKeyDown: (e: React.KeyboardEvent) => tus(e, i) };
          /* Değiştirici tuşlu tıklama (yeni sekme) tarayıcıya bırakılır. */
          const sec = (e: React.MouseEvent) => { if (!onSec) return; if (s.adres !== undefined) { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); } onSec(s.id); };
          return s.adres !== undefined
            ? <a data-etkin="secim" key={s.id} {...radyo} aria-current={baglanti && on ? 'page' : undefined} href={s.adres} onClick={sec} style={st}>{ic}</a>
            : <button data-etkin="secim" key={s.id} type="button" {...radyo} onClick={sec} style={{ ...st, WebkitAppearance: 'none' }}>{ic}</button>;
        })}
      </div>
    </div>
  );
}
