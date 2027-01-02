'use client'
import React from 'react';
import { AyarKalipCtx } from '../shell/ayarKalip';
import { AcKapaOk } from '../button/ExpandRow';
import { YardimIpucu } from '../form/FieldLabel';
import { OlcuBaglam } from '../shell/KiyasBaglam';

/* SectionHeading — sayfa bölümünün başlığı (h2); seviye={3} bölüm içi alt başlık (h3). Tek kaynak: sayfadaki ve bileşenlerdeki bütün bölüm başlıkları bunu kullanır (bileşen kararı 10-26).
 * Boy --size-h2 (24) / mobil --size-h2-mobil (20), Schibsted --weight-h1, -0.02em. İsteğe bağlı: üstte etiket (overline), altta tek satır açıklama, sağda sayı ya da bağlantı. */
/**
 * SectionHeading — sayfa bölümünün başlığı (h2). Bütün bölüm başlıklarının tek kaynağı. 24 / mobil 20.
 */
export interface SectionHeadingProps {
  baslik: React.ReactNode;
  /** Başlığın altında tek satır açıklama. */
  alt?: React.ReactNode;
  /** Başlığın üstünde küçük büyük harf etiket. */
  etiket?: React.ReactNode;
  /** 11-30 c-2: başlığın yanında "?" (FieldLabel ile aynı YardimIpucu); uzun açıklama satır kaplamaz. */
  yardim?: string;
  /** Sağda sayı ya da bağlantı ("7 model", "Tümü →"). */
  sag?: React.ReactNode;
  /** Sağda standart "Tümü →" bağlantısı (sag verilmezse). Uzun düğme yazılmaz. */
  tumu?: { metin: string; onClick?: (e: React.MouseEvent) => void; href?: string; aria?: string };
  /** 2 = bölüm başlığı (h2, varsayılan) · 3 = bölüm içi alt başlık (h3, --size-h3). */
  seviye?: 2 | 3;
  /** Yalnız seviye 3: başlığın yanında küçük birim/koşul (3 m · dB(A)). */
  ek?: React.ReactNode;
  /** Bölüm açılıp kapanır: başlık h2 > button, sağda ExpandRow oku. sag düğmenin içinde (etkileşimsiz: sayı). Gövdeyi çağıran gizler (DOM'da kalır, SEO). seviye 3: h3 > button, satır --hedef-min (f-90). */
  katli?: { acik: boolean; onDegisim: (acik: boolean) => void };
  /** Vurgulu öğe başlığı (Recep 11-10): seçim yaptırılan öğenin adı, ör. Seri sayfasında seri bloğu. h1 boyunda (36 / mobil 26), lacivert; etiket (sıra no) gri, üstte. seviye 3 → h3. */
  vurgu?: boolean;
  /** Telefon boyu. Verilmezse kabuğun ölçü bağlamından (`OlcuBaglam`) gelir; verilirse prop kazanır. */
  mobil?: boolean;
  /** Yalnız seviye 3 (katlı olmayan): alt başlık yazı boyu; verilmezse --size-h3. Marka sayfası grup başlığı telefonda da 18 px (prototip, 22 Aralık ölçümü; grup ve tür sayfalarında 16). */
  baslikBoy?: string;
  /** Koyu zemin (ana sayfa renkli bant): başlık, açıklama ve "Tümü →" text-on-dark. */
  koyu?: boolean;
  /** Sayfanın ilk görünen başlığı bu ise etiket h1 olur (görünüş değişmez; yalnız düz başlıkta, varsayılan h2). */
  h1?: boolean;
  id?: string;
  style?: React.CSSProperties;
}
export function SectionHeading({ baslik, alt, etiket, sag, ek, yardim, tumu, seviye = 2, baslikBoy, mobil: mobilProp, koyu = false, katli, vurgu = false, h1 = false, id, style }: SectionHeadingProps) {
  const DuzBaslik = h1 ? 'h1' : 'h2';
  /* koyu (Recep 10-30 · ana sayfa renkli bant): koyu zeminde yazılar text-on-dark. */
  const kY = koyu ? 'hsl(var(--text-on-dark))' : null;
  const ayarK = React.useContext(AyarKalipCtx);
  const olcu = React.useContext(OlcuBaglam), mobil = mobilProp ?? olcu;
  if (!baslik) return null;
  if (ayarK && !katli) return <div className="pt-kutu-ust" id={id}><div className="pt-kutu-baslik-sol">{React.createElement(seviye === 3 ? 'h3' : 'h2', { className: 'pt-kutu-baslik' }, baslik)}</div>{sag || alt ? <span className="pt-kutu-ozet">{sag || alt}</span> : null}</div> /* f-5 d-62: ayarlar kalıbında kalıbın kutu başlığı */;
  /* katli: başlık açılıp kapanan bölümün düğmesi (h2 > button; ok ExpandRow'dan). sag düğmenin içinde, etkileşimsiz olmalı (sayı). Recep 10-28 D. */
  /* f-90 (Masa · Gün özeti): katli seviye 3'te de — h3 > button, --size-h3, satır boyu --hedef-min (iç bölüm satırı). */
  if (katli) return React.createElement(seviye === 3 ? 'h3' : 'h2', { id, style: { margin: 0, fontFamily: 'var(--font-sans)', ...style } },
      <button type="button" aria-expanded={!!katli.acik} onClick={() => katli.onDegisim && katli.onDegisim(!katli.acik)} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', width: '100%', minHeight: seviye === 3 ? 'var(--hedef-min)' : 'var(--bosluk-56)', padding: 0, border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'hsl(var(--text-strong))', WebkitAppearance: 'none' }}>
        <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0, flex: '1 1 auto' }}>
          <span style={{ fontFamily: 'var(--font-baslik)', fontSize: seviye === 3 ? 'var(--size-h3)' : mobil ? 'var(--size-h2-mobil)' : 'var(--size-h2)', fontWeight: 'var(--weight-h1)', letterSpacing: '-0.02em', lineHeight: 1.2, textWrap: 'balance' }}>{baslik}</span>
          {alt ? <span style={{ fontSize: 'var(--size-caption)', fontWeight: 400, lineHeight: 1.45, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{alt}</span> : null}
        </span>
        {sag ? <span style={{ flex: 'none', fontWeight: 400, fontSize: mobil ? 'var(--size-h2-mobil)' : 'var(--size-h2)' /* TR-69 (kabul turu A): prototipte düğme h2'nin boyunu devralır (24 px); preflight h2'yi 16 px'e indiriyordu, başlıkla aynı boy yazılır */ }}>{sag}</span> : null}
        <AcKapaOk acik={!!katli.acik} />
      </button>
  );
  /* tumu: "Tümü →" bağlantısı tek kalıp (Recep 10-27: uzun düğme yerine). 44 px basma alanı, petrol 600, sağda. */
  const tumEl = tumu ? <a href={tumu.href || '#'} aria-label={tumu.aria} onClick={tumu.onClick ? (e) => { e.preventDefault(); tumu.onClick?.(e); } : undefined} style={{ flex: 'none', marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', textDecoration: 'none', color: kY || 'hsl(var(--primary-navy))' }}>{tumu.metin}</a> : null;
  sag = sag ?? tumEl;
  /* vurgu (Recep 11-10 · Seri sayfası A): seçim yaptırılan öğenin adı (seri bloğu). Başlık h1 boyunda, lacivert, sıkı satır; üstte etiket (sıra no) gri. Etiket seviye 3'te de çizilir. */
  if (vurgu) { const H = seviye === 3 ? 'h3' : 'h2'; return (
    <div id={id} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', minWidth: 0, fontFamily: 'var(--font-sans)', ...style }}>
      {etiket ? <span style={{ fontSize: 'var(--size-overline)', letterSpacing: 'var(--track-overline)', fontWeight: 'var(--weight-overline)', textTransform: 'uppercase', fontVariantNumeric: 'tabular-nums', color: kY || 'hsl(var(--text-body))' }}>{etiket}</span> : null}
      <H style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-h1-mobil)' : 'var(--size-h1)', fontWeight: 'var(--weight-h1)', lineHeight: 1.05, letterSpacing: '-0.02em', color: kY || 'hsl(var(--primary-navy))', overflowWrap: 'anywhere', textWrap: 'balance' }}>{baslik}</H>
      {alt ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.45, color: kY || 'hsl(var(--text-body))', textWrap: 'pretty' }}>{alt}</span> : null}
    </div>
  ); }
  if (seviye === 3) return ( /* alt başlık (h3): --size-h3, satırın tamamı; ek = yanında küçük birim/koşul (3 m · dB(A)). 10-26 */
    <div id={id} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0, fontFamily: 'var(--font-sans)', ...style }}>{/* 11-19: alt satır ayrı sütunda; satır içi sarmada başlık ikiye bölünüp alt yazının üstüne biniyordu (Bayi koşulları, ayar kalıbı) */}
      {etiket ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 'var(--weight-overline)', letterSpacing: 'var(--track-overline)', textTransform: 'uppercase', color: kY || 'hsl(var(--primary-navy))' }}>{etiket}</span> : null /* 11-10: etiket seviye 3'te de (teklif formu bölüm no) */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--bosluk-4) var(--bosluk-10)', flexWrap: 'wrap', minWidth: 0 }}><h3 style={{ margin: 0, flex: '0 1 auto', minWidth: 0, maxWidth: '100%' /* 11-07: min-content dar kutuda başlığı kelime kelime kırıp alt satırın üstüne bindiriyordu (Teklif ayarları) */, fontFamily: 'var(--font-baslik)', fontSize: baslikBoy ?? 'var(--size-h3)', fontWeight: 'var(--weight-baslik)', lineHeight: 1.3, color: kY || 'hsl(var(--text-strong))', textWrap: 'pretty' /* 11-10: balance flex öğesinde başlığı gereksiz ikiye bölüyordu */ }}>{baslik}</h3>
      {ek ? <span style={{ fontSize: 'var(--size-caption)', color: kY || 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}>{ek}</span> : null}
      {tumEl}</div>
      {alt ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.45, color: kY || 'hsl(var(--text-body))', textWrap: 'pretty' }}>{alt}</span> : null}
    </div>
  );
  return (
    <div id={id} style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--bosluk-6) var(--bosluk-16)', flexWrap: mobil ? 'nowrap' : 'wrap' /* mobilde "Tümü →" başlıkla aynı satırda (10-27) */, fontFamily: 'var(--font-sans)', paddingBottom: 'var(--bolum-cizgi-bosluk, 0)', borderBottom: 'var(--bolum-cizgi, 0)' /* panelde bölüm başlığının altında ince çizgi (11-06) */, ...style }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-4)', minWidth: 0, flex: '1 1 auto' /* alt satır başlık genişliğine sıkışmasın (ana sayfa 10-26) */ }}>
        {etiket ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 'var(--weight-overline)', letterSpacing: 'var(--track-overline)', textTransform: 'uppercase', color: kY || 'hsl(var(--primary-navy))' }}>{etiket}</span> : null}
        <DuzBaslik style={{ margin: 0, fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--bolum-baslik-boy, var(--size-h2-mobil))' : 'var(--bolum-baslik-boy, var(--size-h2))', fontWeight: 'var(--bolum-baslik-agirlik, var(--weight-h1))' /* 11-30: kayıt kartı gövdesinde sık başlık ([data-kayit-govde]) */, letterSpacing: '-0.02em', lineHeight: 1.2, color: kY || 'hsl(var(--text-strong))', textWrap: 'balance', ...(yardim ? { display: 'flex', alignItems: 'flex-start', flexWrap: 'nowrap', gap: 'var(--bosluk-8)' } : {}) /* f-62 7h: dar sütunda "?" alt satıra düşüp başlığı bölüyordu; başlık kendi içinde kırılır, "?" yanında kalır */ }}>{yardim ? <span style={{ flex: '0 1 auto', minWidth: 0, overflowWrap: 'anywhere' }}>{baslik}</span> : baslik}{yardim ? <span style={{ flex: 'none', alignSelf: 'center', display: 'inline-flex', fontSize: 'var(--size-body-small)', fontWeight: 400, letterSpacing: 0 }}><YardimIpucu yardim={yardim} /></span> : null /* 11-30 c-2 OPS 15-7: açıklama başlığın yanında "?" içinde */}</DuzBaslik>
        {alt ? <span style={{ fontSize: 'var(--size-caption)', lineHeight: 1.45, color: kY || 'hsl(var(--text-body))', textWrap: 'pretty' }}>{alt}</span> : null}
      </div>
      {sag ? <div style={{ flex: 'none' }}>{sag}</div> : null}
    </div>
  );
}
