'use client'

import React from 'react';
import { basaKaydir } from './basaKaydir';
import { ProductCard, type ProductCardProps } from '../listing/ProductCard';
import { SectionHeading } from '../content/SectionHeading';

/* NextSteps · Sırada ne var (Recep 11-23 "sayfa sonunda kullanıcı akıştan kopuyor"; seçim B, surec/sayfa-sonu-gorunum-2026-11-23.html).
 * Altbilgiden hemen önce, kenardan kenara açık petrol bant (--p2-tint): başlık + durum satırı ("Baktığınız: …") + sağda "↑ Başa dön",
 * altında yol kartları (ad + ne yaptığı bir satır; ilki çerçeveli vurgu), en altta öteki modeller (kart, tek satır) ya da öteki seriler/türler (satır).
 * Kiremit dolu düğme yok: sayfanın tek dolu kiremit düğmesi kapaktaki ana eylemdir. Veri tek yerde kurulur (VHKatalog.sonraki). */
export interface NextStepsProps {
  /** Düğme grubunun başlığı: "Sırada ne var?" */
  baslik: string;
  /** Durum satırı: "Baktığınız: CA 100 V0 D. Buradan devam edebilirsiniz." */
  durum?: string;
  /** "Başa dön" bağlantısının yazısı; verilmezse çizilmez. */
  basaDon?: string;
  /** Kart grubu başlığı: "CA V0: öteki modeller". */
  kartBaslik?: string;
  /** ProductCard props'u; masaüstü 4, mobil 2 gösterilir. (d.ts: gevşek nesne; ProductCardProps'a daraltıldı.) */
  kartlar?: ProductCardProps[];
  /** Satır grubu başlığı: "Kanal Tipi Fanlar: öteki seriler". */
  satirBaslik?: string;
  /** Öteki seriler. foto verilirse fotoğraflı kart (masaüstü 4, mobil 2 sütun), yoksa yazılı satır. */
  satirlar?: Array<{ ad: string; alt?: string; foto?: string; onClick?: () => void; href?: string }>;
  /** 2–3 yol kartı: ad + ne yaptığı (alt, bir satır). İlki vurgulu çerçeve. */
  eylemler?: Array<{ ad: string; alt?: string; onClick?: () => void; href?: string }>;
  mobil?: boolean;
}
/* Oge: href verilirse bağlantı (a), verilmezse düğme; görünüm aynı (bağlantı alt çizgisiz). */
function Oge({ href, onClick, style, children }: { href?: string; onClick?: () => void; style: React.CSSProperties; children: React.ReactNode }) {
  if (href) return <a data-ds-ozel="ozel" href={href} onClick={onClick} style={{ ...style, textDecoration: 'none' }}>{children}</a>;
  return <button data-ds-ozel="ozel" type="button" onClick={onClick} style={style}>{children}</button>;
}
export function NextSteps({ baslik, durum, basaDon, kartBaslik, kartlar = [], satirBaslik, satirlar = [], eylemler = [], mobil = false }: NextStepsProps) {
  /* Kart sayısı sütun sayısı kadar: tek satır, yarım satır kalmaz. Kancalar erken dönüşten önce. */
  const izR = React.useRef<HTMLDivElement>(null), [sutun, setSutun] = React.useState(mobil ? 2 : 4);
  React.useEffect(() => { const e = izR.current; if (!e || typeof ResizeObserver === 'undefined') return undefined; const olc = () => { const n = getComputedStyle(e).gridTemplateColumns.split(' ').filter((x) => x && x !== 'none').length; if (n) setSutun((s) => (s === n ? s : n)); }; olc(); const ro = new ResizeObserver(olc); ro.observe(e); return () => ro.disconnect(); }, [kartlar.length]);
  if (!kartlar.length && !satirlar.length && !eylemler.length) return null;
  const grup: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)' };
  const basa = (e: React.MouseEvent<HTMLButtonElement>) => basaKaydir(e && e.currentTarget);
  const yol = (e: NonNullable<NextStepsProps['eylemler']>[number], i: number) => (
    <Oge key={i} href={e.href} onClick={e.onClick} style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 'var(--bosluk-4)', minHeight: 'var(--hedef-min)', padding: mobil ? 'var(--bosluk-12) var(--bosluk-16)' : 'var(--bosluk-16) var(--bosluk-20)', background: 'hsl(var(--surface-card))', border: (i === 0 ? 'var(--cizgi-orta)' : 'var(--cizgi-ince)') + ' solid hsl(var(' + (i === 0 ? '--primary-navy' : '--border-row') + '))', borderRadius: 'var(--radius-kucuk)', font: 'inherit', color: 'hsl(var(--text-strong))', textAlign: 'left', cursor: 'pointer' }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--bosluk-8)', fontWeight: 'var(--weight-baslik)', fontSize: 'var(--size-body)' }}><span style={{ minWidth: 0 }}>{e.ad}</span><span aria-hidden="true" style={{ flex: 'none', color: 'hsl(var(--primary-navy))' }}>→</span></span>
      {e.alt ? <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.45, color: 'hsl(var(--text-body))' }}>{e.alt}</span> : null}
    </Oge>
  );

  return (
    <section data-vh-sonraki="" aria-label={baslik} style={{ display: 'flex', flexDirection: 'column', gap: mobil ? 'var(--bosluk-20)' : 'var(--bosluk-24)', padding: (mobil ? 'var(--bosluk-24)' : 'var(--bosluk-36, 36px)') + ' 0 ' + (mobil ? 'var(--bosluk-28, 28px)' : 'var(--bosluk-40)'), background: 'hsl(var(--p2-tint))', boxShadow: '0 0 0 100vmax hsl(var(--p2-tint))', clipPath: 'inset(0 -100vmax)' /* kenardan kenara bant; içerik 1440 kutuda kalır */ }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 'var(--bosluk-16)', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0 }}>
          <SectionHeading baslik={baslik} seviye={2} mobil={mobil} />
          {durum ? <p style={{ margin: 0, fontSize: 'var(--size-body)', color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{durum}</p> : null}
        </div>
        {basaDon ? <button data-ds-ozel="ozel" type="button" onClick={basa} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-4)', background: 'none', border: 0, font: 'inherit', fontWeight: 'var(--weight-baslik)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}><span aria-hidden="true">↑</span>{basaDon}</button> : null}
      </div>
      {eylemler.length ? <div style={{ display: 'grid', gridTemplateColumns: mobil ? '1fr' : 'repeat(' + Math.min(3, Math.max(eylemler.length, 2)) + ', minmax(0, 1fr))', gap: mobil ? 'var(--bosluk-8)' : 'var(--bosluk-16)' }}>{eylemler.map(yol)}</div> : null}
      {kartlar.length ? (
        <div data-vh-sonraki-kart="" style={grup}>
          <SectionHeading baslik={kartBaslik} seviye={3} mobil={mobil} />
          <div ref={izR} style={{ display: 'grid', gridTemplateColumns: mobil ? 'repeat(2, minmax(0, 1fr))' : 'var(--izgara-urun-karti)', gap: mobil ? 'var(--bosluk-10)' : 'var(--bosluk-16)' }}>
            {kartlar.slice(0, Math.min(sutun, 4)).map((k) => <ProductCard key={k.urun.sku} {...k} />)}
          </div>
        </div>
      ) : null}
      {satirlar.length ? (
        <div style={grup}>
          <SectionHeading baslik={satirBaslik} seviye={3} mobil={mobil} />
          <div style={{ display: 'grid', gridTemplateColumns: satirlar.some((s) => s.foto) ? (mobil ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))') : (mobil ? '1fr' : 'repeat(2, minmax(0, 1fr))'), gap: mobil ? 'var(--bosluk-8)' : 'var(--bosluk-12)' }}>
            {satirlar.map((s, i) => satirlar.some((x) => x.foto) ? (
              <Oge key={i} href={s.href} onClick={s.onClick} style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-8) var(--bosluk-8) var(--bosluk-12)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', borderRadius: 'var(--radius-kart)', font: 'inherit', color: 'hsl(var(--text-strong))', textAlign: 'left', cursor: 'pointer', minWidth: 0 }}>
                <span aria-hidden="true" style={{ display: 'block', aspectRatio: '4 / 3', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-page)) center / 78% no-repeat', backgroundImage: s.foto ? 'url(' + s.foto + ')' : 'none' }}></span>
                <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)', padding: '0 var(--bosluk-4)' }}><span style={{ fontWeight: 600, fontSize: 'var(--size-body)', minWidth: 0 }}>{s.ad} →</span><span style={{ flex: 'none', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{s.alt}</span></span>
              </Oge>
            ) /* 11-24 Recep: öteki seriler fotoğraflı kart ("sadece yazı ile yönlendirme çok basit"); fotoğraf yoksa eski satır */ : (
              <Oge key={i} href={s.href} onClick={s.onClick} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-12) var(--bosluk-16)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', borderRadius: 'var(--radius-kucuk)', font: 'inherit', color: 'hsl(var(--text-strong))', textAlign: 'left', cursor: 'pointer' }}>
                <span style={{ fontWeight: 600, fontSize: 'var(--size-body)', minWidth: 0 }}>{s.ad}</span>
                <span style={{ flex: 'none', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>{s.alt ? s.alt + ' ' : ''}→</span>
              </Oge>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
