import React from 'react';

/**
 * LoadingSkeleton — Yükleniyor iskeleti: veri gelene kadar sayfanın gri taslağı; ortada marka işareti döner (isaret verilirse). Tek kaynak: SiteShell (sözlük gelmeden), Durum şablonu.
 */
export interface LoadingSkeletonProps {
  /** Marka işareti (kiracı logosu, açık zemin için). Verilmezse yalnız gri taslak. */
  isaret?: string;
  /** sayfa: fotoğraf + başlık + satırlar · kart: kart ızgarası. */
  tur?: 'sayfa' | 'kart';
  /** kart türünde kart sayısı. */
  adet?: number;
  mobil?: boolean;
  /** Ekran okuyucu için ("Yükleniyor"). */
  etiket?: string;
  style?: React.CSSProperties;
}


/* LoadingSkeleton — Yükleniyor iskeleti (Recep 10-27 · mobil dil 7d + 11f): veri gelene kadar sayfanın gri taslağı; tek kaynak (kabuk, Durum şablonu).
 * Üstte fotoğraf alanı, ortasında marka işareti fan gibi döner (isaret verilirse); altında başlık + satır taslakları hafifçe yanıp söner. tur="kart": kart ızgarası (liste sayfaları).
 * Renkler token (--surface-inset, --border-row), köşeler tema. Hareketi azalt açıksa dönme ve yanıp sönme yok. */
export function LoadingSkeleton({ isaret, tur = 'sayfa', adet = 6, mobil = false, etiket, style }: LoadingSkeletonProps) {
  const g = (w: string, h: string, ek?: React.CSSProperties) => <span style={{ display: 'block', width: w, height: h, borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-inset))', animation: 'vhIskNabiz 1.2s ease-in-out infinite', ...ek }}></span>;
  const css = <style>{'@keyframes vhIskNabiz{0%,100%{opacity:1}50%{opacity:.55}}@keyframes vhIskDon{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){[data-vh-iskelet] *{animation:none !important}}'}</style>;
  const foto = (h: string) => <div style={{ position: 'relative', height: h, borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-inset))', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{isaret ? <img src={isaret} alt="" aria-hidden="true" style={{ width: 'var(--simge-72, 72px)', height: 'var(--simge-72, 72px)', opacity: 0.75, animation: 'vhIskDon 1.6s linear infinite' }} /> : null}</div>;
  return (
    <div data-vh-iskelet="" role="status" aria-busy="true" aria-label={etiket} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', fontFamily: 'var(--font-sans)', ...style }}>
      {css}
      {tur === 'kart' ? (
        <div style={{ display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr) minmax(0,1fr)' : 'repeat(auto-fill,minmax(250px,1fr))', gap: 'var(--bosluk-14)' }}>
          {Array.from({ length: adet }).map((_, i) => <div key={i} style={{ background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', padding: 'var(--space-card)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}>{foto(mobil ? '110px' : '160px')}{g('75%', '18px')}{g('45%', '12px')}</div>)}
        </div>
      ) : (
        <>
          {foto(mobil ? '260px' : '360px')}
          {g('60%', '28px')}{g('35%', '14px')}
          <div style={{ display: 'flex', gap: 'var(--bosluk-8)' }}>{[0, 1, 2].map((i) => <span key={i} style={{ flex: 1 }}>{g('100%', '52px')}</span>)}</div>
          {['100%', '92%', '96%', '88%'].map((w, i) => <span key={i}>{g(w, '14px')}</span>)}
        </>
      )}
    </div>
  );
}
