'use client'

import React from 'react';
import { Panel } from '../surface/Panel';
import type { VhPencere } from './vh-global';

/** 'vh-belge-onizle' olayının taşıdığı belge: ad, adres, tür, isteğe bağlı veri; is: iş penceresi (Yazdır yok). */
export interface BelgeOnizleme { ad: string; href: string; tur?: string; veri?: unknown; is?: boolean; istek?: unknown }
export interface BelgePencereGirdi { M: (k: string) => string; metin?: Record<string, string | null>; mobil?: boolean }
export interface CanliBelgeProps { href: string; tur?: string; veri?: unknown; ad?: string; yukseklik?: string | number }

/* Belge önizleme penceresi tek yer (Recep 11-20 "tamam" · OPS-343 (3)): PanelShell ve SiteShell ortak (11-20 H2: site Hesap › Belgelerim).
 * window 'vh-belge-onizle' { ad, href, tur?, veri? } → geniş sağ pencere, içinde BelgeOnizle; Yazdır (çerçevenin kendi baskısı) · Yeni sekmede aç.
 * veri verilirse (kaydedilmemiş belge, fiyat listesi) gömme kipinde postMessage ile gönderilir (11-20 B2). */
/** window.open öncesi şema kapısı: yalnız göreli yol ('/x', '//' değil) ya da http(s) mutlak adres. */
export function belgeAdresiGuvenli(href: unknown): href is string {
  if (typeof href !== 'string' || /[\u0000- \u007F]/.test(href)) return false;
  if (href.startsWith('/')) return !href.startsWith('//') && !href.includes('\\');
  try { const u = new URL(href); return u.protocol === 'http:' || u.protocol === 'https:'; } catch { return false; }
}

export function useBelgePencere({ M, metin, mobil }: BelgePencereGirdi) {
  const [onz, setOnz] = React.useState<BelgeOnizleme | null>(null), onzR = React.useRef<HTMLIFrameElement>(null);
  React.useEffect(() => { const f = (e: Event) => setOnz((e as CustomEvent<BelgeOnizleme | null>).detail || null); window.addEventListener('vh-belge-onizle', f); return () => window.removeEventListener('vh-belge-onizle', f); }, []);
  React.useEffect(() => { if (!onz || !onz.veri) return undefined; const f = (e: MessageEvent) => { const d = e && e.data, w = onzR.current && onzR.current.contentWindow; if (!d || !w || e.source !== w) return; if (d.tip === 'vh-belge-hazir') w.postMessage({ tip: 'vh-belge-veri', tur: onz.tur, veri: onz.veri }, window.location.origin); }; window.addEventListener('message', f); return () => window.removeEventListener('message', f); }, [onz]);
  React.useEffect(() => { if (!onz || !onz.is) return undefined; const f = (e: MessageEvent) => { const d = e && e.data, w = onzR.current && onzR.current.contentWindow; if (!d || !w || e.source !== w || d.tip !== 'vh-kayit-oldu') return; setOnz(null); try { window.dispatchEvent(new CustomEvent('vh-kayit-oldu', { detail: { tur: d.tur, id: d.id, istek: onz.istek } })); } catch {} }; window.addEventListener('message', f); return () => window.removeEventListener('message', f); }, [onz]) /* 11-29 v4-64: iş penceresinde kayıt bitince pencere kapanır, açan sayfa 'vh-kayit-oldu' alır (yeni ürün → teklife satır) */;
  if (!onz) return null;
  const kapat0 = () => { setOnz(null); try { window.dispatchEvent(new Event('vh-kayit')); } catch {} } /* 11-27 C 3.3: pencerede yapılan iş (stok girişi) açan sayfaya yansır */;
  if (onz.is) return <Panel acik mobil={mobil} genislik={640} onKapat={kapat0} metin={metin} baslik={onz.ad}><iframe ref={onzR} title={onz.ad} src={onz.href} style={{ width: '100%', height: mobil ? '70vh' : '72vh', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-page))' }}></iframe></Panel> /* iş penceresi (Yazdır yok) */;
  return <Panel acik mobil={mobil} genislik={960} onKapat={kapat0} metin={metin} baslik={onz.ad} eylemler={{ ana: { ad: M('pn.yazdir'), tur: 'ana', onClick: () => { try { onzR.current!.contentWindow!.focus(); onzR.current!.contentWindow!.print(); } catch { if (belgeAdresiGuvenli(onz.href)) window.open(onz.href + (onz.href.includes('?') ? '&' : '?') + 'yazdir=1', '_blank'); } } }, ikincil: !mobil && (window as VhPencere).__vhCanliVar && window.innerWidth >= 1600 ? { ad: M('pn.sabitle'), tur: 'cerceveli', onClick: () => { window.dispatchEvent(new CustomEvent('vh-onizle-sabit', { detail: true })); kapat0(); } } /* 11-29 0. liste 2: geniş ekranda yan sütuna sabitle */ : onz.veri ? undefined : { ad: M('pn.yeni-sekme'), tur: 'cerceveli', onClick: () => { if (belgeAdresiGuvenli(onz.href)) window.open(onz.href, '_blank'); } } }}><iframe ref={onzR} title={onz.ad} src={onz.href} onLoad={mobil ? (e: React.SyntheticEvent<HTMLIFrameElement>) => { /* 11-23 OPS dış göz 3: telefonda A4 belge (841 px) 341 px çerçeveye sığmıyordu → çerçeve enine ölçeklenir (aynı köken; değilse olduğu gibi kalır) */ const f = e.currentTarget; const sig = () => { try { const de = f.contentDocument && f.contentDocument.documentElement; if (!de) return; de.style.zoom = ''; const w = de.scrollWidth, c = f.clientWidth; if (w > c + 1) de.style.zoom = String(Math.floor((c / w) * 1000) / 1000); } catch {} }; sig(); setTimeout(sig, 600); } : undefined} style={{ width: '100%', height: mobil ? '70vh' : '78vh', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))' }}></iframe></Panel>;
}

/* 11-27 TSR-54 · belge kurucu deseni: sağ sütunda canlı önizleme. Aynı gömme sayfası (BelgeOnizle ?gom=1), veri her değişince postMessage ile yeniden gönderilir (kaydedilmemiş hâl de görünür). Çerçeve genişliğine göre ölçeklenir. */
export function CanliBelge({ href, tur, veri, ad, yukseklik }: CanliBelgeProps) {
  const fR = React.useRef<HTMLIFrameElement>(null), [hazir, setHazir] = React.useState(false);
  React.useEffect(() => { const f = (e: MessageEvent) => { const d = e && e.data, w = fR.current && fR.current.contentWindow; if (d && d.tip === 'vh-belge-hazir' && w && e.source === w) setHazir(true); }; window.addEventListener('message', f); return () => window.removeEventListener('message', f); }, []);
  React.useEffect(() => { if (!hazir || !veri) return undefined; const t = setTimeout(() => { try { fR.current!.contentWindow!.postMessage({ tip: 'vh-belge-veri', tur, veri }, window.location.origin); } catch {} }, 250); return () => clearTimeout(t); }, [hazir, veri, tur]);
  const sig = () => { try { const f = fR.current, de = f && f.contentDocument && f.contentDocument.documentElement; if (!de) return; de.style.zoom = ''; const w = de.scrollWidth, c = f!.clientWidth; if (w > c + 1) de.style.zoom = String(Math.floor((c / w) * 1000) / 1000); } catch {} };
  React.useEffect(() => { const ro = typeof ResizeObserver !== 'undefined' && fR.current ? new ResizeObserver(sig) : null; if (ro) ro.observe(fR.current!); const t = setInterval(sig, 1500); return () => { if (ro) ro.disconnect(); clearInterval(t); }; }, []);
  return <iframe ref={fR} data-canli-belge="" title={ad || ''} src={href} onLoad={() => { sig(); setTimeout(sig, 600); }} style={{ display: 'block', width: '100%', height: yukseklik || 'calc(100vh - 200px)', minHeight: '480px', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))' }}></iframe>;
}
