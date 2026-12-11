import React from 'react';

/**
 * BarChart · Çubuk grafik — panel raporlarında dönem başına gruplu çubuk (Satış özeti: aylık teklif ve sipariş tutarı).
 * Dış kütüphane yok; renk, boşluk ve yazı token'dan. Görsel kısım ekran okuyucudan gizli; aynı veri gizli tabloda okunur.
 * Bütün değerler 0 ise grafik yerine boş durum yazısı.
 */
export interface BarChartSeri {
  id: string;
  ad: string;
  /** ana: petrol (birincil) · ikinci: gri. Verilmezse sırayla. */
  ton?: 'ana' | 'ikinci';
}
export interface BarChartNokta {
  id: string;
  /** Eksen etiketi (kısa ay adı). */
  ad: string;
  /** Tablodaki uzun ad (Kasım 2026); verilmezse ad. */
  uzunAd?: string;
  /** Seri kimliği → değer (sayı; kuruş ya da adet, bicim çevirir). */
  degerler: Record<string, number>;
}
export interface BarChartProps {
  /** Erişilebilir ad (figür ve tablo başlığı). */
  etiket: string;
  seriler: BarChartSeri[];
  noktalar: BarChartNokta[];
  /** Eksen ve tablo yazısı. Verilmezse yerel sayı. */
  bicim?: (v: number) => string;
  /** Eksen yazısı (kısa: ₺600 B); verilmezse bicim. */
  eksenBicim?: (v: number) => string;
  /** Tablonun ilk sütun başlığı ("Ay"). */
  noktaAd?: string;
  /** Bütün değerler 0 iken yazı. */
  bos?: string;
  mobil?: boolean;
  style?: React.CSSProperties;
}


/* BarChart · Çubuk grafik (11-30 c, görsel 15). Görsel kısım aria-hidden; veri gizli tabloda. */
const RENK = { ana: 'hsl(var(--primary-navy))', ikinci: 'hsl(var(--text-muted))' };
const gizli: React.CSSProperties = { position: 'absolute', width: '1px', height: '1px', margin: '-1px', padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 };
const guzel = (m: number) => { if (!(m > 0)) return 1; const s = m / 4, u = Math.pow(10, Math.floor(Math.log10(s))), r = s / u, k = r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10; return k * u * 4; };

export function BarChart({ etiket, seriler = [], noktalar = [], bicim, eksenBicim, noktaAd, bos, mobil = false, style }: BarChartProps) {
  const f = bicim || ((v) => Number(v || 0).toLocaleString());
  const S = seriler.map((s, i) => ({ ...s, renk: RENK[s.ton || (i ? 'ikinci' : 'ana')] }));
  const enCok = Math.max(0, ...noktalar.flatMap((n) => S.map((s) => Number(n.degerler[s.id]) || 0)));
  const ust = guzel(enCok), adim = [4, 3, 2, 1, 0].map((i) => (ust / 4) * i);
  const boy = mobil ? 'calc(var(--hedef-min) * 4)' : 'calc(var(--hedef-min) * 5)';
  const yazi = { fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' };
  return (
    <figure data-bar-chart="" aria-label={etiket} style={{ position: 'relative', margin: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0, fontFamily: 'var(--font-sans)', ...style }}>
      <div aria-hidden="true" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-4) var(--bosluk-16)', ...yazi, lineHeight: 1.25, marginBottom: '0.5em' /* f-62 7f: üst eksen yazısı yarım satır yukarı taşar (translateY); uzun seri adı iki satıra kırılınca üstüne biniyordu */ }}>{S.map((s) => <span key={s.id} style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 'var(--bosluk-6)', minWidth: 0 }}><span style={{ width: 'var(--bosluk-12)', height: 'var(--bosluk-12)', borderRadius: 'var(--radius-kucuk)', background: s.renk, flex: 'none', marginTop: '0.1em' }}></span><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{s.ad}</span></span>)}</div>
      {enCok > 0 ? <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', gridTemplateRows: boy + ' auto', columnGap: 'var(--bosluk-8)', rowGap: 'var(--bosluk-4)' }}>
        <div style={{ gridColumn: 1, gridRow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'flex-end', ...yazi, lineHeight: 1, transform: 'translateY(-0.5em)', height: 'calc(100% + 1em)', boxSizing: 'border-box', paddingTop: 0 }}>{adim.map((v) => <span key={v}>{(eksenBicim || f)(v)}</span>)}</div>
        <div style={{ gridColumn: 2, gridRow: 1, position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(' + Math.max(1, noktalar.length) + ', minmax(0, 1fr))', alignItems: 'end', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-control))', backgroundImage: 'linear-gradient(to bottom, hsl(var(--border-hairline)) var(--cizgi-ince), transparent var(--cizgi-ince))', backgroundSize: '100% 25%' }}>
          {noktalar.map((n) => <div key={n.id} style={{ height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 'var(--bosluk-4)', padding: '0 var(--bosluk-4)' }}>{S.map((s) => { const v = Number(n.degerler[s.id]) || 0; return <span key={s.id} title={s.ad + ' · ' + (n.uzunAd || n.ad) + ': ' + f(v)} style={{ flex: '0 1 var(--bosluk-32)', minWidth: 'var(--bosluk-4)', height: (v / ust) * 100 + '%', minHeight: v > 0 ? 'var(--cizgi-ince)' : 0, background: s.renk, borderRadius: 'var(--radius-kucuk) var(--radius-kucuk) 0 0' }}></span>; })}</div>)}
        </div>
        <div style={{ gridColumn: 2, gridRow: 2, display: 'grid', gridTemplateColumns: 'repeat(' + Math.max(1, noktalar.length) + ', minmax(0, 1fr))', textAlign: 'center', ...yazi }}>{noktalar.map((n) => <span key={n.id} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.ad}</span>)}</div>
      </div> : <p style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{bos}</p>}
      <table style={gizli}><caption>{etiket}</caption><thead><tr><th scope="col">{noktaAd || ''}</th>{S.map((s) => <th key={s.id} scope="col">{s.ad}</th>)}</tr></thead><tbody>{noktalar.map((n) => <tr key={n.id}><th scope="row">{n.uzunAd || n.ad}</th>{S.map((s) => <td key={s.id}>{f(Number(n.degerler[s.id]) || 0)}</td>)}</tr>)}</tbody></table>
    </figure>
  );
}
