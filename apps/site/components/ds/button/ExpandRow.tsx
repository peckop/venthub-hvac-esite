'use client'

import React from 'react';
import { PhotoStage } from '../photo/PhotoStage';

/* Katlı satır — tek açılıp kapanma parçası (SSS, tür listesi, katlı bölüm başlığı hep bunun okunu kullanır · Recep 10-28 tutarlılık).
 * tur 'sss' (varsayılan, S5 SSS birebir): grid 32 · 1fr · 36, en az 64; soru 17/600; gövde 17/1.6, en çok 66ch.
 * tur 'liste' (ürün grubu tür listesi · D seçeneği 10-28): solda 56 px fotoğraf (gorsel), ad 16/600 + alt satır 13; gövde tam genişlik, yazı biçimi çağırandan.
 * Ok 36 daire, açıkken dolu petrol, 180° 260 ms. Gövde grid-template-rows 0fr↔1fr 280 ms; kapalıyken de DOM'da (SEO: içerik ve bağlantılar ilk HTML'de).
 * baslikSeviye verilirse düğme h2/h3 içinde (başlık yapısı, SEO). */

/** Aç-kapa oku (36 daire). SectionHeading katlı başlığı da bunu kullanır. */
export function AcKapaOk({ acik }: { acik: boolean }) {
  return (
    <span aria-hidden="true" style={{ flex: 'none', width: 'var(--kontrol-36)', height: 'var(--kontrol-36)', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'var(--cizgi-ince) solid ' + (acik ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), borderRadius: 'var(--radius-kart)', background: acik ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: acik ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))', transition: 'background-color 200ms ease, border-color 200ms ease, color 200ms ease' }}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" style={{ display: 'block', stroke: 'currentColor', strokeWidth: 1.5, transform: acik ? 'rotate(180deg)' : 'none', transition: 'transform 260ms ease' }}><path d="M6 9l6 6 6-6"></path></svg>
    </span>
  );
}

/** Arşivdeki `...rest` kalıbı: kök kapsayıcıya geçen ek öznitelikler. */
type ExpandRowEk = Omit<React.HTMLAttributes<HTMLDivElement>, 'style' | 'children'>

export interface ExpandRowProps extends ExpandRowEk {
  baslik: React.ReactNode;
  /** Açık gövde içeriği. */
  children?: React.ReactNode;
  /** Numara ("01"), yalnız tur 'sss'. Verilmezse numara sütunu yok. */
  no?: string;
  acik?: boolean;
  onDegisim?: (acik: boolean) => void;
  /** 'yok' verilirse alt çizgi çizilmez. Varsayılan: her satırın altında çizgi (S5). */
  sonSatir?: boolean | 'yok';
  /** 'sss' (varsayılan) · 'liste' (tür satırı) · 'kucuk' (küçük açılır satır: kaynak listesi, alt bilgi · 11-24). */
  tur?: 'sss' | 'liste' | 'kucuk';
  /** tur 'kucuk' + koyu: koyu zeminde (alt bilgi) açık renk, satırlar arası ince çizgi. */
  koyu?: boolean;
  /** tur 'liste': solda 56 px fotoğraf (null = boş kutu, verilmezse sütun yok). */
  gorsel?: string | null;
  /** tur 'liste': adın altında tek satır ("43 model · AVenS · Vortice"). */
  alt?: React.ReactNode;
  /** Düğmeyi h2/h3 içine alır (başlık yapısı). */
  baslikSeviye?: 2 | 3;
  style?: React.CSSProperties;
}

export function ExpandRow({ baslik, children, no, acik = false, onDegisim, sonSatir = false, tur = 'sss', gorsel, alt, baslikSeviye, koyu = false, style, ...rest }: ExpandRowProps) {
  const [ic, setIc] = React.useState(acik);
  const [ust, setUst] = React.useState(false);
  const kontrollu = typeof onDegisim === 'function';
  const gor = kontrollu ? acik : ic;
  const cevir = () => { if (kontrollu) onDegisim(!acik); else setIc((v) => !v); };
  if (tur === 'kucuk') { /* 11-24 (elle <details> yerine): küçük açılır satır — kaynak listesi, alt bilgi. Yazı küçük, ok küçük; koyu zeminde açık renk. Gövde kapalıyken de DOM'da. */
    const gk = kontrollu ? acik : ic, R = koyu ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-body))';
    return <div style={{ borderBottom: sonSatir === 'yok' || !koyu ? 0 : 'var(--cizgi-ince) solid hsl(var(--text-on-dark) / 0.16)', ...style }} {...rest}><button type="button" onClick={cevir} aria-expanded={gk} style={{ display: 'flex', alignItems: 'center', justifyContent: koyu ? 'space-between' : 'flex-start', gap: 'var(--bosluk-6)', width: koyu ? '100%' : 'auto', minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'transparent', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, color: R, cursor: 'pointer', WebkitAppearance: 'none' }}><span>{baslik}</span><span aria-hidden="true" style={{ display: 'inline-block', opacity: 0.75, transform: gk ? 'rotate(180deg)' : 'none', transition: 'transform 200ms ease' }}>▾</span></button><div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gridTemplateRows: gk ? '1fr' : '0fr', transition: 'grid-template-rows 240ms ease' }}><div style={{ overflow: 'hidden', minHeight: 0 }} aria-hidden={gk ? undefined : true} inert={!gk}><div style={{ paddingBottom: 'var(--bosluk-8)', fontSize: 'var(--size-caption)', color: R }}>{children}</div></div></div></div>;
  }
  const L = tur === 'liste';
  const numarali = !L && no != null && no !== '';
  const kol = L ? (gorsel !== undefined ? 'var(--gorsel-56, 56px) minmax(0,1fr) 36px' : 'minmax(0,1fr) 36px') : numarali ? '32px minmax(0,1fr) 36px' : 'minmax(0,1fr) 36px';
  const dugme = (
    <button type="button" onClick={cevir} aria-expanded={gor} onMouseEnter={() => setUst(true)} onMouseLeave={() => setUst(false)} style={{ display: 'grid', gridTemplateColumns: kol, alignItems: 'center', gap: L ? 'var(--bosluk-12)' : 'var(--bosluk-14)', width: '100%', minHeight: L ? 'var(--bosluk-72, 72px)' : 'var(--bosluk-64)', padding: L ? 'var(--bosluk-8) var(--bosluk-6)' : 'var(--bosluk-14) var(--bosluk-6)', boxSizing: 'border-box', border: 0, background: ust ? 'hsl(var(--surface-subtle))' : 'transparent', textAlign: 'left', cursor: 'pointer', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', WebkitAppearance: 'none', transition: 'background-color 200ms ease' }}>
      {numarali ? <span aria-hidden="true" style={{ fontSize: 'var(--size-caption)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--brand-cyan-ink))' }}>{no}</span> : null}
      {L && gorsel !== undefined ? (gorsel ? <PhotoStage src={gorsel} alt="" boy="satir" genislik="56px" yukseklik={56} kose="var(--radius-kucuk)" /> : <span aria-hidden="true" style={{ width: '56px', height: '56px', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))' }}></span>) : null}
      {L ? (
        <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}>
          <span style={{ fontSize: 'var(--size-body)', fontWeight: 'var(--weight-baslik)', lineHeight: 1.3, textWrap: 'pretty' }}>{baslik}</span>
          {alt ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.4, color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{alt}</span> : null}
        </span>
      ) : <span style={{ fontSize: 'var(--size-editorial)', fontWeight: 600, lineHeight: 1.4, letterSpacing: '-0.01em', color: 'hsl(var(--text-strong))', textWrap: 'pretty' }}>{baslik}</span>}
      <AcKapaOk acik={gor} />
    </button>
  );
  const H = baslikSeviye === 2 ? 'h2' : baslikSeviye === 3 ? 'h3' : null;
  return (
    <div style={{ borderBottom: sonSatir === 'yok' ? 0 : '1px solid hsl(var(--border-hairline))', ...style }} {...rest}>
      {H ? React.createElement(H, { style: { margin: 0, font: 'inherit' } }, dugme) : dugme}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gridTemplateRows: gor ? '1fr' : '0fr', transition: 'grid-template-rows 280ms ease' }}>
        <div style={{ overflow: 'hidden', minHeight: 0 }} aria-hidden={gor ? undefined : true} inert={!gor}>
          {L ? <div style={{ padding: '0 var(--bosluk-6) var(--bosluk-12)' }}>{children}</div> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: numarali ? '2px 56px 22px 52px' : '2px 56px 22px 6px' }}>
              <div style={{ margin: 0, fontFamily: 'var(--font-sans)', fontSize: 'var(--size-editorial)', lineHeight: 1.6, color: 'hsl(var(--text-body))', maxWidth: '66ch' }}>{children}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
