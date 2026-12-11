'use client';

import React from 'react';

/* zorunlu: etiket sonunda kırmızı * (--field-required); ekran okuyucu için alanın kendisi aria-required taşır (Recep 10-27).
 * FieldLabel — form alanı etiketi: bütün alanların (TextField, SelectField, Segmented, FileField, CheckboxField) tek kaynağı (form kuralı 10-27).
 * 14 px / 600 --text-body; ek ("zorunlu", "isteğe bağlı") 13 px / 500 --text-muted, "· " ile. htmlFor verilirse <label>. */
/* 11-30 c-2: "?" alan yardımı ayrı parça (YardimIpucu); bölüm başlığı (SectionHeading.yardim) da bunu kullanır. */
export function YardimIpucu({ yardim }: { yardim?: string }) {
  /* 11-17 yardım katman 1 (Odoo alan ipucu · SolidWorks araç ipucu): anlamı açık olmayan alanda "?"; üstüne gelince ya da basınca kısa açıklama. Tek yer: bütün form alanları buradan. */
  const [yAc, setYAc] = React.useState(false), [ySag, setYSag] = React.useState(false), yR = React.useRef<HTMLSpanElement>(null);
  /* 11-18 tur 24 madde 13: tek tık açar (üstüne gelince açılmışsa kapatmaz) · Esc yalnız açıklamayı kapatır · kutu alanın üstünde açılır (alanı örtmez) · sağ kenara taşarsa sağa yaslanır */
  React.useLayoutEffect(() => { if (!yAc || !yR.current) return; const e = yR.current; e.style.transform = ''; const b = e.getBoundingClientRect(), W = window.innerWidth; let dx = 0; if (b.right > W - 8) dx = W - 8 - b.right; if (b.left + dx < 8) dx = 8 - b.left; if (dx) e.style.transform = 'translateX(' + Math.round(dx) + 'px)'; }, [yAc, ySag]); /* 11-23 OPS dış göz 9: sağa yaslanınca bu kez sol kenardan taşıyordu (219 px); kutu iki kenar arasında kaydırılır */
  if (!yardim) return null;
  return <span style={{ position: 'relative', display: 'inline-flex' }} onMouseEnter={() => setYAc(true)} onMouseLeave={() => { setYAc(false); setYSag(false); }}><button type="button" aria-label={typeof yardim === 'string' ? yardim : undefined} aria-expanded={yAc} data-alan-yardim="" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setYAc(true); }} onKeyDown={(e) => { if (e.key === 'Escape' && yAc) { e.preventDefault(); e.stopPropagation(); setYAc(false); } }} onBlur={() => { setYAc(false); setYSag(false); }} style={{ position: 'relative', display: 'grid', placeItems: 'center', width: 'var(--bosluk-16)', height: 'var(--bosluk-16)', padding: 0, border: 'var(--cizgi-ince) solid hsl(var(--text-body))', borderRadius: '50%', background: 'transparent', color: 'hsl(var(--text-body))', font: 'inherit', fontSize: 'var(--size-overline)', fontWeight: 700, lineHeight: 1, cursor: 'help' }}><span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'var(--hedef-min)', height: 'var(--bosluk-24)', transform: 'translate(-50%,-50%)' }}></span>?</button>{/* 11-23 OPS tur2 14: basma katmanı alttaki denetime taşıyordu (alttaki 7 px öteki seçime gidiyordu); yükseklik 24 (WCAG 2.5.8 alt sınırı, etiket satırında kalır), genişlik hedef-min */}{yAc ? <span ref={yR} role="tooltip" style={{ position: 'absolute', left: ySag ? 'auto' : 0, right: ySag ? 0 : 'auto', bottom: 'calc(100% + var(--bosluk-6))', zIndex: 60, width: 'max-content', maxWidth: 'min(320px, 80vw)', padding: 'var(--bosluk-8) var(--bosluk-10)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-body-small)', fontWeight: 500, lineHeight: 1.45, whiteSpace: 'normal', textWrap: 'pretty', boxShadow: 'var(--golge-kart, none)' }}>{yardim}</span> : null}</span>;
}
export interface FieldLabelProps {
  children: React.ReactNode;
  /** "zorunlu" / "isteğe bağlı" (sözlükten). */
  ek?: string;
  /** Alan yardımı (11-17): etiketin yanında "?"; üstüne gelince ya da basınca bu açıklama. Yalnız anlamı açık olmayan alanlarda (önce ad ya da yerleşim düzeltilir). */
  yardim?: string;
  /** Etiket sonunda kırmızı * (--field-required). */
  zorunlu?: boolean;
  /** Verilirse <label for>. */
  htmlFor?: string;
  id?: string;
  style?: React.CSSProperties;
}
export function FieldLabel({ children, ek, zorunlu = false, yardim, htmlFor, id, style }: FieldLabelProps) {
  const T: React.ElementType = htmlFor ? 'label' : 'span';
  const yEl = yardim ? <YardimIpucu yardim={yardim} /> : null;
  return (
    <T htmlFor={htmlFor} id={id} style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: 'var(--bosluk-6)', fontFamily: 'var(--font-sans)', fontSize: 'var(--etiket-boy, var(--size-caption))', fontWeight: 'var(--etiket-agirlik, 600)', lineHeight: 1.4, color: 'var(--etiket-renk, hsl(var(--text-body)))', ...style }}>
      <span style={{ whiteSpace: 'nowrap' }}>{children}<span aria-hidden="true" style={{ display: 'var(--etiket-iki-nokta, none)' }}>:</span>{/* 11-29 v4-75 (görsel 05): belge formunda "Müşteri:" — token --etiket-iki-nokta: inline */}{zorunlu ? <span aria-hidden="true" style={{ marginLeft: 'var(--bosluk-2)', color: 'hsl(var(--field-required))', fontWeight: 700 }}>*</span> : null}</span>{ek ? <span style={{ whiteSpace: String(ek).length > 24 ? 'normal' : 'nowrap' /* 11-21 Recep "kayma": uzun ek (ör. sv.kadro-yok) sütunu taşıyordu; kısa ek (zorunlu, isteğe bağlı) bölünmez */, minWidth: 0, overflowWrap: 'anywhere', fontSize: 'var(--size-overline)', fontWeight: 500, color: 'hsl(var(--text-muted))' }}>{'· ' + ek}</span> : null}{yEl}
    </T>
  );
}
