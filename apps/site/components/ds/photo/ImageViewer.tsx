'use client'
import React from 'react';
import { Button } from '../button/Button';
import { yanaKaydir } from '../shell/KiyasBaglam';

/* ImageViewer — Tam ekran görüntüleyici (Recep 10-27 · mobil dil): sitedeki her "görsele basınca tam ekran"ın tek kaynağı (ürün fotoğrafı galerisi, "İçinde ne var" kesiti).
 * Beyaz zemin, görsel sığdırılır; sağ üstte 44 px ×, üst ortada "n / N". Birden çok görselde: parmakla sağa-sola (büyütülmemişken), masaüstünde ‹ › ve ← →.
 * Büyütme: iki parmak (1–4×) ya da çift dokunuş (1× ↔ 2,5×); büyükken tek parmakla gezilir. Kapanma: ×, Esc, büyütülmemişken aşağı çekme (90 px). Hareketi azalt açıksa geçişler anında. */
/**
 * ImageViewer — Tam ekran görüntüleyici: sitedeki her "görsele basınca tam ekran"ın tek kaynağı (ürün fotoğrafı galerisi, "İçinde ne var" kesiti).
 * Parmakla sağa-sola geçiş, iki parmak / çift dokunuşla büyütme, × · Esc · aşağı çekme ile kapanma; "n / N" sayacı.
 */
export interface ImageViewerGorsel {
  src?: string;
  alt?: string;
  /** Görsel yerine çizilecek içerik (ör. kesit görseli + numaralı işaretler). Büyütme bunu da büyütür. */
  icerik?: React.ReactNode;
}
export interface ImageViewerProps {
  acik?: boolean;
  gorseller: ImageViewerGorsel[];
  /** Açılınca gösterilecek sıra (0'dan). */
  baslangic?: number;
  onKapat?: () => void;
  /** Görsel değişince (sağa-sola, ‹ ›). */
  onDegis?: (i: number) => void;
  baslik?: string;
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}
type Yakin = { s: number; x: number; y: number };
type Dokunus = { p?: number; s0?: number; mod?: 'pinch' | 'pan' | 'kay' | null; son?: number; x0?: number; y0?: number; zx?: number; zy?: number };
export function ImageViewer({ acik = false, gorseller = [], baslangic = 0, onKapat, onDegis, baslik, metin, style }: ImageViewerProps) {
  const M = (k: string, v?: Record<string, string | number>) => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; };
  const n = gorseller.length;
  const [i, setI] = React.useState(baslangic), [z, setZ] = React.useState<Yakin>({ s: 1, x: 0, y: 0 }), [cek, setCek] = React.useState(0);
  /* LINT-DÜZELTME: açılış sıfırlaması efektte değil, render sırasında (anahtar değişince) yapılır; arşivde useEffect idi. */
  const [sifirAnahtar, setSifirAnahtar] = React.useState('');
  const anahtar = String(acik) + '|' + baslangic + '|' + n;
  if (sifirAnahtar !== anahtar) { setSifirAnahtar(anahtar); if (acik) { setI(Math.min(Math.max(0, baslangic), Math.max(0, n - 1))); setZ({ s: 1, x: 0, y: 0 }); setCek(0); } }
  const [temas, setTemas] = React.useState(false); /* LINT-DÜZELTME: arşivde dk.current.mod render sırasında okunuyordu; aynı bilgi durum olarak tutulur. */
  const git = React.useCallback((y: number) => { if (n < 2) return; const j = (i + y + n) % n; setI(j); setZ({ s: 1, x: 0, y: 0 }); onDegis?.(j); }, [i, n, onDegis]);
  const kapat = () => { onKapat?.(); };
  React.useEffect(() => { if (!acik) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') kapat(); else if (e.key === 'ArrowRight') git(1); else if (e.key === 'ArrowLeft') git(-1); }; document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f); });
  const kokR = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => { const el = kokR.current; if (!acik || !el) return; const f = (e: Event) => e.preventDefault(); el.addEventListener('wheel', f, { passive: false }); el.addEventListener('touchmove', f, { passive: false }); return () => { el.removeEventListener('wheel', f); el.removeEventListener('touchmove', f); }; }, [acik]); /* açıkken arkadaki sayfa kaymaz */
  const dk = React.useRef<Dokunus>({}), kay = React.useMemo(() => yanaKaydir((y: number) => git(y), 48), [git]);
  if (!acik || !n) return null;
  const G: ImageViewerGorsel = gorseller[i] || {};
  const bas = (e: React.TouchEvent<HTMLElement>) => { const t = e.touches, d = dk.current; if (t.length === 2) { d.p = Math.hypot((t[0]?.clientX ?? 0) - (t[1]?.clientX ?? 0), (t[0]?.clientY ?? 0) - (t[1]?.clientY ?? 0)); d.s0 = z.s; d.mod = 'pinch'; setTemas(true); return; } const p = t[0]; if (!p) return; const now = Date.now(); if (d.son && now - d.son < 280) { setZ(z.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2.5, x: 0, y: 0 }); d.son = 0; d.mod = null; setTemas(false); return; } d.son = now; d.x0 = p.clientX; d.y0 = p.clientY; d.zx = z.x; d.zy = z.y; d.mod = z.s > 1 ? 'pan' : 'kay'; setTemas(true); if (d.mod === 'kay') kay.onTouchStart(e); };
  const hareket = (e: React.TouchEvent<HTMLElement>) => { const t = e.touches, d = dk.current; if (d.mod === 'pinch' && t.length === 2) { const p = Math.hypot((t[0]?.clientX ?? 0) - (t[1]?.clientX ?? 0), (t[0]?.clientY ?? 0) - (t[1]?.clientY ?? 0)); setZ((o) => ({ ...o, s: Math.min(4, Math.max(1, (d.s0 ?? 1) * p / (d.p ?? 1))) })); return; } const p = t[0]; if (!p) return; if (d.mod === 'pan') { setZ((o) => ({ ...o, x: (d.zx ?? 0) + p.clientX - (d.x0 ?? 0), y: (d.zy ?? 0) + p.clientY - (d.y0 ?? 0) })); return; } if (d.mod === 'kay') { kay.onTouchMove(e); const dy = p.clientY - (d.y0 ?? 0), dx = p.clientX - (d.x0 ?? 0); setCek(dy > 0 && Math.abs(dy) > Math.abs(dx) ? dy : 0); } };
  const bit = () => { const d = dk.current; if (d.mod === 'kay') { if (cek > 90) { setCek(0); kapat(); return; } setCek(0); kay.onTouchEnd(); } if (d.mod === 'pinch' && z.s <= 1.02) setZ({ s: 1, x: 0, y: 0 }); d.mod = null; setTemas(false); };
  const ok = (y: number, ad: string) => n > 1 ? <Button tur="ikon" type="button" onClick={() => git(y)} aria-label={ad} style={{ position: 'absolute', top: '50%', [y < 0 ? 'left' : 'right']: 'var(--bosluk-8)', transform: 'translateY(-50%)', width: 'var(--hedef-min)', height: 'var(--hedef-min)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-h3)', cursor: 'pointer', zIndex: 2 }}>{y < 0 ? '‹' : '›'}</Button> : null;
  return (
    <div ref={kokR} role="dialog" aria-modal="true" aria-label={baslik || G.alt || M('ds.tam-ekran-ac')} style={{ position: 'fixed', inset: 0, zIndex: 95, background: 'hsl(var(--surface-card) / ' + Math.max(0.4, 1 - cek / 400) + ')', display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-sans)', ...style }}>
      <div style={{ flex: 'none', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', height: 'var(--bosluk-56, 56px)' }}>
        {n > 1 ? <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-body))' }}>{(i + 1) + ' / ' + n}</span> : null}
        <button data-vh-kapat="" type="button" onClick={kapat} aria-label={M('t.kapat')} style={{ position: 'absolute', top: 'var(--bosluk-6)', right: 'var(--bosluk-6)', width: 'var(--hedef-min)', height: 'var(--hedef-min)', border: 0, borderRadius: 'var(--radius-dugme)', background: 'transparent', fontSize: 'var(--size-h2, 24px)', color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}>×</button>
      </div>
      <div onTouchStart={bas} onTouchMove={hareket} onTouchEnd={bit} onTouchCancel={bit} onDoubleClick={() => setZ(z.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2.5, x: 0, y: 0 })} style={{ position: 'relative', flex: '1 1 auto', minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', touchAction: 'none', padding: '0 var(--bosluk-8) var(--bosluk-24)' }}>
        {ok(-1, M('t.onceki-fotograf'))}
        <div style={{ position: 'relative', display: 'inline-block', maxWidth: '100%', maxHeight: '100%', lineHeight: 0, transform: 'translate(' + z.x + 'px,' + (z.y + cek) + 'px) scale(' + z.s + ')', transition: temas ? 'none' : 'transform var(--hareket-normal) var(--hareket-egri)', cursor: z.s > 1 ? 'zoom-out' : 'zoom-in' }}>
          {G.icerik || <img src={G.src} alt={G.alt || ''} draggable={false} style={{ display: 'block', maxWidth: '100%', maxHeight: 'calc(100vh - 120px)', height: 'auto', objectFit: 'contain' }} />}
        </div>
        {ok(1, M('t.sonraki-fotograf'))}
      </div>
    </div>
  );
}
