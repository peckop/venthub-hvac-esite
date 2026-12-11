'use client'

import React from 'react';
import { Button } from '../button/Button';

/* ScanSheet — etiket / QR tarama (Tara · Ada 5 · 10-27): tam ekran kamera, çerçeve, okunan kod → onBul(kod). Tarayıcıda BarcodeDetector yoksa ya da kamera izni verilmezse yalnız elle kod girişi.
 * QR (katalog, fuar standı) ve barkod (Code 128, EAN) okunur; model kodu metni (VRT-16108) etiketteki barkoddan gelir. */
export interface ScanSheetProps {
  onKapat?: () => void;
  /** Masaüstü: "Telefonla devam et" QR'ının adresi (kabuk verir). */
  esAdres?: string | null;
  /** Telefon tarafı: QR'dan açıldı; okunan kod bilgisayara gönderilir. */
  esTel?: boolean;
  /** Okunan ya da yazılan kod (QR'da sku= parametresi ya da XXX-… model kodu ayıklanır). */
  onBul?: (kod: string) => void;
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}

/* Tarayıcı ve harici betik yüzeyi (arşivde tipsiz `window.*`): yalnız burada kullanılan kısım. */
interface OkunanKod { rawValue?: string }
interface KodOkuyucu { detect: (kaynak: ImageBitmapSource) => Promise<OkunanKod[]> }
interface ZxSonuc { getText: () => string }
interface ZxOkuyucu {
  decodeFromImageUrl: (url: string) => Promise<ZxSonuc | null>;
  decodeFromConstraints: (kisit: MediaStreamConstraints, video: HTMLVideoElement | null, geri: (sonuc: ZxSonuc | null) => void) => Promise<unknown>;
  reset: () => void;
}
interface ZxKutuphane { BrowserMultiFormatReader: new () => ZxOkuyucu }
interface QrUretici { addData: (veri: string) => void; make: () => void; createSvgTag: (o: { cellSize: number; margin: number; scalable: boolean }) => string }
type TaraPencere = Window & typeof globalThis & {
  qrcode?: (tur: number, duzey: string) => QrUretici;
  ZXing?: ZxKutuphane;
  BarcodeDetector?: new (o: { formats: string[] }) => KodOkuyucu;
};

export function ScanSheet({ onKapat, onBul, metin, esAdres, esTel = false, style }: ScanSheetProps) {
  const M = (k: string): string => { const s = metin && metin[k]; return s == null ? (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */ : s; };
  const vR = React.useRef<HTMLVideoElement>(null), fR = React.useRef<HTMLInputElement>(null), [hata, setHata] = React.useState(false), [kod, setKod] = React.useState(''), [fotoYok, setFotoYok] = React.useState(false);
  const [qr, setQr] = React.useState('');
  const onBulR = React.useRef(onBul), onKapatR = React.useRef(onKapat); /* kamera efekti bir kez kurulur; güncel geri çağrılar buradan okunur */
  React.useEffect(() => { onBulR.current = onBul; onKapatR.current = onKapat; });
  React.useEffect(() => { if (!esAdres) return; const W = window as TaraPencere; const yap = () => { try { const q = W.qrcode!(0, 'M'); q.addData(esAdres); q.make(); setQr(q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })); } catch { /* QR çizilemezse kutu boş kalır (arşivle aynı) */ } }; if (W.qrcode) yap(); else { const sc = document.createElement('script'); sc.src = 'https://unpkg.com/qrcode-generator@1.4.4/qrcode.js'; sc.onload = yap; document.head.appendChild(sc); } }, [esAdres]); /* QR çizimi: sabit sürüm, yalnız masaüstünde yüklenir */
  const ayikla = (s: unknown): string => { const t = String(s); const m = t.match(/sku=([\w-]+)/i) || t.match(/([A-Z]{2,5}-[\w-]+)/); return m ? m[1] ?? t : t; };
  /* 10-28: BarcodeDetector her tarayıcıda yok (iPhone Safari, Firefox, Windows) → ZXing (sabit sürüm, yalnız gerekince yüklenir). */
  const zx = (): Promise<ZxKutuphane> => { const W = window as TaraPencere; return W.ZXing ? Promise.resolve(W.ZXing) : new Promise<ZxKutuphane>((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js'; sc.onload = () => { const Z = (window as TaraPencere).ZXing; if (Z) ok(Z); else no(); }; sc.onerror = no; document.head.appendChild(sc); }); };
  const fotoOku = async (file: File | null | undefined) => { if (!file) return; setFotoYok(false); const url = URL.createObjectURL(file); try { const W = window as TaraPencere; if (W.BarcodeDetector) { const img = await createImageBitmap(file); const r = await new W.BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13', 'code_39'] }).detect(img); if (r && r[0] && r[0].rawValue) { onBul?.(ayikla(r[0].rawValue)); return; } } const Z = await zx(); const res = await new Z.BrowserMultiFormatReader().decodeFromImageUrl(url); if (res && res.getText()) { onBul?.(ayikla(res.getText())); return; } setFotoYok(true); } catch { setFotoYok(true); } finally { URL.revokeObjectURL(url); } };
  React.useEffect(() => { let akis: MediaStream | null = null, dur = false, zr: ZxOkuyucu | null = null;
    const bas = async () => { try { const W = window as TaraPencere; if (!navigator.mediaDevices) throw new Error('yok'); if (!W.BarcodeDetector) { const Z = await zx(); if (dur) return; zr = new Z.BrowserMultiFormatReader(); await zr.decodeFromConstraints({ video: { facingMode: 'environment' } }, vR.current, (res) => { if (res && !dur) { dur = true; try { navigator.vibrate?.(20); } catch { /* titreşim yoksa geç */ } onBulR.current?.(ayikla(res.getText())); } }); return; } const bd = new W.BarcodeDetector({ formats: ['qr_code', 'code_128', 'ean_13', 'code_39'] }); akis = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); const v = vR.current; if (!v) return; v.srcObject = akis; await v.play();
      const dongu = async () => { if (dur) return; try { const r = await bd.detect(v); if (r && r[0] && r[0].rawValue) { try { navigator.vibrate?.(20); } catch { /* titreşim yoksa geç */ } onBulR.current?.(ayikla(r[0].rawValue)); return; } } catch { /* bu karede okunamadı, sonrakini dene */ } setTimeout(dongu, 250); }; dongu();
    } catch { setHata(true); } };
    bas(); const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onKapatR.current?.(); }; window.addEventListener('keydown', esc);
    return () => { dur = true; window.removeEventListener('keydown', esc); if (akis) akis.getTracks().forEach((t) => t.stop()); try { zr?.reset(); } catch { /* okuyucu zaten kapalı */ } };
  }, []);
  const kose = (s: React.CSSProperties) => <span aria-hidden="true" style={{ position: 'absolute', width: 'var(--hedef-min)', height: 'var(--hedef-min)', ...s }}></span>, b = '4px solid hsl(var(--text-on-dark))';
  return (
    <div role="dialog" aria-label={M('ds.tara')} style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'hsl(var(--text-strong))', color: 'hsl(var(--text-on-dark))', display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-sans)', ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--bosluk-12) var(--bosluk-12) 0' }}><Button tur="kapat" koyuZemin onClick={onKapat} aria-label={M('js.Kapat')}>✕</Button><b style={{ fontSize: 'var(--size-body)' }}>{M('ds.tara')}</b><span style={{ width: 'var(--hedef-min)' }}></span></div>
      <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {!hata ? <video ref={vR} playsInline muted style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.85 }}></video> : null}
        <div style={{ position: 'relative', width: 'min(76vw, 300px)', height: 'min(50vw, 200px)' }}>{kose({ left: 0, top: 0, borderLeft: b, borderTop: b, borderRadius: 'var(--bosluk-14) 0 0 0' })}{kose({ right: 0, top: 0, borderRight: b, borderTop: b, borderRadius: '0 var(--bosluk-14) 0 0' })}{kose({ left: 0, bottom: 0, borderLeft: b, borderBottom: b, borderRadius: '0 0 0 var(--bosluk-14)' })}{kose({ right: 0, bottom: 0, borderRight: b, borderBottom: b, borderRadius: '0 0 var(--bosluk-14) 0' })}</div>
      </div>
      <div style={{ padding: 'var(--bosluk-16)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', borderRadius: 'var(--bosluk-24) var(--bosluk-24) 0 0' }}>
        {esAdres ? <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-14)', paddingBottom: 'var(--bosluk-12)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}><span aria-label={M('ds.tara-tel')} role="img" style={{ flex: 'none', width: 'var(--gorsel-96, 96px)', height: 'var(--gorsel-96, 96px)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', display: 'block' }} dangerouslySetInnerHTML={qr ? { __html: qr } : undefined}></span><span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0 }}><b style={{ fontSize: 'var(--size-body)' }}>{M('ds.tara-tel')}</b><span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>{M('ds.tara-tel-not')}</span></span></div> : null}
        {esTel ? <span style={{ fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{M('ds.tara-tel-bagli')}</span> : null}
        <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{fotoYok ? M('ds.tara-foto-yok') : hata ? M('ds.tara-yok') : M('ds.tara-not')}</span>
        <input ref={fR} type="file" accept="image/*" hidden onChange={(e) => { fotoOku(e.target.files && e.target.files[0]); e.target.value = ''; }} />
        <Button tur="cerceveli" tam onClick={() => fR.current && fR.current.click()}>{M('ds.tara-foto')}</Button> {/* 10-28: fotoğraftan oku (masaüstünde etiket fotoğrafı genelde telefonda / bilgisayarda hazır) */}
        <form onSubmit={(e) => { e.preventDefault(); if (kod.trim()) onBul?.(kod.trim()); }} style={{ display: 'flex', gap: 'var(--bosluk-8)' }}><input value={kod} onChange={(e) => setKod(e.target.value)} placeholder={M('ds.tara-elle')} aria-label={M('ds.tara-elle')} style={{ flex: 1, minWidth: 0, height: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', font: 'inherit', fontSize: 'var(--size-body-small)' }} /><Button tur="ana" type="submit">{M('ds.tara-bul')}</Button></form>
      </div>
    </div>
  );
}
