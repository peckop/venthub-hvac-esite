'use client'
import React from 'react';
import { kaydirmaKilit } from '../shell/KiyasBaglam';

/* CommandPalette — Tek kutu (gezinme kararı A · Recep 11-04 · surec/gezinme-onerisi-2026-11-04.html).
 * Ctrl K ya da kutuya basınca açılır. Boşken: örnekler ve son açılanlar (bos). Yazınca: ara(q) → gruplar (Eylemler · Kayıtlar · Sayfalar · Ayarlar).
 * ↑↓ seç · Enter aç · Esc kapat. Mobilde tam ekran. Ürüne özgü bir şey bilmez; kaynaklar çağırandan. */
export interface CommandPaletteRow { id: string; ad: string; alt?: string; aciklama?: string; /** Yakında: seçilmez, klavyede atlanır. */ yakinda?: boolean; /** Eylem satırı: kalın petrol (Yeni teklif gibi). */ eylem?: boolean; onSec?: (e?: unknown) => void }
export interface CommandPaletteGroup { id?: string; ad: string; satirlar: CommandPaletteRow[] }
export interface CommandPaletteProps {
  acik?: boolean;
  onKapat?: () => void;
  /** Yazılınca gruplar (çağıran arar; Türkçe hoşgörülü eşleme çağıranın işi). */
  ara?: (q: string) => CommandPaletteGroup[];
  /** Kutu boşken gösterilen gruplar (örnekler, son açılanlar, + Yeni eylemleri). */
  bos?: CommandPaletteGroup[];
  /** Açılışta kutudaki yazı. */
  ilk?: string;
  yerTutucu?: string;
  metin?: Record<string, string | null>;
  mobil?: boolean;
  /** d-58: kalıp penceresi (uploads/08-pencereler-3.html · CtrlKAramaPenceresi); telefonda yok sayılır. */
  kalip?: boolean;
}
export function CommandPalette({ acik = false, onKapat, ara, bos = [], ilk = '', yerTutucu, metin, mobil = false, kalip = false }: CommandPaletteProps) {
  const M = (k: string) => (metin && metin[k] != null ? metin[k] : (metin && Object.keys(metin).length ? '\u27E6' + k + '\u27E7' : '') /* 11-19: sözlük yüklenirken boş */);
  const [q, setQ] = React.useState(ilk);
  const [i, setI] = React.useState(0);
  const inR = React.useRef<HTMLInputElement>(null), listR = React.useRef<HTMLDivElement>(null);
  /* LINT-DÜZELTME: açılışta ya da ilk yazı değişince kutuyu sıfırlama, efekt içinde setState yerine çizim sırasında yapılır (react-hooks/set-state-in-effect); sonuç aynı. */
  const [sifir, setSifir] = React.useState({ acik, ilk });
  if (sifir.acik !== acik || sifir.ilk !== ilk) { setSifir({ acik, ilk }); if (acik) { setQ(ilk || ''); setI(0); } }
  React.useEffect(() => { if (!acik) return undefined; const g = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null /* 11-30 c-3: kapanınca odak açan öğeye döner */; const b = kaydirmaKilit(); const t = setTimeout(() => inR.current && inR.current.focus(), 30); return () => { clearTimeout(t); b(); if (g && g.focus && document.contains(g)) setTimeout(() => { try { g.focus({ preventScroll: true }); } catch {} }, 0); }; }, [acik, ilk]);
  const gruplar = (q.trim() && ara ? ara(q) : bos).filter((g) => g && g.satirlar && g.satirlar.length);
  const duz0 = gruplar.flatMap((g) => g.satirlar.slice().sort((a, b) => (a.yakinda ? 1 : 0) - (b.yakinda ? 1 : 0))).filter((s) => !s.yakinda), duz = duz0 /* yakında olan satır seçilmez, klavyede atlanır */;
  const sec = (s: CommandPaletteRow | undefined, e?: unknown) => { if (!s) return; if (onKapat) onKapat(); if (s.onSec) s.onSec(e); };
  React.useEffect(() => { const el = listR.current && listR.current.querySelector('[data-cp-on="1"]'); if (el && listR.current) { const r = el.getBoundingClientRect(), k = listR.current.getBoundingClientRect(); if (r.bottom > k.bottom) listR.current.scrollTop += r.bottom - k.bottom; else if (r.top < k.top) listR.current.scrollTop -= k.top - r.top; } }, [i]);
  /* 11-30 c-4: liste alt kenarında yalnız kalan grup başlığı — liste o başlığın üstünde biter (satır başına yuvarlama) */
  React.useLayoutEffect(() => { const L = listR.current; if (!acik || !L || kalip) return /* f-4: kalıp kipinde liste yüksekliği CSS'te */; L.style.maxHeight = ''; const k = L.getBoundingClientRect(); const yetim = [...L.querySelectorAll('[role=group]')].find((g) => { const b = g.firstElementChild && g.firstElementChild.getBoundingClientRect(), s = g.querySelector('[role=option]'), sb = s && s.getBoundingClientRect(); return b && sb && b.top < k.bottom && sb.bottom > k.bottom + 1; }); if (yetim && L.scrollTop === 0) { const h = (yetim.firstElementChild as Element).getBoundingClientRect().top - k.top; if (h > 80) L.style.maxHeight = Math.floor(h) + 'px'; } });
  /* 11-30 c-5 OPS-462: masaüstünde pencere arama kutusunun altında açılır (kutu görünmüyorsa ortada) */
  /* LINT-DÜZELTME: yerleşim ölçümü setState'li useLayoutEffect yerine useSyncExternalStore aboneliğinde yapılır (react-hooks/set-state-in-effect); ölçü aynı, ölçüm yalnız [acik, mobil] değişince (abonelik yenilenince) koşar, çizim sırasında DOM okunmaz. */
  const yerR = React.useRef('');
  const abone = React.useCallback((bildir: () => void) => { if (!acik || mobil || typeof document === 'undefined') return () => {}; const b = [...document.querySelectorAll('[aria-keyshortcuts="Control+K"]')].find((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }); if (b) { const r = b.getBoundingClientRect(); yerR.current = Math.round(r.bottom + 6) + ',' + Math.max(16, Math.round(window.innerWidth - r.right)); bildir(); } return () => { yerR.current = ''; }; }, [acik, mobil]);
  const yerAnlik = React.useSyncExternalStore(abone, () => (acik && !mobil ? yerR.current : ''), () => '');
  const yer = yerAnlik ? { ust: Number(yerAnlik.split(',')[0]), sag: Number(yerAnlik.split(',')[1]) } : null;
  if (!acik) return null;
  const tus = (e: React.KeyboardEvent<HTMLInputElement>) => { if (!q && e.altKey && !e.ctrlKey && !e.metaKey && e.key.length === 1) { const h = duz.find((s) => s.alt && s.alt.length === 1 && s.alt.toLowerCase() === e.key.toLocaleLowerCase('tr-TR')); if (h) { e.preventDefault(); sec(h, e); return; } } /* 12-03 Recep "g yazınca görüşme açılıyor": tek harf artık aramaya yazılır; kısayol Alt + harf (Alt G görüşme · Alt N not · Alt V görev). Tek harf yazılınca o kısayolun satırı en üste gelir, Enter ile çalışır */ if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(duz.length - 1, x + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); } else if (e.key === 'Enter') { e.preventDefault(); sec(duz[i], e); } else if (e.key === 'Escape') { e.preventDefault(); onKapat?.(); } };
  let n = -1;
  /* d-58 kalıp görünümü (uploads/08-pencereler-3.html · CtrlKAramaPenceresi): yeni ekranlarda kalip=true (KalipKabuk verir); arama, gruplar, klavye aynı. Telefonda eski görünüm. */
  if (kalip && !mobil) return (
    <div data-cp="" onMouseDown={(e) => { if (e.target === e.currentTarget && onKapat) onKapat(); }} style={{ position: 'fixed', inset: 0, zIndex: 90 } /* dışarı tık kapatır (görünmez katman) */}>
      <div className="vh-kalip pt-ctrlk-pencere" data-kalip="" data-parca="CtrlKAramaPenceresi" role="dialog" aria-modal="true" aria-label={M('cp.baslik')}>
        <div className="pt-ctrlk-ust"><input ref={inR} id="pt-ctrlk-input" className="pt-ctrlk-girdi" type="text" value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} onKeyDown={tus} placeholder={yerTutucu || M('cp.yer-tutucu')} aria-label={M('cp.baslik')} role="combobox" aria-expanded="true" aria-controls="cp-liste" aria-activedescendant={duz[i] ? 'cp-s-' + i : undefined} autoComplete="off" spellCheck="false" /><span className="pt-menu-kisayol">ESC</span></div>
        <div ref={listR} id="cp-liste" role="listbox" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          {gruplar.length ? gruplar.map((g) => <div key={g.id || g.ad} role="group" aria-label={g.ad}><div className="pt-ctrlk-grup-baslik">{g.ad}</div>
            {g.satirlar.slice().sort((a, b) => (a.yakinda ? 1 : 0) - (b.yakinda ? 1 : 0)).map((s) => { if (s.yakinda) return <div key={s.id} role="option" aria-disabled="true" className="pt-ctrlk-satir"><span>{s.ad}</span><span className="pt-ctrlk-sag">{M('pn.yakinda')}</span></div>; n += 1; const on = n === i, k = n; return <div key={s.id} id={'cp-s-' + k} role="option" aria-selected={on} data-cp-on={on ? '1' : undefined} className={'pt-ctrlk-satir' + (on ? ' secili' : '')} onMouseMove={() => i !== k && setI(k)} onClick={(e) => sec(s, e)}><span>{s.eylem ? <strong>{s.ad}</strong> : s.ad}{s.aciklama ? ' · ' + s.aciklama : ''}</span>{s.alt ? <span className="pt-ctrlk-sag" title={s.alt.length > 1 ? s.alt : undefined}>{s.alt}</span> : on ? <span className="pt-ctrlk-sag" aria-hidden="true">Enter</span> : null}</div>; })}
          </div>) : <div className="pt-ctrlk-satir"><span>{M('cp.sonuc-yok')}</span></div>}
        </div>
        <div className="pt-ctrlk-alt"><span>{M('cp.ipucu-sec')} · {M('cp.ipucu-ac')}</span><span>{M('cp.ipucu-kapat')}</span></div>
      </div>
    </div>
  );
  return (
    <div role="dialog" aria-modal="true" aria-label={M('cp.baslik')} data-cp="" onMouseDown={(e) => { if (e.target === e.currentTarget && onKapat) onKapat(); }} style={{ position: 'fixed', inset: 0, zIndex: 90, display: 'flex', justifyContent: yer ? 'flex-end' : 'center', alignItems: 'flex-start', padding: mobil ? 0 : yer ? yer.ust + 'px ' + yer.sag + 'px var(--bosluk-16) var(--bosluk-16)' : '10vh var(--bosluk-16) var(--bosluk-16)', background: 'hsl(var(--text-strong) / 0.28)', fontFamily: 'var(--font-sans)' }}>
      <div style={{ width: mobil ? '100%' : 'min(680px, 100%)', height: mobil ? '100%' : 'auto', maxHeight: mobil ? '100%' : yer ? 'min(70vh, calc(100vh - ' + (yer.ust + 16) + 'px))' : '70vh', display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRadius: mobil ? 0 : 'var(--radius-kart)', background: 'hsl(var(--surface-card))', boxShadow: '0 var(--bosluk-24) var(--bosluk-64) calc(-1 * var(--bosluk-16)) hsl(var(--text-strong) / 0.45)' }}>
        <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', padding: '0 var(--bosluk-8) 0 var(--bosluk-20)' }}>
          <input ref={inR} value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} onKeyDown={tus} placeholder={yerTutucu || M('cp.yer-tutucu')} aria-label={M('cp.baslik')} role="combobox" aria-expanded="true" aria-controls="cp-liste" aria-activedescendant={duz[i] ? 'cp-s-' + i : undefined} autoComplete="off" spellCheck="false"
            style={{ flex: '1 1 auto', minWidth: 0, height: 'var(--bosluk-64)', border: 0, outline: 'none', background: 'transparent', fontFamily: 'inherit', fontSize: 'var(--size-h3)', color: 'hsl(var(--text-strong))' }} />
          <button data-vh-kapat="" type="button" onClick={() => onKapat && onKapat()} aria-label={M('cp.kapat')} style={{ flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'transparent', color: 'hsl(var(--text-body))', fontSize: 'var(--size-simge-yazi)', cursor: 'pointer' }}>×</button>
        </div>
        <div ref={listR} id="cp-liste" role="listbox" style={{ flex: '1 1 auto', overflowY: 'auto', padding: 'var(--bosluk-6) 0 var(--bosluk-8)' }}>
          {gruplar.length ? gruplar.map((g) => <div key={g.id || g.ad} role="group" aria-label={g.ad}>
            <div style={{ padding: 'var(--bosluk-10) var(--bosluk-20) var(--bosluk-4)', fontSize: 'var(--size-caption)', fontWeight: 700, color: 'hsl(var(--text-strong))' }}>{g.ad}</div>
            {g.satirlar.slice().sort((a, b) => (a.yakinda ? 1 : 0) - (b.yakinda ? 1 : 0)).map((s) => { if (s.yakinda) return (
              <div key={s.id} role="option" aria-disabled="true" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-6) var(--bosluk-20)' }}><span style={{ minWidth: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{s.ad}</span><span style={{ flex: 'none', padding: 'var(--bosluk-2) var(--bosluk-8)', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-inset))', fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{M('pn.yakinda')}</span></div>); n += 1; const on = n === i, k = n; return (
              <div key={s.id} id={'cp-s-' + k} role="option" aria-selected={on} data-cp-on={on ? '1' : undefined} onMouseMove={() => i !== k && setI(k)} onClick={(e) => sec(s, e)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', minHeight: 'var(--hedef-min)', boxSizing: 'border-box' /* 11-30 c-4: ölçüm 40/48 → 36/44 */, padding: 'var(--bosluk-2) var(--bosluk-20)' /* 11-30 c-3 (görsel 08 b): satır 48 → hedef-min (36 / telefon 44) */, background: on ? 'hsl(var(--p2-tint))' : 'transparent', cursor: 'pointer' }}>
                <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><span style={{ fontSize: 'var(--size-body-small)', fontWeight: s.eylem ? 700 : 500, color: s.eylem ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-strong))' }}>{s.ad}</span>{s.aciklama ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{s.aciklama}</span> : null}</span>
                {s.alt ? <kbd title={s.alt.length > 1 ? s.alt : undefined} style={{ flex: s.alt.length > 1 ? '0 1 auto' : 'none', minWidth: 'var(--bosluk-24)', maxWidth: '55%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' /* 11-30 OPS: uzun alt yazı (unvan) sonuç listesini yana taşırıyordu; kesilir, tamamı ipucunda */, padding: 'var(--bosluk-2) var(--bosluk-6)', borderRadius: 'var(--bosluk-6)', background: s.alt.length === 1 ? 'hsl(var(--surface-inset))' : 'transparent', fontFamily: 'inherit', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', textAlign: 'center' }}>{s.alt}</kbd> : on ? <kbd aria-hidden="true" style={{ flex: 'none', padding: 'var(--bosluk-2) var(--bosluk-6)', borderRadius: 'var(--bosluk-6)', background: 'hsl(var(--surface-inset))', fontFamily: 'inherit', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{'\u21B5'}</kbd> : null /* 11-30 c-3 (görsel 08 b): seçili satırda Enter işareti */}
              </div>); })}
          </div>) : <div style={{ padding: 'var(--bosluk-20)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{M('cp.sonuc-yok')}</div>}
        </div>
        {mobil ? null : <div style={{ flex: 'none', display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-16)', padding: 'var(--bosluk-10) var(--bosluk-20)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}><span>{M('cp.ipucu-sec')}</span><span>{M('cp.ipucu-ac')}</span><span>{M('cp.ipucu-kapat')}</span></div>}
      </div>
    </div>
  );
}
