'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { onayla } from './onay';
import { islemSimge, simgeAdresi } from '../shell/islemSimge';
import type { VhPencere } from '../shell/vh-global';

/**
 * RowMenu · Eylem menüsü — "⋯", sağ tık ve uzun basma aynı menü. DataTable `eylemler` verilince kendiliğinden kullanır.
 * Klavye: açılınca odak ilk satırda · ↑ ↓ Home End · Enter seçer · Esc / Tab kapatır, odak açan öğeye döner.
 */
export interface RowMenuAction { ad: string; onClick?: () => void; /** Geri dönüşü olmayan (Sil): en altta, ayrı. */ tehlike?: boolean; disabled?: boolean; /** Grup başlığı (Oluştur · Git · Değiştir · Yazdır ve aktar): sıradaki eylemler aynı grupta ise başlık bir kez yazılır. */ grup?: string; /** 11-30 c-5: önce onay sorusu (silme). true: genel metin. */ onay?: boolean | { baslik?: string; metin?: string; evet?: string }; /** 11-30 c-6: kayıt kartı şeridinde sekme (CommandRibbon); menüde kullanılmaz. */ sekme?: { id: string; ad: string; sira?: number }; /** 11-30 c-6 OPS-463: simge adresi; verilmezse işlem adından (islemSimge, şeritle aynı); null: simgesiz. */ simge?: string | null; /** 11-30 c-3: kısayol yazısı sağda ("Ctrl+C"); yalnız kısayolu gerçekten bağlı eylemde verilir. */ tus?: string; /** İç işaret: menüye kod ekleyen "Eski görünüm" satırı (arşivde tipsizdi). */ eskiGorunum?: boolean }
export interface RowMenuProps {
  eylemler: RowMenuAction[];
  acik?: boolean;
  /** Ekran konumu (px): düğmenin altı ya da imleç. */
  konum?: { x: number; y: number } | null;
  onKapat?: () => void;
  etiket?: string;
  /** 11-30 c-7: işlem menüsü — simgesi verilmeyen satıra işlem adından simge (islemSimge). Seçim menüsünde (durum, süzgeç) verilmez. */
  simgeli?: boolean;
  /** d-58: kalıp menüsü (uploads/08-pencereler-3.html · KalemSagTikMenusu). */
  kalip?: boolean;
  /** f-6 d-63: Diğer işlemler menüsünün sonuna "Eski görünüm" (VHKatalog.eskiAdres; yalnız yeni sayfada). */
  eskiGorunum?: boolean;
  /** TSR-307 (Teklifler numara menüsü): prototipte numara menüsü gövdeye (panel kapsamının dışına) eklenir; satır ⋯ menüsünden ayrı, kök ölçülerle (satır 44, yazı 15, en az 220 geniş) çizilir. true: aynı görünüm gövdeye taşınarak (portal) alınır. */
  numaraKip?: boolean;
}


/* RowMenu · Eylem menüsü (etkileşim şeması › 1 · 11-04): "⋯" düğmesi, sağ tık ve uzun basma aynı menüyü açar. Eylemler kayıt türünün tek listesinden gelir.
 * Satır menüsünde en çok 5 eylem; kayıt kartının "Diğer işlemler" menüsü grup başlıklıdır (eylem.grup); tehlike (Sil) en altta, ayrı çizgiyle. Esc ya da dışarı tık kapatır. Konum: düğmenin altı ya da imlecin yeri; ekrandan taşmaz. */
export function RowMenu({ eylemler: eylemler0 = [], acik, konum, onKapat, etiket, simgeli = false, kalip = false, eskiGorunum = false, numaraKip = false }: RowMenuProps) {
  /* 11-30 c-7: işlem simgesi yalnız işlem menüsünde (simgeli); seçim menüsünde (durum, süzgeç) simge yok — Recep: durum menüsüne ✓ › × düşmüştü */
  const sg = (e: RowMenuAction) => (e.simge === null ? null : (e.simge ? simgeAdresi(e.simge) : null) || (simgeli ? islemSimge(e.ad) : null));
  const R = React.useRef<HTMLDivElement>(null), geri = React.useRef<HTMLElement | null>(null);
  /* LINT-DÜZELTME (react-hooks/exhaustive-deps): efektler [acik] ile çalışmaya devam eder; onKapat'ın o anki değeri bu torbadan okunur (efekt bağımlılığına girse her çizimde yeniden kurulur ve odak ilk satıra dönerdi). */
  const kapatR = React.useRef(onKapat); React.useEffect(() => { kapatR.current = onKapat; });
  /* 11-30 c-3 (görsel 08 a): açılınca odak ilk satıra, kapanınca açan öğeye döner; ↑ ↓ Home End satırlar arasında */
  React.useEffect(() => { if (!acik) return undefined; geri.current = typeof document !== 'undefined' ? document.activeElement as HTMLElement | null : null; return () => { const g = geri.current; if (g && g.focus && document.contains(g)) setTimeout(() => { try { g.focus({ preventScroll: true }); } catch {} }, 0); }; }, [acik]);
  const okTus = (e: React.KeyboardEvent) => { const L = R.current ? [...R.current.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])')] : []; if (!L.length) return; const j = L.indexOf(document.activeElement as HTMLElement); let n: number | null = null; if (e.key === 'ArrowDown') n = (j + 1) % L.length; else if (e.key === 'ArrowUp') n = (j - 1 + L.length) % L.length; else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = L.length - 1; else if (e.key === 'Tab') { e.preventDefault(); if (onKapat) onKapat(); return; } if (n != null) { e.preventDefault(); L[n]!.focus(); } };
  React.useEffect(() => { if (!acik) return undefined; const d = (e: MouseEvent) => { if (R.current && !R.current.contains(e.target as Node)) { if (kapatR.current) kapatR.current(); const yut = (c: Event) => { c.stopPropagation(); c.preventDefault(); }; document.addEventListener('click', yut, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', yut, { capture: true }), 400); } } /* 11-14 tur 9 bulgu 13: menüyü kapatan tıklama arkadaki öğeye geçmez */, k = (e: KeyboardEvent) => { if (e.key === 'Escape' && kapatR.current) kapatR.current(); }; setTimeout(() => document.addEventListener('mousedown', d), 0); document.addEventListener('keydown', k); const t = setTimeout(() => { const b = R.current && R.current.querySelector<HTMLElement>('[role=menuitem]:not([disabled])'); if (b) b.focus(); }, 20); return () => { document.removeEventListener('mousedown', d); document.removeEventListener('keydown', k); clearTimeout(t); }; }, [acik]);
  if (!acik || !konum) return null;
  let eylemler = eylemler0; /* LINT-DÜZELTME: arşivde parametre yeniden atanıyordu (eylemler = eylemler.concat(…)); yerel değişkene alındı, değer aynı. */
  const VK = typeof window !== 'undefined' && kalip && eskiGorunum ? (window as VhPencere).VHKatalog : undefined;
  if (kalip && eskiGorunum && VK && VK.eskiAdres && VK.eskiAdres() && !eylemler.some((e) => e && e.eskiGorunum)) eylemler = eylemler.concat([{ ad: 'Eski görünüm', grup: 'Görünüm', eskiGorunum: true, onClick: () => { const h = VK.eskiAdres?.(); if (h) window.location.assign(h); } }]) /* f-6 d-63: yeni sayfadan eski ekrana (?eski=1) */;
  const normal = eylemler.filter((x) => !x.tehlike), teh = eylemler.filter((x) => x.tehlike);
  /* 11-27 C 5.3: menü üst şerit ile alt gezinme arasında kalır (telefonda ilk öğe şeridin, son öğe alt gezinmenin altına düşüp basılamıyordu) */
  const dS = typeof document !== 'undefined', ustS = dS ? Math.max(8, ...['[data-erp-ust]', '[data-erp-mobil-ust]', '[data-erp-shell] header'].map((q) => { const e0 = document.querySelector(q); const b0 = e0 && e0.getBoundingClientRect(); return b0 && b0.height && b0.top <= 1 && b0.bottom > 0 ? b0.bottom + 8 : 8; })) : 8 /* 11-28 C 5.3: telefon üst şeridi (başlık + menü satırı, 109 px) tek kap; ilk öğe şeridin altında başlar */, altS = dS ? (() => { const e0 = document.querySelector('[data-erp-alt-nav], [data-panel-eylem-cubugu]'); const b0 = e0 && e0.getBoundingClientRect(); return b0 && b0.height && b0.top > 100 ? b0.top - 8 : (typeof window !== 'undefined' ? window.innerHeight : 800) - 8; })() : 792;
  const H0 = 44 * eylemler.length + 32 * new Set(eylemler.map((e) => e.grup).filter(Boolean)).size + 16;
  const simVar = eylemler.some((e) => e && sg(e)), W = eylemler.some((e) => e.tus) ? 280 : 240, x = Math.max(8, Math.min(konum.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - W - 8)), y = Math.max(ustS, Math.min(konum.y, altS - H0));
  const sat = (e: RowMenuAction, i?: number) => <button key={(i == null ? '' : i) + ':' + (e.ad || '')} type="button" role="menuitem" disabled={e.disabled} onClick={() => { if (onKapat) onKapat(); if (e.onClick) onayla(e.onay, e.onClick); }}
    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-16)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-6) var(--bosluk-12)' /* 11-30 c-4: iki satıra inen ad sonraki satırın dolgusuna yapışmasın */, boxSizing: 'border-box', lineHeight: 1.35, outline: 'none', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 500, textAlign: 'left', color: e.tehlike ? 'hsl(var(--action-terracotta-deep))' : 'hsl(var(--text-strong))', cursor: e.disabled ? 'default' : 'pointer', opacity: e.disabled ? 0.6 : 1 }}
    onMouseEnter={(ev) => { if (!e.disabled) ev.currentTarget.focus({ preventScroll: true }); }} onFocus={(ev) => { ev.currentTarget.style.background = 'hsl(var(--p2-tint))'; }} onBlur={(ev) => { ev.currentTarget.style.background = 'transparent'; }}>{/* 11-30 c-3: fare ve klavye aynı seçili satır (odak) */}{(() => { const sm = sg(e); return <span style={{ minWidth: 0, display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-8)' }}>{sm ? <img alt="" aria-hidden="true" src={sm} width="16" height="16" style={{ flex: 'none', width: 'var(--simge-16)', height: 'var(--simge-16)', opacity: e.disabled ? 0.45 : 1 }} /> : simVar ? <span aria-hidden="true" style={{ flex: 'none', width: 'var(--simge-16)' }}></span> : null}{e.ad}</span>; })() /* 11-30 c-6 OPS-463: şeritteki işin simgesi menüde de (islemSimge); simgesiz satır aynı hizada */}{e.tus ? <kbd style={{ flex: 'none', fontFamily: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 400, color: 'hsl(var(--text-body))' }}>{e.tus}</kbd> : null}</button>;
  if (numaraKip && dS) {
    /* Prototip (templates/_kart/belge.js · numara menüsü): gövdeye eklenen kutu; panel ölçü kapsamının dışında kök değerler (--hedef-min 44, --size-body-small 15) geçerlidir. En az 220, en çok min(320, pencere − 16); kenar 1 px, dolgu 4 0; madde 0 14, satır en az --hedef-min; Sil (tehlike) üstünde ayırıcı çizgi. */
    const nSat = (e: RowMenuAction, i: number) => <button key={i + ':' + (e.ad || '')} type="button" role="menuitem" disabled={e.disabled} onClick={() => { if (onKapat) onKapat(); if (e.onClick) onayla(e.onay, e.onClick); }} onMouseEnter={(ev) => { if (!e.disabled) ev.currentTarget.focus({ preventScroll: true }); }} onFocus={(ev) => { ev.currentTarget.style.background = 'hsl(var(--surface-inset))'; }} onBlur={(ev) => { ev.currentTarget.style.background = 'transparent'; }} style={{ display: 'flex', alignItems: 'center', width: '100%', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', border: 0, background: 'transparent', font: 'inherit', textAlign: 'left', cursor: e.disabled ? 'default' : 'pointer', outline: 'none', color: e.tehlike ? 'hsl(var(--action-terracotta-deep))' : 'inherit', opacity: e.disabled ? 0.6 : 1 }}>{e.ad}</button>;
    return createPortal(
      <div ref={R} role="menu" aria-label={etiket} onKeyDown={okTus} data-ds-numara-menu="" style={{ boxSizing: 'content-box' /* prototip numara menüsü content-box: min-width 220 içerik + kenarlık = 221,7 */, position: 'fixed', left: x, top: konum.y, zIndex: 95, minWidth: 'var(--kart-min-220)', maxWidth: 'min(var(--kart-min-320), calc(100vw - var(--bosluk-16)))', padding: 'var(--bosluk-4) 0', maxHeight: Math.max(120, altS - konum.y) + 'px', overflowY: 'auto', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-kucuk)', boxShadow: 'var(--golge-acilir)', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }}>
        {normal.map(nSat)}
        {teh.map((e, i) => <React.Fragment key={'t' + i + ':' + (e.ad || '')}><div role="separator" style={{ height: 0, margin: 'var(--bosluk-4) 0', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}></div>{nSat(e, normal.length + i)}</React.Fragment>)}
      </div>,
      document.body,
    );
  }
  /* d-58 kalıp görünümü (uploads/08-pencereler-3.html · KalemSagTikMenusu): yeni ekranlarda kalip=true; konum, odak ve klavye aynı. Grup adı ayraçtan sonra küçük satır; tehlike en altta (sil). */
    if (kalip) {
    const kSat = (e: RowMenuAction, i?: number) => <button key={(i == null ? '' : i) + ':' + (e.ad || '')} type="button" role="menuitem" disabled={e.disabled} className={'pt-menu-oge' + (e.tehlike ? ' sil' : '')} onClick={() => { if (onKapat) onKapat(); if (e.onClick) onayla(e.onay, e.onClick); }} onMouseEnter={(ev) => { if (!e.disabled) ev.currentTarget.focus({ preventScroll: true }); }}><span className="pt-menu-sol">{(() => { const sm = sg(e); return sm ? <img alt="" aria-hidden="true" src={sm} width="13" height="13" /> : null; })()}<span>{e.ad}</span></span>{e.tus ? <span className="pt-menu-kisayol">{e.tus}</span> : null}</button>;
    return (
      <div ref={R} role="menu" aria-label={etiket} onKeyDown={okTus} className="vh-kalip pt-sag-tik-menu" data-kalip="" data-parca="KalemSagTikMenusu" style={{ position: 'fixed', left: x, top: y, right: 'auto', width: W, maxHeight: Math.max(120, altS - y) + 'px', overflowY: 'auto', zIndex: 95 } /* çalışma anı konumu */}>
        {normal.map((e, i) => (e.grup && e.grup !== normal[i - 1]?.grup ? <React.Fragment key={i + ':' + (e.ad || '')}>{i ? <div className="pt-menu-ayrac" role="separator"></div> : null}<div className="pt-menu-grup" role="presentation">{e.grup}</div>{kSat(e)}</React.Fragment> : kSat(e, i)))}
        {teh.length ? <div className="pt-menu-ayrac" role="separator"></div> : null}
        {teh.map(kSat)}
      </div>
    );
  }
  return (
    <div ref={R} role="menu" aria-label={etiket} onKeyDown={okTus} style={{ position: 'fixed', left: x, top: y, zIndex: 95, width: W, maxHeight: Math.max(120, altS - y) + 'px', overflowY: 'auto', overscrollBehavior: 'contain' /* 11-15 tur 10: uzun menü (Diğer sekmeler) ekrana sığmıyordu; kendi içinde kayar */, boxSizing: 'border-box' /* iç boşluk genişliğe dahil: mobilde 4 px taşıyordu (denetim 11-04) */, display: 'flex', flexDirection: 'column', padding: 'var(--bosluk-6)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', boxShadow: '0 var(--bosluk-16) var(--bosluk-40) calc(-1 * var(--bosluk-12)) hsl(var(--text-strong) / 0.45), 0 0 0 var(--cizgi-ince) hsl(var(--border-hairline))', fontFamily: 'var(--font-sans)' }}>
      {normal.map((e, i) => (e.grup && e.grup !== normal[i - 1]?.grup ? <React.Fragment key={i + ':' + (e.ad || '')}><span role="presentation" style={{ padding: (i ? 'var(--bosluk-8)' : 'var(--bosluk-4)') + ' var(--bosluk-12) var(--bosluk-2)', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-body))', borderTop: i ? 'var(--cizgi-ince) solid hsl(var(--border-row))' : 0, marginTop: i ? 'var(--bosluk-4)' : 0 }}>{e.grup}</span>{sat(e)}</React.Fragment> : sat(e))) /* gruplu menü (kayıt kartı ⋯ Diğer işlemler · 11-05): Oluştur · Git · Değiştir · Yazdır ve aktar */}
      {teh.length ? <span aria-hidden="true" style={{ height: 'var(--cizgi-ince)', margin: 'var(--bosluk-4) 0', background: 'hsl(var(--border-row))' }}></span> : null}
      {teh.map(sat)}
    </div>
  );
}
