'use client'

import React from 'react';
import { Button } from '../button/Button';
import { kaydirmaKilit } from './KiyasBaglam';

export interface FullMenuBag {
  /** Alt başlıklar: satır basınca altında açılır (çatı başlığı · Havalandırma Atölyesi). */
  alti?: Array<{ ad: string; alt?: string; href?: string; onClick?: (e: React.MouseEvent) => void }>; ad: string; alt?: string; href?: string; onClick?: (e: React.MouseEvent) => void; }
export interface FullMenuGrup { id: string; ad: string; foto?: string; href?: string; onClick?: (e: React.MouseEvent) => void; }
export interface FullMenuProps {
  /** Mobil: alt bilgi yerine menünün altında bağlantı grupları (Yardım · Yasal), iki sütun. */
  altBaglantilar?: Array<{ b: string; l: Array<{ ad: string; href?: string; onClick?: (e: React.MouseEvent) => void }> }>;
  /** Hızlı iletişim (Beni arayın / WhatsApp): menünün üstünde iki kutu. */
  iletisim?: { tel?: string; whatsapp?: string; eposta?: string };
  acik?: boolean;
  onKapat?: () => void;
  mobil?: boolean;
  dil?: 'TR' | 'EN';
  /** Koyu zemin logosu. */
  logo?: string;
  baglantilar?: FullMenuBag[];
  gruplar?: FullMenuGrup[];
  onDil?: (d: 'TR' | 'EN') => void;
  onTeklif?: () => void;
  /** Açılım dairesinin merkezi (CSS konum). Varsayılan menü düğmesinin yeri. */
  kaynak?: string;
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}

/* FullMenu — tam ekran menü (☰). Kaynak: DESIGN-MENU paket-B/Tam Ekran Menu.dc.html (güncel, 10-23); ShellBand "Tam ekran menü" sözleşmesi.
 * Petrol zemin (--primary-navy), menü düğmesinden daire açılımı (clip-path 650 ms), satırlar sırayla yükselir (400 ms, 60 ms ara). Hareketi azalt'ta anında.
 * Masaüstü iki sütun: SİTE GEZİNTİSİ (numaralı büyük satırlar) · ÜRÜN GRUPLARI (küçük foto + ad).
 * Mobil (Recep 10-27: menü tam site haritası kalır, kısalır): önce ÜRÜN GRUPLARI (56 px satır, küçük foto + ad ›) · sonra MENÜ (52 px satır, numarasız, alt yazısız) · Bize ulaşın · dil + Teklif iste. Altta dil + "Teklif iste".
 * Esc ve "Kapat ✕" kapatır; seçim yapılınca kapanır. Yazılar metin'den (js.*), gruplar ve bağlantılar çağırandan (veri). */
export function FullMenu({ altBaglantilar, acik = false, onKapat, mobil = false, dil = 'TR', logo, baglantilar = [], gruplar = [], onDil, onTeklif, metin, kaynak: kaynakIstek, style }: FullMenuProps) {
  /* 11-24 OPS tur4 18: açılış merkezi ☰ düğmesinin gerçek yerinden (pano kenardan içeride; sabit 60/37 telefonda 34 px soldaydı) */
  const [kaynakOl, setKaynakOl] = React.useState<string | null>(null);
  React.useLayoutEffect(() => { if (kaynakIstek) return; /* 11-24 OPS tur6 6: merkez kapalıyken de ölçülür; açılışın ilk karesi de ☰'dan çıkar */ try { const b = [...document.querySelectorAll<HTMLButtonElement>('header button[aria-expanded], header button')].find((x) => /men[üu]/i.test((x.getAttribute('aria-label') || '') + x.textContent) && x.offsetParent); const p = dR.current && dR.current.parentElement; if (b && p) { const r = b.getBoundingClientRect(), q = p.getBoundingClientRect(); setKaynakOl(Math.round(r.left + r.width / 2 - q.left) + 'px ' + Math.round(r.top + r.height / 2 - q.top) + 'px'); } } catch {} }, [acik, mobil, kaynakIstek]);
  React.useEffect(() => { if (kaynakIstek) return; const z = setTimeout(() => { try { const b = [...document.querySelectorAll<HTMLButtonElement>('header button')].find((x) => /men[üu]/i.test((x.getAttribute('aria-label') || '') + x.textContent) && x.offsetParent); const p = dR.current && dR.current.parentElement; if (b && p) { const r = b.getBoundingClientRect(), q = p.getBoundingClientRect(); setKaynakOl(Math.round(r.left + r.width / 2 - q.left) + 'px ' + Math.round(r.top + r.height / 2 - q.top) + 'px'); } } catch {} }, 300); return () => clearTimeout(z); }, [mobil, kaynakIstek]);
  const kaynak = kaynakIstek || kaynakOl || 'calc(100% - 60px) 37px';
  const M = (k: string) => { const s = metin && metin[k]; return s == null ? (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */ : s; };
  const az = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dR = React.useRef<HTMLDivElement>(null);
  /* 11-23 Recep: açılış düğmeden görünür biçimde doğsun, kapanış düğmeye dönsün, zarif olsun. Daire yarıçapı ekranı tam örtecek kadar (düğmeden en uzak köşe); 3000 px'te açılışın görünen kısmı bir anda bitiyordu. Açılış 520 ms, kapanış 420 ms, aynı yumuşak eğri. Satırlar 200 ms'den sonra 40 ms arayla, en çok 8 satır bekler. */
  const sure = acik ? 640 : 420 /* 11-24 Recep: açılış 'zang' diye oluyordu (ölçüm: ilk 80 ms'de yarıçapın %73'ü). Açılış 760 ms, yavaş başlayıp yayılan eğri; kapanış aynı kaldı (beğenildi). */, ar = (() => { try { const W = Math.min(window.innerWidth, 1440), H = window.innerHeight; return Math.ceil(Math.hypot(W, mobil ? H : Math.min(H, 760))) + 24; /* panel boyu en çok 760 */ } catch { return 1800; } })();
  const onKapatR = React.useRef(onKapat); React.useEffect(() => { onKapatR.current = onKapat; }); /* son onKapat; odak/kilit efekti her çizimde yeniden kurulmasın */
  /* 11-20 OPS görsel 1: açılınca odak menüye, Tab menü içinde döner, kapanınca açan düğmeye döner (Panel ile aynı düzen). */
  React.useEffect(() => { if (!acik) return; const once = document.activeElement as HTMLElement | null; const f = (e: KeyboardEvent) => { const kapat = onKapatR.current; if (e.key === 'Escape' && kapat) { kapat(); return; } if (e.key !== 'Tab' || !dR.current) return; const L = [...dR.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null); if (!L.length) return; const ilk = L[0]!, son = L[L.length - 1]!, ic = dR.current.contains(document.activeElement); if (e.shiftKey && (document.activeElement === ilk || !ic)) { e.preventDefault(); son.focus(); } else if (!e.shiftKey && (document.activeElement === son || !ic)) { e.preventDefault(); ilk.focus(); } }; window.addEventListener('keydown', f); const birak = kaydirmaKilit(); const z = setTimeout(() => dR.current && dR.current.focus({ preventScroll: true }), 0); return () => { clearTimeout(z); window.removeEventListener('keydown', f); birak(); if (once && once.focus && once.isConnected) once.focus({ preventScroll: true }); }; }, [acik]);
  /* TSR-105: gerçek adresli bağlantı gezinmeye bırakılır; yalnız yönlendirici (f) ya da boş "#" varsa engellenir. Menü her durumda kapanır. */
  const sec = (f?: (e: React.MouseEvent) => void) => (e: React.MouseEvent) => { if (f || e.currentTarget.getAttribute('href') === '#') e.preventDefault(); if (onKapat) onKapat(); if (f) f(e); };
  const gir = (i: number, t0: number) => (() => { const g = acik ? (t0 === 280 ? 360 : 420) + Math.min(i, 8) * 40 : 0; /* 11-24: satırlar daire yarıya yayılınca gelir */ return { opacity: acik ? 1 : 0, transform: acik ? 'none' : 'translateY(14px)', transition: az ? 'none' : 'opacity 320ms ' + g + 'ms, transform 320ms cubic-bezier(0.2,0.8,0.2,1) ' + g + 'ms' }; })();
  const cizgi = '1px solid hsl(var(--surface-dark-inset))', pad = mobil ? 'var(--space-page-mobile)' : 'var(--space-page)';
  const etiket = { fontFamily: 'var(--font-mono)', fontSize: 'var(--size-caption)', fontWeight: 600, letterSpacing: '0.08em', color: 'hsl(var(--text-on-dark-muted))' };
  const [ust, setUst] = React.useState<string | null>(null), [acB, setAcB] = React.useState<number | null>(null); /* alt başlıklı satır (alti) açık mı */
  /* 21 Aralık Recep kararı: prototipteki "Bize ulaşın" kutusu kanal verisi olmasa da görünür; panel kanalsız da Teklif ve Destek satırlarını taşır */
  const ulasEl = (<a href="#" onClick={(e: React.MouseEvent) => { e.preventDefault(); if (onKapat) onKapat(); window.dispatchEvent(new Event('vh-ulas-ac')); }} style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-14) var(--bosluk-16)', borderRadius: 'var(--bosluk-16)', background: 'hsl(var(--text-on-dark) / 0.1)', color: 'hsl(var(--text-on-dark))', textDecoration: 'none' }}><span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><b style={{ fontSize: 'var(--size-body)' }}>{M('ds.ulas-baslik')}</b><span style={{ fontSize: 'var(--size-caption)', opacity: 0.75 }}>{M('ds.ulas-kanallar')}</span></span><span aria-hidden="true">→</span></a>);
  return (
    <>{true ? <div aria-hidden="true" onClick={onKapat} style={{ position: 'fixed', inset: 0, zIndex: 69, background: 'hsl(var(--primary-navy) / 0.28)', opacity: acik ? 1 : 0, pointerEvents: acik ? 'auto' : 'none', transition: az ? 'none' : 'opacity ' + sure + 'ms ease' }}></div> : null /* 11-24 Recep: menü bütün sayfayı kaplamasın — masaüstünde sayfa arkada soluk görünür, tıklanınca kapanır */}
    <div data-koyu="" aria-hidden={!acik} style={{ position: 'fixed', top: mobil ? 'calc(var(--bosluk-8) + env(safe-area-inset-top, 0px))' : 'var(--bosluk-12)', left: '50%', transform: 'translateX(-50%)', width: mobil ? 'calc(100% - var(--bosluk-16))' : 'min(calc(100% - var(--bosluk-24)), var(--icerik-max))', height: mobil ? 'calc(100dvh - var(--bosluk-8) - var(--bosluk-64, 64px) - env(safe-area-inset-top, 0px))' : 'min(calc(100vh - var(--bosluk-24)), 760px)', borderRadius: 'var(--radius-kart-buyuk)', boxShadow: !acik ? 'none' : 'var(--shadow-overlay)' /* 11-24 Recep: telefonda da aynı mantık — kenarlardan 8 px içeride pano, altta sayfa şeridi görünür, dışarı dokununca kapanır */, zIndex: 70, pointerEvents: 'none', overflow: 'hidden', ...style }}>
      <div ref={dR} tabIndex={-1} role="dialog" aria-modal="true" aria-label={M(mobil ? 'js.MENÜ' : 'js.SİTE GEZİNTİSİ')} style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', overflowX: 'hidden', overflowY: 'auto', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', clipPath: 'circle(' + (acik ? ar + 'px' : '0px') + ' at ' + kaynak + ')', visibility: acik ? 'visible' : 'hidden', pointerEvents: acik ? 'auto' : 'none', transition: az ? 'none' : 'clip-path ' + sure + 'ms ' + (acik ? 'cubic-bezier(0.7,0,0.3,1)' : 'cubic-bezier(0.45,0,0.2,1)') + ', visibility 0s linear ' + (acik ? '0ms' : sure + 'ms') }}>
        <div style={{ flex: 'none', position: 'sticky', top: 0, zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-16)', padding: '0 ' + pad, minHeight: mobil ? '60px' : '74px', background: 'hsl(var(--primary-navy))', borderBottom: cizgi }}>
          {logo ? <img src={logo} alt="VentHub" style={{ height: mobil ? '26px' : '32px', width: 'auto', display: 'block' }} /> : <span></span>}
          <Button tur="kapat" koyuZemin onClick={onKapat} aria-label={M('js.Kapat')}>✕</Button>{/* 11-24 Recep: 'Kapat' yazısı yok, yalnız ✕ (ortak kapat düğmesi; üstüne gelince kiremit) */}
        </div>
        <div style={{ flex: 'none', display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'minmax(0,1fr) minmax(0,1fr)', gap: 'var(--bosluk-32) 72px', padding: (mobil ? '20px ' : '36px ') + pad + ' 8px' }}>
          {!mobil ? ulasEl : null}
          <nav aria-label={M(mobil ? 'js.MENÜ' : 'js.SİTE GEZİNTİSİ')} style={{ display: 'flex', flexDirection: 'column', order: mobil ? 2 : 0 }}>
            <span style={etiket}>{M(mobil ? 'js.MENÜ' : 'js.SİTE GEZİNTİSİ')}</span>
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'var(--bosluk-12)', borderTop: cizgi }}>
              {baglantilar.map((b, i) => (<React.Fragment key={i} /* 11-20 OPS ek3 1: ad sözlük yüklenirken boş; ad anahtar olunca 9 eş anahtar kalıyor, 7 boş satır sökülmüyordu */>
                <a href={b.href || '#'} aria-expanded={b.alti ? acB === i : undefined} onClick={b.alti ? (e: React.MouseEvent) => { e.preventDefault(); setAcB(acB === i ? null : i); } : sec(b.onClick)} onMouseEnter={() => !mobil && setUst('b' + i)} onMouseLeave={() => setUst(null)} style={{ boxSizing: 'content-box' /* prototip: alt sınır dolgu ve ayraç hariç */, display: 'flex', alignItems: 'center', gap: 'var(--bosluk-16)', minHeight: mobil ? '52px' : '72px', padding: mobil ? '4px 0' : '10px 0', paddingLeft: ust === 'b' + i ? '14px' : 0, borderBottom: cizgi, background: ust === 'b' + i ? 'hsl(var(--surface-dark-inset))' : 'transparent', color: 'inherit', textDecoration: 'none', ...gir(i, 280) }}>
                  {!mobil ? <span style={{ ...etiket, flex: 'none', width: 'var(--bosluk-28)' }}>{String(i + 1).padStart(2, '0')}</span> : null}
                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}><span style={{ fontSize: mobil ? 'var(--size-body)' : 'var(--size-menu-satir, 32px)', fontWeight: 600, letterSpacing: mobil ? 0 : '-0.02em', lineHeight: 1.15 }}>{b.ad}</span>{b.alt && !mobil ? <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.4, color: 'hsl(var(--text-on-dark-muted))' }}>{b.alt}</span> : null}</span>
                  <span aria-hidden="true" style={{ flex: 'none', paddingRight: 'var(--bosluk-8)', fontSize: 'var(--size-body)', transform: b.alti && acB === i ? 'rotate(90deg)' : 'none', transition: 'transform var(--hareket-normal) var(--hareket-egri)' }}>{b.alti ? '›' : '→'}</span>
                </a>
                {b.alti && acB === i ? <div style={{ display: 'flex', flexDirection: 'column', borderBottom: cizgi, paddingLeft: mobil ? 'var(--bosluk-14)' : 'calc(var(--bosluk-28) + var(--bosluk-16))' }}>{b.alti.map((c, j) => <a key={j + ':' + (c.ad || '')} href={c.href || '#'} onClick={sec(c.onClick)} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: 'var(--hedef-min)', padding: mobil ? '4px 0' : '8px 0', borderTop: j ? cizgi : 0, color: 'inherit', textDecoration: 'none' }}><span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}><span style={{ fontSize: mobil ? 'var(--size-body)' : 'var(--size-h3)', fontWeight: 600 }}>{c.ad}</span>{c.alt ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-on-dark-muted))' }}>{c.alt}</span> : null}</span><span aria-hidden="true" style={{ flex: 'none', paddingRight: 'var(--bosluk-8)' }}>→</span></a>)}</div> : null /* Recep 10-27: çatı başlığı (Havalandırma Atölyesi) basınca altı açılır */}
              </React.Fragment>))}
            </div>
          </nav>
          {gruplar.length ? (
            <nav aria-label={M('js.ÜRÜN GRUPLARI')} style={{ display: 'flex', flexDirection: 'column', order: mobil ? 1 : 0 }}>
              <span style={etiket}>{M('js.ÜRÜN GRUPLARI')}</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 0, marginTop: 'var(--bosluk-12)', borderTop: cizgi }}>
                {gruplar.map((g, i) => (
                  <a key={g.id} href={g.href || '#'} onClick={sec(g.onClick)} onMouseEnter={() => !mobil && setUst('g' + i)} onMouseLeave={() => setUst(null)} style={{ boxSizing: 'content-box', display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 'var(--bosluk-12)', minWidth: 0, minHeight: mobil ? '56px' : '72px', padding: mobil ? '6px 0' : '10px 12px 10px 0', border: 0, borderBottom: cizgi, borderRadius: 0, background: ust === 'g' + i ? 'hsl(var(--surface-dark-inset))' : 'transparent', color: 'inherit', textDecoration: 'none', ...gir(i, 420) }}>
                    {g.foto ? <span aria-hidden="true" style={{ flex: 'none', display: 'block', width: mobil ? '52px' : '72px', height: mobil ? '40px' : '54px', borderRadius: 'var(--radius-kucuk)', background: 'url("' + g.foto + '") center / contain no-repeat, var(--foto-sahne-zemin)' /* Recep 10-27: zemin gradyan olduğu için katman virgülle ayrılır (önceki yazım geçersizdi, fotoğraf görünmüyordu) */ }}></span> : null}
                    <span style={{ flex: 1, minWidth: 0, fontSize: mobil ? 'var(--size-body)' : 'var(--size-editorial)', fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.2 }}>{g.ad}</span>{mobil ? <span aria-hidden="true" style={{ flex: 'none', paddingRight: 'var(--bosluk-8)' }}>›</span> : null}
                  </a>
                ))}
              </div>
            </nav>
          ) : null}
        </div>
        {mobil ? <div style={{ flex: 'none', padding: 'var(--bosluk-16) ' + pad + ' 0', display: 'grid' }}>{ulasEl}</div> : null}
        {mobil && altBaglantilar && altBaglantilar.length ? <div style={{ flex: 'none', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 'var(--bosluk-16)', padding: 'var(--bosluk-24) ' + pad + ' 0', marginTop: 'var(--bosluk-8)' }}>{altBaglantilar.map((g, gi) => <nav key={gi} aria-label={g.b} style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}><span style={etiket}>{g.b}</span><div style={{ display: 'flex', flexDirection: 'column', marginTop: 'var(--bosluk-6)' }}>{(g.l || []).map((x, i) => <a key={i} href={x.href || '#'} onClick={sec(x.onClick)} style={{ display: 'flex', alignItems: 'center', minHeight: 'var(--kontrol-36, 36px)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-on-dark))', textDecoration: 'none', overflowWrap: 'anywhere' }}>{x.ad}</a>)}</div></nav>)}</div> : null /* Recep 10-27: mobilde alt bilgi yok; Yardım ve Yasal iki sütun, menü etiketiyle aynı başlık (yasal bağlantılar her zaman erişilebilir) */}
        <div style={{ flex: 'none', marginTop: 'auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12) var(--bosluk-24)', padding: 'var(--bosluk-20) ' + pad + ' 28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)' }}><span style={etiket}>{M('js.Dil')}</span><div role="group" aria-label={M('js.Dil')} style={{ display: 'flex', gap: 'var(--bosluk-4)' }}>{(['TR', 'EN'] as const).map((d) => { const on = String(dil).toUpperCase() === d; return <button key={d} type="button" aria-pressed={on} onClick={() => onDil && onDil(d)} style={{ minWidth: 'var(--kontrol-52)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', border: 'var(--cizgi-ince) solid hsl(var(--text-on-dark-muted))', borderRadius: 'var(--radius-dugme)', background: on ? 'hsl(var(--text-on-dark))' : 'transparent', color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-body)', fontWeight: 600, cursor: 'pointer' }}>{d}</button>; })}</div></div>
          {onTeklif ? <button data-ds-ozel="ozel" type="button" onClick={sec(onTeklif)} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-20)', border: 'var(--cizgi-ince) solid hsl(var(--text-on-dark))', borderRadius: 'var(--radius-dugme)', background: 'transparent', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-body)', fontWeight: 600, cursor: 'pointer' }}>{M('js.Teklif iste')}</button> : null}
        </div>
      </div>
    </div></>
  );
}
