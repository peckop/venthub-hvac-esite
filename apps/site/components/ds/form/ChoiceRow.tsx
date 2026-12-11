'use client';

import React from 'react';

/* ChoiceRow · Seçim satırı (11-07, borç P3): basılan satır — sıra no · başlık (+ alt satır) · sağ işaret.
 * tur: 'tek' tek seçim (role radio; seçili dolu petrol) · 'cok' çoklu seçim (role checkbox; solda ✓ kutusu) · 'eylem' bir yere götürür (sağda →).
 * boy: 'buyuk' 72 (ana seçim) · 'orta' 56 · 'kucuk' 52 (öneri listesi). Tek kaynak: İletişim (kanal, konu, öneri, hazır bilgi). Önce 6 yerde elle yazılıydı. */
export interface ChoiceRowProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'style' | 'type' | 'disabled'> {
  tur?: 'tek' | 'cok' | 'eylem';
  /** Sıra no ("01"). */
  no?: string | number;
  baslik: React.ReactNode;
  alt?: React.ReactNode;
  /** Sağda küçük bilgi (kod, "+"). */
  sag?: React.ReactNode;
  /** Solda 48 px dairede simge (assets/icons/ui · 22). tur 'tek' ile sağda seçim dairesi çizilir. Ana seçim içindir (boy 'buyuk'); boy 'kucuk' ile 32 px (süzgeç listesi). */
  ikon?: string;
  /** Solda marka logosu (56 × 24 sabit kutu; liste satırları hizalı kalır · İndirme Merkezi 11-12). */
  logo?: string;
  secili?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  /** buyuk 72 · orta 56 (varsayılan) · kucuk 52. */
  boy?: 'buyuk' | 'orta' | 'kucuk';
  disabled?: boolean;
  style?: React.CSSProperties;
}
export function ChoiceRow({ tur = 'tek', no, baslik, alt, sag, ikon, logo, secili = false, onClick, boy = 'orta', disabled = false, style, ...rest }: ChoiceRowProps) {
  const dolu = tur === 'tek' && secili;
  const [hv, setHv] = React.useState(false);
  const minH = boy === 'buyuk' ? 'var(--bosluk-72)' : boy === 'kucuk' ? 'var(--bosluk-52)' : 'var(--bosluk-56)';
  const rol = tur === 'tek' ? { role: 'radio', 'aria-checked': !!secili } : tur === 'cok' ? { role: 'checkbox', 'aria-checked': !!secili } : {};
  return (
    <button type="button" {...rol} onClick={onClick} aria-disabled={disabled || undefined} data-etkin="secim" /* üstüne gelme · basma · odak: tokens/taban.css (tek yer) */ onMouseEnter={() => setHv(true)} onMouseLeave={() => setHv(false)} style={{
      display: 'flex', alignItems: 'center', gap: boy === 'buyuk' ? 'var(--bosluk-14)' : 'var(--bosluk-12)', width: '100%', height: '100%' /* 11-10: ızgarada komşu kartla aynı boy (mount auto ise auto) */, minHeight: minH, boxSizing: 'border-box',
      padding: boy === 'buyuk' ? (ikon ? 'var(--bosluk-20)' : 'var(--bosluk-14) var(--bosluk-16)') : 'var(--bosluk-8) var(--bosluk-14)',
      border: 'var(--cizgi-ince) solid ' + (dolu || (tur === 'cok' && secili) ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))'), borderRadius: 'var(--radius-kart)',
      background: dolu ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: dolu ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))',
      font: 'inherit', fontFamily: 'var(--font-sans)', textAlign: 'left', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.5 : 1,
      ...style }} {...rest}>
      {tur === 'cok' ? <span aria-hidden="true" style={{ flex: 'none', display: 'grid', placeItems: 'center', width: 'var(--bosluk-22)', height: 'var(--bosluk-22)', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', borderRadius: 'var(--radius-kucuk)', background: secili ? 'hsl(var(--primary-navy))' : 'transparent', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-caption)', lineHeight: 1 }}>{secili ? '✓' : ''}</span> : null}
      {logo ? <span aria-hidden="true" style={{ flex: 'none', display: 'block', width: 'var(--bosluk-56)', height: 'var(--bosluk-24)', overflow: 'hidden' }}><img src={logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} /></span> : null /* 11-12: marka logosu, sabit kutu (satırlar hizalı) */}
      {ikon ? <span aria-hidden="true" style={{ flex: 'none', display: 'grid', placeItems: 'center', width: boy === 'kucuk' ? 'var(--bosluk-32)' : 'var(--bosluk-48)', height: boy === 'kucuk' ? 'var(--bosluk-32)' : 'var(--bosluk-48)', borderRadius: '50%', background: dolu ? 'hsl(var(--text-on-dark) / 0.14)' : 'hsl(var(--p2-tint))', transition: 'background-color var(--hareket-hizli) var(--hareket-egri)' }}><img src={ikon} alt="" width={boy === 'kucuk' ? 18 : 24} height={boy === 'kucuk' ? 18 : 24} style={dolu ? { filter: 'brightness(0) invert(1)' } : undefined} /></span> : null /* 11-10: ana seçimde simge (teklif formu yolu) */}
      {no != null && no !== '' ? <span style={{ flex: 'none', fontSize: 'var(--size-caption)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: dolu ? 'hsl(var(--text-on-dark-muted))' : 'hsl(var(--text-body))' }}>{no}</span> : null}
      <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>
        <span style={{ fontSize: boy === 'buyuk' ? 'var(--size-editorial)' : boy === 'kucuk' ? 'var(--size-body-small)' : 'var(--size-body)', fontWeight: tur === 'cok' ? 400 : 600, lineHeight: 1.3, letterSpacing: boy === 'buyuk' ? '-0.01em' : undefined }}>{baslik}</span>
        {alt ? <span style={{ fontSize: boy === 'buyuk' ? 'var(--size-body-small)' : 'var(--size-caption)', lineHeight: 1.4, color: dolu ? 'hsl(var(--text-on-dark-muted))' : 'hsl(var(--text-body))' }}>{alt}</span> : null}
      </span>
      {sag != null && sag !== '' ? <span style={{ flex: 'none', fontSize: 'var(--size-caption)', fontVariantNumeric: 'tabular-nums', color: dolu ? 'hsl(var(--text-on-dark-muted))' : 'hsl(var(--text-body))' }}>{sag}</span> : null}
      {tur === 'tek' && ikon ? <span aria-hidden="true" style={{ flex: 'none', display: 'grid', placeItems: 'center', width: 'var(--bosluk-22)', height: 'var(--bosluk-22)', borderRadius: '50%', border: 'var(--cizgi-orta) solid ' + (dolu ? 'hsl(var(--text-on-dark))' : hv ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-input))') /* 11-20 OPS ek3 4: seçim işareti kenarı yazı kutusuyla aynı (3.1:1) */ }}>{dolu ? <span style={{ width: 'var(--bosluk-10)', height: 'var(--bosluk-10)', borderRadius: '50%', background: 'hsl(var(--text-on-dark))' }}></span> : null}</span> : null /* simgeli tek seçimde sağda seçim dairesi: seçilebilir olduğu görünür */}
      {tur === 'eylem' ? <span aria-hidden="true" style={{ flex: 'none', fontSize: 'var(--size-body)', color: 'hsl(var(--primary-navy))' }}>→</span> : null}
    </button>
  );
}
