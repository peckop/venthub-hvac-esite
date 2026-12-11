'use client'
import React from 'react';
import { QuantityStepper } from '../data/QuantityStepper';
import { VariantPicker } from './VariantPicker';
import { QuoteRequestButton } from '../button/QuoteRequestButton';
import { Panel } from '../surface/Panel';
import { FiyatNot } from './FiyatNot';
import { formatPrice, kdvEtiket } from '../data/bicim'; /* para yazımı tek kaynak */

/* MobileBuyBar — ürün sayfası mobil alt çubuğu (Alternatifler 6a · 6a-2). Sayfaya girer girmez fiyat görünür, kaydırırken hep durur.
 * Çubuk iki satır (390'da tek satıra sığmıyordu, fiyat kesiliyordu · Recep 10-25): üstte seçim çipi ("Ø100 · EC ▾", 28 görünür / 44 hedef, petrol kenar 13/600) solda,
 *   fiyat sağda (18/700 tabular + "+ KDV %20" 13, kesilmez); altta adet + ana eylem (kalan genişlik). Beyaz, üstte 1 px hairline, gölge 0 −6 18 petrol/0,10, dolgu 10 14.
 * Çipe basınca alttan panel: perde text-strong/0,45, panel köşe 16 16 0 0, dolgu 10 18 18, gap 16; tutamak 40×4; "Model seçin" Schibsted 20/700 + × 44;
 * VariantPicker (44 px çip); değerler (3 sütun, surface-subtle, köşe 12); fiyat 22 + ana eylem. Değerler seçimle canlı değişir (çağıran verir). */
/**
 * MobileBuyBar — ürün sayfası mobil alt çubuğu: seçim çipi ("Ø100 · EC ▾") + fiyat + ana eylem; çipe basınca alttan "Model seçin" paneli
 * (VariantPicker, canlı değerler, fiyat, ana eylem). Çağıran çubuğu sayfanın altına sabitler (position: sticky/fixed).
 * Kaynak: Ürün Sayfası Alternatifler 6a, 6a-2.
 */
export interface MobileBuyBarEksen {
  id: string;
  ad: string;
  secenekler: Array<{ deger: string; ad: string; pasif?: boolean }>;
  secili?: string;
}
export interface MobileBuyBarProps {
  /** Çipteki seçim özeti: "Ø100 · EC". */
  secimEtiketi?: string;
  eksenler?: MobileBuyBarEksen[];
  secim?: Record<string, string>;
  onSecim?: (secim: Record<string, string>, degisenEksen: string) => void;
  /** Paneldeki değerler (seçime göre): [{ e: 'Debi', v: '300 m³/h' }]. */
  degerler?: Array<{ e: string; v?: string | null }>;
  kip?: 'teklif' | 'satis';
  fiyat?: number | null;
  /** Fiyatın altında küçük tek satır (11-20 H2-8): onClick varsa bağlantı ("Bayi misiniz? Giriş yapın"), yoksa düz ("Bayi fiyatınız …"). */
  fiyatNot?: { metin: string; onClick?: () => void } | null;
  kdvOrani?: number;
  listede?: boolean;
  onEkle?: (adet: number) => void; /* arşiv d.ts MouseEvent diyordu; gerçek çağrı onEkle(adet) (yorum satırı da aynı) */
  /** Kontrollü panel. */
  acik?: boolean;
  onAcik?: (acik: boolean) => void;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  /** Sayı biçimi (Intl yerel kodu). Varsayılan 'tr-TR'. */
  yerel?: string;
  /** Adet: kapalı çubukta görünür (QuantityStepper); onEkle(adet). */
  adet?: number;
  onAdet?: (n: number) => void;
  style?: React.CSSProperties;
}
export function MobileBuyBar({ secimEtiketi, eksenler, secim, onSecim, degerler = [], kip = 'teklif', fiyat, fiyatNot, kdvOrani = 20, listede = false, onEkle, adet = 1, onAdet, acik, onAcik, metin, yerel = 'tr-TR', style }: MobileBuyBarProps) {
  const [ic, setIc] = React.useState(false);
  const M = (k: string, v?: Record<string, string | number>) => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const A = acik ?? ic;
  const koy = (v: boolean) => { if (acik === undefined) setIc(v); onAcik?.(v); };
  const fiyatVar = typeof fiyat === 'number' && fiyat > 0, goster = kip === 'satis' && fiyatVar;
  const fiyatBlok = (px: number, kpx: number) => goster ? <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}><span style={{ fontFamily: 'var(--font-sans)', fontSize: px + 'px', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{formatPrice(fiyat, yerel)}</span><span style={{ fontSize: kpx + 'px', color: 'hsl(var(--text-body))' }}>{kdvEtiket(M, kdvOrani)}</span><FiyatNot not={fiyatNot} /></span> : null; /* fiyat notu açık pencerede (dar çubukta yer yok; çubuk iki satır kuralı 10-25) */
  const secimVar = eksenler && eksenler.length;
  const dolu = degerler.filter((d) => d && d.v !== undefined && d.v !== null && String(d.v).trim() !== '');
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-10) var(--bosluk-14)', boxSizing: 'border-box', background: 'hsl(var(--surface-card))', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', boxShadow: '0 calc(-1 * var(--bosluk-6)) var(--bosluk-18) hsl(var(--primary-navy) / 0.10)', fontFamily: 'var(--font-sans)', ...style }}>
        {(secimVar && secimEtiketi) || goster ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-10)', minWidth: 0 }}>
          {secimVar && secimEtiketi ? (
            <button type="button" onClick={() => koy(true)} aria-haspopup="dialog" aria-expanded={A} style={{ flex: 'none', minHeight: 'var(--hedef-min)', margin: 'calc(-1 * var(--bosluk-8)) 0', padding: 0, border: 0, background: 'transparent', display: 'flex', alignItems: 'center', cursor: 'pointer', WebkitAppearance: 'none' }}>
              <span style={{ height: 'var(--bosluk-28)', padding: '0 var(--bosluk-10)', boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', display: 'inline-flex', alignItems: 'center', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--primary-navy))', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{secimEtiketi + ' ▾'}</span>
            </button>
          ) : <span></span>}
          {goster ? <span style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--bosluk-6)', whiteSpace: 'nowrap' }}><span style={{ fontSize: 'var(--size-h3)', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{formatPrice(fiyat, yerel)}</span><span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{kdvEtiket(M, kdvOrani)}</span></span> : null}
        </div> : null}
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)' }}>
          {onAdet ? <QuantityStepper deger={adet} min={1} onDegisim={onAdet} metin={metin} etiket={M('t.adet')} /> : null}
          <QuoteRequestButton boyut="etiket" kip={kip} fiyatVar={fiyatVar} listede={listede} onClick={() => onEkle && onEkle(adet)} metin={metin} style={{ flex: 1, justifyContent: 'center', padding: '0 var(--bosluk-16)' }} />
        </div>
      </div>
      <Panel acik={!!A} mobil onKapat={() => koy(false)} metin={metin} baslik={M('t.model-secin')}
        altBolum={<div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)' }}><span style={{ flex: 1, minWidth: 0 }}>{fiyatBlok(22, 13)}</span>{onAdet ? <QuantityStepper deger={adet} min={1} onDegisim={onAdet} metin={metin} etiket={M('t.adet')} /> : null}<QuoteRequestButton boyut="etiket" kip={kip} fiyatVar={fiyatVar} listede={listede} onClick={() => onEkle && onEkle(adet)} metin={metin} style={{ padding: '0 var(--bosluk-20)' }} /></div>}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)' }}>
          {secimVar ? <VariantPicker eksenler={eksenler} secim={secim} onSecim={onSecim} mobil /> : null}
          {dolu.length ? <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + Math.min(3, dolu.length) + ', minmax(0,1fr))', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-12)', background: 'hsl(var(--surface-subtle))', borderRadius: 'var(--radius-kucuk)' }}>{dolu.map((d, i) => <span key={i} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}><span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{d.e}</span><b style={{ fontSize: 'var(--size-body-small)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{d.v}</b></span>)}</div> : null}
        </div>
      </Panel>
    </>
  );
}
