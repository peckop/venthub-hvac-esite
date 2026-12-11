'use client'

import React from 'react';

/* CompareButton — karşılaştırmaya ekle/çıkar (yeni ad · ds-cevap 10-22 madde 4). 44×44 oval (etikette 48), kenar --border-control, petrol simge
 * (assets/icons/ui/venthub-ui-karsilastir-22.svg). Seçili: --p2-tint zemin + petrol kenar. Teklif düğmesinin solunda durur (karar 8). */

/** Arşivdeki `...rest` kalıbı: düğmeye geçen ek öznitelikler. */
type CompareButtonEk = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'style' | 'onClick' | 'children'>

export interface CompareButtonProps extends CompareButtonEk {
  /** 11-27: erişilebilir ada eklenen model adı ("Lineo 100 Q · Karşılaştır"). */
  urunAd?: string;
  secili?: boolean;
  /** ikon 44 px (kart, satır) · etiket 48 px (ürün sayfasında ana eylemin yanında). */
  boyut?: 'ikon' | 'etiket';
  onClick?: (e: React.MouseEvent) => void;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  /** ⇄ simgesinin yanında yazı ("Karşılaştır"); ürün kapağı kutusunda (iş emri #10). */
  yazili?: boolean;
  style?: React.CSSProperties;
}

export function CompareButton({ secili = false, boyut = 'ikon', yazili = false, onClick, metin, urunAd, style, ...rest }: CompareButtonProps) {
  const [ust, setUst] = React.useState(false);
  const M = (k: string, v?: Record<string, string>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(v[x] ?? ''); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const ad0 = secili ? M('ds.karsilastirmadan-cikar') : M('t.karsilastir-2'), ad = urunAd ? urunAd + ' · ' + ad0 : ad0 /* 11-27 TSR-57 6: erişilebilir adda model adı */;
  /* 11-26 Recep kararı (tur9 B9 · 9a): simge yalnız; ad title + aria-label'da. Her düğmeye yazı eklenmez (her yer yazı olur). Dokunmatikte seçimden sonra kıyas tepsisi ne olduğunu söyler. */
  const w = boyut === 'etiket' ? '48px' : 'var(--hedef-min)';
  /* f-81 S6 önizleme (Recep seçecek; karar yok): vh-onizle-s6=a iken seçili düğmede simge ✓ olur, yazı eklenmez (B9 korunur). b/yok = bugünkü hâl. Seçim Ürün sayfasındaki önizleme çubuğundan. */
  const s6a = secili && (() => { try { return localStorage.getItem('vh-onizle-s6') === 'a'; } catch { return false; } })();
  return (
    <button type="button" role="checkbox" aria-checked={secili} aria-label={ad} title={ad} onClick={onClick} onMouseEnter={() => setUst(true)} onMouseLeave={() => setUst(false)} style={{ width: yazili ? 'auto' : w, height: w, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-8)', padding: yazili ? '0 18px 0 14px' : 0, fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid ' + (secili ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), borderRadius: 'var(--radius-dugme)', background: secili ? 'hsl(var(--p2-tint))' : ust ? 'hsl(var(--surface-subtle))' : 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', cursor: 'pointer', transition: 'background-color var(--hareket-hizli) var(--hareket-egri), border-color var(--hareket-hizli) var(--hareket-egri)', WebkitAppearance: 'none', ...style }} {...rest}>
      <svg viewBox="0 0 22 22" width="20" height="20" fill="none" aria-hidden="true" style={{ stroke: 'currentColor', strokeWidth: s6a ? 2 : 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' }}>{s6a ? <path data-s6-tik="" d="M5 11.5l4 4 8-9"></path> : <><path d="M8 4v14M14 4v14"></path><path d="M3.5 8.5 8 4l4.5 4.5M9.5 13.5 14 18l4.5-4.5"></path></>}</svg>{yazili ? <span>{ad}</span> : null}
    </button>
  );
}
