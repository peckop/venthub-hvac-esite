'use client'

import React from 'react';

/* Button — sitedeki bütün düğmelerin tek kaynağı (Seviye 2 kararı 10-26: PrimaryActionButton + OutlineButton birleşti).
 * tur="ana": sayfanın işini bitiren tek eylem — dolu --action-terracotta-deep, beyaz, 48 px; üstüne gelince ince gölge. Sayfada bir tane.
 * tur="cerceveli": öteki eylemler — 1.5 px petrol kenar, 48 px; üstüne gelince dolu petrol + beyaz.
 * tur="sade": ikincil (Temizle) — 1 px --border-control, 44 px, 14 px yazı; üstüne gelince dolu petrol.
 * tur="baglanti" (10-27): metin bağlantısı görünümlü eylem (Temizle, Baştan başla, Kayıt ol'a geç) — petrol, altı çizili, 44 px, kenarsız.
 * tur="sil" (10-27): çöp kutusu simgesi, 44 px kare; üstüne gelince kiremit. aria-label children'dan ("Sepetten çıkar").
 * tur="kapat" (10-27): ✕ — 44 px kare, kenarsız; üstüne gelince kiremit ✕ + açık kiremit zemin (11-24 Recep). aria-label çağırandan (children ya da aria-label).
 * tur="ikon" (f-72): simge düğmesi; görünüşü çağıran verir (style), Button yalnız ortak düğme davranışını taşır (type, ref, disabled, data-vh-ikon).
 * koyuZemin (cerceveli/sade): petrol zemin üstünde açık kenar. Ortak: oval (--radius-dugme), Onest 600, pasifte surface-inset / text-muted. */

/** Arşivdeki `...rest` kalıbı: düğmeye ya da bağlantıya geçen ek öznitelikler (aria-*, data-*, title, olaylar). */
type ButtonEk = Omit<React.HTMLAttributes<HTMLElement>, 'style' | 'onClick' | 'children'>

export interface ButtonProps extends ButtonEk {
  /** Odak için düğme ref'i (Panel ✕ açılınca odak alır). */
  dugmeRef?: React.Ref<HTMLButtonElement>;
  children?: React.ReactNode;
  tur?: 'ana' | 'cerceveli' | 'sade' | 'baglanti' | 'kapat' | 'sil' | 'ikon';
  /** Petrol zemin üstünde (cerceveli/sade). */
  koyuZemin?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  href?: string;
  /** Yalnız `href` ile bağlantı çizilirken anlamlı (dış kanal: `_blank` + `noopener noreferrer`). `...rest` ile bağlantıya geçer. */
  target?: React.HTMLAttributeAnchorTarget;
  rel?: string;
  /** Tam genişlik. */
  tam?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  style?: React.CSSProperties;
}

export function Button({ children, tur = 'cerceveli', koyuZemin = false, onClick, href, tam = false, disabled = false, type = 'button', style, dugmeRef, ...rest }: ButtonProps) {
  const [ust, setUst] = React.useState(false);
  if (tur === 'ikon') return <button ref={dugmeRef} type={type} onClick={onClick} disabled={disabled} data-vh-ikon="" style={style} {...rest}>{children}</button> /* f-72 G3 adım 2 (OPS onayı 12-03): simge düğmeleri tek kaynaktan; görünüş çağıranın style'ında, birebir korunur */;
  if (tur === 'baglanti' || tur === 'kapat' || tur === 'sil') {
    const K = tur === 'kapat' || tur === 'sil', SIL = tur === 'sil';
    const s2: React.CSSProperties = { display: tam ? 'flex' : 'inline-flex', alignItems: 'center', justifyContent: K ? 'center' : 'flex-start' /* 11-22 mobil öz tarama: bağlantı yazısı listedeki öteki satırlarla aynı sol hizada */, minHeight: 'var(--hedef-min)', minWidth: 'var(--hedef-min)' /* 11-05: kısa bağlantı ("Kaldır") da 44 px (denetim · Teklif ayarı@390) */, padding: 0, boxSizing: 'border-box', border: 0, borderRadius: 'var(--radius-dugme)', background: K && ust ? (tur === 'kapat' ? 'hsl(var(--action-terracotta-deep) / 0.1)' : 'hsl(var(--surface-subtle))') : 'transparent', color: disabled ? 'hsl(var(--text-muted))' : koyuZemin ? 'hsl(var(--text-on-dark))' : (SIL || tur === 'kapat') && ust ? 'hsl(var(--action-terracotta-deep))' /* 11-24 Recep: kapat ✕ üstüne gelince kiremit (marka uyarı rengi) + açık kiremit zemin; sil ile aynı ton */ : SIL ? 'hsl(var(--text-body))' : 'hsl(var(--primary-navy))', fontFamily: 'var(--font-sans)', fontSize: K ? 'var(--size-dugme-buyuk)' : 'var(--size-caption)', fontWeight: 600, lineHeight: 1, textDecoration: K ? 'none' : 'underline', textUnderlineOffset: '3px', whiteSpace: 'nowrap', cursor: disabled ? 'not-allowed' : 'pointer', WebkitAppearance: 'none', ...style };
    const o2 = { 'data-vh-kapat': tur === 'kapat' ? '' : undefined, style: s2, onMouseEnter: () => setUst(true), onMouseLeave: () => setUst(false), onFocus: () => setUst(true), onBlur: () => setUst(false), ...rest }; delete o2.title /* 11-24 Recep: ✕ üstünde "Kapat" yazısı (tarayıcı ipucu) çıkmasın; ad ekran okuyucuya aria-label ile */;
    const ic = SIL ? <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" style={{ stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5.5M14 11v5.5"></path></svg> : K ? <span aria-hidden="true">✕</span> : children;
    if (href && !disabled) return <a href={href} onClick={onClick} {...o2}>{ic}</a>;
    return <button ref={dugmeRef} type={type} onClick={onClick} disabled={disabled} aria-label={K ? (rest['aria-label'] || (typeof children === 'string' ? children : undefined)) : undefined} {...o2}>{ic}</button>;
  }
  const ana = tur === 'ana', sade = tur === 'sade', u = ust && !disabled;
  let kenar: string | 0 = 0, zemin: string, renk: string, golge = 'none';
  if (ana) { zemin = disabled ? 'hsl(var(--surface-inset))' : 'hsl(var(--eylem-ana, var(--action-terracotta-deep)))'; renk = disabled ? 'hsl(var(--text-muted))' : 'hsl(var(--text-on-dark))'; golge = u ? 'var(--shadow-ince)' : 'none'; }
  else if (koyuZemin) { kenar = '1px solid hsl(var(--text-on-dark-muted))'; renk = 'hsl(var(--text-on-dark))'; zemin = u ? 'hsl(var(--surface-dark-inset))' : 'transparent'; }
  else if (disabled) { kenar = '1px solid hsl(var(--border-hairline))'; renk = 'hsl(var(--text-muted))'; zemin = 'hsl(var(--surface-card))'; }
  else { kenar = (sade ? '1px solid ' : '1.5px solid ') + (u || !sade ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'); zemin = u ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))'; renk = u ? 'hsl(var(--text-on-dark))' : (sade ? 'hsl(var(--text-body))' : 'hsl(var(--primary-navy))'); }
  const s: React.CSSProperties = {
    position: 'relative', display: tam ? 'flex' : 'inline-flex', width: tam ? '100%' : undefined, minWidth: 'var(--hedef-min)', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-inline)',
    minHeight: sade ? 'var(--dugme-boy-sade, 44px)' : 'var(--dugme-boy, 48px)', padding: sade ? '0 calc(var(--dugme-yan, 22px) - 2px)' : ana ? '0 calc(var(--dugme-yan, 22px) + 2px)' : '0 var(--dugme-yan, 22px)', /* boy token'dan: masaüstü 48/44, mobil 44/40 */ boxSizing: 'border-box',
    border: kenar, borderRadius: 'var(--radius-dugme)', background: zemin, color: renk, boxShadow: golge,
    fontFamily: 'var(--font-sans)', fontSize: sade ? 'var(--dugme-sade-boy, var(--size-caption))' : 'var(--size-body-small)', fontWeight: sade ? 500 : 600,
    lineHeight: 1.2, whiteSpace: 'nowrap', textDecoration: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
    transition: 'background-color var(--hareket-hizli) var(--hareket-egri), color var(--hareket-hizli) var(--hareket-egri), border-color var(--hareket-hizli) var(--hareket-egri), box-shadow var(--hareket-hizli) var(--hareket-egri)', WebkitAppearance: 'none', ...style
  };
  const hit = <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', minHeight: '100%', transform: 'translateY(-50%)' }}></span> /* basma alanı ≥ 44 (mobilde görünen 40/44 · denetim 11-04) */;
  const ortak = { style: s, onMouseEnter: () => setUst(true), onMouseLeave: () => setUst(false), ...rest };
  if (href && !disabled) return <a href={href} onClick={onClick} {...ortak}>{hit}{children}</a>;
  return <button type={type} onClick={onClick} disabled={disabled} {...ortak}>{hit}{children}</button>;
}
