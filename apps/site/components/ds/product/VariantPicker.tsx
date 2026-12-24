'use client';

import React from 'react';

/**
 * VariantPicker — ürün sayfasında model seçimi: eksen başına bir satır çip (Çap (mm), Motor tipi).
 * Etiket her satırda üstte (13/600), çipler altında. Seçili çip dolu petrol + ✓. İkiden az seçenekli eksen çizilmez. Seçimin ürüne yansıması çağıranın işi.
 * Kaynak: Foto Dili Akış 5b · Ürün Sayfası Alternatifler 5a, 6a-2, 9a.
 */
export interface VariantPickerSecenek {
  deger: string;
  /** Çipteki yazı: "100" · "Ø125" · "ES (EC motor)". */
  ad: string;
  /** 'satir' listesinde ve düğmede yazı ("Ø250 mm"). Yoksa ad. */
  liste?: string;
  /** 'satir' listesinde sağdaki değer ("1 485 m³/h"). */
  ek?: string;
  /** Bu bileşim yok: inset zemin + muted, tıklanmaz ('satir'da çizilmez). */
  pasif?: boolean;
}
export interface VariantPickerEksen {
  id: string;
  /** "Çap (mm)" · "Motor". */
  ad: string;
  secenekler: VariantPickerSecenek[];
  /** Kontrolsüz başlangıç. */
  secili?: string;
}
export interface VariantPickerProps {
  eksenler: VariantPickerEksen[];
  /** Kontrollü seçim: { cap: '100', motor: 'EC' }. */
  secim?: Record<string, string>;
  onSecim?: (secim: Record<string, string>, degisenEksen: string) => void;
  /** @deprecated Etiket her satırda üstte (not 10-25); yok sayılır. */
  etiketGenisligi?: string;
  /** Satırlar arası (CSS). Varsayılan 14, mobil 16. */
  satirAra?: string;
  /** 'cip' (varsayılan): eksen başına çip satırı, etiket üstte. 'satir' (Karar 7 · 1b): tek satır — etiket solda, ilk eksen açılır liste, ikinci eksen AC | EC anahtarı; pasif seçenek çizilmez. Mobilde yok sayılır. */
  yerlesim?: 'cip' | 'satir';
  /** 'satir' etiketi ("Çap · Motor"). Verilmezse eksen adları ' · ' ile. */
  etiket?: string;
  /** Alt panelde: satırlar arası 16. */
  mobil?: boolean;
  style?: React.CSSProperties;
}


/* VariantPicker — eksen çipleri (Çap (mm), Motor tipi) · Foto Dili 5b · Alternatifler 5a/6a-2/9a.
 * Satır: etiket 13/600 text-body her satırda üstte (ürün grubundaki "Özel ihtiyaç" gibi · not 10-25 madde 3), altında 6 px ile çipler; satırlar arası 14 (satirAra; ProductCover sıkılaştırmada 10). etiketGenisligi artık kullanılmaz. Çip 36 px görünür / 44 px basılır (görünmez pay), padding 0 14, oval, 14/600 tabular;
 * seçili dolu petrol + beyaz + ✓; değil beyaz + 1 px border-control. Yok olan bileşim: inset zemin + muted (opaklık yok).
 * Seçim ürünü değiştirir (foto, ad, değer, fiyat) — o iş çağıranın. */
/* yerlesim="satir" (Karar 7 · Model Secici Alternatifler 1b, Recep 10-25): tek satır — etiket solda (76 px, 13 text-body), ilk eksen açılır liste düğmesi
 *   (oval 44, 1 px border-control, "Ø250 mm ▾"), ikinci eksen oval segment anahtar (iç 3 px, seçenek 38 px · en az 64, seçili dolu petrol). Liste: düğmenin altında katman
 *   (--shadow-overlay, köşe 16, dolgu 6), satır 44: solda seçenek (o.liste ?? o.ad, 600), sağda o.ek (14 text-body; ör. o çapın seçili motordaki debisi); seçili satır --p2-tint.
 *   Pasif (olmayan bileşim) seçenekler listede ve anahtarda çizilmez. Esc ve dışarı tıklama listeyi kapatır. Mobil (MobileBuyBar) bu yerleşimi kullanmaz. */
function SatirSecici({ eksenler, S, sec, etiket, style }: { eksenler: VariantPickerEksen[]; S: Record<string, string>; sec: (id: string, d: string) => void; etiket?: string; style?: React.CSSProperties }) {
  const [acik, setAcik] = React.useState(false);
  const kok = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { if (!acik) return; const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAcik(false); }; const dis = (e: MouseEvent) => { if (kok.current && !kok.current.contains(e.target as Node)) setAcik(false); }; document.addEventListener('keydown', esc); document.addEventListener('mousedown', dis); return () => { document.removeEventListener('keydown', esc); document.removeEventListener('mousedown', dis); }; }, [acik]);
  const [L, A] = eksenler as [VariantPickerEksen, VariantPickerEksen], lS = L.secenekler.filter((o) => !o.pasif || S[L.id] === o.deger), aS = A ? A.secenekler.filter((o) => !o.pasif || S[A.id] === o.deger) : [];
  const secili = L.secenekler.find((o) => o.deger === S[L.id]) || lS[0] || ({} as Partial<VariantPickerSecenek>);
  return (
    <div ref={kok} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', flexWrap: 'wrap', fontFamily: 'var(--font-sans)', ...style }}>
      <span style={{ flex: 'none', width: '76px', fontSize: 'var(--size-overline)', lineHeight: 1.3, color: 'hsl(var(--text-body))' }}>{etiket || [L.ad, A && A.ad].filter(Boolean).join(' · ')}</span>
      <button data-etkin="genel" type="button" aria-haspopup="listbox" aria-expanded={acik} aria-label={L.ad} onClick={() => setAcik((x) => !x)} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-10)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-18)', boxSizing: 'border-box', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', cursor: 'pointer', WebkitAppearance: 'none' }}>{secili.liste ?? secili.ad}<span aria-hidden="true" style={{ color: 'hsl(var(--primary-navy))', transform: acik ? 'rotate(180deg)' : 'none', transition: 'transform var(--hareket-hizli) var(--hareket-egri)' }}>▾</span></button>
      {(A && A.secenekler.length === 1 ? aS.length >= 1 : aS.length >= 2) ? <div role="radiogroup" aria-label={A.ad} style={{ display: 'inline-flex', padding: '3px', boxSizing: 'border-box', borderRadius: 'var(--radius-dugme)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', background: 'hsl(var(--surface-card))' }}>{aS.map((o) => { const on = S[A.id] === o.deger; return <button data-etkin="genel" key={o.deger} type="button" role="radio" aria-checked={on} onClick={() => sec(A.id, o.deger)} style={{ position: 'relative', minHeight: '38px', minWidth: 'var(--bosluk-64)', padding: '0 var(--bosluk-16)', border: 0, borderRadius: 'var(--radius-dugme)', background: on ? 'hsl(var(--primary-navy))' : 'transparent', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 600, cursor: 'pointer', transition: 'background-color var(--hareket-hizli) var(--hareket-egri), color var(--hareket-hizli) var(--hareket-egri)', WebkitAppearance: 'none' }}><span aria-hidden="true" style={{ position: 'absolute', left: 'min(0px, calc((100% - var(--hedef-dokunma, 44px)) / 2))', right: 'min(0px, calc((100% - var(--hedef-dokunma, 44px)) / 2))', top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{o.ad}</button>; })}</div> : null}
      {acik ? <div role="listbox" aria-label={L.ad} style={{ position: 'absolute', top: 'calc(100% + var(--bosluk-6))', left: '88px', zIndex: 20, display: 'flex', flexDirection: 'column', minWidth: 'var(--kart-min-260)', padding: 'var(--bosluk-6)', boxSizing: 'border-box', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', boxShadow: 'var(--shadow-overlay)' }}>{lS.map((o) => { const on = S[L.id] === o.deger; return <button data-etkin="genel" key={o.deger} type="button" role="option" aria-selected={on} onClick={() => { sec(L.id, o.deger); setAcik(false); }} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--bosluk-16)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', border: 0, borderRadius: 'var(--radius-kucuk)', background: on ? 'hsl(var(--p2-tint))' : 'transparent', color: 'hsl(var(--text-strong))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', textAlign: 'left', cursor: 'pointer', WebkitAppearance: 'none' }}><span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{o.liste ?? o.ad}</span>{o.ek ? <span style={{ fontSize: 'var(--size-caption)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-body))' }}>{o.ek}</span> : null}</button>; })}</div> : null}
    </div>
  );
}
export function VariantPicker({ eksenler = [], secim, onSecim, satirAra, yerlesim = 'cip', etiket, mobil = false, style }: VariantPickerProps) {
  const [ic, setIc] = React.useState(() => Object.fromEntries(eksenler.map((e) => [e.id, e.secili ?? (e.secenekler[0] && e.secenekler[0].deger)])) as Record<string, string>);
  const S = secim ?? ic;
  // Satır yerleşiminde (masaüstü) çap + motor: tek değerli ikinci eksen de çizilir (prototip `Urun.dc.html` motorlar.map, "Çap · Motor" + "AC"); birinci eksen en az iki seçenekli kalır.
  const tekIkinci = yerlesim === 'satir' && !mobil && (eksenler[0]?.secenekler || []).length >= 2 && (eksenler[1]?.secenekler || []).length === 1;
  const gor = eksenler.filter((e, i) => (e.secenekler || []).length >= 2 || (tekIkinci && i === 1));
  if (!gor.length) return null;
  const sec = (id: string, d: string) => { const y = { ...S, [id]: d }; if (secim === undefined) setIc(y); if (onSecim) onSecim(y, id); };
  if (yerlesim === 'satir' && !mobil) return <SatirSecici eksenler={gor} S={S} sec={sec} etiket={etiket} style={style} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: satirAra || (mobil ? '16px' : '14px'), fontFamily: 'var(--font-sans)', ...style }}>
      {gor.map((e) => (
        <div key={e.id} role="radiogroup" aria-label={e.ad} style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 'var(--bosluk-6)' }}>
          <span style={{ flex: 'none', fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--text-body))' }}>{e.ad}</span>
          <div style={{ display: 'flex', gap: 'var(--bosluk-8)', flexWrap: 'wrap' }}>
            {e.secenekler.map((o) => {
              const on = S[e.id] === o.deger, pasif = !!o.pasif;
              return (
                <button data-etkin="genel" key={o.deger} type="button" role="radio" aria-checked={on} disabled={pasif} onClick={() => sec(e.id, o.deger)} style={{ position: 'relative', flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-14)', boxSizing: 'border-box', borderRadius: 'var(--radius-dugme)', border: on ? '1px solid hsl(var(--primary-navy))' : '1px solid ' + (pasif ? 'hsl(var(--border-hairline))' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--primary-navy))' : pasif ? 'hsl(var(--surface-inset))' : 'hsl(var(--surface-card))', color: on ? 'hsl(var(--text-on-dark))' : pasif ? 'hsl(var(--text-muted))' : 'hsl(var(--text-strong))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', cursor: pasif ? 'not-allowed' : 'pointer', transition: 'background-color var(--hareket-hizli) var(--hareket-egri), color var(--hareket-hizli) var(--hareket-egri)', WebkitAppearance: 'none' }}>
                  <span aria-hidden="true" style={{ position: 'absolute', left: 'min(0px, calc((100% - var(--hedef-dokunma, 44px)) / 2))', right: 'min(0px, calc((100% - var(--hedef-dokunma, 44px)) / 2))', top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{on ? <span aria-hidden="true">✓</span> : null}{o.ad}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
