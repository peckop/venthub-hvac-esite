'use client'

import React from 'react';

/* BottomTabBar — mobil alt sekme çubuğu (kabuk kararı 10-26; kaynak: DESIGN-MENU Kart Dili Akış v3, mobil alt çubuk). 64 px, beyaz, üstte 1 px hairline, 5 eşit sütun.
 * Sekme sırası aşağıda (Ada). Simge 22 + ad 11, aralık 3.
 * Seçili: ad 700 + üstte 2 px petrol çizgi (sütunun %22–78'i, köşe 1). Sepet/Teklif simgesinde sayı rozeti (sayac > 0).
 * Çizimler assets/icons/ui (venthub-ui-urunler/hesapla/yardim-22, kart-sepet-22, kart-teklif-22) ve brand/logo/venthub-isaret-lacivert ile birebir (DS kendi simgesini çizmez).
 * isaretSrc: Ana sayfa sekmesinin simgesi (kiracının marka işareti). Verilmezse VentHub işareti çizilir.
 * gizli=true: çubuk aşağı kayar (200 ms, 0.2,0,0,1). Kaynaktaki kural: aşağı kaydırırken gizlenir; yukarı kaydırınca, ilk 80 px'te ve sayfa dibinde görünür — çağıran hesaplar.
 * FloatingNav bu çubuğun ve taşan Teklif düğmesinin üstünde durur (alttan 96, AR-34); çubuk gizliyken FloatingNav alttan 16. */

export type AltSekme = 'urunler' | 'hesapla' | 'iletisim' | 'hesap' | 'liste' | 'sepet' | 'teklif' | 'anasayfa' | 'yardim';
export interface BottomTabBarProps {
  /** Ürünler sekmesinde rozet: seçili filtre sayısı (0 ise yok). */
  urunRozet?: number;
  /** Giriş yapan kullanıcının baş harfleri: Hesap sekmesinde simge yerine yuvarlak. */
  hesapHarf?: string;
  /** Ana sayfa sekmesi simgesi (kiracı marka işareti). */
  isaretSrc?: string;
  secili?: AltSekme;
  /** 'satis' → Sepet, 'teklif' → Teklif (ortadaki düğme). */
  kip?: 'satis' | 'teklif';
  /** Sepet/Teklif rozetindeki sayı. */
  sayac?: number;
  hrefs?: Partial<Record<AltSekme, string>>;
  onSec?: (s: AltSekme) => void;
  /** true: aşağı kayıp gizlenir (200 ms). */
  gizli?: boolean;
  /** true: ekrana sabit. false: akışta (kart önizlemesi). */
  sabit?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı. Eksik anahtar ⟦anahtar⟧ çizilir. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}

interface Simge { vb: string; sw: number; ic: React.ReactNode }
const S = (vb: string, sw: number, ic: React.ReactNode): Simge => ({ vb, sw, ic });
const SIM = {
  urunler: S('0 0 22 22', 1.5, <><rect x="4" y="4" width="6" height="6"></rect><circle cx="7" cy="7" r="0.9" fill="currentColor" stroke="none"></circle><rect x="12" y="4" width="6" height="6"></rect><circle cx="15" cy="7" r="0.9" fill="currentColor" stroke="none"></circle><rect x="4" y="12" width="6" height="6"></rect><circle cx="7" cy="15" r="0.9" fill="currentColor" stroke="none"></circle><rect x="12" y="12" width="6" height="6"></rect><circle cx="15" cy="15" r="0.9" fill="currentColor" stroke="none"></circle></>), /* noktalı (LevelIcon urunler ile aynı) */
  hesapla: S('0 0 22 22', 1.5, <><rect x="5" y="3.5" width="12" height="15"></rect><path d="M8 7h6M8 11h2M12 11h2M8 14.5h2M12 14.5h2"></path></>),
  sepet: S('0 0 24 24', 1.8, <><path d="M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.2"></path><circle cx="9.5" cy="19.5" r="1.3"></circle><circle cx="17" cy="19.5" r="1.3"></circle></>),
  teklif: S('-2 0 24 24', 1.7, <><path d="M5 5h10v15H5z"></path><path d="M8 9h4M8 12.5h4M8 16h2"></path></>),
  iletisim: S('0 0 24 24', 1.7, <><path d="M4 5.5h16v10H9l-4 3.5v-3.5H4z"></path><path d="M8 9.5h8M8 12.5h5"></path></>),
  hesap: S('0 0 24 24', 1.7, <><circle cx="12" cy="8.5" r="3.6"></circle><path d="M5 20c1.2-3.6 3.9-5.4 7-5.4s5.8 1.8 7 5.4"></path></>),
  yardim: S('0 0 22 22', 1.5, <><circle cx="11" cy="11" r="8"></circle><path d="M8.6 8.7c0-1.4 1.1-2.4 2.5-2.4s2.4.9 2.4 2.1c0 1.9-2.4 2-2.4 3.8"></path><path d="M11.1 15.2v.1"></path></>),
};
const ANAHTAR: Record<string, string> = { anasayfa: 'js.Ana sayfa', urunler: 'tx.e_urunler', hesapla: 't.hesapla', sepet: 't.sepet', teklif: 'tx.teklif', yardim: 't.yardim', hesap: 'ds.tab-hesap', iletisim: 'ds.tab-iletisim' };
/* Ada (Recep 10-27 · guidelines/mobil-kesif.html 1): yüzen ada — kenarlardan 12, alttan 12 + güvenli alan, köşe 24, yarı saydam + bulanık zemin, gölge.
 * Sekmeler (Recep 10-30): Ana sayfa · Ürünler (ürün menüsünü açar) · [ortada kiremit yuvarlak teklif/sepet, sayaçlı — onSec('liste') paneli açar] · Bize ulaşın · Hesap (Recep 10-27). Yardım Bize ulaşın panelinde.
 * gizli: aşağı kayar. ANAHTAR sözlükte (hesap: t.hesap). */
export function BottomTabBar({ urunRozet = 0, hesapHarf, isaretSrc, secili = 'urunler', kip = 'satis', sayac = 0, hrefs = {}, onSec, gizli = false, sabit = true, metin, style }: BottomTabBarProps) {
  const M = (k: string): string => { const s = metin && metin[k]; return s == null ? (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */ : s; };
  const orta = kip === 'teklif' ? 'teklif' : 'sepet';
  const sol: AltSekme[] = ['anasayfa', 'urunler'] /* Recep 10-30: Ana sayfa sekmesi geri geldi (kayıp hissi), Hesapla ürün menüsünün başında */, sag: AltSekme[] = ['iletisim', 'hesap']; /* Recep 10-27: solda bul/seç (Ürünler · Hesapla), ortada liste, sağda yardım/hesap (Bize ulaşın · Hesap). Ana sayfa sekmesi yok: logo aynı işi yapıyor. */
  const sekme = (k: AltSekme) => { const on = k === secili, s = SIM[k as keyof typeof SIM]; return (
    <a key={k} data-vh-ucus-hedef={k === 'urunler' ? 'urunler' : undefined} href={hrefs[k] || '#'} onClick={onSec ? (e) => { e.preventDefault(); onSec(k); } : undefined} aria-current={on ? 'page' : undefined} style={{ position: 'relative', minWidth: 0, minHeight: 'var(--hedef-min)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px', textDecoration: 'none', color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-body))', fontSize: 'var(--size-sekme)', lineHeight: 'normal' /* TSR-154: sekme 48 (28+3+17); preflight 1,5 etiketi 19,5 yapıyordu */, fontWeight: on ? 700 : 500 }}>
      <span style={{ position: 'relative', display: 'flex', padding: '3px var(--bosluk-12)', borderRadius: 'var(--bosluk-12)', background: on ? 'hsl(var(--p2-tint))' : 'transparent', transition: 'background var(--hareket-hizli) var(--hareket-egri)' }}>{k === 'urunler' && urunRozet > 0 ? <span aria-label={M('ds.filtrele-n')} style={{ position: 'absolute', top: '-4px', right: '2px', minWidth: '18px', height: '18px', padding: '0 5px', boxSizing: 'border-box', borderRadius: '9px', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-rozet)', fontWeight: 700, lineHeight: '18px', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{urunRozet}</span> : null /* seçili filtre sayısı (Recep 10-30: yüzen Filtrele yerine) */}{k === 'anasayfa' ? (isaretSrc ? <img src={isaretSrc} alt="" aria-hidden="true" style={{ width: 'var(--simge-22)', height: 'var(--simge-22)', display: 'block' }} /> : null) /* işaret dosyadan (§3); satır içi çizim yok */ : k === 'hesap' && hesapHarf ? <span aria-hidden="true" style={{ width: 'var(--simge-22)', height: 'var(--simge-22)', borderRadius: '50%', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--size-sekme)', fontWeight: 700 }}>{hesapHarf}</span> /* giriş yapınca baş harf (Recep 10-28) · 12-03 f-93 OPS: 11 → 13 px (--size-sekme, en küçük yazı kuralı) */ : <svg viewBox={s.vb} width="22" height="22" fill="none" aria-hidden="true" style={{ stroke: 'currentColor', strokeWidth: s.sw, strokeLinecap: 'round', strokeLinejoin: 'round' }}>{s.ic}</svg>}</span>
      <span style={{ maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{M(ANAHTAR[k] || 't.' + k)}</span>
    </a>); };
  return (
    <nav aria-label={M('ds.tab-menu')} style={{ position: sabit ? 'fixed' : 'relative', left: 'var(--bosluk-12)', right: 'var(--bosluk-12)', bottom: 'calc(var(--bosluk-12) + env(safe-area-inset-bottom, 0px))', zIndex: 49, height: 'var(--bosluk-64)', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr) var(--gorsel-72) minmax(0,1fr) minmax(0,1fr)', alignItems: 'center', borderRadius: 'var(--bosluk-24)', background: 'hsl(var(--surface-card) / 0.92)', backdropFilter: 'blur(var(--bosluk-14))', WebkitBackdropFilter: 'blur(var(--bosluk-14))', boxShadow: '0 var(--bosluk-10) 30px calc(-1 * var(--bosluk-10)) hsl(var(--primary-navy) / 0.35), 0 0 0 var(--cizgi-ince) hsl(var(--border-hairline))', fontFamily: 'var(--font-sans)', transform: gizli ? 'translateY(calc(100% + 24px))' : 'none', transition: 'transform var(--hareket-normal) var(--hareket-egri)', ...style }}>
      {sol.map(sekme)}
      <span style={{ display: 'flex', justifyContent: 'center' }}><button type="button" data-vh-ucus-hedef="teklif" onClick={() => onSec && onSec('liste')} aria-label={M(ANAHTAR[orta] ?? '')} style={{ position: 'relative', top: 'calc(-1 * var(--bosluk-14))', width: '58px', height: '58px', borderRadius: '29px', border: '3px solid hsl(var(--surface-card))', background: 'hsl(var(--action-terracotta-deep))', color: 'hsl(var(--text-on-dark))', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 var(--bosluk-10) var(--bosluk-20) calc(-1 * var(--bosluk-6)) hsl(var(--action-terracotta-deep) / 0.6)', cursor: 'pointer' }}><svg viewBox={SIM[orta].vb} width="24" height="24" fill="none" aria-hidden="true" style={{ stroke: 'currentColor', strokeWidth: SIM[orta].sw, strokeLinecap: 'round', strokeLinejoin: 'round' }}>{SIM[orta].ic}</svg>{sayac > 0 ? <span style={{ position: 'absolute', top: 'calc(-1 * var(--bosluk-6))', right: 'calc(-1 * var(--bosluk-6))', minWidth: 'var(--simge-22)', height: 'var(--simge-22)', padding: '0 var(--bosluk-6)', boxSizing: 'border-box', borderRadius: '11px', border: 'var(--cizgi-kalin) solid hsl(var(--surface-card))', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-rozet)', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' }}>{sayac}</span> : null}</button></span>
      {sag.map(sekme)}
    </nav>
  );
}
