'use client';

import React from 'react';
import { Button } from '../button/Button';

/**
 * SpecGrid · Bilgi ızgarası — karşılaştırma sütunu olmayan ad + değer çiftleri (ürün sayfası: Motor ve elektrik, Kurulum).
 * Masaüstünde sığdığı kadar sütun (hücre en az 240 px), mobilde 2 sütun; tek sayıda son hücre satırı doldurur (boş kutu yok). Ölçüler de bu parçadan (kod + cizim). Kartı kendisi çizer. Boş değerli çift çizilmez; hepsi boşsa bileşen çizilmez.
 * Sütunlu sayı tablosu için CompareTable.
 */
export interface SpecGridProps {
  satirlar: Array<{ ad: string; v?: string | number | null; /** 11-30 c-7: liste kipinde değer bağlantı olur (basma alanı hedef-min). */ onClick?: () => void }>;
  mobil?: boolean;
  /** Ad kısa harf/simge (ölçü çizimi: A, B, ØD): ad solda, değer yanında, satır 48; mobil 3 sütun. */
  kod?: boolean;
  /** Liste kipi (panel kayıt kartı): satır çizgili sık tablo, ad solda değer yanında, kart çizilmez. */
  liste?: boolean;
  /** Liste kipinde sütun sayısı (en çok); 2 → yer varsa iki sütun. */
  sutun?: number;
  /** Ölçü çizimi: kartın solunda (masaüstü), mobilde üstte. */
  cizim?: string | null;
  cizimAlt?: string;
  style?: React.CSSProperties;
}


/* SpecGrid — bilgi ızgarası (Recep 10-26): ad + değer çiftleri (Motor ve elektrik, Kurulum, Ölçüler). Tablo değil: karşılaştırılacak sütun yoksa
 * çiftler kartın içinde yan yana dizilir (masaüstü en az 240 px hücre, sığdığı kadar sütun; mobil 2 sütun). Ad üstte 14 text-body, değer altta 15/600 tabular.
 * Hücreler 1 px --border-row çizgisiyle (hücre gölgesi) ayrılır; kart zemini kart rengi. Kart kendisi çizilir; sayfa ayrıca kart yazmaz.
 * Mobilde tek sayıda çiftte son hücre satırı doldurur (Recep 10-27: boş kutu kalmasın).
 * kod: ad kısa harf/simge (ölçü çizimindeki A, B, ØD): ad solda 48 px, değer yanında, satır 48 (masaüstü en az 160 px hücre, mobil 3 sütun).
 * cizim: ölçü çizimi kartın solunda (masaüstü 5/7), mobilde üstte. */
export function SpecGrid({ satirlar = [], mobil = false, kod = false, liste = false, sutun = 1, cizim, cizimAlt = '', style }: SpecGridProps) {
  const gor = satirlar.filter((s) => s && s.v != null && s.v !== '');
  const [buyuk, setBuyuk] = React.useState(false);
  React.useEffect(() => { if (!buyuk) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setBuyuk(false); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [buyuk]);
  /* 11-30 OPS (ürün kartı · görsel 06): liste kipi — panel kayıt kartında satır çizgili sık tablo: ad solda, değer hemen yanında (ad sütunu içerik kadar, en çok --kolon-orta), satır --tablo-satir (37); kart çizilmez (kayıt kartının içinde). */
  if (liste && sutun > 1) { if (!gor.length) return null; const h2: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'minmax(0, var(--kolon-kutu)) minmax(0,1fr)' /* 11-30 OPS: değer etiketin hemen yanında (önce 2fr/3fr, 350 px uzakta) */, columnGap: 'var(--bosluk-16)', alignItems: 'center', padding: 'var(--bosluk-8) 0', minHeight: 'var(--tablo-satir-yeni, var(--tablo-satir, 36px))', boxSizing: 'border-box', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontSize: 'var(--size-body-small)', lineHeight: 1.35 }; return <dl data-spec-liste="" style={{ margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, var(--kolon-kart)), 1fr))' /* 11-30 OPS: 1285'te de iki sütun (önce en az 480) */, columnGap: 'var(--bosluk-32)', fontFamily: 'var(--font-sans)', ...style }}>{gor.map((x, i) => <div key={i} style={h2}><dt style={{ color: 'hsl(var(--text-body))' }}>{x.ad}</dt><dd style={{ margin: 0, fontWeight: 600, color: 'hsl(var(--text-strong))', overflowWrap: 'anywhere' }}>{x.onClick ? <button data-ds-ozel="baglanti" type="button" onClick={x.onClick} style={{ all: 'unset', boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', minWidth: 'var(--hedef-min)' /* f-71: tek haneli değer ("10") 13 px genişti; görünmez, yazı solda kalır */, margin: 'calc((var(--size-body-small) * 1.35 - var(--hedef-min)) / 2) 0', cursor: 'pointer', color: 'hsl(var(--primary-navy))', textDecoration: 'underline', textUnderlineOffset: '3px' }}>{x.v}</button> : x.v}</dd></div>)}</dl>; } /* 11-30 c-7: onClick verilen değer bağlantı (cari kartı Projeler) · 11-30 OPS (görsel 03): iki sütun; sığmazsa tek */
  if (liste) { if (!gor.length) return null; const h: React.CSSProperties = { padding: 'var(--bosluk-8) 0', minHeight: 'var(--tablo-satir-yeni, var(--tablo-satir, 36px))', boxSizing: 'border-box', display: 'flex', alignItems: 'center', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontSize: 'var(--size-body-small)', lineHeight: 1.35 }; return <dl data-spec-liste="" style={{ margin: 0, display: 'grid', gridTemplateColumns: 'fit-content(var(--kolon-orta)) minmax(0,1fr)', fontFamily: 'var(--font-sans)', ...style } /* 11-30 OPS: sekme çizgisinin altında ikinci çizgi olmasın */}>{gor.map((s, i) => <React.Fragment key={i}><dt style={{ ...h, paddingRight: 'var(--bosluk-24)', color: 'hsl(var(--text-body))' }}>{s.ad}</dt><dd style={{ ...h, margin: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))', overflowWrap: 'anywhere' }}>{s.onClick ? <button data-ds-ozel="baglanti" type="button" onClick={s.onClick} style={{ all: 'unset', boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', minWidth: 'var(--hedef-min)' /* f-71: tek haneli değer ("10") 13 px genişti; görünmez, yazı solda kalır */, margin: 'calc((var(--size-body-small) * 1.35 - var(--hedef-min)) / 2) 0', cursor: 'pointer', color: 'hsl(var(--primary-navy))', textDecoration: 'underline', textUnderlineOffset: '3px' }}>{s.v}</button> : s.v}</dd></React.Fragment>)}</dl>; }
  if (!gor.length && !cizim) return null; /* 11-24: ölçüsü çizimin üstünde olan seride yalnız çizim (tablo yok) */
  const n = mobil ? (kod ? 3 : 2) : 0, artik = n ? gor.length % n : 0;
  const izgara = (
    <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: n ? 'repeat(' + n + ',minmax(0,1fr))' : 'repeat(auto-fill,minmax(' + (kod ? (cizim ? 140 : 160) : 240) + 'px,1fr))', alignContent: 'start', fontFamily: 'var(--font-sans)' }}>
      {gor.map((s, i) => {
        const son = artik && i >= gor.length - artik, yay = son ? (i === gor.length - 1 ? 'span ' + (n - artik + 1) : undefined) : undefined;
        return kod ? (
          <div key={i} style={{ gridColumn: yay, display: 'grid', gridTemplateColumns: (mobil ? 36 : 48) + 'px minmax(0,1fr)', alignItems: 'center', minHeight: 'var(--bosluk-48)', padding: mobil ? '0 12px' : '0 20px', boxSizing: 'border-box', boxShadow: 'var(--cizgi-ince) 0 0 hsl(var(--border-row)), 0 var(--cizgi-ince) 0 hsl(var(--border-row))' }}>
            <dt style={{ fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{s.ad}</dt>
            <dd style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{s.v}</dd>
          </div>
        ) : (
          <div key={i} style={{ gridColumn: yay, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', padding: mobil ? '12px 14px' : '14px 20px', boxShadow: 'var(--cizgi-ince) 0 0 hsl(var(--border-row)), 0 var(--cizgi-ince) 0 hsl(var(--border-row))' }}>
            <dt style={{ fontSize: 'var(--size-caption)', lineHeight: 1.3, color: 'hsl(var(--text-body))' }}>{s.ad}</dt>
            <dd style={{ margin: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.35, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))', textWrap: 'pretty' }}>{s.v}</dd>
          </div>
        );
      })}
    </dl>
  );
  return (
    <div data-ic-kart="" style={{ display: cizim && gor.length ? 'grid' : 'block', gridTemplateColumns: cizim && gor.length && !mobil ? 'minmax(0,7fr) minmax(0,5fr)' : undefined /* 11-24 Recep: çizim okunmuyordu; çizime daha çok yer */, background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart, var(--bosluk-16))', overflow: 'hidden', ...style }}>
      {cizim ? <Button tur="ikon" type="button" onClick={() => setBuyuk(true)} aria-label={(cizimAlt || '') + ' · büyüt'} title="Büyütmek için tıklayın" style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--bosluk-16)', border: 0, background: 'transparent', cursor: 'zoom-in', borderRight: mobil || !gor.length ? 0 : '1px solid hsl(var(--border-row))', borderBottom: mobil && gor.length ? '1px solid hsl(var(--border-row))' : 0 }}><img src={cizim} alt={cizimAlt} loading="lazy" draggable={false} style={{ display: 'block', width: '100%', maxHeight: gor.length ? 'var(--kart-min-320)' : 'none', objectFit: 'contain', mixBlendMode: 'multiply' }} /><span aria-hidden="true" style={{ position: 'absolute', right: 'var(--bosluk-10)', bottom: 'var(--bosluk-10)', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-4)', padding: 'var(--bosluk-4) var(--bosluk-10)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>⤢ Büyüt</span></Button> : null}
      {buyuk ? <div role="dialog" aria-modal="true" aria-label={cizimAlt} onClick={() => setBuyuk(false)} style={{ position: 'fixed', inset: 0, zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: mobil ? 'var(--bosluk-8)' : 'var(--bosluk-32)', background: 'hsl(var(--primary-navy) / 0.55)', cursor: 'zoom-out' }}><div style={{ position: 'relative', width: '100%', maxWidth: '1400px', maxHeight: '100%', overflow: 'auto', background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart)', padding: 'var(--bosluk-16)', boxSizing: 'border-box' }}><img src={cizim || undefined} alt={cizimAlt} draggable={false} style={{ display: 'block', width: '100%', height: 'auto' }} /><Button tur="kapat" aria-label={cizimAlt ? cizimAlt + ' · ✕' : '✕'} onClick={(e) => { e.stopPropagation(); setBuyuk(false); }} style={{ position: 'absolute', top: 'var(--bosluk-8)', right: 'var(--bosluk-8)', background: 'hsl(var(--surface-card))' }}>✕</Button>{/* 11-24: elle çizilmiş ✕ ortak kapat düğmesine (üstüne gelince kiremit) */}</div></div> : null /* 11-24 Recep: çizim okunmuyordu — tıklayınca tam genişlikte; dışarı/✕/Esc kapatır */}
      {gor.length ? izgara : null}
    </div>
  );
}
