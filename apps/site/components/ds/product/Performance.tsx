'use client';

import React from 'react';
import { PqCurveNote } from './PqCurveNote';
import { egriAra as ara, kesisim, hukum, YETER_ESIK, debiYaz, oranYaz } from '../data/fanEgrisi'; /* hesap tek yerde */

/**
 * **S5 ile doğrulanmadı** (ds-cevap-2026-10-22 madde 2): parça 10-21 gecesi çizilmiş, Recep kararıyla (0d) geçersiz sayılan dosyadan kuruldu; DS Kontrol'de S5 ile yan yana ölçülür, fark varsa S5'e göre düzelir.
 * Performance — ürün sayfası performans bölümü. S5 `parca/Performance` (DESIGN-MENU, yeni ad).
 * Debi + statik basınç girişi → kademe başına çalışma noktası (sistem eğrisi p = P·(q/Q)² kesişimi) ve hüküm:
 * r = q₀ / Q (q₀: kesişim debisi) · r ≥ 0,98 YETER (r > 1,3 gereğinden büyük) · 0,9 ≤ r < 0,98 SINIRDA · r < 0,9 YETMEZ.
 * Grafik: seçili kademe 2.5 px petrol, öteki kademeler `--border-control`, kesikli hat direnci, kiremit çalışma noktası, fareyle okuma.
 * Kademe yoksa (iki noktadan az) bileşen çizilmez (K7). Hesaplanan değerler "hesaplanan" etiketlidir.
 */
export interface PerformanceKademe {
  /** "1. hız" · "En yüksek hız". */
  ad: string;
  /** [debi m³/h, basınç Pa] noktaları. */
  pq: Array<[number, number]>;
  /** [debi m³/h, güç W] noktaları (varsa emilen güç ve SFP hesaplanır). */
  pw?: Array<[number, number]>;
}
export interface PerformanceIhtiyac {
  debi: number | null;
  basinc: number | null;
}
export interface PerformanceOneri {
  /** Model adı. */
  ad: string;
  /** Yeten kademenin adı. */
  kademe: string;
  onSec?: () => void;
}
export interface PerformanceProps {
  /** Kanal çapı (mm): 'Basıncı bilmiyorum' tahmini bu çapla hesaplanır (yoksa 100). */
  cap?: number;
  kademeler: PerformanceKademe[];
  /** Kontrollü ihtiyaç. Verilmezse bileşen kendi tutar. */
  ihtiyac?: PerformanceIhtiyac;
  onIhtiyac?: (v: PerformanceIhtiyac) => void;
  /** Kontrollü seçili kademe indeksi; null → önerilen ya da en yüksek. */
  kademe?: number | null;
  onKademe?: (i: number | null) => void;
  /** PqCurveNote kaynağı. Verilmezse kademelerin nokta sayısıyla katalog grafiği notu. null → not çizilmez. */
  egri?: { noktaSay?: number; kaynakTur?: string } | null;
  /** Hiçbir kademe yetmezse seride yeten büyük model. */
  seriBuyugu?: (debi: number, basinc: number) => PerformanceOneri | null;
  /** Gereğinden büyükse seride yeten küçük model. */
  seriKucugu?: (debi: number, basinc: number) => PerformanceOneri | null;
  /** Seride yeten yoksa yönlendirilecek alt kategoriler. */
  yuksekBasinc?: Array<{ ad: string; onSec?: () => void }>;
  mobil?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  /** Sayı biçimi (Intl yerel kodu). Varsayılan 'tr-TR'. */
  yerel?: string;
  /** Büyük harfe dönüşen öğelerin dili (lang): 'TR' → tr (İ), 'EN' → en (I). Varsayılan 'TR'. */
  dil?: 'TR' | 'EN';
  style?: React.CSSProperties;
}
interface PerformanceHukum { kural: string; zemin: string; baslik: string; sebep: string; ek?: string }
interface PerformanceEylem { ad: string; f?: () => void }
interface PerformanceVeri { e: string; v: string; h: boolean }

/* Performance — S5 parca/Performance (DESIGN-MENU, yeni ad) · depo components/products/PqCurveNote.tsx yanında.
 * Ürün sayfası performans bölümü: debi + statik basınç girişi · kademe çipleri (ÖNERİLEN / SINIRDA / YETMEZ) ·
 * P-Q grafiği (seçili kademe 2.5 px petrol, öteki kademeler --border-control, kesikli hat direnci, petrol ihtiyaç noktası,
 * kiremit çalışma noktası, fareyle okuma) · hüküm kutusu · hidrolik veri tablosu · öneri eylemleri.
 * Hesap components/data/fanEgrisi.jsx (ModelList süzmesiyle aynı): sistem eğrisi p = P·(q/Q)² kesişimi; r = q₀ / Q (q₀: kesişim debisi) · r≥0,98 YETER (r>1,3 büyük) · 0,9≤r<0,98 SINIRDA · r<0,9 YETMEZ. */
const nice = (m: number) => { if (!(m > 0)) return 1; const r = m / 5, p = Math.pow(10, Math.floor(Math.log10(r))), f = r / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };

import { formatNumber } from '../data/bicim';
import { TextField } from '../form/TextField';
import { kanalKaybi } from '../data/basinc';
export function Performance({ cap, kademeler: ham = [], ihtiyac, onIhtiyac, kademe, onKademe, egri, seriBuyugu, seriKucugu, yuksekBasinc = [], mobil = false, metin, yerel = 'tr-TR', dil = 'TR', style }: PerformanceProps) {
  const kutuR = React.useRef<HTMLDivElement>(null); const [kutuW, setKutuW] = React.useState<number | null>(null); /* #10 madde 5: çizim alanı gerçek genişlikte, yazı ve çizgi ölçeklenmez */
  React.useLayoutEffect(() => { const el = kutuR.current; if (!el) return; const f = () => setKutuW(Math.round(el.clientWidth)); f(); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(f) : null; if (ro) ro.observe(el); return () => { if (ro) ro.disconnect(); }; }, []);
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const [tah, setTah] = React.useState<{ boy: string; dirsek: string } | null>(null) /* 11-23 Recep: basıncı bilmeyen için tahmin — kanal boyu + dirsek → basinc.jsx (tek hesap yeri) */;
  const [icI, setIcI] = React.useState<PerformanceIhtiyac>({ debi: null, basinc: null });
  const [icK, setIcK] = React.useState<number | null>(null);
  const [hq, setHq] = React.useState<number | null>(null);
  const kademelerTemiz = ham.map((k) => ({ ad: k.ad, pq: (k.pq || []).slice().sort((a, b) => a[0] - b[0]), pw: (k.pw || []).slice().sort((a, b) => a[0] - b[0]) })).filter((k) => k.pq.length >= 2);
  if (!kademelerTemiz.length) return null;
  const loc = yerel;
  const nf = (v: number | null, d?: number): string => formatNumber(v, d, loc) ?? ''; /* binlik: yerel ayraç (bicim.jsx) */
  const I = ihtiyac ?? icI;
  const koyI = (y: PerformanceIhtiyac) => { if (ihtiyac === undefined) setIcI(y); onIhtiyac?.(y); koyK(null); };
  const koyK = (k: number | null) => { if (kademe === undefined) setIcK(k); onKademe?.(k); };
  const Q = I.debi != null && I.debi > 0 ? +I.debi : null, P = I.basinc !== null && I.basinc >= 0 ? +I.basinc : null;
  const gir = Q != null && P != null;
  const K = kademelerTemiz.map((k, i) => { const x = gir ? kesisim(k.pq, Q, P) : null, r = x && Q != null ? x.q / Q : null; return { ...k, i, x, r, h: hukum(r) }; });
  const onerilen = gir ? K.findIndex((k) => k.r != null && k.r >= YETER_ESIK) : -1;
  const kd = kademe !== undefined ? kademe : icK;
  const sel = typeof kd === 'number' && K[kd] ? kd : (onerilen >= 0 ? onerilen : K.length - 1), S = K[sel]!;
  const W = kutuW || (mobil ? 360 : 640), Hh = mobil ? 260 : 330, mL = 52, mR = 26 /* URN-422 (21, EK): son x etiketi ("2.000") 4 px dışarıda kalıyordu; sağ iç boşluk +12 */, mT = 14, mB = 34;
  let qM = Math.max(...K.map((k) => k.pq[k.pq.length - 1]![0]), Q ? Q * 1.1 : 0), pM = Math.max(...K.map((k) => Math.max(...k.pq.map((p) => p[1]))), P ? P * 1.15 : 0);
  const sx = nice(qM), sy = nice(pM); qM = Math.ceil(qM / sx) * sx; pM = Math.ceil(pM / sy) * sy;
  const X = (q: number) => mL + (q / qM) * (W - mL - mR), Y = (p: number | null) => mT + (1 - (p ?? 0) / pM) * (Hh - mT - mB);
  const yol = (pts: Array<[number, number]>) => pts.map((p, j) => (j ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(Math.max(0, p[1])).toFixed(1)).join(' ');
  const yIz: Array<{ y: number; t: string }> = [], xIz: Array<{ x: number; t: string }> = [];
  for (let v = 0; v <= pM + 1e-9; v += sy) yIz.push({ y: Y(v), t: nf(v) });
  for (let v = 0; v <= qM + 1e-9; v += sx) xIz.push({ x: X(v), t: nf(v) });
  const egriler = K.map((k) => ({ d: yol(k.pq), on: k.i === sel })).sort((a, b) => Number(a.on) - Number(b.on));
  let sistemD = ''; if (Q != null && P != null && P > 0) { const pts: Array<[number, number]> = []; for (let j = 0; j <= 40; j++) { const q = qM * j / 40, p = P * (q / Q) * (q / Q); if (p > pM) break; pts.push([q, p]); } sistemD = yol(pts); }
  const KURAL = { yeter: 'hsl(var(--primary-navy))', buyuk: 'hsl(var(--primary-navy))', sinirda: 'hsl(var(--warn-amber))', yetmez: 'hsl(var(--action-terracotta-deep))', yok: 'hsl(var(--border-control))' };
  const qT = (x: { q: number; p: number | null }) => debiYaz(x.q, loc) + ' m³/h · ' + nf(x.p) + ' Pa', yuz = (r: number | null) => '%' + oranYaz(r, loc);
  let hk: PerformanceHukum, veri: PerformanceVeri[] = []; const eylemler: PerformanceEylem[] = [];
  if (!gir) hk = { kural: KURAL.yok, zemin: 'hsl(var(--surface-subtle))', baslik: M('t.calisma-noktasi').trim(), sebep: M('ds.perf-gir') };
  else if (!S.x) hk = { kural: KURAL.yok, zemin: 'hsl(var(--surface-subtle))', baslik: M('t.degerlendirilemedi'), sebep: M('ds.perf-aralik-disi') };
  else {
    const h = S.h, ad = S.ad;
    if (h === 'yeter' || h === 'buyuk') hk = { kural: KURAL.yeter, zemin: 'hsl(var(--surface-card))', baslik: '✓ ' + ad + ' · ' + M('t.yeter'), sebep: M('ds.perf-yeter', { nokta: qT(S.x), yuzde: yuz(S.r) }) };
    else if (h === 'sinirda') hk = { kural: KURAL.sinirda, zemin: 'hsl(var(--surface-card))', baslik: ad + ' · ' + M('t.sinirda'), sebep: M('ds.perf-sinirda', { nokta: qT(S.x), yuzde: yuz(S.r) }) };
    else hk = { kural: KURAL.yetmez, zemin: 'hsl(var(--surface-card))', baslik: '✗ ' + ad + ' · ' + M('t.yetmez'), sebep: M('ds.perf-yetmez', { q: debiYaz(S.x.q, loc), Q: nf(Q), yuzde: yuz(S.r) }) };
    if (h === 'buyuk') { hk.ek = M('ds.perf-buyuk'); const k = seriKucugu && seriKucugu(Q, P); if (k) eylemler.push({ ad: M('ds.seride-kucugu', { ad: k.ad + ' · ' + k.kademe }), f: k.onSec }); }
    if (h === 'sinirda' || h === 'yetmez') {
      if (onerilen >= 0 && onerilen !== sel) eylemler.push({ ad: M('ds.kademe-yeter-gec', { ad: K[onerilen]!.ad }), f: () => koyK(onerilen) });
      else if (onerilen < 0) {
        const b = seriBuyugu && seriBuyugu(Q, P);
        if (b) eylemler.push({ ad: M('ds.seride-buyugu', { ad: b.ad + ' · ' + b.kademe }), f: b.onSec });
        else { hk.ek = M('ds.seride-model-yok'); yuksekBasinc.forEach((d) => eylemler.push({ ad: M('ds.yuksek-basinc-icin', { ad: d.ad }), f: d.onSec })); }
      }
      const pQ = ara(S.pq, Q); if (pQ != null && pQ > 0 && pQ < P) eylemler.push({ ad: M('ds.basinci-kabul-et', { p: nf(pQ) }), f: () => koyI({ debi: Q, basinc: Math.round(pQ) }) });
    }
    const w = S.pw && S.pw.length ? ara(S.pw, S.x.q) : null;
    veri = [{ e: M('t.debi'), v: debiYaz(S.x.q, loc) + ' m³/h', h: true }, { e: M('t.statik-basinc'), v: nf(S.x.p) + ' Pa', h: true }, { e: M('t.kademe'), v: S.ad, h: false }];
    if (w != null) { veri.push({ e: M('t.emilen-guc'), v: nf(w, 1) + ' W', h: true }); if (S.x.q > 0) veri.push({ e: 'SFP', v: nf(w / (S.x.q / 3600)) + ' W/(m³/s)', h: true }); }
  }
  const gp = hq != null ? ara(S.pq, hq) : null, gezV = hq != null && gp != null;
  const gez = (ev: React.PointerEvent<SVGSVGElement>) => { const r = ev.currentTarget.getBoundingClientRect(), vx = (ev.clientX - r.left) / r.width * W, q = (vx - mL) / (W - mL - mR) * qM; setHq(q >= 0 && q <= qM ? q : null); };
  const giris = (et: string, birim: string, deger: number | null | undefined, ornek: string, f: (e: { target: { value: string } }) => void, kay?: { min: number; max: number; adim?: number }) => <TextField kaydirici={kay} etiket={et} birim={birim} sayisal deger={deger == null ? '' : String(deger)} onDeger={(v) => f({ target: { value: v } })} yerTutucu={ornek} style={{ flex: '1 1 150px', maxWidth: mobil ? '100%' : '220px' }} />; /* ortak form alanı (10-26) */
  const sayi = (s: string) => { const t = String(s).replace(',', '.').replace(/[^\d.]/g, ''); return t === '' ? null : parseFloat(t); };
  const notE = egri !== undefined ? egri : { noktaSay: Math.min(...K.map((k) => k.pq.length)), kaynakTur: 'kitapcik_grafik' };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', minWidth: 0, ...style }}>
      <p style={{ margin: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{M('pf.giris-aciklama')}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-12)' }}>
        {giris(M('t.debi'), 'm³/h', I.debi, '', (e) => { const v = sayi(e.target.value); koyI({ ...I, debi: v != null && v > 0 ? v : null }); }, qM > 0 ? { min: 0, max: Math.ceil(qM), adim: qM > 500 ? 10 : 5 } : undefined)}
        {giris(M('t.statik-basinc'), 'Pa', I.basinc, '', (e) => { const v = sayi(e.target.value); koyI({ ...I, basinc: v != null && v >= 0 ? v : null }); }, pM > 0 ? { min: 0, max: Math.ceil(pM), adim: 1 } : undefined)}
        {gir ? <button data-etkin="genel" type="button" onClick={() => koyI({ debi: null, basinc: null })} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>{M('t.temizle')}</button> : null}
      </div>
      {I.debi != null && I.debi > 0 && !(I.basinc != null && I.basinc >= 0) && !tah ? <button data-ds-ozel="baglanti" type="button" onClick={() => setTah({ boy: '', dirsek: '' })} style={{ alignSelf: 'flex-start', minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'none', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>{M('pf.basinc-bilmiyorum')}</button> : null}
      {tah ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-14) var(--bosluk-16)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-page))' }}>
        <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5 }}>{M('pf.tahmin-aciklama')}</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 'var(--bosluk-12)' }}>
          <TextField etiket={M('t.kanal-uzunlugu')} birim="m" sayisal deger={tah.boy} onDeger={(v) => setTah({ ...tah, boy: v })} style={{ flex: '1 1 130px', maxWidth: mobil ? '100%' : '180px' }} />
          <TextField etiket={M('pf.dirsek-sayisi')} birim={M('pf.adet')} sayisal deger={tah.dirsek} onDeger={(v) => setTah({ ...tah, dirsek: v })} style={{ flex: '1 1 130px', maxWidth: mobil ? '100%' : '180px' }} />
          {(() => { const boy = sayi(tah.boy), dr = sayi(tah.dirsek) || 0, c = cap || 100; if (boy == null || !(boy > 0) || I.debi == null || !(I.debi > 0)) return null; const pa = Math.max(1, Math.round(kanalKaybi({ debi: I.debi, cap: c, boy, dirsek: dr, girisCikis: 2 }).toplam * 1.15 + 10)); return <button data-ds-ozel="ozel" type="button" onClick={() => { koyI({ ...I, basinc: pa }); setTah(null); }} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', borderRadius: 'var(--radius-dugme)', border: 0, background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>{M('pf.tahmin-kullan', { pa: String(pa) })}</button>; })()}
        </div>
        <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M('pf.tahmin-not', { cap: String(cap || 100) })}</span>
      </div> : null}
      <div role="radiogroup" aria-label={M('t.kademe')} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>
        {K.map((k) => {
          const on = k.i === sel, et = !gir ? '' : k.i === onerilen ? M('t.onerilen-2') : k.h === 'yetmez' ? M('t.yetmez') : k.h === 'sinirda' ? M('t.sinirda') : '';
          return (
            <button data-etkin="genel" key={k.i} type="button" role="radio" aria-checked={on} onClick={() => koyK(k.i)} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, whiteSpace: 'nowrap', flex: 'none', cursor: 'pointer', transition: 'background var(--hareket-hizli),color var(--hareket-hizli)' }}>
              <span style={{ flex: 'none', width: 'var(--bosluk-14)', height: '3px', borderRadius: 'var(--bosluk-2)', background: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--border-control))' }}></span>{k.ad}{et ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.04em' }}>{et}</span> : null}
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-20)', alignItems: 'flex-start', minWidth: 0 }}>{/* 10-26: kutu 260 px'e sığmazsa grafiğin altına iner (tablet) */}
        <div style={{ flex: '999 1 520px', maxWidth: mobil ? '100%' : '640px', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0 }}>
          <div style={{ position: 'relative', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', padding: 'var(--bosluk-8) var(--bosluk-8) var(--bosluk-4)' }}>
            <div ref={kutuR} style={{ width: '100%' }}><svg viewBox={'0 0 ' + W + ' ' + Hh} width={W} height={Hh} role="img" aria-label={M('ds.pq-egrisi')} onPointerDown={(ev) => { gez(ev); if (ev.pointerType === 'touch' && navigator.vibrate) navigator.vibrate(8); }} onPointerMove={gez} onPointerLeave={(ev) => { if (ev.pointerType !== 'touch') setHq(null); }} /* Recep 10-27 · mobil dil 11d: parmakla eğri üzerinde okunur; parmak kalkınca son nokta kalır */ data-om-raster="true" style={{ display: 'block', touchAction: 'pan-y', fontFamily: 'var(--font-sans)' }}>
              {yIz.map((g, i) => <g key={'y' + i}><line x1={mL} x2={W - mR} y1={g.y} y2={g.y} stroke="hsl(var(--border-row))" strokeWidth="1"></line><text x={mL - 6} y={g.y + 4} textAnchor="end" fontSize="13" fill="hsl(var(--text-body))">{g.t}</text></g>)}
              {xIz.map((g, i) => <g key={'x' + i}><line x1={g.x} x2={g.x} y1={mT} y2={Hh - mB} stroke="hsl(var(--border-row))" strokeWidth="1"></line><text x={g.x} y={Hh - mB + 16} textAnchor="middle" fontSize="13" fill="hsl(var(--text-body))">{g.t}</text></g>)}
              <text x={W - mR} y={Hh - 4} textAnchor="end" fontSize="13" fontWeight="600" fill="hsl(var(--text-body))">m³/h</text>
              <text x="4" y={mT + 4} fontSize="13" fontWeight="600" fill="hsl(var(--text-body))">Pa</text>
              {egriler.map((c, i) => <path key={i} d={c.d} fill="none" stroke={c.on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'} strokeWidth={c.on ? 2.5 : 1.5} strokeLinecap="round" strokeLinejoin="round"></path>)}
              {sistemD ? <path d={sistemD} fill="none" stroke="hsl(var(--text-body))" strokeWidth="1.5" strokeDasharray="5 5"></path> : null}
              {gir ? <g><line x1={X(Q)} x2={X(Q)} y1={Y(P)} y2={Hh - mB} stroke="hsl(var(--primary-navy))" strokeWidth="1" strokeDasharray="2 3"></line><circle cx={X(Q)} cy={Y(P)} r="5" fill="hsl(var(--surface-card))" stroke="hsl(var(--primary-navy))" strokeWidth="2"></circle></g> : null}
              {S && S.x ? <g><circle cx={X(S.x.q)} cy={Y(S.x.p)} r="11" fill="hsl(var(--action-terracotta))" opacity="0.18"></circle><circle cx={X(S.x.q)} cy={Y(S.x.p)} r="6" fill="hsl(var(--action-terracotta))" stroke="hsl(var(--surface-card))" strokeWidth="2"></circle></g> : null}
              {gezV ? <g pointerEvents="none"><line x1={X(hq)} x2={X(hq)} y1={mT} y2={Hh - mB} stroke="hsl(var(--primary-navy))" strokeWidth="1"></line><circle cx={X(hq)} cy={Y(gp)} r="4" fill="hsl(var(--primary-navy))"></circle></g> : null}
            </svg></div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-4) var(--bosluk-16)', minHeight: '21px', fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>
            {gezV
              ? <span><strong style={{ fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{S.ad + ': ' + nf(hq) + ' m³/h · ' + nf(gp) + ' Pa'}</strong> · {M('ds.grafikten-okundu')}</span>
              : <span>{gir ? M('ds.perf-not-gir') : M('ds.perf-not-gez')}</span>}
          </div>
          <PqCurveNote egri={notE} metin={metin} />
        </div>
        <div style={{ flex: '1 1 var(--kart-min-260)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', minWidth: 0 }}>
          <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-16)', borderRadius: 'var(--radius-kart)', background: hk.zemin, border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderLeft: 'var(--bosluk-4) solid ' + hk.kural }}>
            <span style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)', fontWeight: 700, letterSpacing: '-0.01em', color: 'hsl(var(--text-strong))' }}>{hk.baslik}</span>
            <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{hk.sebep}</span>
            {hk.ek ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{hk.ek}</span> : null}
          </div>
          {veri.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', overflow: 'hidden' }}>
              <span lang={dil === 'EN' ? 'en' : 'tr'} style={{ padding: 'var(--bosluk-12) var(--bosluk-16) var(--bosluk-8)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{M('ds.hidrolik-veri')}</span>
              {veri.map((r, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--bosluk-12)', padding: '9px var(--bosluk-16)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
                  <span style={{ minWidth: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{r.e}</span>
                  <span style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 'var(--cizgi-ince)' }}><span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{r.v}</span>{r.h ? <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-muted))', whiteSpace: 'nowrap' }}>{M('ds.hesaplanan')}</span> : null}</span>
                </div>
              ))}
            </div>
          ) : null}
          {eylemler.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
              {eylemler.map((e, i) => <button data-etkin="genel" key={i} type="button" onClick={e.f} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-10)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-8) var(--bosluk-18)', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', font: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, textAlign: 'left', cursor: 'pointer' }}><span>{e.ad}</span><span aria-hidden="true">→</span></button>)}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
