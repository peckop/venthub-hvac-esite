'use client'

import React from 'react';
import { CommandPalette } from '../erp/CommandPalette';
import type { CommandPaletteProps } from '../erp/CommandPalette';
import type { VhKatalogOge, VhKatalogPanel, VhPencere } from './vh-global';

export interface KalipKabukProps { children?: React.ReactNode; /** Gövde bölümünün erişilebilir adı. */ govdeEtiket?: string; /** Sağ sütunun erişilebilir adı. */ sagEtiket?: string; /** 12-02 d-36: icerik yuvasında main sınıfı (kalıba göre: pt-urun-cerceve …); verilmezse pt-icerik. */ icerikSinif?: string; /** 12-02 d-39: alt şerit sınıfı (verilmezse pt-yapiskan-ozet). */ altSinif?: string; /** d-58: eski kabuğun tek kutusu (Ctrl K · komut kutusu) — verilirse kalıp arama penceresi açılır. */ tekKutu?: { ara?: CommandPaletteProps['ara']; bos?: CommandPaletteProps['bos']; yerTutucu?: string }; /** d-58: sözlük (cp.*). */ metin?: Record<string, string | null>; /** f-6 d-63: Diğer işlemler menüsü olmayan yeni sayfada üst şeritte "Eski görünüm" (?eski=1). */ eskiDugme?: boolean; /** f-21: Gemini kalıbı — kalıbın kendi üst şeridi ve sekme satırı çocuk olarak olduğu gibi (.vh-gem); kabuk yalnız Ctrl K ve Eski görünüm. */ ham?: boolean }
/** Yuva çocuklarının taşıdığı props: data-yuva adı ve içi. */
interface YuvaProps { 'data-yuva'?: string; children?: React.ReactNode }

/* KalipKabuk · Kalıp kabuğu (12-01 d-24, OPS): teklif formu kalıbının kabuğu — üst şerit, sekme satırı, komut satırı, gövde, sağ sütun, alt şerit.
 * Yuvalar çocuk öğelerle verilir: <div data-yuva="ust|sekmeler|komut|govde|sag|alt|sprite">…</div>; yuva sarmalı çizilmez, yalnız içi yerine konur (kalıp DOM'u birebir). Stil tokens/kalip.css (.vh-kalip). */
export function KalipKabuk({ children, govdeEtiket, sagEtiket, icerikSinif, altSinif, tekKutu, metin, eskiDugme, ham }: KalipKabukProps) {
  const VKA = typeof window !== 'undefined' ? (window as VhPencere).VHKatalog : undefined;
  /* d-58 Ctrl K (uploads/08-pencereler-3.html · CtrlKAramaPenceresi): eski kabuğun tek kutusu (ModuleShell tekKutu) — Ctrl K ya da üst şeritteki komut kutusuna basınca kalıp penceresi. */
  const [cp, setCp] = React.useState(false);
  /* f-26 (Recep: üst şeridin solundaki ☰ ve modül düğmeleri çalışmıyordu): basınca modül menüsü açılır — bütün modüller ve alt sayfaları (kabuk verisi VHKatalog.panel, eski kabuktaki şeritle aynı), ERP/Mağaza seçimi. Tek yer: bütün kalıp sayfaları. */
  const [mn, setMn] = React.useState<{ x: number; y: number } | null>(null);
  React.useEffect(() => { const t = (e: MouseEvent) => { const d = (e.target as Element | null)?.closest?.('.vh-kalip .pt-ust-simge-grup .pt-ust-ikon-dugme, .vh-kalip .pt-ust-simge-grup .pt-ust-modul-ad'); if (!d) return; e.preventDefault(); const r = d.getBoundingClientRect(); setMn((o) => (o ? null : { x: r.left, y: r.bottom + 4 })); }; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setMn(null); }; document.addEventListener('click', t); document.addEventListener('keydown', k); return () => { document.removeEventListener('click', t); document.removeEventListener('keydown', k); }; }, []);
  const menuEl = (() => { if (!mn || !VKA || !VKA.panel) return null; let PK: VhKatalogPanel = {}; try { PK = VKA.panel({ metin: metin || {}, dil: 'TR', git: VKA.git }) || {}; } catch { PK = {}; }
    const git = (x: VhKatalogOge) => { setMn(null); if (x.onClick) x.onClick(); else if (x.href) location.assign(x.href); else if (x.sayfa && VKA.git) VKA.git(x.sayfa); };
    const oge: React.CSSProperties = { display: 'flex', alignItems: 'center', width: '100%', minHeight: 32, padding: '0 10px', border: 0, background: 'transparent', textAlign: 'left', font: 'inherit', fontSize: 13, color: 'hsl(var(--text-strong))', cursor: 'pointer', borderRadius: 4 };
    const yap = (L: VhKatalogOge[] | undefined, d: number): React.ReactNode[] => (L || []).filter((x) => x && x.ad).map((x) => <React.Fragment key={((x.id || x.ad) as string) + d}>{(x.alti || x.alt || []).length ? <div style={{ padding: d ? '4px 10px 2px 18px' : '8px 10px 2px', fontSize: 12, fontWeight: 700, color: 'hsl(var(--text-muted))' }}>{x.ad}</div> : <button data-ds-ozel="ozel" type="button" style={{ ...oge, paddingLeft: 10 + d * 10, fontWeight: x.secili ? 700 : 500 }} onClick={() => git(x)}>{x.ad}</button>}{yap(x.alti || x.alt, d + 1)}</React.Fragment>);
    const U = PK.uygulama && PK.uygulama.liste;
    return <><div onClick={() => setMn(null)} style={{ position: 'fixed', inset: 0, zIndex: 90 }} /><nav aria-label="Modül menüsü" style={{ position: 'fixed', left: Math.max(8, mn.x), top: mn.y, zIndex: 91, width: 280, maxHeight: 'calc(100vh - 64px)', overflowY: 'auto', background: 'hsl(var(--surface-card))', border: '1px solid hsl(var(--border-hairline))', borderRadius: 6, boxShadow: '0 8px 24px hsl(0 0% 0% / .18)', padding: 6, fontFamily: 'inherit' }}>
      {U && U.length ? <div style={{ display: 'flex', gap: 4, padding: '2px 4px 6px', borderBottom: '1px solid hsl(var(--border-row))', marginBottom: 4 }}>{U.map((u) => <button data-ds-ozel="ozel" key={u.id} type="button" onClick={() => { setMn(null); if (u.onSec) u.onSec(); else if (u.onClick) u.onClick(); }} style={{ ...oge, justifyContent: 'center', fontWeight: u.secili ? 700 : 500, background: u.secili ? 'hsl(var(--surface-subtle))' : 'transparent' }}>{u.ad}</button>)}</div> : null}
      {yap(PK.menu, 0)}</nav></>; })();
  const varK = !!tekKutu /* f-4 donma: dinleyiciler her çizimde sökülüp takılmasın (tekKutu her çizimde yeni nesne) */;
  React.useEffect(() => { if (!varK) return undefined; const t = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); setCp(true); } }, b = (e: MouseEvent) => { const g = (e.target as Element | null)?.closest?.('.vh-kalip .pt-komut-girdi, .vh-kalip .pt-komut-kutu, .vh-gem .vh-komut-kutu'); if (g) { e.preventDefault(); setCp(true); } }; document.addEventListener('keydown', t); document.addEventListener('mousedown', b); return () => { document.removeEventListener('keydown', t); document.removeEventListener('mousedown', b); }; }, [varK]);
  /* f-9: kalıbın katla okları (.pt-katla-ok → en yakın .pt-kutu "katli") ve Sağ Sütunu Daralt (#pt-sag-daralt-btn · #pt-sag-serit-ac → #pt-ana-grid "sag-dar") — kalıbın kendi betiğindeki davranış, tek yerde. Sayfa kendisi bağladıysa (data-bagli) karışmaz. */
  React.useEffect(() => { const t = (e: MouseEvent) => { const hd = e.target as Element; const el = hd && hd.closest; if (!el) return; const ok = hd.closest('.vh-kalip .pt-katla-ok'); if (ok && !ok.hasAttribute('data-bagli')) { const k = ok.closest('.pt-kutu'); if (k) { k.classList.toggle('katli'); ok.textContent = k.classList.contains('katli') ? '▸' : '▾'; } return; } const d = hd.closest('.vh-kalip #pt-sag-daralt-btn'), ac = hd.closest('.vh-kalip #pt-sag-serit-ac'); if ((d && !d.hasAttribute('data-bagli')) || ac) { const g = document.getElementById('pt-ana-grid'); if (!g) return; if (ac) g.classList.remove('sag-dar'); else g.classList.toggle('sag-dar'); const b = document.getElementById('pt-sag-daralt-btn'); if (b) b.textContent = g.classList.contains('sag-dar') ? 'Sağ Sütunu Genişlet' : 'Sağ Sütunu Daralt'; } }; document.addEventListener('click', t); return () => document.removeEventListener('click', t); }, []);
  /* f-21 ham: Gemini kalıpları (vh- sınıflı, kendi üst şeridi ve sekme satırı) — kalıp DOM'u olduğu gibi (.vh-gem); kabuk yalnız ortak davranışı verir: Ctrl K penceresi (üst şeritteki .vh-komut-kutu), katlama yerel (kalıbın checkbox'ı), "Eski görünüm" (#vh-eski-yer yuvasına). */
  if (ham) { const esk = eskiDugme && typeof window !== 'undefined' && VKA && VKA.eskiAdres && VKA.eskiAdres(); return (
    <div className="vh-gem" data-kalip="" data-vh-kabuksuz="">
      {tekKutu ? <CommandPalette kalip acik={cp} onKapat={() => setCp(false)} ara={tekKutu.ara} bos={tekKutu.bos || []} yerTutucu={tekKutu.yerTutucu} metin={metin} /> : null}
      {children}
      {esk ? <button type="button" className="vh-ust-btn" data-vh-eski="" onClick={() => { const h = VKA!.eskiAdres!(); if (h) location.href = h; }} style={{ position: 'fixed', right: 8, bottom: 8, zIndex: 5, background: 'hsl(var(--primary-navy))', borderRadius: 4, minHeight: 36 }}>Eski görünüm</button> : null}
    </div>); }
  const Y: Record<string, React.ReactNode> = {}; React.Children.toArray(children).forEach((c) => { const p = React.isValidElement<YuvaProps>(c) ? c.props : null; const y = p && p['data-yuva']; if (p && y) Y[y] = p.children; });
  return (
    <div className="vh-kalip" data-kalip="" data-vh-kabuksuz="" /* 12-01 d-30: katalog.js panel "Yükleniyor" katmanı bu işaretle kalkar (BelgeOnizle ile aynı); data-erp-shell eski panel kurallarını çekerdi */>
      {Y.sprite || null}
      {tekKutu ? <CommandPalette kalip acik={cp} onKapat={() => setCp(false)} ara={tekKutu.ara} bos={tekKutu.bos || []} yerTutucu={tekKutu.yerTutucu} metin={metin} /> : null}
      {menuEl}
      <div className="pt-kabuk">
        {Y.ust ? <header className="pt-ust-serit" data-parca="UstSerit">{Y.ust}{eskiDugme && typeof window !== 'undefined' && VKA && VKA.eskiAdres && VKA.eskiAdres() ? <button data-ds-ozel="ozel" type="button" className="pt-ust-oge" onClick={() => { const h = VKA!.eskiAdres!(); if (h) location.href = h; }} /* f-6 d-63: Diğer işlemler menüsü olmayan yeni sayfada eski ekrana (?eski=1) */>Eski görünüm</button> : null}</header> : null}
        {Y.sekmeler ? <div className="pt-sayfa-baslik" data-parca="SayfaBaslik">{Y.sekmeler}</div> : null}
        {Y.icerik ? <main className={icerikSinif || 'pt-icerik'}>{Y.icerik}</main> /* 12-02 d-34: kart ve liste kalıpları (müşteri, ürün, stok, masa) gövdeyi kendi düzeniyle verir */ : <main className="pt-icerik">
          {Y.komut ? <div className="pt-form-islem-bar" data-parca="AracCubugu">{Y.komut}</div> : null}
          <div className="pt-form-calisma">
            <section className="pt-form-sol-panel" aria-label={govdeEtiket}>{Y.govde}</section>
            {Y.sag ? <aside className="pt-sag-panel" aria-label={sagEtiket}>{Y.sag}</aside> : null}
          </div>
        </main>}
        {Y.alt ? <footer className={altSinif || 'pt-yapiskan-ozet'}>{Y.alt}</footer> : null /* 12-02 d-39 altSinif: satınalma kalıbı pt-yapisik-alt */}
      </div>
    </div>
  );
}
