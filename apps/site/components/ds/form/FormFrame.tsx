'use client';

import React from 'react';
import { Card } from '../surface/Card';
import { Button } from '../button/Button';
import { VerdictBox } from '../surface/VerdictBox';
import { SummaryCard } from './SummaryCard';
import { FormOzetCtx } from './alanHata';
import type { SummaryCardOzet } from './SummaryCard';

/* İlk hatalı alana git (S2 · 11-26, tek yer): kök içindeki ilk aria-invalid alan görünmüyorsa kaydırılır (üstte kabuk başlığı, altta mobil eylem çubuğu payı), odak ona verilir. FormFrame İleri'den ve QuotePanel Gönder'den sonra çağrılır. */
export function ilkHata(kok: Element | null | undefined, ust = 96, alt = 180) { setTimeout(() => { try { if (!kok) return; const W = window as unknown as Window & { VHBolumeKaydir?: (el: Element) => void }; const el = kok.querySelector<HTMLElement>('[aria-invalid]:not([aria-invalid="false"])') /* hata yazı olarak verilince aria-invalid yazıyı taşır */; if (!el) { const al = kok.querySelector<HTMLElement>('[role="alert"],[data-ayar-hata]'); if (!al) return; const r0 = al.getBoundingClientRect(); if (r0.top < ust || r0.bottom > window.innerHeight - alt) { if (W.VHBolumeKaydir) W.VHBolumeKaydir(al); else window.scrollTo({ top: r0.top + window.scrollY - ust - 16, behavior: 'smooth' }); } if (!al.hasAttribute('tabindex')) al.setAttribute('tabindex', '-1'); al.focus({ preventScroll: true }); return; } /* 11-26: alan işaretlenmemişse (Ödeme teslim şekli) eksik kutusuna */ const g = el.matches('input,select,textarea,button') ? el : el.querySelector<HTMLElement>('input,select,textarea,button') || el; const b = g.getBoundingClientRect(), sk = (() => { let p = g.parentElement; while (p && p !== document.body) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p; p = p.parentElement; } return null; })(); if (sk) { const r = sk.getBoundingClientRect(); if (b.top < r.top + 16 || b.bottom > r.bottom - 16) sk.scrollTo({ top: sk.scrollTop + b.top - r.top - 24, behavior: 'smooth' }); } else if (b.top < ust || b.bottom > window.innerHeight - alt) { if (W.VHBolumeKaydir) W.VHBolumeKaydir(g); else window.scrollTo({ top: b.top + window.scrollY - ust - 16, behavior: 'smooth' }); } /* 11-28 TSR-94 sınıfı: pencere kaydırması ortak yardımcıdan (yapışık üst bandı ölçer); 96 px yalnız "görünüyor mu" sınaması ve yardımcı yoksa yedek */ if (g.focus) g.focus({ preventScroll: true }); } catch {} }, 80); }

/* FormAdimlar — adım göstergesi (şerit + numara + ad); FormFrame ve QuotePanel ortak. */
export interface FormFrameAdim {
  ad: string;
  /** Geçilen adımın altında tek satır özet. */
  ozet?: string;
  durum: 'bitti' | 'simdi' | 'sonra';
  /** Geçilen adıma dönüş. */
  onClick?: () => void;
}
export type FormFrameOzet = SummaryCardOzet;
export interface FormFrameProps {
  adimlar?: FormFrameAdim[];
  /** Adım listesinin erişilebilir adı. */
  adimlarEtiket?: string;
  /** Adım çubuğunun altında tek satır: "Bu adımdaki alanların hepsi zorunlu; isteğe bağlılar Ek bilgiler'de." (zorunlu alan başına yazılmaz) */
  not?: string;
  children?: React.ReactNode;
  ozet?: FormFrameOzet;
  geri?: { ad: string; onClick: () => void } | null;
  /** Asıl düğme her adımda dolu (Button ana). son: son adım (Gönder). kalan: "2 zorunlu alan kaldı". */
  ileri?: { ad: string; onClick: (e?: React.MouseEvent) => void; son?: boolean; kalan?: string; /** Pasif çizilir (henüz açık değil, gönderim sürüyor): tıklanmaz. */ disabled?: boolean };
  /** "Baştan başla": yanıtları siler, 1. adıma döner. gorunur false → gizli (henüz yanıt yokken). */
  sifirla?: { ad: string; onClick: () => void; gorunur?: boolean;
    /** Verilirse önce sorar: "Girdikleriniz silinsin mi?" · Evet, sil · Vazgeç. */
    onay?: { soru: string; evet: string; vazgec: string } };
  hata?: { baslik: string; metin: string } | null;
  mobil?: boolean;
  dil?: 'TR' | 'EN';
  style?: React.CSSProperties;
}
export function FormAdimlar({ adimlar = [], adimlarEtiket, mobil = false, dil = 'TR' }: Pick<FormFrameProps, 'adimlar' | 'adimlarEtiket' | 'mobil' | 'dil'>) {
  if (!adimlar.length) return null;
  const lang = String(dil).toUpperCase() === 'EN' ? 'en' : 'tr', ust: React.CSSProperties = { fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' };
  return (
    <ol aria-label={adimlarEtiket} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(' + adimlar.length + ', minmax(0,1fr))', gap: 'var(--bosluk-8)' }}>
      {adimlar.map((a, i) => { const on = a.durum === 'simdi', bitti = a.durum === 'bitti'; return (
        <li key={i} style={{ minWidth: 0 }}>
          <button type="button" onClick={bitti && a.onClick ? a.onClick : undefined} aria-current={on ? 'step' : undefined} aria-disabled={!(bitti && a.onClick) || undefined} style={{ position: 'relative', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 'var(--bosluk-8)', padding: 0, border: 0, background: 'transparent', font: 'inherit', textAlign: 'left', cursor: bitti ? 'pointer' : 'default', color: 'hsl(var(--text-strong))' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', minHeight: '100%', transform: 'translateY(-50%)' }}></span>
            <span style={{ height: 'var(--bosluk-4)', borderRadius: 'var(--bosluk-2)', background: bitti ? 'hsl(var(--brand-cyan-ink))' : on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-row))' }}></span>
            <span style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--bosluk-8)', minWidth: 0 }}>
              <span lang={lang} style={{ ...ust, flex: 'none', fontVariantNumeric: 'tabular-nums', color: bitti ? 'hsl(var(--brand-cyan-ink))' : on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-muted))' }}>{bitti ? '✓' : String(i + 1).padStart(2, '0')}</span>
              {!mobil || on ? <span style={{ flex: '1 1 auto', minWidth: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.3, color: on || bitti ? 'hsl(var(--text-strong))' : 'hsl(var(--text-muted))', textWrap: 'balance' }} title={a.ad}>{a.ad}</span> : null}
            </span>
            {a.ozet && bitti && !mobil ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.ozet}</span> : null}
          </button>
        </li>
      ); })}
    </ol>
  );
}

/* FormFrame — çok adımlı formların tek çerçevesi (Form çerçevesi · 10-27): teklif, hesap, iletişim, ödeme.
 * Sol: form kartı — adım çubuğu (ince ilerleme şeritleri + numara + ad; geçilen adımın özeti altında, basınca döner) · adım içeriği (children) · eksik uyarısı · alt çubuk (Geri · kalan zorunlu sayısı · İleri/Gönder).
 * İçerik sütunu --form-sutun, alan aralığı --form-aralik, kart dolgusu --space-block. Sağ: özet kartı (sticky). Mobilde tek sütun, özet üstte daralan kutu.
 * Mobil (Recep 10-27, uygulama gibi): kart yok; üstte ince şeritler + "2 / 3 · Adım adı"; özet daralan kutu; altta yapışkan eylem çubuğu (‹ Geri kare + İleri tam genişlik, alt sekme çubuğunun üstünde).
 * Kural: İleri her zaman basılır; eksik varsa çağıran hata verir (VHForm.eksik), çerçeve gösterir. Her adımda asıl düğme dolu (Button ana), masaüstü ve mobil aynı (11-10). */
export function FormFrame({ adimlar = [], adimlarEtiket, not, ozet, geri, ileri, sifirla, hata, mobil = false, dil = 'TR', children, style }: FormFrameProps) {
  /* Kap genişliği (tablet bandı · doğrulama 10-27): iki sütun yalnız form sütunu + özet sığınca; değilse tek sütun, özet üstte (mobilde daralan, tablette açık). */
  const kokR = React.useRef<HTMLDivElement>(null), [gen, setGen] = React.useState(0), [silSor, setSilSor] = React.useState(false);
  const ileriBas = ileri && ileri.onClick ? (e: React.MouseEvent) => { ileri.onClick(e); ilkHata(kokR.current); } : undefined; /* S2 11-26: eksik varsa ilk hatalı alana kaydır + odak (her form, tek yer) */
  /* Baştan başla (11-10 Recep inceleme): onay metni verilirse önce sorar — yanlışlıkla basınca girilenler silinmesin. */
  const silBas = () => { if (sifirla && sifirla.onay && !silSor) { setSilSor(true); return; } setSilSor(false); if (sifirla) sifirla.onClick(); };
  const silEl = sifirla && sifirla.gorunur !== false ? (silSor && sifirla.onay ? <span role="alert" style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-4) var(--bosluk-8)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-strong))' }}>{sifirla.onay.soru}<Button tur="baglanti" onClick={silBas}>{sifirla.onay.evet}</Button><Button tur="baglanti" onClick={() => setSilSor(false)}>{sifirla.onay.vazgec}</Button></span> : <Button tur="baglanti" onClick={silBas}>{sifirla.ad}</Button>) : null;
  React.useLayoutEffect(() => { const el = kokR.current; if (!el) return; const olc = () => setGen(el.getBoundingClientRect().width); olc(); /* ilk boyamadan önce ölç; RO her çerçevede gelmeyebilir (doğrulama 10-27) */ window.addEventListener('resize', olc); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(olc) : null; if (ro) ro.observe(el); return () => { window.removeEventListener('resize', olc); if (ro) ro.disconnect(); }; }, []);
  const ESIK = 1068; /* --form-sutun 640 + 2 × --space-block 30 + ara 24 + özet 340 */
  const tek = mobil || (gen > 0 && gen < ESIK);
  const lang = String(dil).toUpperCase() === 'EN' ? 'en' : 'tr';
  const ust: React.CSSProperties = { fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' };
  const si = adimlar.findIndex((a) => a.durum === 'simdi');
  /* Mobil (uygulama gibi · Recep 10-27): ince ilerleme şeritleri + tek satır "2 / 3 · Mahal" (geçilen adım şeride basınca döner); Baştan başla sağda küçük bağlantı. */
  const adimMob = adimlar.length ? (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
      <ol aria-label={adimlarEtiket} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(' + adimlar.length + ', minmax(0,1fr))', gap: 'var(--bosluk-4)' }}>{adimlar.map((a, i) => { const on = a.durum === 'simdi', bitti = a.durum === 'bitti'; return <li key={i}><button type="button" onClick={bitti && a.onClick ? a.onClick : undefined} aria-current={on ? 'step' : undefined} aria-disabled={!(bitti && a.onClick) || undefined} /* 11-06: geçilmemiş adım basılmaz (masaüstüyle aynı) */ aria-label={a.ad} style={{ display: 'block', width: '100%', height: 'var(--hedef-min)', padding: 'var(--bosluk-20) 0', margin: 'calc((var(--simge-20) - var(--hedef-min)) / 2) 0' /* 11-03: basma alanı 44 px, görünen çubuk ve yerleşim aynı */, boxSizing: 'border-box', border: 0, background: 'transparent', cursor: bitti ? 'pointer' : 'default' }}><span style={{ display: 'block', height: 'var(--bosluk-4)', borderRadius: 'var(--bosluk-2)', background: bitti ? 'hsl(var(--brand-cyan-ink))' : on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-row))' }}></span></button></li>; })}</ol>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--bosluk-10)' }}><span lang={lang} style={{ ...ust, flex: 'none', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--primary-navy))' }}>{(si + 1) + ' / ' + adimlar.length}</span><span style={{ flex: '1 1 auto', minWidth: 0, fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-h3)', fontWeight: 'var(--weight-baslik)', lineHeight: 1.25, textWrap: 'pretty' }}>{si >= 0 ? adimlar[si]?.ad : ''}</span>{silEl ? <span style={{ marginLeft: 'auto' }}>{silEl}</span> : null}</div>
    </div>
  ) : null;
  /* Mobil alt eylem çubuğu: ekranın altında yapışkan (alt sekme çubuğunun üstünde), ‹ Geri kare + İleri tam genişlik. */
  const cubukMob = (
    <div style={{ position: 'sticky', bottom: 0, zIndex: 20, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', margin: '0 calc(-1 * var(--space-page-mobile))', padding: 'var(--bosluk-10) var(--space-page-mobile) calc(88px + env(safe-area-inset-bottom, 0px))' /* zemin ekranın dibine kadar: alt sekme çubuğuyla arada boşluk yok (doğrulama 10-27) */, background: 'hsl(var(--surface-page) / 0.94)', backdropFilter: 'blur(var(--bosluk-12))', WebkitBackdropFilter: 'blur(var(--bosluk-12))', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
      {ileri && ileri.kalan ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', textAlign: 'center' }}>{ileri.kalan}</span> : null}
      <div style={{ display: 'flex', gap: 'var(--bosluk-8)' }}>{geri ? <Button tur="cerceveli" onClick={geri.onClick} aria-label={geri.ad} style={{ flex: 'none', width: 'var(--kontrol-52)', padding: 0 }}>‹</Button> : null}{ileri ? <Button tur="ana" tam onClick={ileriBas} disabled={ileri.disabled === true} style={{ flex: 1 }}>{ileri.ad}</Button> : null}</div>
    </div>
  );
  const adimGos = <FormAdimlar adimlar={adimlar} adimlarEtiket={adimlarEtiket} mobil={mobil} dil={dil} />; /* adım göstergesi ortak (11-23: QuotePanel de kullanır) */
  const cubuk = (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-12) var(--bosluk-16)', paddingTop: 'var(--form-aralik)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))' }}>
      {geri ? <Button tur="sade" onClick={geri.onClick}>{geri.ad}</Button> : null}
      {silEl /* Baştan başla: bütün yanıtları siler, 1. adıma döner (Recep 10-27) */}
      <span style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 'var(--bosluk-12) var(--bosluk-16)' }}>
        {ileri && ileri.kalan ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}>{ileri.kalan}</span> : null}
        {ileri ? <Button tur="ana" onClick={ileriBas} disabled={ileri.disabled === true}>{ileri.ad}</Button> : null /* 11-10 Recep inceleme: asıl düğme her adımda dolu (mobille aynı) */}
      </span>
    </div>
  );
  const oz = ozet ? <SummaryCard ozet={ozet} daralir={mobil} yapiskan={!tek} dil={dil} /> : null; /* özet kartı tek parça: SummaryCard */
  if (mobil) return (
    <div ref={kokR} data-vh-form-cerceve="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      {adimMob}
      {oz}
      {not ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{String(not).split('*').map((p, i, L) => <React.Fragment key={i}>{p}{i < L.length - 1 ? <span aria-hidden="true" style={{ color: 'hsl(var(--field-required))', fontWeight: 700 }}>*</span> : null}</React.Fragment>)}</span> : null}
      <FormOzetCtx.Provider value={!!hata}>{children}</FormOzetCtx.Provider>
      {hata ? <VerdictBox hal="yetmez" etiket={hata.baslik} dil={dil}>{hata.metin}</VerdictBox> : null}
      {geri || ileri ? cubukMob : null /* TSR-162 DS-14: eylemi olmayan form (gönderim ucu yokken Destek) boş yapışkan çubuk ve alt boşluk çizmez */}
    </div>
  ); /* mobil: kart yok, sayfa akışı (uygulama gibi) */
  return (
    <div ref={kokR} data-vh-form-cerceve="" style={{ display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : tek || !oz ? 'minmax(0, calc(var(--form-sutun) + 2 * var(--space-block)))' : 'minmax(0, calc(var(--form-sutun) + 2 * var(--space-block))) 340px' /* kart her durumda form sütunu kadar: özet yokken de geniş ekranda boş kart alanı kalmaz (Recep 10-27) */, gap: tek ? '16px' : '24px', alignItems: 'start', justifyContent: 'start', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style }}>
      {tek ? oz : null}
      <Card dolgu={mobil ? 'var(--space-card-loose)' : 'var(--space-block)'} style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)', maxWidth: 'var(--form-sutun)', minWidth: 0 }}>
          {adimGos}
          {not ? <span style={{ marginBottom: 'calc(var(--form-aralik) * -0.5)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{String(not).split('*').map((p, i, L) => <React.Fragment key={i}>{p}{i < L.length - 1 ? <span aria-hidden="true" style={{ color: 'hsl(var(--field-required))', fontWeight: 700 }}>*</span> : null}</React.Fragment>)}</span> : null /* nottaki * alan etiketindekiyle aynı (--field-required, 700) — Recep 10-27 */}
          <FormOzetCtx.Provider value={!!hata}>{children}</FormOzetCtx.Provider>
          {hata ? <VerdictBox hal="yetmez" etiket={hata.baslik} dil={dil}>{hata.metin}</VerdictBox> : null}
          {geri || ileri || silEl ? cubuk : null /* TSR-162 DS-14: eylemsiz formda kartın altında boş çizgi çıkmaz */}
        </div>
      </Card>
      {tek ? null : oz}
    </div>
  );
}
