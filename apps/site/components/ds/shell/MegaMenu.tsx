'use client'

import React from 'react';
import { MedyaImg } from '../photo/MedyaImg';
import { LevelIcon } from '../hierarchy/LevelIcon';
import { useDismiss } from '../surface/useDismiss';

export interface MegaMenuTur { id: string; ad: string; model: number; foto?: string; href?: string; onClick?: (e: React.MouseEvent) => void }
export interface MegaMenuGrup { id: string; ad: string; model?: number; ikon?: string; href?: string; onClick?: (e: React.MouseEvent) => void; turler: MegaMenuTur[]; /** Ara kademe (11-17b): verilirse türler bu başlıklar altında çizilir (ör. Aksesuarlar › Elektrik / Mekanik). */ kademe?: Array<{ id: string; ad: string; model?: number; turIds: string[] }> }
export interface MegaMenuSonBakilan { sku: string; ad: string; foto?: string; href?: string; onClick?: (e: React.MouseEvent) => void }
export interface MegaMenuProps {
  gruplar: MegaMenuGrup[];
  /** Sağ sütun: hedefe kısa yol (ör. model koduyla ara · uygun ürünü bul · uygulamaya göre). */
  kisaYollar?: Array<{ ad: string; alt?: string; href?: string; onClick?: (e: React.MouseEvent) => void }>;
  /** Sağ sütun altı: "Tüm ürün ağacı →". */
  tumu?: { ad: string; href?: string; onClick?: (e: React.MouseEvent) => void };
  /** Sağ sütun, kısa yolların altı: son baktığınız ürünler (fonksiyon ise açılınca okunur); boşsa çizilmez. */
  sonBakilan?: MegaMenuSonBakilan[] | (() => MegaMenuSonBakilan[]);
  sonTemizle?: () => void;
  /** Açılışta seçili grup (bulunulan sayfa). */
  bulunulanGrup?: string;
  /** Sözlük: f.urunler, t.tumunu-gor, ds.n-model, ds.mega-kisa-yol. */
  metin?: Record<string, string | null>;
  yerel?: string;
  style?: React.CSSProperties;
}

/* Ürün menüsü · MegaMenu (Recep 10-30 "Ürünler'e tıklayınca aşağı açılan, pratik, hedefe yönlendiren"): header ikinci katında "Ürünler ⌄".
 * Açılınca header genişliğinde panel, üç sütun: solda ürün grupları (üstüne gelince/odaklanınca seçilir, basınca grup sayfası) ·
 * ortada seçili grubun ürün türleri (Recep 10-30 S5: fotoğraflı kutu + "n model"; basınca tür, tek serili türde seri sayfası) · sağda hedefe kısa yol + altında son baktıklarınız
 * (model kodu → arama kutusuna odak · debi/basınç → Hesapla · uygulamaya göre → uygulama alanları) + "Tüm ürün ağacı →".
 * Kapanma: dışarı tıklama, Esc (odak düğmeye döner), seçim (useDismiss · ortak davranış). Masaüstü içindir; mobilde FullMenu. */
export function MegaMenu({ gruplar = [], kisaYollar = [], tumu, bulunulanGrup, sonBakilan, sonTemizle, metin, yerel = 'tr-TR', style }: MegaMenuProps) {
  const [sonT, setSonT] = React.useState(0);
  const M = (k: string, v?: Record<string, string | number>) => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '\u27E6' + k + '\u27E7' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = String(s).split('{' + x + '}').join(String(v[x])); return s; };
  const kokR = React.useRef<HTMLDivElement>(null), [acik, setAcik] = React.useState(false), [sec, setSec] = React.useState<string | null>(null), zR = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useDismiss(kokR, acik, () => setAcik(false));
  const pR = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { const el = pR.current; if (!acik || !el || !el.animate) return; if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; const s = getComputedStyle(document.documentElement), d = parseFloat(s.getPropertyValue('--hareket-acilis')) || 280; el.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: d, easing: s.getPropertyValue('--hareket-egri').trim() || 'ease-out' }); }, [acik]); /* Recep 10-30: açılma hareketi (--hareket-acilis, ortak eğri) */
  const G = gruplar.find((g) => g.id === (sec || bulunulanGrup)) || gruplar[0];
  const git = (f?: (e: React.MouseEvent) => void) => (e: React.MouseEvent) => { setAcik(false); if (f) { if (e && e.preventDefault) e.preventDefault(); f(e); } };
  const ust = (id: string) => { clearTimeout(zR.current); zR.current = setTimeout(() => setSec(id), 90); }; /* çapraz geçişte grup atlamasın */
  const n = (x: unknown) => M((Number(x) === 1 && metin?.['ds.n-model-1'] ? 'ds.n-model-1' : 'ds.n-model'), { n: Number(x || 0).toLocaleString(yerel) });
  const dug: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', height: '100%', padding: 0, border: 0, borderBottom: 'var(--cizgi-kalin) solid ' + (acik ? 'hsl(var(--primary-navy))' : 'transparent'), background: 'transparent', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 700, color: 'hsl(var(--primary-navy))', cursor: 'pointer', whiteSpace: 'nowrap' };
  /* TSR-105: grup verisi henüz yokken açılmayan düğme yerine "Ürünler" düz bağlantısı (tumu adresi). */
  if (!gruplar.length && tumu?.href) {
    return (
      <div style={{ display: 'flex', alignItems: 'stretch', ...style }}>
        <a href={tumu.href} onClick={git(tumu.onClick)} style={{ ...dug, textDecoration: 'none' }}>
          <LevelIcon seviye="urunler" boyut={18} />
          {M('f.urunler')}
        </a>
      </div>
    );
  }
  const etk: React.CSSProperties ={ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: 'var(--track-overline, 0.08em)', textTransform: 'uppercase', color: 'hsl(var(--text-body))' };
  return (
    <div ref={kokR} style={{ display: 'flex', alignItems: 'stretch', ...style }}>
      <button type="button" aria-expanded={acik} aria-haspopup="true" onClick={() => setAcik((v) => !v)} style={dug}>
        <LevelIcon seviye="urunler" boyut={18} /> {/* Recep 10-30: ☰ yalnız site menüsü; ürünler/kategori = katalog simgesi (dört kutu) */}
        {M('f.urunler')}
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true" style={{ stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', transform: acik ? 'rotate(180deg)' : 'none', transition: 'transform var(--hareket-hizli) var(--hareket-egri)' }}><path d="M6 9l6 6 6-6"></path></svg>
      </button>
      {acik && G ? <div ref={pR} role="dialog" aria-label={M('f.urunler')} style={{ position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 45, background: 'hsl(var(--surface-card))', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', boxShadow: 'var(--shadow-overlay)', padding: 'var(--bosluk-20) max(var(--space-page), calc((100% - var(--icerik-max)) / 2)) var(--bosluk-24)', boxSizing: 'border-box', display: 'grid', gridTemplateColumns: 'minmax(200px,240px) minmax(320px,1fr) minmax(220px,260px)', gridTemplateRows: 'minmax(0,1fr)', gap: 'var(--bosluk-20)', height: 'min(72vh, 560px)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))' }}>
        <nav aria-label={M('f.urunler')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minHeight: 0, overflowY: 'auto', scrollbarWidth: 'thin', scrollbarColor: 'hsl(var(--border-control)) transparent', overflowX: 'hidden', borderRight: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', paddingRight: 'var(--bosluk-12)' }}>
          {gruplar.map((g) => { const on = g.id === G.id; return <a key={g.id} href={g.href || '#'} onMouseEnter={() => ust(g.id)} onFocus={() => setSec(g.id)} onClick={git(g.onClick)} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', boxSizing: 'content-box' /* TSR-136: prototip kutu modeli (44 + 8 dolgu = 52); Tailwind preflight border-box yapar */, flexShrink: 0 /* liste kayar; satır sıkışıp üç satırlık ad taşmaz */, minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-4) var(--bosluk-10)', borderRadius: 'var(--radius-kucuk)', background: on ? 'hsl(var(--p2-tint))' : 'transparent', color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-strong))', textDecoration: 'none' }}>{g.ikon ? <img src={g.ikon} alt="" aria-hidden="true" width={24} height={24} style={{ flex: 'none' }} /> : null}<span style={{ flex: 1, minWidth: 0, fontSize: 'var(--size-body-small)', fontWeight: on ? 700 : 500, lineHeight: 1.25 }}>{g.ad}</span>{g.model != null ? <span style={{ flex: 'none', fontSize: 'var(--size-overline)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-body))' }}>{Number(g.model).toLocaleString(yerel)}</span> : null}</a>; })} {/* Recep 10-30 S5: grubun yanında ürün sayısı */}
        </nav>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', minWidth: 0, minHeight: 0, overflowY: 'auto', scrollbarWidth: 'thin', scrollbarColor: 'hsl(var(--border-control)) transparent', overflowX: 'hidden', paddingRight: 'var(--bosluk-8)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--bosluk-12)' }}><span style={{ flex: '1 1 auto', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}> {/* sayı başlığın altında kendi satırında (S5; dar menüde "Tümünü gör"e binmez) */}<b style={{ fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)', fontWeight: 'var(--weight-baslik)' }}>{G.ad}</b><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}>{M('ds.n-tur-model', { t: (G.turler || []).filter((t) => t.model > 0).length, n: Number(G.model || 0).toLocaleString(yerel) })}</span></span><a href={G.href || '#'} onClick={git(G.onClick)} style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', textDecoration: 'none', whiteSpace: 'nowrap' }}>{M('t.tumunu-gor')}</a></div>
          {(() => { const TK = (L: MegaMenuTur[]) => <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(140px,1fr))', gap: 'var(--bosluk-16) var(--bosluk-12)' }}>{L.filter((t) => t.model > 0).map((t) => <a key={t.id} href={t.href || '#'} onClick={git(t.onClick)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', minWidth: 0, color: 'hsl(var(--text-strong))', textDecoration: 'none' }} onMouseEnter={(e: React.MouseEvent<HTMLAnchorElement>) => { (e.currentTarget.firstChild as HTMLElement).style.borderColor = 'hsl(var(--primary-navy))'; (e.currentTarget.children[1] as HTMLElement).style.color = 'hsl(var(--primary-navy))'; }} onMouseLeave={(e: React.MouseEvent<HTMLAnchorElement>) => { (e.currentTarget.firstChild as HTMLElement).style.borderColor = 'hsl(var(--border-hairline))'; (e.currentTarget.children[1] as HTMLElement).style.color = 'hsl(var(--text-strong))'; }}><span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', aspectRatio: '3 / 2', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', background: 'var(--foto-sahne-zemin)', overflow: 'hidden', transition: 'border-color var(--hareket-hizli) var(--hareket-egri)' }}>{t.foto ? <MedyaImg src={t.foto} alt="" loading="lazy" style={{ maxWidth: '82%', maxHeight: '86%', objectFit: 'contain', mixBlendMode: 'multiply' }} /> : null}</span><span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.3, overflowWrap: 'anywhere', transition: 'color var(--hareket-hizli) var(--hareket-egri)' }}>{t.ad}</span><span style={{ marginTop: 'calc(-1 * var(--bosluk-4))', fontSize: 'var(--size-caption)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-body))' }}>{n(t.model)}</span></a>)}</div>; /* 11-17b ara kademe: başlık + kendi türleri (Aksesuarlar › Elektrik / Mekanik) */ return G.kademe && G.kademe.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-20)' }}>{G.kademe.map((m) => <section key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)' }}><h4 style={{ margin: 0, display: 'flex', alignItems: 'baseline', gap: 'var(--bosluk-8)', fontSize: 'var(--size-body)', fontWeight: 700, color: 'hsl(var(--text-strong))' }}>{m.ad}<span style={{ fontSize: 'var(--size-caption)', fontWeight: 500, color: 'hsl(var(--text-body))' }}>{M((Number(m.model) === 1 && metin?.['ds.n-model-1'] ? 'ds.n-model-1' : 'ds.n-model'), { n: Number(m.model || 0).toLocaleString(yerel) })}</span></h4>{TK((G.turler || []).filter((t) => (m.turIds || []).includes(t.id)))}</section>)}</div> : TK(G.turler || []); })()} {/* Recep 10-30 S5 Öneri: türler fotoğraflı kutu + sayı (önceki "yalnız ad" kararı Recep'in S5 tercihiyle değişti) */}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0, minHeight: 0, overflowY: 'auto', scrollbarWidth: 'thin', scrollbarColor: 'hsl(var(--border-control)) transparent', overflowX: 'hidden', background: 'hsl(var(--surface-subtle))', borderRadius: 'var(--radius-kart)', padding: 'var(--bosluk-14)' }}>
          <span style={etk}>{M('ds.mega-kisa-yol')}</span>
          {kisaYollar.map((y, i) => <a key={i} href={y.href || '#'} onClick={git(y.onClick)} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minHeight: 'var(--hedef-min)', justifyContent: 'center', padding: 'var(--bosluk-8) var(--bosluk-10)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', textDecoration: 'none' }}><b style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{y.ad} →</b>{y.alt ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.35, color: 'hsl(var(--text-body))' }}>{y.alt}</span> : null}</a>)}
          {(() => { const SB = (typeof sonBakilan === 'function' ? sonBakilan() : sonBakilan) || []; void sonT; return SB.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', marginTop: 'var(--bosluk-8)' }}><span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}><span style={etk}>{M('ds.son-baktiklariniz')}</span>{sonTemizle ? <button data-ds-ozel="baglanti" type="button" onClick={() => { sonTemizle(); setSonT((x) => x + 1); }} style={{ border: 0, background: 'transparent', padding: 0, minHeight: '32px', font: 'inherit', fontSize: 'var(--size-caption)', color: 'hsl(var(--primary-navy))', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>{M('t.temizle')}</button> : null}</span>{SB.map((u) => <a key={u.sku} href={u.href || '#'} onClick={git(u.onClick)} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', minHeight: '52px', padding: 'var(--bosluk-6) var(--bosluk-8)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', textDecoration: 'none' }}><span style={{ flex: 'none', width: '40px', height: '40px', borderRadius: 'var(--radius-kucuk)', background: 'var(--foto-sahne-zemin)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{u.foto ? <MedyaImg src={u.foto} alt="" loading="lazy" style={{ maxWidth: '90%', maxHeight: '90%', objectFit: 'contain', mixBlendMode: 'multiply' }} /> : null}</span><span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}><b style={{ fontSize: 'var(--size-caption)', fontWeight: 600, lineHeight: 1.3, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{u.ad}</b><span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{u.sku}</span></span></a>)}</div> : null; })() /* Recep 10-30: kısa yolların altında son baktıklarınız (S5); kayıt boşsa yok */}
          {tumu ? <a href={tumu.href || '#'} onClick={git(tumu.onClick)} style={{ marginTop: 'auto', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', fontSize: 'var(--size-body-small)', fontWeight: 600, color: 'hsl(var(--primary-navy))', textDecoration: 'none' }}>{tumu.ad}</a> : null}
        </div>
      </div> : null}
    </div>
  );
}
