'use client'

import React from 'react';
import { Button } from '../button/Button';
import { MegaMenu } from './MegaMenu';
import type { MegaMenuProps } from './MegaMenu';

/** Başlığa/altbilgiye geçen ek öznitelikler (arşivdeki `...rest` kalıbı). */
type ShellBandEk = Omit<React.HTMLAttributes<HTMLElement>, 'style' | 'children'>

export interface ShellBandProps extends ShellBandEk {
  /** Mobil: sağ grup kalan genişliği alır (geniş arama kutusu için · mobil dil 8B). */
  genisOrta?: boolean;
  /** Mobil: kapak geçilince logonun yerinde küçük foto + ad (kabuk BaslikBaglam'dan verir · mobil dil 7a). */
  kucukBaslik?: { foto?: string; ad: string } | null;
  rol?: 'header' | 'footer';
  /** header: venthub-kilit-yatay-tamrenk.svg · footer: venthub-kilit-yatay-tamrenk-koyu.svg. */
  logoSrc?: string;
  /** header: logo dosyası henüz yokken logo yerinde çizilen marka adı (TSR-105). logoSrc varsa kullanılmaz. */
  logoMetni?: string;
  logoHref?: string;
  /** Logoya basınca (yönlendirici). Verilirse href'in yerine çalışır. */
  onLogo?: (e: React.MouseEvent) => void;
  /** header: sağ kümeye ek öğe (mobilde ⌕) · footer: sütunlar ve alt satır. */
  children?: React.ReactNode;
  /** Varsayılan arama kutusu (true), kendi öğeniz ya da false. Mobilde çizilmez. */
  arama?: boolean | React.ReactNode;
  aramaDeger?: string;
  onArama?: (q: string) => void;
  /** Telefonda başlıkta simge + sayaç (alt sekme çubuğu çizilmediğinde; SiteShell verir). */
  sayacMobil?: boolean;
  /** Teklif/Sepet sayacı. Verilmezse çizilmez. */
  sayac?: number | null;
  /** Varsayılan kipe göre "Teklif" / "Sepet". */
  sayacEtiketi?: string;
  kip?: 'teklif' | 'satis';
  onSayacClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** İletişim paneli (K37-c). */
  onIletisim?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onHesap?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** Tam ekran menü. */
  onMenu?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** Hesap simgesinin adı: false "Giriş yap", true "Hesabım". */
  girisYapildi?: boolean;
  /** Menü düğmesinin yerine kendi öğeniz (verilmezse yerleşik menü simgesi). */
  sonEk?: React.ReactNode;
  /** "İki kat" header seçeneği (varsayılan değil). */
  ikiKat?: boolean;
  /** f-128 OPS-581 firma değiştirici (hesap simgesinin solunda). */
  firma?: { etiket: string; secenekler: Array<{ id: string; ad: string }>; secili: string; onSec: (id: string) => void } | null;
  /** Giriş yapan kullanıcı: hesap simgesinin yerinde baş harfli yuvarlak; ad üstüne gelince görünür. */
  kullanici?: { harf: string; ad?: string } | null;
  /** İndirme Merkezi simgesi (masaüstü ve mobil header). */
  onIndir?: (e: React.MouseEvent) => void;
  /** Mobil: header'ın solunda ‹ geri (uygulama gibi). SiteShell, serit.geri varsa verir: önceki sayfa sitedense ona, değilse üst sayfaya döner. */
  geri?: { ad: string; onClick: (e: React.MouseEvent) => void } | null;
  /** ikiKat masaüstü: ikinci kat "Ürünler ⌄" açılır ürün menüsü (MegaMenu props). */
  urunMenu?: MegaMenuProps;
  /** urunMenu yanında ikinci kattaki doğrudan bağlantılar (Uygulama alanları · Markalar · Nasıl teklif alınır). */
  ikinciSira?: Array<{ ad: string; href?: string; onClick?: (e: React.MouseEvent) => void }>;
  /** urunMenu varken ikinci katın sağı (simge + ad): Rehberler · Hesapla · İndirme Merkezi · Ara · WhatsApp. Verilince üst kattaki Atölye, İletişim ve İndir çizilmez. dis: yeni sekmede. */
  ikinciSag?: Array<{ ad: string; ikon?: string; href?: string; dis?: boolean; onClick?: (e: React.MouseEvent) => void }>;
  yapiskan?: boolean;
  mobil?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}

/* ShellBand — site kabuğu (S5 · DESIGN-MENU ds-cevap 10-23 madde 1, düzeltilmiş). Kaynak: Site S5.dc.html header/footer.
 * header varsayılan TEK BANT (masaüstü): beyaz, alt 1 px hairline, en az 74 px, dolgu 0 40, gap 26:
 *   logo (32, -tamrenk) · arama (surface-inset, köşe 25, en az 50) · İletişim (yalnız simge, panel açar K37-c) ·
 *   Teklif/Sepet (simge + yazı, 44 px, 1,5 px petrol kenar, köşe 24, Schibsted 600 16, artısız belge/araba, sayaç rozeti 24 px; dolu değil, K5) ·
 *   Hesap/Giriş (yalnız simge) · Menü (simge). "Ürünler" header'da yok.
 *   Simge düğmeleri 44×44, petrol, 22 px çizgi simge (assets/icons/ui çizimleri; DS kendi simgesini çizmez).
 * ikiKat + urunMenu (masaüstü, Recep 10-30): ikinci kat "Ürünler ⌄" (MegaMenu) · doğrudan bağlantılar · sağda Rehberler · Hesapla · İndirme Merkezi · Ara · WhatsApp. Eski ürün grubu şeridi ve Atölye ⌄ kaldırıldı.
 * header (mobil, Alternatifler 6a): 56 px, dolgu 0 16, logo 24, sağda children (⌕) + menü.
 * Bantlar kenardan kenara; içerikleri --icerik-max (1440) çizgisinde ortalı (kabuk kararı 10-26).
 * footer: --primary-navy (#0B4F6C petrol), logo -tamrenk-koyu, metin --text-on-dark / --text-on-dark-muted. */
const TEKLIF = <><path d="M5 5h10v15H5z"></path><path d="M8 9h4M8 12.5h4M8 16h2"></path></>;
const SEPET = <><path d="M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.2"></path><circle cx="9.5" cy="19.5" r="1.3"></circle><circle cx="17" cy="19.5" r="1.3"></circle></>;
const ILETISIM = <path d="M3.5 5h15v10H11l-4 3.5V15H3.5z"></path>;
const HESAP = <><circle cx="11" cy="7.5" r="3.4"></circle><path d="M4.5 18.5c0-3.6 2.9-5.8 6.5-5.8s6.5 2.2 6.5 5.8"></path></>;
const INDIR = <><path d="M11 3.5v9.5M7 9l4 4 4-4"></path><path d="M4 14v3.5h14V14"></path></>; /* İndirme Merkezi (Recep 10-27) · assets/icons/ui/venthub-ui-indir-22.svg */
const MENU = <path d="M3.5 6h15M3.5 11h15M3.5 16h15"></path>; /* S5 header satır içi çizimi (ds-cevap 10-23b madde 2): 18 px, çizgi 1.6 */
export function ShellBand({ firma, kullanici, onIndir, geri, genisOrta = false, kucukBaslik, rol = 'header', logoSrc, logoMetni, logoHref, onLogo, children, arama, aramaDeger, onArama, sayac, sayacEtiketi, kip = 'teklif', onSayacClick, onIletisim, onHesap, onMenu, girisYapildi = false, sayacMobil = false, sonEk, ikiKat = false, urunMenu, ikinciSira, ikinciSag, yapiskan = false, mobil = false, metin, style, ...rest }: ShellBandProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let s: string | null | undefined = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const [buyuk, setBuyuk] = React.useState(true); /* TSR-105: sunucu ile ilk istemci çıktısı aynı (hidrasyon); gerçek genişlik efektte okunur */
  const [ustS, setUstS] = React.useState(false); /* footer erken dönüşünden önce: hook sırası her kipte aynı */
  React.useEffect(() => {
    if (!ikiKat || typeof window === 'undefined' || !window.matchMedia) return;
    const m = window.matchMedia('(min-width: 1180px)'), f = () => setBuyuk(m.matches);
    f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f);
  }, [ikiKat]);
  if (rol === 'footer') {
    return (
      <footer data-koyu="" /* 11-20 OPS ek3 3: koyu zeminde açık odak halkası (tokens/taban.css [data-koyu]) */ style={{ background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', padding: mobil ? '28px var(--space-page-mobile)' : '34px max(var(--space-page), calc((100% - var(--icerik-max)) / 2))', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-24)', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', ...style }} {...rest}>
        {logoSrc ? (logoHref ? <a href={logoHref} style={{ position: 'relative', display: 'block', alignSelf: 'flex-start' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span><img src={logoSrc} alt="VentHub" style={{ height: 'var(--bosluk-28)', display: 'block' }} /></a> : <img src={logoSrc} alt="VentHub" style={{ height: 'var(--bosluk-28)', display: 'block', alignSelf: 'flex-start' }} />) : null}
        {children}
      </footer>
    );
  }
  const satis = kip === 'satis';
  const yazili = ikiKat && buyuk && !mobil;
  const svg = (ic: React.ReactNode, w = 22, sw = 1.5) => <svg viewBox="0 0 22 22" width={w} height={w} fill="none" aria-hidden="true" style={{ display: 'block', flex: 'none', stroke: 'currentColor', strokeWidth: sw, strokeLinecap: 'round', strokeLinejoin: 'round' }}>{ic}</svg>;
  const simgeB = (ic: React.ReactNode, ad: string, f: ((e: React.MouseEvent<HTMLButtonElement>) => void) | undefined, yazi?: boolean, w?: number, sw?: number) => (
    <Button tur="ikon" type="button" onClick={f as ((e: React.MouseEvent) => void) | undefined} aria-label={yazi ? undefined : ad} title={yazi ? undefined : ad} style={{ flex: 'none', minWidth: 'var(--hedef-min)', height: 'var(--hedef-min)', padding: yazi ? '0 4px' : 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-8)', border: 0, borderRadius: 'var(--radius-dugme)', background: 'transparent', color: 'hsl(var(--primary-navy))', fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-body)', fontWeight: 500, whiteSpace: 'nowrap', cursor: 'pointer', WebkitAppearance: 'none' }}>
      {svg(ic, w, sw)}{yazi ? <span style={{ color: 'hsl(var(--text-strong))' }}>{ad}</span> : null}
    </Button>
  );
  const logo = logoSrc ? <img src={logoSrc} alt="VentHub" style={{ height: mobil ? '24px' : '32px', width: 'auto', display: 'block', flex: 'none' }} /> : logoMetni ? <span style={{ flex: 'none', fontFamily: 'var(--font-baslik)', fontSize: mobil ? 'var(--size-body)' : 'var(--size-h3)', fontWeight: 700, color: 'hsl(var(--primary-navy))', whiteSpace: 'nowrap' }}>{logoMetni}</span> : null;
  const aramaEl = arama === false || mobil ? null : arama && arama !== true ? arama : (
    <label style={{ flex: '1 1 240px', minWidth: '140px', maxWidth: '620px', minHeight: '50px', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', padding: '0 var(--bosluk-16)', boxSizing: 'border-box', borderRadius: 'var(--radius-kart-buyuk)', background: 'hsl(var(--surface-inset))' }}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" style={{ flex: 'none', stroke: 'hsl(var(--text-body))', strokeWidth: 1.8, strokeLinecap: 'round' }}><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg>
      <input data-cercevesiz="" value={aramaDeger} onChange={onArama ? (e) => onArama(e.target.value) : undefined} placeholder={M('tx.aramaIpucu')} aria-label={M('t.ara-2')} style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: 'transparent', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-strong))' }} />
    </label>
  );
  const sayacEl = typeof sayac === 'number' && !mobil ? (
    <button type="button" data-vh-ucus-hedef="teklif" onClick={onSayacClick} onMouseEnter={() => setUstS(true)} onMouseLeave={() => setUstS(false)} data-not="11-24 Recep seçim C (surec/secenek-teklif-dugmesi-2026-11-24.html): açık kiremit zemin, kiremit yazı, sayaç dolu kiremit" style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: '9px', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-16) 0 var(--bosluk-14)', boxSizing: 'border-box', border: 0, borderRadius: 'var(--radius-kart-buyuk)', background: ustS ? 'hsl(var(--action-terracotta-deep) / 0.16)' : 'hsl(var(--action-terracotta-deep) / 0.1)', color: 'hsl(var(--action-terracotta-ink))' /* 5.46:1 · üstünde 5.02:1 (deep 4.19'du) */, transition: 'background-color var(--hareket-hizli) var(--hareket-egri)', fontFamily: 'var(--font-baslik)', fontSize: 'var(--size-body)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer', WebkitAppearance: 'none' }}> {/* renk kararı A: teklif/sepet kiremit */}
      <svg viewBox={satis ? '0 0 24 24' : '-2 0 24 24'} width="20" height="20" fill="none" aria-hidden="true" style={{ flex: 'none', stroke: 'currentColor', strokeWidth: satis ? 1.8 : 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }}>{satis ? SEPET : TEKLIF}</svg>
      {sayacEtiketi ?? (satis ? M('t.sepet') : M('t.teklif'))}
      {sayac > 0 ? <span style={{ minWidth: 'var(--simge-24)', height: 'var(--simge-24)', padding: '0 var(--bosluk-6)', boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--action-terracotta-deep))', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' }}>{sayac}</span> : null}
    </button>
  ) : null;
  /* B6 11-26: alt sekme çubuğu yokken (ürün sayfası satın alma çubuğu) telefonda başlıkta simge + sayaç; 44 px, renk masaüstüyle aynı kiremit. */
  const sayacMob = typeof sayac === 'number' && mobil && sayacMobil ? (
    <button type="button" data-vh-ucus-hedef="teklif" onClick={onSayacClick} aria-label={(sayacEtiketi ?? (satis ? M('t.sepet') : M('t.teklif'))) + (sayac > 0 ? ' · ' + sayac : '')} style={{ position: 'relative', flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, borderRadius: 'var(--radius-kart-buyuk)', background: 'hsl(var(--action-terracotta-deep) / 0.1)', color: 'hsl(var(--action-terracotta-ink))', cursor: 'pointer', WebkitAppearance: 'none' }}>
      <svg viewBox={satis ? '0 0 24 24' : '-2 0 24 24'} width="20" height="20" fill="none" aria-hidden="true" style={{ stroke: 'currentColor', strokeWidth: satis ? 1.8 : 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }}>{satis ? SEPET : TEKLIF}</svg>
      {sayac > 0 ? <span aria-hidden="true" style={{ position: 'absolute', top: 'var(--bosluk-2)', right: 'var(--bosluk-2)', minWidth: 'var(--bosluk-18)', height: 'var(--bosluk-18)', padding: '0 var(--bosluk-4)', boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--action-terracotta-deep))', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-overline)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontVariantNumeric: 'tabular-nums' }}>{sayac}</span> : null}
    </button>
  ) : null;
  const hesapAd = girisYapildi ? M('t.hesabim-2') : M('t.giris-yap');
  return (
    <div style={{ position: yapiskan ? 'sticky' : 'relative', top: yapiskan ? 0 : undefined, zIndex: 30, fontFamily: 'var(--font-sans)', ...style }} {...rest}>
      <header style={{ background: 'hsl(var(--surface-card))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', minHeight: mobil ? '48px' : '74px' /* Ada 10-27: mobil 48 */, padding: mobil ? '0 16px' : '0 max(var(--space-page), calc((100% - var(--icerik-max)) / 2))', boxSizing: 'border-box', display: urunMenu && !mobil && aramaEl ? 'grid' : 'flex' /* TSR-105: arama çizilmiyorsa üç sütun kaymasın */, gridTemplateColumns: urunMenu && !mobil && aramaEl ? 'minmax(max-content,1fr) minmax(280px,640px) minmax(max-content,1fr)' : undefined /* Recep 10-30: arama ortada (sol logo, sağ hesap · Teklif · menü eşit sütun) */, alignItems: 'center', gap: mobil ? '12px' : '26px', color: 'hsl(var(--text-strong))' }}>
        {mobil && geri ? <a href="#" onClick={geri.onClick} aria-label={geri.ad ? M('ds.geri') + ' · ' + geri.ad : M('ds.geri') /* TSR-134: ad boşsa (geçmişe dönüş, hedef bilinmiyor) yalnız "Geri" */} title={geri.ad || M('ds.geri')} style={{ flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', margin: '0 calc(-1 * var(--bosluk-8)) 0 calc(-1 * var(--bosluk-12))', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(var(--primary-navy))', textDecoration: 'none' }}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"></path></svg></a> : null /* Recep 10-27 (canlı): uygulama gibi geri — geldiğin sayfaya döner; doğrudan açıldıysa üst sayfaya (seri) */}
        {mobil && kucukBaslik && kucukBaslik.ad ? <span title={kucukBaslik.ad} style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)' }}>{kucukBaslik.foto ? <span aria-hidden="true" style={{ width: 'var(--kontrol-32)', height: 'var(--kontrol-32)', flex: 'none', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle)) center / 80% no-repeat', backgroundImage: 'url(' + kucukBaslik.foto + ')' }}></span> : null}<b style={{ minWidth: 0, fontSize: 'var(--size-body)', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'hsl(var(--text-strong))' }}>{kucukBaslik.ad}</b></span> /* mobil dil 2A + 7a: başta logo, kapak geçilince ürün adı */ : logo ? (logoHref || onLogo ? <a href={logoHref || '#'} onClick={onLogo ? (e) => { e.preventDefault(); onLogo(e); } : undefined} aria-label={!logoSrc && logoMetni ? logoMetni + ' · ' + M('tx.e_anasayfa') : M('tx.e_anasayfa')} style={{ display: 'flex', alignItems: 'center', flex: 'none', minHeight: 'var(--hedef-min)', margin: 'calc((var(--bosluk-24) - var(--hedef-min)) / 2) 0' /* 11-03: basma alanı 44 px, yerleşim değişmez */ }}>{logo}</a> : logo) : null /* Recep 10-27: logo ana sayfaya yönlendiriciyle gider (önizlemede href tek başına boşa düşüyordu) */}
        {aramaEl}
        <div style={{ marginLeft: 'auto', flex: genisOrta ? '1 1 auto' : 'none', minWidth: 0, justifyContent: 'flex-end', display: 'flex', alignItems: 'center', gap: mobil ? '4px' : yazili ? '18px' : '10px', whiteSpace: 'nowrap', fontSize: 'var(--size-body)', color: 'hsl(var(--text-strong))' }}>
                    {children}
          {mobil && onIndir ? simgeB(INDIR, M('ds.belgeler'), onIndir, false) : null}
          {!mobil && !urunMenu ? simgeB(ILETISIM, M('t.iletisim'), onIletisim, false) : null}
          {!mobil && !urunMenu && onIndir ? simgeB(INDIR, M('ds.belgeler'), onIndir, false) : null /* Recep 10-30: ürün menüsü varken Atölye, İletişim, İndir ikinci katta (sağda) */}
          {sayacEl}{sayacMob}{null /* Recep 10-30: sıra Teklif · Hesap · Menü — simgeler (hesap + ☰) sağda birlikte, yazılı Teklif onların solunda — simgeler tek grupta, menü en sağda */}
          {firma && Array.isArray(firma.secenekler) && firma.secenekler.length > 1 ? <label data-firma-degis="" title={firma.etiket} style={{ position: 'relative', flex: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--hedef-min)', maxWidth: mobil ? '132px' : '220px' }}><span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0,0,0,0)' }}>{firma.etiket}</span><select value={firma.secili || ''} onChange={(e) => firma.onSec && firma.onSec(e.target.value)} style={{ boxSizing: 'border-box', width: '100%', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-24) 0 var(--bosluk-10)', border: 'var(--cizgi-ince) solid hsl(var(--border-control))', borderRadius: 'var(--radius-dugme)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', fontFamily: 'inherit', fontSize: 'var(--size-body-small)', fontWeight: 600, textOverflow: 'ellipsis' }}>{firma.secenekler.map((x) => <option key={x.id} value={x.id}>{x.ad}</option>)}</select></label> : null /* f-128 OPS-581 (Adobe Commerce B2B): firma değiştirici, hesap simgesinin solunda; seçili firma adı üst çubukta hep görünür */}
          {!mobil ? (kullanici && kullanici.harf ? <Button tur="ikon" type="button" onClick={onHesap as ((e: React.MouseEvent) => void) | undefined} aria-label={kullanici.ad || hesapAd} title={kullanici.ad || hesapAd} style={{ flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 0, background: 'transparent', cursor: 'pointer' }}><span aria-hidden="true" style={{ width: 'var(--kontrol-32, 32px)', height: 'var(--kontrol-32, 32px)', borderRadius: '50%', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)', fontWeight: 700, letterSpacing: '0.02em' }}>{kullanici.harf}</span></Button> : simgeB(HESAP, hesapAd, onHesap, false)) : null /* Recep 10-28: giriş yapınca baş harfli yuvarlak (adı üstüne gelince) */}
          {sonEk !== undefined ? sonEk : simgeB(MENU, M('t.menu-2'), onMenu, false, 18, 1.6)}
        </div>
      </header>
      {ikiKat && urunMenu && !mobil ? ( /* Recep 10-30: ikinci kat = "Ürünler ⌄" (MegaMenu) + birkaç doğrudan bağlantı; grup şeridi yerine */
        <div style={{ position: 'relative' }}><nav aria-label={M('f.urunler')} style={{ display: 'flex', alignItems: 'stretch', gap: 'var(--bosluk-24)', overflowX: 'auto', scrollbarWidth: 'none', padding: '0 max(var(--space-page), calc((100% - var(--icerik-max)) / 2))', minHeight: '46px', background: 'hsl(var(--surface-card))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
          <MegaMenu {...urunMenu} metin={metin} />
          {(ikinciSira || []).filter((k, i) => yazili || i === 0) /* 1180 px altında yalnız Uygulama alanları; Markalar ve Nasıl teklif alınır menüde ve alt bilgide */.map((k, i) => <a key={i} href={k.href || '#'} onClick={k.onClick ? (e) => { e.preventDefault(); k.onClick!(e); } : undefined} style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 500, color: 'hsl(var(--text-strong))', textDecoration: 'none', whiteSpace: 'nowrap' }}>{k.ad}</a>)}
          {ikinciSag && ikinciSag.length ? <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'stretch', gap: 'var(--bosluk-16)' }}>{ikinciSag.map((k, i) => { const Oge = (k.href || k.onClick ? 'a' : 'span') as 'a'; /* adres de eylem de yoksa (numara verisi bekleyen Ara/WhatsApp, TSR-149) ölü "#" bağlantısı değil, aynı görünümlü yazı */ return <Oge key={i} href={k.href || (k.onClick ? '#' : undefined)} target={k.dis ? '_blank' : undefined} rel={k.dis ? 'noopener' : undefined} onClick={k.onClick ? (e) => { e.preventDefault(); k.onClick!(e); } : undefined} style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--bosluk-6)', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 500, color: 'hsl(var(--primary-navy))', textDecoration: 'none', whiteSpace: 'nowrap' }}>{k.ikon ? <img src={k.ikon} alt="" aria-hidden="true" width={18} height={18} /> : null}{k.ad}</Oge>; })}</span> : null /* Recep 10-30: sağdakiler her genişlikte simge + ad (yalnız simge istenmedi); dar ekranda soldaki ikincil bağlantılar gizlenir */ /* Recep 10-30: Rehberler · Hesapla · İndirme Merkezi · Ara · WhatsApp — Atölye açılır menüsü yerine doğrudan */}
        </nav></div>
      ) : null}
    </div>
  );
}
