'use client';

import React from 'react';

/* Pagination — S5 parca/Pagination (DESIGN-MENU) · depo components/ui/Pagination.tsx.
 * kisa (mobil, kart-dili 10-24): "‹ Sayfa 2 / 4 ›". 24 model/sayfa (boyut=24) liste parçalarında (iş emri #5).
 * 44 px oval düğmeler; ilk, son, geçerli ±1 ve aralarda "…". Geçerli sayfa dolu petrol.
 * DS sapması: kaynakta sınırdaki ‹ › opacity 0.4; burada opaklık yerine --border-hairline + --text-muted (opaklık durum anlatmaz). */
export interface PaginationProps {
  /** Toplam öğe sayısı. */
  toplam: number;
  /** Sayfa başına öğe, varsayılan 24. */
  boyut?: number;
  /** Kontrollü geçerli sayfa (1 tabanlı). */
  sayfa?: number;
  onSayfa?: (sayfa: number) => void;
  /** Mobil kısa biçim: "‹ Sayfa 2 / 4 ›". */
  kisa?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}
export function Pagination({ toplam = 0, boyut = 24, sayfa, onSayfa, kisa = false, metin, style }: PaginationProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const [ic, setIc] = React.useState(1);
  const n = Math.max(1, Math.ceil(toplam / (boyut || 24)));
  const cur = Math.min(n, Math.max(1, sayfa ?? ic));
  if (n <= 1) return null;
  const git = (k: number) => () => { const y = Math.min(n, Math.max(1, k)); if (sayfa === undefined) setIc(y); onSayfa?.(y); };
  const set = [...new Set([1, n, cur - 1, cur, cur + 1].filter((k) => k >= 1 && k <= n))].sort((a, b) => a - b);
  const ok = (pasif: boolean): React.CSSProperties => ({ width: 'var(--hedef-min)', height: 'var(--hedef-min)', padding: 0, borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid ' + (pasif ? 'hsl(var(--border-hairline))' : 'hsl(var(--border-control))'), background: 'hsl(var(--surface-card))', color: pasif ? 'hsl(var(--text-muted))' : 'hsl(var(--primary-navy))', cursor: pasif ? 'not-allowed' : 'pointer', font: 'inherit', fontSize: 'var(--size-h3)' });
  if (kisa) return (
    <nav aria-label={M('t.sayfalar')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-8)', fontFamily: 'var(--font-sans)', ...style }}>
      <button data-etkin="genel" type="button" onClick={git(cur - 1)} disabled={cur === 1} aria-label={M('ds.onceki-sayfa')} style={ok(cur === 1)}>‹</button>
      <span aria-live="polite" style={{ minWidth: '120px', textAlign: 'center', fontSize: 'var(--size-body-small)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{M('ds.sayfa-n', { n: cur, N: n })}</span>
      <button data-etkin="genel" type="button" onClick={git(cur + 1)} disabled={cur === n} aria-label={M('ds.sonraki-sayfa')} style={ok(cur === n)}>›</button>
    </nav>
  );
  const out: React.ReactNode[] = [];
  set.forEach((k, i) => {
    if (i && k - set[i - 1]! > 1) out.push(<span key={'b' + k} aria-hidden="true" style={{ minWidth: 'var(--simge-24)', textAlign: 'center', color: 'hsl(var(--text-body))' }}>…</span>);
    const on = k === cur;
    out.push(<button data-etkin="genel" key={k} type="button" onClick={git(k)} aria-current={on ? 'page' : undefined} style={{ minWidth: 'var(--hedef-min)', height: 'var(--hedef-min)', padding: '0 var(--bosluk-10)', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', font: 'inherit', fontWeight: 600, fontVariantNumeric: 'tabular-nums', cursor: 'pointer' }}>{k}</button>);
  });
  return (
    <nav aria-label={M('t.sayfalar')} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-6)', fontFamily: 'var(--font-sans)', ...style }}>
      <button data-etkin="genel" type="button" onClick={git(cur - 1)} disabled={cur === 1} aria-label={M('ds.onceki-sayfa')} style={ok(cur === 1)}>‹</button>
      {out}
      <button data-etkin="genel" type="button" onClick={git(cur + 1)} disabled={cur === n} aria-label={M('ds.sonraki-sayfa')} style={ok(cur === n)}>›</button>
    </nav>
  );
}
