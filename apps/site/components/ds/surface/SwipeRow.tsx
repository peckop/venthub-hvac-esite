'use client'

import React from 'react';
import { islevselOku, islevselYaz } from '../../kabuk/cerez-kayit';

/* SwipeRow — kaydırılan satır (Kaydırma satırı · Ada 10-27): dokunmatik ekranda satırı sola çekince sağdaki eylem (ör. Kaldır), sağa çekince soldaki eylem (ör. Sonraya sakla) açılır.
 * Eşik 88 px: bırakınca eylem çalışır; daha azında satır geri döner. Fare ve klavye için eylemler satırın kendi düğmelerinde kalır (bu parça yalnız hızlandırır).
 * Renk eylemin tonundan (ton: teklif · ikincil · sil), yönden değil. "Hareketi azalt"ta geçiş süresi token'dan 0. */
export interface SwipeRowEylem {
  ad: string;
  onClick: () => void;
  /** Renk eylemden gelir: teklif (kiremit, teklif/sepete ekle) · ikincil (açık petrol, Kıyasla, Sakla — varsayılan) · sil (sakin zemin, kiremit yazı, Kaldır). */
  ton?: 'teklif' | 'ikincil' | 'sil';
}

export interface SwipeRowProps {
  children: React.ReactNode;
  /** Sağa çekince (soldan görünür): "Sonraya sakla". */
  sol?: SwipeRowEylem;
  /** Sola çekince (sağdan görünür): "Kaldır". */
  sag?: SwipeRowEylem;
  devre?: boolean;
  style?: React.CSSProperties;
}

type Dokunus = { x: number; y: number; yatay: boolean | null }
type DokunusRef = React.RefObject<Dokunus | null>

let ipucuVerildi = false; /* sayfada yalnız ilk satır */
let aktifSatir: DokunusRef | null = null; /* Recep 10-28 (canlı): aynı anda tek satır kayar — iki-üç parmakla birden fazla satır listeye eklenebiliyordu */
export function SwipeRow({ children, sol, sag, devre = false, style }: SwipeRowProps) {
  const [dx, setDx] = React.useState(0), [tutma, setTutma] = React.useState(false) /* R.current'ın görüntü yansıması: render sırasında ref okunmaz (react-hooks/refs) */, R = React.useRef<Dokunus | null>(null), sagVar = Boolean(sag);
  /* Kaydırmayı öğret (mobil-eylem-kesif 2 · 10-27): tarayıcıda ilk kez, ilk satır yarım kayıp geri döner. */
  React.useEffect(() => { if (devre || ipucuVerildi || !sagVar) return; let g = null; g = islevselOku('vh-ipucu-kaydir', null) /* ALT-488: İşlevsel çerez grubu, tek geçit (cerez-kayit.ts) */; if (g) return; if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; ipucuVerildi = true; const t1 = setTimeout(() => setDx(-64), 900), t2 = setTimeout(() => setDx(0), 1700); islevselYaz('vh-ipucu-kaydir', '1'); return () => { clearTimeout(t1); clearTimeout(t2); }; }, [devre, sagVar]);
  const bas = (e: React.TouchEvent) => { if (devre) return; const T = e.touches, t0 = T[0]; if (!T || T.length !== 1 || !t0 || (aktifSatir && aktifSatir !== R)) { R.current = null; setTutma(false); setDx(0); return; } aktifSatir = R; R.current = { x: t0.clientX, y: t0.clientY, yatay: null }; setTutma(true); }; /* tek parmak, tek satır */
  const kay = (e: React.TouchEvent) => { const r = R.current; if (!r) return; const t = e.touches[0]; if (e.touches.length !== 1 || !t) { R.current = null; setTutma(false); if (aktifSatir === R) aktifSatir = null; setDx(0); return; } const ax = t.clientX - r.x, ay = t.clientY - r.y; if (r.yatay == null) { if (Math.abs(ax) < 12 && Math.abs(ay) < 12) return; r.yatay = Math.abs(ax) > 2 * Math.abs(ay); } if (!r.yatay) return; const OL = 16; if (Math.abs(ax) < OL) { if (dx) setDx(0); return; } let v = ax > 0 ? ax - OL : ax + OL; /* 11-28 TSR-70 (Recep: "linklere tıkladığımda linkler hareket ediyor ve açılmıyor"): 6 px titremede satır kayıyordu; yön 12 px ve belirgin yatayda seçilir, ilk 16 px ölü bölge */ if (v > 0 && !sol) v = 0; if (v < 0 && !sag) v = 0; setDx(Math.max(-140, Math.min(140, v))); };
  const birak = () => { const r = R.current; R.current = null; setTutma(false); if (aktifSatir === R) aktifSatir = null; if (!r || !r.yatay) return; if (dx <= -88 && sag) { setDx(0); sag.onClick?.(); try { navigator.vibrate?.(12); } catch { /* titreşim yok */ } return; } if (dx >= 88 && sol) { setDx(0); sol.onClick?.(); try { navigator.vibrate?.(12); } catch { /* titreşim yok */ } return; } setDx(0); };
  /* Renk eylemden gelir, yönden değil (Recep 10-27 · renk kararı A): teklif = kiremit · ikincil (Kıyasla, Sakla) = açık petrol · sil (Kaldır) = sakin zemin + kiremit yazı. */
  const TON: Record<'teklif' | 'ikincil' | 'sil', readonly [string, string, string]> = { teklif: ['hsl(var(--action-terracotta-deep))', 'hsl(var(--text-on-dark))', 'hsl(var(--action-terracotta-deep) / 0.45)'], ikincil: ['hsl(var(--p2-tint))', 'hsl(var(--primary-navy))', 'hsl(var(--p2-tint))'], sil: ['hsl(var(--surface-inset))', 'hsl(var(--action-terracotta-deep))', 'hsl(var(--border-control))'] };
  const ton = (o?: SwipeRowEylem) => TON[(o && o.ton) || 'ikincil'] || TON.ikincil;
  const tus = (o: SwipeRowEylem | undefined, taraf: 'left' | 'right') => o ? <span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, [taraf]: 0, width: '50%', display: 'flex', alignItems: 'center', justifyContent: taraf === 'left' ? 'flex-start' : 'flex-end', padding: '0 var(--bosluk-20)', boxSizing: 'border-box', background: ton(o)[0], color: ton(o)[1], fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 700 }}>{o.ad}</span> : null;
  return (
    <div data-kaydir="" style={{ position: 'relative', overflow: 'hidden', minWidth: 0, maxWidth: '100%', ...style }}> {/* sekme kaydırması bu satırda devreye girmez (SectionRail) */}
      {dx > 0 ? tus(sol, 'left') : null}{dx < 0 ? tus(sag, 'right') : null}
      {!devre ? <span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: sol ? '3px' : 0, background: ton(sol)[2], zIndex: 1 }}></span> : null}{!devre ? <span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: sag ? '3px' : 0, background: ton(sag)[2], zIndex: 1 }}></span> : null /* kenar izleri: iki yönde eylem var */}
      <div onTouchStart={bas} onTouchMove={kay} onTouchEnd={birak} onTouchCancel={birak} style={{ position: 'relative', background: 'hsl(var(--surface-card))', transform: 'translateX(' + dx + 'px)', transition: tutma ? 'none' : 'transform var(--hareket-normal) var(--hareket-egri)', touchAction: 'pan-y' }}>{children}</div>
    </div>
  );
}
