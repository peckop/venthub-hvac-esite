'use client';

/** Kıyas listesindeki ürün (tepsi). */
export interface KiyasOge { sku: string; ad: string; foto?: string }

export interface KiyasTepsisiProps {
  ogeler: KiyasOge[];
  mobil?: boolean;
  /** Alt konum (CSS `bottom`): altında duran çubuklara göre çağıran hesaplar. */
  alt: string;
  metin?: Record<string, string | null>;
  onKaldir: (sku: string) => void;
  onTemizle: () => void;
  /** Ana düğme (Kıyasla / Model ekle). Verilmezse çizilmez; telefonda tek modelde sayı etiketi o zaman görünür. */
  ana?: { ad: string; onClick: () => void };
}

/** Kıyas tepsisi (Ada 4 · 10-27). `SiteShell` içinden aynen çıkarıldı; yeni sitenin kabuğu da bunu çizer. */
export function KiyasTepsisi({ ogeler: KL, mobil = false, alt, metin, onKaldir, onTemizle, ana }: KiyasTepsisiProps) {
  return (
    <div role="region" data-kiyas-tepsi="" aria-label={(metin && metin['ds.kiyas-tepsi']) || ''} style={{ position: 'fixed', left: mobil ? '16px' : '50%', right: mobil ? '16px' : 'auto', transform: mobil ? 'none' : 'translateX(-50%)', bottom: alt, zIndex: 47, minHeight: 'var(--kontrol-56)', display: 'flex', flexWrap: mobil && KL.length >= 2 ? 'wrap' : 'nowrap' /* 11-28 OPS zip 32 9 (kök neden): telefonda bütün öğeler flex:none, 2+ modelde toplam 382 px > 358 → "Tümünü temizle" kesik. 2+ modelde iki satır: 1) resimler · Tümünü temizle, 2) n model · Kıyasla (kalan genişlik) */, alignItems: 'center', gap: 'var(--bosluk-6) var(--bosluk-10)', padding: 'var(--bosluk-6) var(--bosluk-6) var(--bosluk-6) var(--bosluk-10)', boxSizing: 'border-box', borderRadius: 'var(--bosluk-18)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', boxShadow: '0 var(--bosluk-12) var(--bosluk-24) calc(-1 * var(--bosluk-10)) hsl(var(--primary-navy) / 0.6)', fontFamily: 'var(--font-sans)', transition: 'transform var(--hareket-normal) var(--hareket-egri)' }}>
      <span style={{ display: 'flex', gap: 'var(--bosluk-4)', order: 0 }}>{KL.map((x) => <button key={x.sku} type="button" data-kiyas-kaldir="" aria-label={((metin && metin['ds.kiyas-kaldir']) || '{a}').replace('{a}', x.ad || x.sku)} title={x.ad} onClick={() => onKaldir(x.sku)} style={{ position: 'relative', flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', padding: 0, border: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))', borderRadius: 'var(--bosluk-12)', background: 'hsl(var(--surface-card)) center / 76% no-repeat', backgroundImage: x.foto ? 'url(' + x.foto + ')' : 'none', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', top: '-6px', right: '-6px', width: 'var(--bosluk-20)', height: 'var(--bosluk-20)', display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', fontSize: 'var(--size-caption)', fontWeight: 700, lineHeight: 1 }}>✕</span></button>)}</span>{/* 11-28 (Recep telefonda): her seçili model tek dokunuşla kaldırılır (resmin köşesinde ✕, 44 px düğme) */}
      {mobil && KL.length >= 2 ? <span aria-hidden="true" style={{ order: 2, flexBasis: '100%', height: 0 }}></span> : null}{mobil && KL.length < 2 && ana ? null : <span style={{ order: 3, flex: mobil ? 'none' : 1, minWidth: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.25, whiteSpace: 'nowrap' /* 11-28: '2 model' 25 px'e sıkışıp kırılıyordu */ }}>{((metin && ((mobil && KL.length === 1 && metin['ds.n-model-1']) || metin[mobil ? 'ds.kiyas-n-kisa' : 'ds.kiyas-n'] || metin['ds.kiyas-n'])) || '{n}').replace('{n}', String(KL.length))}</span>}{/* 11-27 TSR-56 7: telefonda tek modelde etiket yok (düğme "1 model daha seçin" aynı şeyi söylüyor); 2+ modelde kısa "n model" */}
      {ana ? <button data-ds-ozel="ozel" type="button" onClick={ana.onClick} style={{ height: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', border: 0, borderRadius: 'var(--bosluk-14)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, lineHeight: 1.2, cursor: 'pointer', whiteSpace: mobil ? 'normal' : 'nowrap', order: 4, flex: mobil ? '1 1 auto' : 'none', minWidth: 0, textAlign: 'center' }}>{ana.ad}</button> : null}
      <button type="button" data-kiyas-temizle="" onClick={onTemizle} style={{ order: mobil && KL.length >= 2 ? 1 : 5, marginLeft: mobil && KL.length >= 2 ? 'auto' : 0, flex: 'none', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-10)', border: 0, borderRadius: 'var(--bosluk-14)', background: 'transparent', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer', whiteSpace: 'nowrap' }}>{(metin && metin['ds.kiyas-tumunu']) || ''}</button>{/* 11-28: "Tümünü temizle" açık yazı (petrol çubukta petrol ✕ görünmüyordu, 1:1) — beyaz üstünde petrol 8,9:1 */}
    </div>
  );
}

/** Tepsi sayfanın son satırını ve alt bilgi bağlantılarını örtmesin (11-20 OPS görsel 15): sayfa tepsi boyu kadar uzar. */
export function KiyasPayi({ adet, mobil = false }: { adet: number; mobil?: boolean }) {
  if (!adet) return null;
  return <div aria-hidden="true" data-kiyas-pay="" style={{ height: mobil ? (adet >= 2 ? 'calc(2 * var(--hedef-min) + var(--bosluk-40))' /* iki satırlı tepsi */ : 'calc(var(--kontrol-56) + var(--bosluk-12))') : 'calc(var(--kontrol-56) + var(--bosluk-40))' }}></div>;
}
