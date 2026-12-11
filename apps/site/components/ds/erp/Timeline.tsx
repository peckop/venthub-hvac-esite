'use client'
import React from 'react';

/* Timeline — işin hayatı (Kayıt merkezi · gezinme kararı A · 11-04 · surec/gezinme-onerisi-2026-11-04.html › 3).
 * Bir kaydın belge zinciri tek şeritte: talep → teklif → sipariş → sevk → fatura → servis. Her adım: tamam (dolu nokta) · sirada (kiremit halka) · bos.
 * Adıma basınca o belge açılır (onClick). sonraki: şeridin üstünde petrol bant — sıradaki iş ve tek düğme. Yatayda sığmazsa kayar. Ürüne özgü bir şey bilmez. */
export interface TimelineStep { id: string; ad: string; alt?: string; durum: 'tamam' | 'sirada' | 'bos'; /** f-60 OPS-540: belge durum kodu (taslak, gonderildi…); verilirse açık adım durum renginde (tokens/durum-renk.css). */ durumKod?: string; onClick?: () => void }
export interface TimelineProps {
  adimlar: TimelineStep[];
  /** Sıradaki adım bandı: "Sıradaki adım:" + metin + tek düğme. */
  sonraki?: { etiket: string; metin: string; eylem?: { ad: string; onClick?: () => void; disabled?: boolean } };
  baslik?: string;
  alt?: string;
  mobil?: boolean;
  /** 'sik': belge aşama çubuğu (teklif, sipariş, irsaliye, fatura başlığı) — kart ve bant yok, tek satır ok adımlar. Varsayılan: işin hayatı kartı. */
  kip?: 'sik';
  style?: React.CSSProperties;
}
export function Timeline({ adimlar = [], sonraki, baslik, alt, mobil = false, kip, style }: TimelineProps) {
  const renk = (d: TimelineStep['durum']) => (d === 'tamam' ? 'hsl(var(--primary-navy))' : d === 'sirada' ? 'hsl(var(--sirada-renk, var(--action-terracotta-deep)))' : 'hsl(var(--border-hairline))');
  /* sik (11-05 · belge aşama çubuğu, ERP statusbar): kart ve bant yok; tek satır ok şeklinde adımlar. Geçilen: lacivert yazı + ✓ · şimdiki: dolu lacivert · gelecek: soluk. Yan durum (kayıp, süresi doldu) adım.ad ile verilir. */
  const gorG = typeof document !== 'undefined' && document.documentElement.dataset.gorsel === '2' /* 11-29 yeniden yapı C: yeni görünüm (önce tokens/panel.css) */;
  if (kip === 'sik') return (
    <ol data-erp-timeline="sik" aria-label={baslik} ref={(e) => { if (!e || e.scrollWidth <= e.clientWidth) return; const on = e.querySelector<HTMLElement>('[aria-current]'); if (on) e.scrollLeft = Math.max(0, on.offsetLeft - e.offsetLeft - 16); } /* 11-30 OPS (09): telefonda tek satır kayar; açık adım görünür yerde başlar */} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', rowGap: 'var(--bosluk-4)' /* 11-14 G2: zincir şeridi 5 halka; dar ekranda gizli kaydırma yerine alt satıra iner */, fontFamily: 'var(--font-sans)', ...style }}>
      {adimlar.map((a, i) => { const s = a.durum === 'sirada', t = a.durum === 'tamam', ok = 'var(--bosluk-10)', ilk = i === 0;
        const kutu: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 'var(--bosluk-6)', minHeight: 'var(--kontrol-32)', padding: '0 var(--bosluk-16) 0 ' + (ilk ? 'var(--bosluk-12)' : 'var(--bosluk-20)'), marginLeft: ilk ? 0 : 'calc(-1 * ' + ok + ' + 2px)', boxSizing: 'border-box', whiteSpace: 'nowrap', fontSize: 'var(--size-caption)', fontWeight: s ? 700 : 600, color: s ? 'hsl(var(--text-on-dark))' : t ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-body))', background: s ? 'hsl(var(--primary-navy))' : gorG ? 'hsl(var(--surface-card))' : 'hsl(var(--surface-subtle))', ...(gorG && !s ? { color: 'hsl(var(--text-strong))' } : {}), clipPath: 'polygon(0 0, calc(100% - ' + ok + ') 0, 100% 50%, calc(100% - ' + ok + ') 100%, 0 100%' + (ilk ? '' : ', ' + ok + ' 50%') + ')', borderRadius: ilk ? 'var(--radius-kucuk) 0 0 var(--radius-kucuk)' : 0, border: 0, fontFamily: 'inherit', cursor: a.onClick ? 'pointer' : 'default' };
        if (gorG) { const ok2 = 'var(--asama-ok, 8px)'; Object.assign(kutu, { minHeight: 'var(--asama-boy, 26px)', padding: ilk ? '0 var(--bosluk-14, 14px) 0 var(--bosluk-10)' : '0 var(--bosluk-14, 14px) 0 var(--bosluk-18, 18px)', marginLeft: ilk ? 0 : 'calc(-1 * ' + ok2 + ' + 2px)', background: s ? 'hsl(var(--asama-aktif, var(--durum-sari)))' : t ? 'hsl(var(--asama-tamam, 195 40% 86%))' : 'hsl(var(--surface-inset))', color: s ? 'hsl(var(--text-strong))' : t ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))', fontWeight: s || t ? 700 : 600, clipPath: 'polygon(0 0, calc(100% - ' + ok2 + ') 0, 100% 50%, calc(100% - ' + ok2 + ') 100%, 0 100%' + (ilk ? '' : ', ' + ok2 + ' 50%') + ')' }); } /* 12-01 d-18 kalıp 14 (.pt-asama-ok): 26 px, gömme zemin · tamam lacivert %14 · açık adım sarı; yazı koyu (beyaz yazı sarıda 4.5:1 tutmuyor), boy 13 (OPS-516 bekliyor) */
        if (s && a.durumKod) Object.assign(kutu, { background: 'var(--d, hsl(var(--primary-navy)))', color: 'var(--d-yazi, hsl(var(--text-on-dark)))' }) /* f-60 OPS-540: açık adım belge durum renginde ([data-durum] → --d, tokens/durum-renk.css); rozet, pano ve süzgeç noktasıyla aynı */;
        const ic = <>{t ? <span aria-hidden="true">✓</span> : null}{a.ad}{a.alt ? <span style={{ fontWeight: 400, opacity: s ? 1 : undefined }}>{' · ' + a.alt}</span> : null}</>;
        return <li key={a.id} aria-current={s ? 'step' : undefined} data-durum={s && a.durumKod ? a.durumKod : undefined} style={{ display: 'flex', zIndex: adimlar.length - i, ...(gorG ? { filter: 'drop-shadow(0 0 .6px hsl(var(--border-input))) drop-shadow(0 0 .6px hsl(var(--border-input)))' } : {}) /* her adım çerçeveli ok (görsel 01) */ }}>{a.onClick ? <button type="button" data-zincir-adim="" onClick={a.onClick} style={{ display: 'flex', alignItems: 'center', minHeight: 'var(--hedef-min)', marginBlock: 'calc((var(--kontrol-32) - var(--hedef-min)) / 2)', marginLeft: kutu.marginLeft, padding: 0, border: 0, background: 'transparent', font: 'inherit', cursor: 'pointer' }}><span style={{ ...kutu, marginLeft: 0 }}>{ic}</span></button> /* 11-30 OPS (09): basma 44, görünür ok 32 (clip-path iç öğede; düğmenin katmanı kesilmez) */ : <span style={kutu}>{ic}</span>}</li>; })}
    </ol>);
  return (
    <div data-erp-timeline="" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', ...style }}>
      {sonraki ? <div role="status" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-10) var(--bosluk-16)', padding: 'var(--bosluk-14) var(--bosluk-18)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))' }}>
        <p style={{ margin: 0, flex: '1 1 280px', minWidth: 0, fontSize: 'var(--size-body-small)', lineHeight: 1.5 }}><b>{sonraki.etiket}</b> {sonraki.metin}</p>
        {sonraki.eylem ? <button data-ds-ozel="ozel" type="button" onClick={sonraki.eylem.onClick} disabled={sonraki.eylem.disabled} style={{ flex: 'none', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-18)', border: 0, borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 700, cursor: sonraki.eylem.disabled ? 'default' : 'pointer', opacity: sonraki.eylem.disabled ? 0.7 : 1 }}>{sonraki.eylem.ad}</button> : null}
      </div> : null}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-16) var(--bosluk-18)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
        {baslik ? <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-4) var(--bosluk-12)' }}><b style={{ fontSize: 'var(--size-body)' }}>{baslik}</b>{alt ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{alt}</span> : null}</div> : null}
        <ol data-kaydir="" style={{ listStyle: 'none', margin: 0, padding: 'var(--bosluk-10) 0 var(--bosluk-4)', display: 'flex', overflowX: 'auto' }}>
          {adimlar.map((a) => { const c = renk(a.durum), ic = (
            <>
              <span aria-hidden="true" style={{ position: 'absolute', top: 'calc(-1 * var(--bosluk-8))', left: 'var(--bosluk-12)', width: 'var(--bosluk-14)', height: 'var(--bosluk-14)', boxSizing: 'border-box', borderRadius: '50%', border: 'var(--cizgi-kalin) solid ' + c, background: a.durum === 'tamam' ? c : 'hsl(var(--surface-card))' }}></span>
              <b style={{ fontSize: 'var(--size-body-small)', color: a.durum === 'bos' ? 'hsl(var(--text-body))' : 'hsl(var(--text-strong))' }}>{a.ad}</b>
              {a.alt ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{a.alt}</span> : null}
            </>);
            const kutu: React.CSSProperties = { position: 'relative', flex: '1 1 auto', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-14) var(--bosluk-12) var(--bosluk-6) var(--bosluk-14)', borderTop: 'var(--cizgi-kalin) solid ' + c, textAlign: 'left' };
            return <li key={a.id} aria-current={a.durum === 'sirada' ? 'step' : undefined} style={{ display: 'flex', flex: mobil ? '0 0 140px' : '1 0 120px', minWidth: 0 }}>{a.onClick ? <button data-ds-ozel="ozel" type="button" onClick={a.onClick} style={{ ...kutu, border: 0, borderTop: kutu.borderTop, background: 'transparent', fontFamily: 'inherit', cursor: 'pointer', width: '100%' }}>{ic}</button> : <div style={{ ...kutu, width: '100%' }}>{ic}</div>}</li>; })}
        </ol>
      </div>
    </div>
  );
}
