'use client'

import React from 'react';
import { Button } from '../button/Button';
import { MedyaImg } from '../photo/MedyaImg';
import { SectionHeading } from '../content/SectionHeading';
import { ExpandCard } from '../surface/ExpandCard';
import { ImageViewer } from '../photo/ImageViewer';
import { GoruntuBaglam } from '../shell/KiyasBaglam';

/* CutawayView — "İçinde ne var": kesit görseli + numaralı işaretler + kısa açıklama listesi (iş emri #2 · sayfa-sablonu-aile blok 4).
 * Kapalı: ExpandCard satırı. Açık: görsel | liste. İşaret ↔ liste satırı birlikte vurgulanır. Görsele basınca tam ekran (ImageViewer, tek kaynak).
 * İşaretsiz ya da görselsiz kesit çizilmez (K7). Vurgu dışı öğeler soldurulmaz (Design K22: durum alfa ile anlatılmaz).
 * Tam ekran düğmesi işaretlerin kardeşidir (iç içe etkileşimli öğe yok). */

export interface CutawayIsaret {
  /** Görsel genişliğinin yüzdesi (0–100). */
  x: number;
  /** Görsel yüksekliğinin yüzdesi (0–100). */
  y: number;
  ad: string;
  aciklama?: string;
}
export interface CutawayViewProps {
  gorsel: string;
  alt?: string;
  isaretler: CutawayIsaret[];
  baslik?: string;
  acik?: boolean;
  onAcik?: (acik: boolean) => void;
  mobil?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}

export function CutawayView({ gorsel, alt = '', isaretler = [], baslik, acik, onAcik, mobil = false, metin, style }: CutawayViewProps) {
  const M = (k: string, v?: Record<string, number>) => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : ''); if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; };
  const [icA, setIcA] = React.useState(false);
  const [vur, setVur] = React.useState<number | null>(null);
  const [tam, setTam] = React.useState(false);
  const GB = React.useContext(GoruntuBaglam);
  const A = acik ?? icA;
  const koyA = (v: boolean) => { if (acik === undefined) setIcA(v); onAcik?.(v); };
  if (!gorsel || !isaretler.length) return null;
  const b = baslik ?? M('ds.icinde-ne-var');

  const isaret = (m: CutawayIsaret, i: number, buyuk: boolean) => {
    const on = vur === i;
    return (
      <Button tur="ikon" key={i} type="button" onClick={(e) => { e.stopPropagation(); setVur(on ? null : i); }} onMouseEnter={() => setVur(i)} aria-pressed={on} aria-label={(i + 1) + '. ' + m.ad} style={{ position: 'absolute', left: m.x + '%', top: m.y + '%', width: (buyuk ? 32 : 28) + 'px', height: (buyuk ? 32 : 28) + 'px', margin: buyuk ? '-16px 0 0 -16px' : '-14px 0 0 -14px', padding: 0, borderRadius: '50%', border: 0, boxShadow: on ? 'inset 0 0 0 2px hsl(var(--primary-navy)), 0 0 0 2px hsl(var(--surface-card))' : '0 0 0 2px hsl(var(--surface-card))', background: on ? 'hsl(var(--surface-card))' : 'hsl(var(--primary-navy))', color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-overline)', fontWeight: 700, cursor: 'pointer', zIndex: on ? 3 : 1, transform: on ? 'scale(1.2)' : 'none', transition: 'transform var(--hareket-hizli) var(--hareket-egri), background-color var(--hareket-hizli) var(--hareket-egri)' }}>
        <span aria-hidden="true" style={{ position: 'absolute', inset: 'calc(-1 * var(--bosluk-8))' }}></span>{i + 1}
      </Button>
    );
  };

  const sahne = (buyuk: boolean, ac?: () => void) => {
    const m = buyuk && vur != null && !mobil ? isaretler[vur] : undefined;
    const sag = !!m && m.x > 58;
    return (
      <div style={{ position: 'relative', display: 'inline-block', maxWidth: '100%', lineHeight: 0 }}>
        <MedyaImg src={gorsel} alt={alt} style={{ display: 'block', maxWidth: '100%', maxHeight: buyuk ? 'calc(100vh - 120px)' : 'none', height: 'auto' }} />
        {ac ? <button data-etkin="genel" type="button" aria-label={M('ds.tam-ekran-ac') || undefined} onClick={ac} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', padding: 0, border: 0, background: 'transparent', cursor: 'zoom-in' }}></button> : null}
        {isaretler.map((x, i) => isaret(x, i, buyuk))}
        {m && vur != null ? (
          <span role="status" style={{ position: 'absolute', top: m.y + '%', [sag ? 'right' : 'left']: (sag ? 100 - m.x : m.x) + '%', transform: 'translateY(-50%)', margin: sag ? '0 26px 0 0' : '0 0 0 26px', width: 'min(260px, 46%)', zIndex: 4, background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kucuk)', boxShadow: '0 12px 30px hsl(var(--primary-navy) / .18)', padding: 'var(--bosluk-10) var(--bosluk-12)', textAlign: 'left', lineHeight: 1.4, pointerEvents: 'none', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><b style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{(vur + 1) + '. ' + m.ad}</b>{m.aciklama ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{m.aciklama}</span> : null}</span>
        ) : null /* parça adı görselde yalnız tam ekranda (Recep 11-02) */}
      </div>
    );
  };

  const ac = () => {
    if (GB) GB.ac({ gorseller: [{ alt, icerik: sahne(true) }], baslik: b });
    else setTam(true);
  };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      <SectionHeading baslik={b} mobil={mobil} />
      <ExpandCard gorsel={gorsel} baslik={M('ds.n-parca', { n: isaretler.length })} acik={A} onAcik={koyA}>
        <div style={{ display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'minmax(0,1.4fr) minmax(0,1fr)', gap: mobil ? '12px' : '32px', alignItems: 'center', padding: mobil ? '0 12px 12px' : '8px 24px 24px' }}>
          <div onMouseLeave={() => setVur(null)} style={{ textAlign: 'center' }}>{sahne(false, ac)}</div>
          <ol onMouseLeave={() => setVur(null)} style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column' }}>
            {isaretler.map((m, i) => (
              <li key={i} style={{ borderTop: i ? '1px solid hsl(var(--border-row))' : 0 }}>
                <button data-etkin="genel" type="button" aria-pressed={vur === i} onClick={() => setVur(vur === i ? null : i)} onMouseEnter={() => setVur(i)} onFocus={() => setVur(i)} style={{ display: 'grid', gridTemplateColumns: 'var(--bosluk-28) minmax(0,1fr)', gap: 'var(--bosluk-12)', width: 'calc(100% + 2 * var(--bosluk-10))', padding: 'var(--bosluk-12) var(--bosluk-10)', margin: '0 calc(-1 * var(--bosluk-10))', border: 0, borderRadius: 'var(--radius-kucuk)', background: vur === i ? 'hsl(var(--surface-subtle))' : 'transparent', font: 'inherit', color: 'inherit', textAlign: 'left', cursor: 'pointer', transition: 'background-color var(--hareket-hizli) var(--hareket-egri)' }}>
                  <span aria-hidden="true" style={{ width: 'var(--bosluk-28)', height: 'var(--bosluk-28)', borderRadius: '50%', background: vur === i ? 'hsl(var(--surface-card))' : 'hsl(var(--primary-navy))', boxShadow: vur === i ? 'inset 0 0 0 2px hsl(var(--primary-navy))' : 'none', color: vur === i ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-on-dark))', fontSize: 'var(--size-overline)', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>
                  <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}><b style={{ fontSize: 'var(--size-body-small)', fontWeight: 600 }}>{m.ad}</b>{m.aciklama ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{m.aciklama}</span> : null}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </ExpandCard>
      {tam && !GB ? <ImageViewer acik onKapat={() => setTam(false)} baslik={b} metin={metin} gorseller={[{ alt, icerik: sahne(true) }]} /> : null}
    </section>
  );
}
