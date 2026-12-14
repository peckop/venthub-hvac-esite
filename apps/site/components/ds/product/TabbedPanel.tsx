'use client'

import React from 'react';

/* TabbedPanel — ürün sayfası altı (Alternatifler 5a · 6a · S5 Öneri). Masaüstü: tek beyaz kart, üstte sekmeler; tek bölüm görünür,
 * öteki bölümler DOM'da kalır (hidden) — arama motoru ve bağlantılar için. Ok tuşları, Home ve End sekme değiştirir.
 * Mobil (6a): kart içinde açılır satırlar; kapalı gövde DOM'da kalır ama `inert` (odak ve ekran okuyucu girmez). İçeriği olmayan bölüm çizilmez. */

export interface TabbedPanelBolum {
  id: string;
  baslik: string;
  icerik?: React.ReactNode;
}
export interface TabbedPanelProps {
  bolumler: TabbedPanelBolum[];
  /** Kontrollü etkin sekme id. */
  etkin?: string;
  onEtkin?: (id: string) => void;
  mobil?: boolean;
  style?: React.CSSProperties;
}

export function TabbedPanel({ bolumler = [], etkin, onEtkin, mobil = false, style }: TabbedPanelProps) {
  const gor = bolumler.filter((b) => b && b.icerik !== undefined && b.icerik !== null && b.icerik !== false);
  const [ic, setIc] = React.useState(gor[0]?.id);
  const [acik, setAcik] = React.useState<Record<string, boolean>>({});
  const liste = React.useRef<HTMLDivElement>(null);
  if (!gor.length) return null;
  const istenen = etkin ?? ic;
  const E = gor.some((b) => b.id === istenen) ? istenen : gor[0]?.id;
  const sec = (id: string) => { if (etkin === undefined) setIc(id); onEtkin?.(id); };
  const tus = (e: React.KeyboardEvent, i: number) => {
    const n = gor.length;
    const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    const hedef = gor[j];
    if (!hedef) return;
    e.preventDefault();
    sec(hedef.id);
    liste.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[j]?.focus();
  };
  if (mobil) {
    return (
      <div style={{ background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', overflow: 'hidden', ...style }}>
        {gor.map((b, i) => {
          const a = !!acik[b.id];
          return (
            <div key={b.id} id={b.id} style={{ borderTop: i ? '1px solid hsl(var(--border-row))' : 0 }}>
              <button data-etkin="genel" type="button" aria-expanded={a} aria-controls={'bolum-' + b.id} onClick={() => setAcik((s) => ({ ...s, [b.id]: !s[b.id] }))} style={{ width: '100%', minHeight: 'var(--kontrol-52)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', padding: '0 var(--bosluk-14)', border: 0, background: 'transparent', font: 'inherit', fontWeight: 600, color: 'hsl(var(--text-strong))', textAlign: 'left', cursor: 'pointer' }}>
                <span>{b.baslik}</span>
                <span aria-hidden="true" style={{ flex: 'none', width: 'var(--kontrol-32)', height: 'var(--kontrol-32)', borderRadius: 'var(--radius-kart)', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid ' + (a ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), background: a ? 'hsl(var(--primary-navy))' : 'transparent', color: a ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--size-overline)', transform: a ? 'rotate(180deg)' : 'none', transition: 'transform var(--hareket-acilis) var(--hareket-egri), background-color var(--hareket-hizli)' }}>⌄</span>
              </button>
              <div id={'bolum-' + b.id} inert={!a} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gridTemplateRows: a ? '1fr' : '0fr', transition: 'grid-template-rows var(--hareket-acilis) var(--hareket-egri)' }}>
                <div style={{ overflow: 'hidden', minHeight: 0 }}><div style={{ padding: 'var(--bosluk-4) var(--bosluk-14) var(--bosluk-16)' }}>{b.icerik}</div></div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <div style={{ background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart-buyuk)', overflow: 'hidden', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      <div ref={liste} role="tablist" style={{ display: 'flex', gap: 'var(--bosluk-32)', padding: '0 var(--bosluk-32)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', overflowX: 'auto', scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
        {gor.map((b, i) => {
          const on = b.id === E;
          return <button data-etkin="genel" key={b.id} type="button" role="tab" id={'sekme-' + b.id} aria-selected={on} aria-controls={'bolum-' + b.id} tabIndex={on ? 0 : -1} onClick={() => sec(b.id)} onKeyDown={(e) => tus(e, i)} style={{ flex: 'none', padding: 'var(--bosluk-18) 0', border: 0, borderBottom: 'var(--cizgi-kalin) solid ' + (on ? 'hsl(var(--primary-navy))' : 'transparent'), marginBottom: 'calc(-1 * var(--cizgi-ince))', background: 'transparent', font: 'inherit', fontWeight: 600, color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-body))', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'color var(--hareket-hizli), border-color var(--hareket-hizli)' }}>{b.baslik}</button>;
        })}
      </div>
      {gor.map((b) => <div key={b.id} role="tabpanel" id={'bolum-' + b.id} aria-labelledby={'sekme-' + b.id} tabIndex={0} hidden={b.id !== E} style={{ padding: 'var(--bosluk-24) var(--bosluk-32) var(--bosluk-32)' }}>{b.icerik}</div>)}
    </div>
  );
}
