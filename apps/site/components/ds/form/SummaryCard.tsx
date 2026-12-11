'use client';

import React from 'react';
import { Card } from '../surface/Card';
import { Button } from '../button/Button';
import { PhotoStage } from '../photo/PhotoStage';

/* SummaryCard — özet kartı (Özet kartı · 10-27): form çerçevesinin sağ özeti ve sonuç ekranının talep özeti tek parçadan.
 * Üst bant (surface-subtle) başlık + sayı rozeti · ürün satırı 56 px fotoğraf + ad + kod + adet hapı · değer satırı ad | değer · alt satır toplam + bağlantı.
 * daralir: mobilde başlığa basınca açılır/kapanır. yapiskan: sticky (form çerçevesi masaüstü). */
export interface SummaryCardOzet {
  baslik: string;
  /** foto/alt verilirse ürün satırı (fotoğraf · ad · kod · adet hapı); yoksa ad | değer. */
  satirlar?: Array<{ ad: string; deger?: string; foto?: string; alt?: string }>;
  bosMetin?: string;
  altBaslik?: string;
  alt?: Array<{ ad: string }>;
  toplam?: string;
  eylem?: { ad: string; onClick: () => void };
}
export interface SummaryCardProps {
  ozet: SummaryCardOzet;
  /** Mobil: başlığa basınca açılır/kapanır. */
  daralir?: boolean;
  /** Kaydırınca yerinde kalır (sticky). */
  yapiskan?: boolean;
  dil?: 'TR' | 'EN';
  style?: React.CSSProperties;
}
export function SummaryCard({ ozet, daralir = false, yapiskan = false, dil = 'TR', style }: SummaryCardProps) {
  const [ozAcik, setOzAcik] = React.useState(false);
  if (!ozet) return null;
  const lang = String(dil).toUpperCase() === 'EN' ? 'en' : 'tr', mobil = daralir, tek = !yapiskan;
  const ust: React.CSSProperties = { fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' };
  const satirlar = (ozet && ozet.satirlar) || [];
  const urunlu = satirlar.some((x) => !!x.foto || !!x.alt);
  const satirEl = (x: NonNullable<SummaryCardOzet['satirlar']>[number], i: number) => urunlu ? (
    <div key={i} style={{ display: 'grid', gridTemplateColumns: 'var(--bosluk-56) minmax(0,1fr) auto', gap: 'var(--bosluk-12)', alignItems: 'center', padding: 'var(--bosluk-10) 0', borderTop: i ? '1px solid hsl(var(--border-row))' : 0 }}>
      {x.foto ? <PhotoStage src={x.foto} alt={x.ad} boy="satir" genislik="56px" yukseklik={48} /> : <span style={{ width: 'var(--kontrol-56)', height: 'var(--bosluk-48)', borderRadius: 'var(--radius-kucuk)', background: 'var(--foto-sahne-zemin)' }}></span>}
      <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{x.ad}</span>{x.alt ? <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{x.alt}</span> : null}</span>
      {x.deger != null ? <span style={{ flex: 'none', minWidth: 'var(--kontrol-36)', height: 'var(--bosluk-28)', padding: '0 var(--bosluk-10)', boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--p2-tint))', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-caption)', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{x.deger}</span> : null}
    </div>
  ) : (
    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-10) 0', borderTop: i ? '1px solid hsl(var(--border-row))' : 0, fontSize: 'var(--size-body-small)' }}><span style={{ flex: '1 1 auto', minWidth: 0, color: 'hsl(var(--text-body))' }}>{x.ad}</span>{x.deger != null ? <span style={{ flex: 'none', textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{x.deger}</span> : null}</div>
  );
  const ozGovde = ozet ? (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {satirlar.length ? <div style={{ display: 'flex', flexDirection: 'column' }}>{satirlar.map(satirEl)}</div> : ozet.bosMetin ? <span style={{ padding: 'var(--bosluk-6) 0', fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))' }}>{ozet.bosMetin}</span> : null}
      {ozet.alt && ozet.alt.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', marginTop: 'var(--bosluk-12)', paddingTop: 'var(--bosluk-12)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}><span lang={lang} style={ust}>{ozet.altBaslik}</span>{ozet.alt.map((x, i) => <span key={i} style={{ fontSize: 'var(--size-body-small)', padding: 'var(--bosluk-4) 0' }}>{x.ad}</span>)}</div> : null}
      {ozet.toplam || ozet.eylem ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', marginTop: 'var(--bosluk-8)', paddingTop: 'var(--bosluk-8)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>{ozet.toplam ? <span style={{ fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{ozet.toplam}</span> : <span></span>}{ozet.eylem ? <Button tur="baglanti" onClick={ozet.eylem.onClick}>{ozet.eylem.ad}</Button> : null}</div> : null}
    </div>
  ) : null;
  return (
    <Card dolgu="0" style={{ ...style, position: tek ? 'static' : 'sticky', top: 'calc(var(--kabuk-ust, 0px) + var(--simge-20))', minWidth: 0, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', minHeight: 'var(--kontrol-56)', padding: '0 var(--space-card-loose)', background: 'hsl(var(--surface-subtle))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', minWidth: 0 }}><span lang={lang} style={{ ...ust, color: 'hsl(var(--text-strong))' }}>{ozet.baslik}</span>{satirlar.length && urunlu ? <span style={{ minWidth: 'var(--simge-22)', height: 'var(--simge-22)', padding: '0 7px', boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: '11px', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-overline)', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{satirlar.length}</span> : null}</span>
        {mobil ? <button type="button" aria-expanded={ozAcik} aria-label={ozet.baslik} onClick={() => setOzAcik(!ozAcik)} style={{ flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, borderRadius: 'var(--radius-dugme)', background: 'transparent', color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" style={{ stroke: 'currentColor', strokeWidth: 1.6, transform: ozAcik ? 'rotate(180deg)' : 'none', transition: 'transform var(--hareket-hizli) var(--hareket-egri)' }}><path d="M6 9l6 6 6-6"></path></svg></button> : null}
      </div>
      {!mobil || ozAcik ? <div style={{ padding: 'var(--bosluk-6) var(--space-card-loose) var(--space-card-loose)' }}>{ozGovde}</div> : null}
    </Card>
  );
}
