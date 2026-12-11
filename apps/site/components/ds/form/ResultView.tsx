'use client';

import React from 'react';
import { Button } from '../button/Button';
import { SummaryCard } from './SummaryCard';
import type { SummaryCardOzet } from './SummaryCard';

/* ResultView — sonuç ekranı (Sonuç ekranı · 10-27): teklif talebi alındı, sipariş alındı, hesap oluşturuldu.
 * Tek sütun (--form-sutun), ortada: başarı işareti · başlık · numara + kopyala · tek satır bilgi · "Sırada ne var" dikey zaman çizgisi · özet kartı (SummaryCard) · eylemler · isteğe bağlı ikincil öneri (hesap).
 * Ürün fotoğrafı kapakta büyütülmez: sonuç sayfası ürünü değil talebi anlatır. */
export interface ResultViewProps {
  baslik: string;
  alt?: string;
  /** "TALEP NO ·" */
  numaraEtiket?: string;
  numara?: string;
  kopyaEt?: string;
  onKopyala?: () => void;
  /** Tek satır: "Teklif ad@firma.com adresine gönderilir." */
  bilgi?: string;
  /** "Sırada ne var?" */
  adimlarBaslik?: string;
  adimlar?: Array<{ ad: string; ne?: string; durum: 'bitti' | 'simdi' | 'sonra' }>;
  ozet?: SummaryCardOzet;
  /** İlki çerçeveli düğme, sonrakiler bağlantı (tur ile değiştirilebilir). */
  eylemler?: Array<{ ad: string; onClick?: () => void; href?: string; tur?: 'cerceveli' | 'sade' | 'baglanti' | 'ana' }>;
  /** İkincil öneri satırı (hesap oluşturun). */
  oneri?: { baslik: string; metin?: string; ad: string; onClick: () => void };
  mobil?: boolean;
  dil?: 'TR' | 'EN';
  style?: React.CSSProperties;
}
export function ResultView({ baslik, alt, numaraEtiket, numara, kopyaEt, onKopyala, bilgi, adimlarBaslik, adimlar = [], ozet, eylemler = [], oneri, mobil = false, dil = 'TR', style }: ResultViewProps) {
  const lang = String(dil).toUpperCase() === 'EN' ? 'en' : 'tr';
  const ust: React.CSSProperties = { fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' };
  const RENK = { bitti: 'hsl(var(--brand-cyan-ink))', simdi: 'hsl(var(--primary-navy))', sonra: 'hsl(var(--border-control))' };
  return (
    <div style={{ width: '100%', maxWidth: 'calc(var(--form-sutun) + 2 * var(--space-block))', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-block)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 'var(--bosluk-12)' }}>
        <span aria-hidden="true" style={{ width: 'var(--kontrol-56)', height: 'var(--kontrol-56)', borderRadius: 'var(--bosluk-28)', background: 'hsl(var(--brand-cyan-ink))', color: 'hsl(var(--text-on-dark))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><svg viewBox="0 0 24 24" width="28" height="28" fill="none" style={{ stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg></span>
        <h1 style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-h1-mobil)' : 'var(--size-h1)', fontWeight: 'var(--weight-h1)', letterSpacing: '-0.025em', lineHeight: 1.1 }}>{baslik}</h1>
        {alt ? <p style={{ margin: 0, maxWidth: '52ch', fontSize: 'var(--size-body)', lineHeight: 1.55, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{alt}</p> : null}
        {numara ? <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-6) var(--bosluk-12)', padding: 'var(--bosluk-8) var(--bosluk-8) var(--bosluk-8) var(--bosluk-16)', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}><span lang={lang} style={ust}>{numaraEtiket}</span><span style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)', fontWeight: 700, letterSpacing: '0.02em', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--primary-navy))' }}>{numara}</span>{onKopyala ? <Button tur="baglanti" onClick={onKopyala}>{kopyaEt}</Button> : null}</div> : null}
        {bilgi ? <span style={{ fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{bilgi}</span> : null}
      </div>
      {adimlar.length ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
          {adimlarBaslik ? <span lang={lang} style={ust}>{adimlarBaslik}</span> : null}
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
            {adimlar.map((a, i) => { const son = i === adimlar.length - 1, r = RENK[a.durum] || RENK.sonra; return (
              <li key={i} style={{ display: 'grid', gridTemplateColumns: 'var(--bosluk-28) minmax(0,1fr)', gap: 'var(--bosluk-14)' }}>
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <span style={{ width: 'var(--bosluk-28)', height: 'var(--bosluk-28)', flex: 'none', boxSizing: 'border-box', borderRadius: 'var(--bosluk-14)', display: 'flex', alignItems: 'center', justifyContent: 'center', background: a.durum === 'sonra' ? 'hsl(var(--surface-card))' : r, border: 'var(--cizgi-orta) solid ' + r, color: a.durum === 'sonra' ? 'hsl(var(--text-muted))' : 'hsl(var(--text-on-dark))', fontSize: 'var(--size-overline)', fontWeight: 700 }}>{a.durum === 'bitti' ? '✓' : i + 1}</span>
                  {son ? null : <span style={{ flex: 1, width: 'var(--bosluk-2)', minHeight: 'var(--simge-16)', background: a.durum === 'bitti' ? RENK.bitti : 'hsl(var(--border-row))' }}></span>}
                </span>
                <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', paddingBottom: son ? 0 : '18px', paddingTop: '3px' }}><span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: a.durum === 'sonra' ? 'hsl(var(--text-body))' : 'hsl(var(--text-strong))' }}>{a.ad}</span>{a.ne ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{a.ne}</span> : null}</span>
              </li>
            ); })}
          </ol>
        </section>
      ) : null}
      {ozet ? <SummaryCard ozet={ozet} dil={dil} /> : null}
      {eylemler.length ? <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-10) var(--bosluk-20)' }}>{eylemler.map((e, i) => <Button key={i} tur={e.tur || (i ? 'baglanti' : 'cerceveli')} onClick={e.onClick} href={e.href}>{e.ad}</Button>)}</div> : null}
      {oneri ? <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12) var(--bosluk-20)', padding: 'var(--bosluk-16) var(--space-card-loose)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-subtle))' }}><span style={{ flex: '1 1 var(--kart-min-260)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600 }}>{oneri.baslik}</span>{oneri.metin ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{oneri.metin}</span> : null}</span><Button tur="sade" onClick={oneri.onClick}>{oneri.ad}</Button></div> : null}
    </div>
  );
}
