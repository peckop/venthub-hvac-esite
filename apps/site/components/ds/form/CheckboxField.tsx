'use client';

import React from 'react';
import { AyarHataCtx } from './SettingRow';

/* CheckboxField — onay kutusu (Onay alanı · 10-27): 20 px kutu, 44 px satır, petrol işaret. Metin children'dan (bağlantı içerebilir). */
/** CheckboxField — onay kutusu (Onay alanı): KVKK onayı, "beni hatırla" ve benzeri. */
export interface CheckboxFieldProps {
  /** "anahtar": ayar sayfasında açık/kapalı (role switch) · varsayılan onay kutusu (formda koşul onayı, liste seçimi). */
  tur?: 'anahtar';
  secili?: boolean;
  onDegis?: (secili: boolean) => void;
  /** "zorunlu" (sözlükten). */
  ek?: string;
  /** Eksik: kiremit çerçeve. */
  hata?: boolean;
  /** Metin sonunda kırmızı *. */
  zorunlu?: boolean;
  /** Kapalı ve gri (seçilemez). */
  disabled?: boolean;
  /** Salt okunur kilit (TSR-304): seçilemez ama prototipin açık görünümünde kalır (koyu kutu, güçlü yazı); `disabled` yerine `aria-disabled` taşır (yazma kapalı ekranlar). `disabled` ile birlikte verilirse `disabled` kazanır. */
  kilitli?: boolean;
  /** Neden kapalı: title + aria-description (ör. "Sizde bu izin yok"). */
  neden?: string;
  children: React.ReactNode;
  style?: React.CSSProperties;
}
export function CheckboxField({ secili, onDegis, ek, zorunlu = false, hata = false, disabled = false, kilitli = false, neden, tur, children, style }: CheckboxFieldProps) {
  const kilit = kilitli && !disabled;
  /* tur="anahtar" (11-20 Recep B1): ayar sayfasında açık/kapalı → anahtar (role switch); onay kutusu yalnız formda (koşul onayı, liste seçimi). Ölçü Segmented anahtarıyla aynı. */
  const AN = tur === 'anahtar';
  const satirHataId = React.useContext(AyarHataCtx);
  /* disabled (11-08): kapalı ve gri; neden title + ekran okuyucu için açıklama (ör. rol kurucusunda olmayan izin). Yazı soluk ama 4.5:1 (text-muted). */
  return (
    <label style={{ position: 'relative', display: 'flex', alignItems: AN ? 'center' : 'flex-start', gap: 'var(--bosluk-12)', minHeight: 'var(--hedef-min)', padding: hata ? '10px 12px' : '10px 0', border: hata ? '2px solid hsl(var(--alan-hata-renk))' : 0, borderRadius: 'var(--radius-kucuk)', boxSizing: 'border-box', cursor: disabled || kilit ? 'not-allowed' : 'pointer', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: disabled ? 'hsl(var(--text-muted))' : 'hsl(var(--text-strong))', ...style }} title={(disabled || kilit) && neden ? neden : undefined}>
      <input type="checkbox" aria-describedby={satirHataId} role={AN ? 'switch' : undefined} aria-invalid={hata || undefined} aria-required={zorunlu || undefined} checked={!!secili} disabled={disabled || undefined} aria-disabled={kilit || undefined} aria-description={(disabled || kilit) && neden ? neden : undefined} onChange={(e) => !disabled && !kilit && onDegis && onDegis(e.target.checked)} style={AN ? { position: 'absolute', opacity: 0, width: 'var(--bosluk-40)', height: 'var(--bosluk-24)', margin: 0, cursor: 'inherit' } : { flex: 'none', width: 'var(--simge-20)', height: 'var(--simge-20)', margin: 'var(--bosluk-2) 0 0', accentColor: 'hsl(var(--primary-navy))', cursor: 'inherit' }} />{AN ? <span aria-hidden="true" style={{ position: 'relative', flex: 'none', width: 'var(--bosluk-40)', height: 'var(--bosluk-24)', borderRadius: 'var(--bosluk-24)', background: secili ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-input))', opacity: disabled ? 0.5 : 1, transition: 'background-color var(--hareket-hizli) var(--hareket-egri)' }}><span style={{ position: 'absolute', top: 'calc((var(--bosluk-24) - var(--bosluk-18)) / 2)', left: secili ? 'calc(var(--bosluk-40) - var(--bosluk-18) - (var(--bosluk-24) - var(--bosluk-18)) / 2)' : 'calc((var(--bosluk-24) - var(--bosluk-18)) / 2)', width: 'var(--bosluk-18)', height: 'var(--bosluk-18)', borderRadius: '50%', background: 'hsl(var(--surface-card))', transition: 'left var(--hareket-hizli) var(--hareket-egri)' }}></span></span> : null}
      <span>{children}{zorunlu ? <span aria-hidden="true" style={{ marginLeft: 'var(--bosluk-2)', color: 'hsl(var(--field-required))', fontWeight: 700 }}>*</span> : null}{ek ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 500, color: 'hsl(var(--text-muted))' }}>{' · ' + ek}</span> : null}</span>
    </label>
  );
}
