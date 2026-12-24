'use client'

import React from 'react';
import { Button } from './Button';
import { OlcuBaglam } from '../shell/KiyasBaglam';
import { ucurBul } from '../shell/KiyasBaglam';

/* QuoteRequestButton — teklif/sepet eylemi (depo components/quotes/QuoteRequestButton.tsx · ds-cevap 10-22 madde 4).
 * Eylem: satış kipi + fiyatlı ürün → sepet (araba simgesi), aksi hâlde teklif (belge simgesi). Kart/satır düğmesinde artılı simge (S5 satır içi çizimi: belge + artı, araba + artı); header ve mobil alt çubukta artısız (kart-*-22.svg) — ds-cevap 10-23 madde 4.
 * boyut="ikon" (kart, satır, SoundTable kutusu): 44×44 oval, çerçeveli kiremit (11-20 Recep); listede/sepette dolu.
 * boyut="etiket" (ürün sayfası, alt çubuk): 48 px, dolu kiremit, "Teklif listesine ekle" / "Sepete ekle" (Ürün Sayfası Alternatifler 5a, 9a).
 * Eklenince (listede): yazı yerine ✓ (Recep 10-22: "yazı yok, ikonlarımız var"); etikette "✓ Teklif listesinde" / "✓ Sepette". */
const TEKLIF = <><path d="M5 5h10v15H5z"></path><path d="M8 9h4M8 12.5h4M8 16h2"></path><path d="M19 9v6M16 12h6"></path></>;
const SEPET = <><path d="M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.2"></path><circle cx="9.5" cy="19.5" r="1.3"></circle><circle cx="17" cy="19.5" r="1.3"></circle><path d="M13 9.5v4M11 11.5h4"></path></>;

/** Arşivdeki `...rest` kalıbı: düğmeye geçen ek öznitelikler. */
type QuoteRequestButtonEk = Omit<React.HTMLAttributes<HTMLElement>, 'style' | 'onClick' | 'children'>

export interface QuoteRequestButtonProps extends QuoteRequestButtonEk {
  /** Eklerken teklif/sepet düğmesine uçacak fotoğraf (11e). Verilmezse en yakın kartın fotoğrafı. */
  foto?: string;
  /** Ürün adı: erişilebilir ad "{eylem} · {ürün}" olur (kartta, satırda). */
  urunAd?: string;
  kip?: 'teklif' | 'satis';
  /** Üründe fiyat var mı. Satış kipinde fiyatsız ürün teklif listesine gider. */
  fiyatVar?: boolean;
  /** ikon: kart, model satırı, açılan kutu · etiket: ürün sayfası, mobil alt çubuk. */
  boyut?: 'ikon' | 'etiket';
  /** Yazıyı ezer (sözlükten). Düğme listeye eklemiyor, teklif formunu açıyorsa: "Teklif iste". */
  etiket?: string;
  /** Ürün listede/sepette: simge yerine ✓. */
  listede?: boolean;
  /** false: düğme listeye eklemiyor, yalnız teklif formunu açıyor (Hesapla "Bu hatla teklif iste", TSR-166): ✓ "Eklendi" geri bildirimi ve fotoğraf uçuşu çalışmaz. Varsayılan true. */
  eklendiGoster?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  /** Etikette kabın tam genişliği. */
  tam?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}

export function QuoteRequestButton({ foto, urunAd, kip = 'teklif', fiyatVar = false, boyut = 'ikon', listede = false, eklendiGoster = true, onClick, tam = false, metin, etiket, style, ...rest }: QuoteRequestButtonProps) {
  const [ust, setUst] = React.useState(false), [eklendi, setEklendi] = React.useState(false) /* 11-23 Recep: eklenince düğme 1,4 sn "✓ Eklendi" der, sonra listede durumuna döner */, MOB = React.useContext(OlcuBaglam); /* mobil: 36 px yuvarlak (10-27) */
  const zamanlayici = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => () => clearTimeout(zamanlayici.current), []); /* düğme sayfadan kalkınca 1,4 sn zamanlayıcı kalmasın (CI "window is not defined", #3499) */
  const M = (k: string, v?: Record<string, string>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(v[x] ?? ''); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const sepet = kip === 'satis' && fiyatVar;
  const ad = etiket && !listede ? etiket /* eylem listeye eklemiyorsa (ör. teklif formunu açan 'Teklif iste') çağıran yazıyı verir; renk ve biçim aynı */ : listede ? (sepet ? M('ds.sepette') : M('ds.teklif-listesinde')) : (sepet ? M('t.sepete-ekle') : M('t.teklif-listesine-ekle'));
  const adA = urunAd ? ad + ' · ' + urunAd : ad; /* 11-21 OPS ek6 2: aynı etiketli düğmeler ekran okuyucuda ayırt edilsin */
  const ikon = (renk: string, w: number) => <svg viewBox="0 0 24 24" width={w} height={w} fill="none" aria-hidden="true" style={{ flex: 'none', stroke: renk, strokeWidth: sepet ? 1.8 : 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }}>{sepet ? SEPET : TEKLIF}</svg>;
  const gecis = 'background-color var(--hareket-hizli) var(--hareket-egri), color var(--hareket-hizli) var(--hareket-egri), box-shadow var(--hareket-hizli) var(--hareket-egri)';
  /* 11e (Recep 10-27): listeye eklerken ürün fotoğrafı teklif/sepet düğmesine uçar. foto verilmezse en yakın kartın fotoğrafı. */
  const tik = (e: React.MouseEvent) => { if (!listede && eklendiGoster && e && e.currentTarget) { ucurBul(e.currentTarget, foto); setEklendi(true); clearTimeout(zamanlayici.current); zamanlayici.current = setTimeout(() => setEklendi(false), 1400); } onClick?.(e); };
  const ortak = { type: 'button' as const, onClick: tik, 'aria-pressed': listede, onMouseEnter: () => setUst(true), onMouseLeave: () => setUst(false), ...rest };
  if (boyut === 'etiket') {
    return (
      <button data-ds-ozel="ozel" {...ortak} style={{ display: tam ? 'flex' : 'inline-flex', width: tam ? '100%' : undefined, alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-8)', height: 'var(--bosluk-48)', padding: '0 var(--bosluk-24)', boxSizing: 'border-box', border: 0, borderRadius: 'var(--radius-kart-buyuk)', background: 'hsl(var(--action-terracotta-deep))', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer', boxShadow: ust ? 'var(--shadow-ince)' : 'none', transition: gecis, WebkitAppearance: 'none', ...style }}>
        {listede || eklendi ? <span aria-hidden="true">✓</span> : null}{eklendi ? <span role="status">{M(kip === 'satis' && fiyatVar ? 'qr.sepete-eklendi' : 'qr.listeye-eklendi')}</span> : ad}
      </button>
    );
  }
  /* Renk kararı (Recep 10-27 · A): teklif de sepet de kiremit — turuncu her yerde "teklif / sepet" demek; petrol öteki eylemler (Kıyasla, İncele). */
  /* 11-20 Recep "tamam" (OPS görsel 7 · K5): kart/satır simgesi çerçeveli — kiremit kenar ve simge, beyaz zemin; listedeyse dolu (eklendi işareti). Sayfadaki tek dolu kiremit ana eylemde kalır. */
  const zemin = listede || sepet ? 'hsl(var(--action-terracotta-deep))' /* 11-20 MENU K5 istisnası (23 Ekim): satış kipinde sepet simgesi dolu kiremit kalır; çerçeve yalnız teklif simgesinde */ : (ust ? 'hsl(var(--action-terracotta-deep) / 0.08)' : 'hsl(var(--surface-card))');
  const renk = listede || sepet ? 'hsl(var(--text-on-dark))' : 'hsl(var(--action-terracotta-deep))';
  return (
    <Button tur="ikon" {...ortak} aria-label={adA} title={ad} style={{ position: 'relative', width: MOB ? '36px' : 'var(--hedef-min)', height: MOB ? '36px' : 'var(--hedef-min)', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, boxSizing: 'border-box', border: sepet && !listede ? 0 : 'var(--cizgi-orta) solid hsl(var(--action-terracotta-deep))', borderRadius: MOB ? '18px' : 'var(--radius-kart-buyuk)', background: zemin, color: renk, cursor: 'pointer', boxShadow: ust ? 'var(--shadow-ince)' : 'none', transition: gecis, WebkitAppearance: 'none', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-h3)', fontWeight: 700, ...style }}>{MOB ? <span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'var(--hedef-min)', height: 'var(--hedef-min)', transform: 'translate(-50%,-50%)' }}></span> : null /* 11-06: mobil 36 görünür (10-27 kararı), basma 44 */}
      {listede ? <span aria-hidden="true">✓</span> : ikon(renk, MOB ? 17 : 20)}
    </Button>
  );
}
