'use client';

import React from 'react';
import { FieldLabel } from './FieldLabel';

/* FileField — dosya ekleme (Dosya alanı · 10-27): çerçeveli oval düğme + seçilen dosya adları + açıklama. Yerel <input type=file> düğmenin üstünde görünmez; odakta petrol halka. */
export interface FileFieldProps {
  /** Üst etiket (FieldLabel). */
  baslik?: string;
  ek?: string;
  /** Düğme yazısı ("Dosya ekle"). */
  dugme: string;
  aciklama?: string;
  /** Seçilen dosyaların adları. */
  dosyalar?: string[];
  onSec?: (dosyalar: File[]) => void;
  /** Birden çok dosya (varsayılan true). */
  cok?: boolean;
  style?: React.CSSProperties;
}
export function FileField({ baslik, ek, dugme, aciklama, dosyalar = [], onSec, cok = true, style }: FileFieldProps) {
  const [odak, setOdak] = React.useState(false);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-8)', minWidth: 0, fontFamily: 'var(--font-sans)', ...style }}>
      {baslik ? <FieldLabel ek={ek}>{baslik}</FieldLabel> : null}
      <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-8)', whiteSpace: 'nowrap' /* 11-03: düğme yazısı bölünmesin */, minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-18)', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-body-small)', fontWeight: 600, cursor: 'pointer', boxShadow: odak ? '0 0 0 2px hsl(var(--primary-navy))' : 'none' }}>
        <input type="file" multiple={cok} onFocus={() => setOdak(true)} onBlur={() => setOdak(false)} onChange={(e) => onSec && onSec(Array.from((e.target && e.target.files) || []))} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }} />
        <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" style={{ display: 'block' /* TSR-304: tokens/panel.css `input:disabled ~ svg{display:none}` kapalı alan içinde bu simgeyi de gizliyordu; satır içi değer kuralı ezer. Etiket flex olduğundan yerleşim değişmez */, stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }}><path d="M8 3v10M3 8h10"></path></svg>
        {dugme}
      </label>
      {dosyalar.length ? <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', alignSelf: 'stretch', minWidth: 0, lineHeight: 1.4 /* f-62 7g: kırılan uzun dosya adı açıklamanın üstüne binmesin (kalıtılan sık satır aralığı) */, gap: 'var(--bosluk-4)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-strong))' }}>{dosyalar.map((d, i) => <li key={i} style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{d}</li>)}</ul> : null}
      {aciklama ? <span style={{ display: 'block', alignSelf: 'stretch', fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>{aciklama}</span> : null}
    </div>
  );
}
