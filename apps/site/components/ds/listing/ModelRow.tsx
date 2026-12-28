'use client';

import React from 'react';
import { AdetHap } from './AdetHap';
import { PhotoStage } from '../photo/PhotoStage';
import { QuoteRequestButton } from '../button/QuoteRequestButton';
import { CompareButton } from '../button/CompareButton';
import { Button } from '../button/Button';
import { SwipeRow } from '../surface/SwipeRow';
import { KiyasBaglam, OnizlemeBaglam, SecimBaglam, ListeBaglam, ToastBaglam, uzunBas, ucur } from '../shell/KiyasBaglam';

/**
 * ModelRow — model satırı: 60 px fotoğraf sahnesi · ad + kod (+ AC/EC) · alt kategorinin iki değeri · fiyat · ⇄ + teklif/sepet.
 * İhtiyacınız girilince sonuç etiketi (kademe · ses + Yeter/Sınırda/Yetmez). = `ProductCard yerlesim="liste"`.
 * Kaynak: Foto Dili Akış 4 · foto-ve-kart-kurali §4 · S5 6c-3 · kopya-secimi kararları 4, 5, 8, 20, 25, 40.
 */
export interface ModelRowDeger {
  v?: string | null;
  birim?: string;
  /** Dönüştürülmüş değer (ikinci satır). Arşiv .d.ts'te yok, kodda var. */
  ek?: string;
}
export interface ModelRowUrun {
  sku: string;
  /** 11-27 TSR-57 6: model sayfasının adresi (model adı gerçek bağlantı olur). */
  href?: string;
  /** Kısa ad: marka başta yazmaz ("Lineo 150 Quiet"). Tam ad aria-label'da. */
  ad: string;
  marka?: string;
  kod?: string;
  /** "AC" · "EC" — kodun sağında. */
  motor?: string;
  seri?: string;
  /** Alt kategori ayarındaki değerler (kanal fanı: debi + ses). Boş değerin hücresi boş kalır. */
  degerler?: ModelRowDeger[];
  gorseller?: string[];
  /** Görsel modelin değil serinin (urun.gs): "Seri görseli" yazılır (11-21). */
  seriGorseli?: boolean;
  fiyat?: number | null;
  /** Satırın kendi teklif gerekçesi, ör. "Stokta yok, teklif isteyin". Fiyatsız satış satırında varsayılan "fiyat için teklif" metninin yerine yazılır; yoksa davranış değişmez. */
  teklifNot?: string;
}
export interface ModelRowSonuc {
  /** "3. hız · 28,5 dB(A)". */
  metin?: string;
  durum?: 'yeter' | 'sinirda' | 'yetmez';
  /** Mekân seçili ve sınır altıysa sınır değeri (dB(A)). */
  sinirAlti?: number | string;
}
export interface ModelRowProps extends Omit<React.ComponentPropsWithoutRef<'div'>, 'style' | 'onClick'> {
  urun: ModelRowUrun;
  /** 'bilgi': tanıtım sayfası (Aile) — fiyat, teklif/sepet yok, yalnız ⇄ kıyas; satır ürün sayfasına götürür. */
  kip?: 'teklif' | 'satis' | 'bilgi';
  listede?: boolean;
  karsilastirmada?: boolean;
  onEkle?: (sku: string, eylem: 'teklif' | 'sepet') => void;
  onKarsilastir?: (sku: string) => void;
  onAc?: (sku: string) => void;
  /** İhtiyaç girilince. Verilmezse etiket yok. */
  sonuc?: ModelRowSonuc | null;
  /** Arama sonucu ya da kategori listesi: seri adı satırda yazar (karar 15). */
  seriGoster?: boolean;
  /** Gösterilen değer sütunu (ListToolbar "Sütunlar" ile artar). Varsayılan 2. */
  degerSayisi?: number;
  mobil?: boolean;
  /** Mobil satır boyu. 'sik' (varsayılan): foto 64×56, iki kat. 'genis': foto 104 kare solda · ad · ana değer · altta fiyat solda, eylemler sağda (arama sonucu, kategori listesi). Masaüstünde etkisiz. */
  boy?: 'sik' | 'genis';
  /** Form içinde ürün seçme (teklif formu): satır bağlantı değil, karşılaştırma ve fiyat yok; tek eylem "+ Ekle" → "✓ Listede" (ds.teklif-ekle / ds.teklif-listede). */
  secim?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  /** Sayı biçimi (Intl yerel kodu). Varsayılan 'tr-TR'. */
  yerel?: string;
  style?: React.CSSProperties;
}
/* ModelRow — model satırı (Foto Dili Akış 4 · foto-ve-kart-kurali §4 · S5 6c-3 · kararlar 4, 5, 8, 20, 25, 40). = ProductCard yerlesim="liste".
 * Masaüstü: 72 px foto (60 px sahne) · ad + kod (+ AC/EC kodun sağında) · ürün türünün 2–3 değeri · fiyat 150 (+ KDV %20 altında) · ⇄ + teklif/sepet 96.
 *   Sütunlar sabit (MODEL_ROW_COLUMNS): satırlar alt alta hizalı. Satış kipinde fiyatsız modelde "Fiyat için teklif isteyin".
 * Satır: beyaz, 1 px hairline, köşe 14, dolgu 6 12 6 6, gap 16. Ad 15/600 · kod 12 text-body · değer 14 (sayı kalın) · fiyat Onest 17/700 tabular.
 * Sonuç etiketi (İhtiyacınız girilince): ad altında "{kademe} · {dB} dB(A)" 13/600 + durum rozeti 22 px (Yeter · Sınırda · Yetmez); yetmez satırda ad --text-muted.
 * Mobil (ds-cevap 10-24b): foto 64×56 · ad en çok 2 satır · kod · motor · seri tek satır · değerler 13 px, her değer bütün (kırılmaz); sığmayan değer bütün olarak alt satıra geçer, en çok 2 satır. Satır içinde yatay kaydırma yok (ds-cevap 10-24c).
 *   Teklif kipinde tek kat; satış kipinde iki kat (alt: fiyat + "+ KDV %20" | ⇄ + sepet; fiyatsızda "Fiyat için teklif isteyin" + teklif). */
/* Masaüstü sütunları sabit (kart-dili 10-24): satırlar ve ModelList başlık satırı aynı ızgarada hizalanır.
 * Ad sütunu önce genişlik alır (en az 170, 2fr; değerler en az 72, 1fr). Ad üstte (sığmazsa en çok 2 satır, sonra …), altında kod · motor · seri ayrı satır (ds-cevap 10-24h madde 3).
 * Alt satır tek satır: kod ve motor kesilmez, yalnız seri adı "…" ile biter; satırın title'ı tam metin. */
export const MODEL_ROW_COLUMNS = (n: number, bilgi?: boolean): string => '72px minmax(clamp(170px,22vw,260px),2fr)' + (n ? ' repeat(' + n + ', minmax(72px,1fr))' : '') + (bilgi ? ' 96px' : ' 150px 96px'); /* bilgi kipi: fiyat sütunu yok; eylem sütunu teklif + ⇄ (11-20 Recep: seri sayfasında teklif listesine ekleme) */
import { formatPrice, kdvEtiket } from '../data/bicim'; /* para yazımı tek kaynak */
import { AdMetni } from '../data/AdMetni'; /* URN-422 */
import { ayracBagla, olcuBagla } from '../data/olcu'; /* URN-422 */
const ROZET: Record<string, { bg: string; fg: string; bd: string; k: string }> = {
  yeter: { bg: 'hsl(var(--primary-navy))', fg: 'hsl(var(--text-on-dark))', bd: 'hsl(var(--primary-navy))', k: 't.yeter-2' },
  sinirda: { bg: 'hsl(var(--surface-card))', fg: 'hsl(var(--text-strong))', bd: 'hsl(var(--warn-amber))', k: 't.sinirda-2' },
  yetmez: { bg: 'hsl(var(--surface-inset))', fg: 'hsl(var(--text-muted))', bd: 'hsl(var(--surface-inset))', k: 't.yetmez-2' }
};
export function ModelRow({ urun, kip = 'teklif', listede, karsilastirmada: karsilastirmadaP, onEkle, onKarsilastir: onKarsilastirP, onAc, sonuc, seriGoster = false, degerSayisi = 2, mobil = false, boy = 'sik', secim = false, metin, yerel = 'tr-TR', style, ...rest }: ModelRowProps) {
  const LB = React.useContext(ListeBaglam), TB = React.useContext(ToastBaglam), [adetAc, setAdetAc] = React.useState(false), adT = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const adetGoster = () => { setAdetAc(true); clearTimeout(adT.current); adT.current = setTimeout(() => setAdetAc(false), 2200); } /* 11-23: kartla aynı (AdetHap) */;
  const ON = React.useContext(OnizlemeBaglam), SB = React.useContext(SecimBaglam), sec = !!(SB && urun && SB.L.includes(urun.sku));
  const KB = React.useContext(KiyasBaglam); /* kıyas kabuktan (Ada 4): çağıran vermezse kabuğun kıyas listesi */
  const onKarsilastir = onKarsilastirP || (KB && urun ? () => KB.cevir(urun.sku, { adlar: { tr: urun.ad, en: urun.ad }, foto: urun.gorseller?.[0] }) : undefined), karsilastirmada = karsilastirmadaP ?? (KB && urun ? KB.skular.includes(urun.sku) : undefined);
  const [hv, setHv] = React.useState(false);
  const [icL, setIcL] = React.useState(false);
  const [icK, setIcK] = React.useState(false);
  if (!urun) return null;
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const bilgi = kip === 'bilgi' /* tanıtım sayfası (Aile, Recep 11-02): fiyat, stok, teklif/sepet yok; yalnız kıyas. Satın alma yalnız ürün sayfasında. */, fiyatVar = !bilgi && typeof urun.fiyat === 'number' && urun.fiyat > 0, satis = kip === 'satis', showPrice = satis && fiyatVar;
  const L = listede ?? (LB && LB.adet ? LB.adet(urun.sku) > 0 : icL) /* 11-21 OPS ek7 5: durum listeden (ProductCard ile aynı) */, K = karsilastirmada ?? icK;
  const dur = (e?: React.SyntheticEvent) => e && e.stopPropagation && e.stopPropagation();
  const ac = () => onAc && onAc(urun.sku);
  const foto = (urun.gorseller || [])[0];
  const yetmez = sonuc && sonuc.durum === 'yetmez';
  const degerler = (urun.degerler || []).slice(0, Math.max(0, degerSayisi));
  const dolu = (d?: ModelRowDeger) => d && d.v !== undefined && d.v !== null && String(d.v).trim() !== '';
  const tamAd = [urun.marka && !String(urun.ad || '').toLowerCase().startsWith(String(urun.marka).toLowerCase()) ? urun.marka : null, urun.ad].filter(Boolean).join(' ') + (urun.kod ? ' · ' + urun.kod : '');
  /* secim (10-27, form içinde ürün seçme · teklif formu A yolu): satır bağlantı değil (sayfadan çıkarmaz), karşılaştırma ve fiyat yok; tek eylem "+ Ekle" → "✓ Listede". */
  const eylemler = secim ? (
    <span style={{ display: 'flex', flex: 'none' }}><Button tur={L ? 'sade' : 'cerceveli'} onClick={(e) => { dur(e); if (listede === undefined) setIcL(true); onEkle?.(urun.sku, 'teklif'); }}>{L ? '✓ ' + M('ds.teklif-listede') : '+ ' + M('ds.teklif-ekle')}</Button></span>
  ) : (
    <span style={{ display: 'flex', gap: 'var(--bosluk-6)', flex: 'none' }}>
      {/* 11-20 Recep "tamam": seri (bilgi) sayfasında da teklif listesine ekleme; fiyat ve sepet yine yalnız ürün sayfasında */}{LB && (adetAc || LB.adet(urun.sku) > 0) ? <AdetHap urun={urun} kip={kip} M={M} LB={LB} acik={adetAc} onGoster={adetGoster} onKapat={() => { if (listede === undefined) setIcL(false); setAdetAc(false); clearTimeout(adT.current); }} /> : <QuoteRequestButton urunAd={urun.ad} kip={bilgi ? 'teklif' : kip} fiyatVar={bilgi ? false : fiyatVar} listede={L} metin={metin} onClick={(e) => { dur(e); const fotoT = (urun.gorseller || [])[0]; if (L && LB && LB.onSil) { LB.onSil(urun.sku); if (listede === undefined) setIcL(false); TB?.goster({ metin: M(showPrice ? 'ds.tost-sepetten-cikarildi' : 'ds.tost-cikarildi', { ad: urun.ad }), foto: fotoT, geri: () => onEkle?.(urun.sku, showPrice ? 'sepet' : 'teklif') }); return; } /* 11-20 OPS ek3 14a: dolu (listede) simgeye basış listeden çıkarır; adet ürün sayfasında ve teklif çekmecesinde değişir */ if (listede === undefined) setIcL(true); onEkle?.(urun.sku, showPrice ? 'sepet' : 'teklif'); TB?.goster({ metin: M(showPrice ? 'ds.tost-sepete-eklendi' : 'ds.tost-eklendi', { ad: urun.ad }), foto: fotoT, geri: LB && LB.onSil ? () => LB.onSil?.(urun.sku) : undefined }); }} />}
      <CompareButton secili={K} metin={metin} urunAd={urun.ad} onClick={(e) => { dur(e); if (karsilastirmada === undefined) setIcK((v) => !v); onKarsilastir?.(urun.sku); }} style={{ border: 0 }} />
    </span>
  );
  const roz = sonuc && sonuc.durum ? ROZET[sonuc.durum] : undefined;
  const adBlok = (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}>
      {React.createElement(urun.href && !secim ? 'a' : 'span', { title: urun.ad, href: urun.href && !secim ? urun.href : undefined, tabIndex: urun.href && !secim ? -1 : undefined /* satırın kendisi odaklanır; bağlantı yeni sekme ve kopyalama için */, onClick: urun.href && !secim ? (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) { e.stopPropagation(); return; } e.preventDefault(); } : undefined, style: { fontSize: 'var(--size-body-small)', fontWeight: 'var(--weight-baslik)', lineHeight: 1.3, color: yetmez ? 'hsl(var(--text-muted))' : 'hsl(var(--primary-navy))', textDecoration: urun.href && !secim ? 'underline' : 'none', textDecorationColor: 'hsl(var(--primary-navy) / .35)', textUnderlineOffset: '3px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'break-word', minWidth: 0, textWrap: 'balance' } }, <AdMetni ad={urun.ad} />) /* URN-422: ad sonu bağı + balance (AdMetni) */ /* 11-27 TSR-57 6: model adı gerçek bağlantı (href) ve basılabilirlik göstergesi (petrol + alt çizgi); satıra basış eskisi gibi */}
      {urun.kod || urun.motor || (seriGoster && urun.seri) ? <span title={[urun.kod, urun.motor, seriGoster ? urun.seri : null].filter(Boolean).join(' · ')} style={{ display: 'flex', minWidth: 0, fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}><span style={{ flex: 'none' }}>{urun.kod}{urun.motor ? <>{urun.kod ? ' · ' : ''}<b style={{ fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{urun.motor}</b></> : null}{seriGoster && urun.seri && (urun.kod || urun.motor) ? '\u00a0·\u00a0' : ''}</span>{seriGoster && urun.seri ? <span style={{ flex: '0 1 auto', minWidth: '4em', overflow: 'hidden', textOverflow: 'ellipsis' }}>{urun.seri}</span> : null}</span> : null}
      {sonuc ? (
        <span style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-8)', flexWrap: 'wrap', marginTop: 'var(--bosluk-2)' }}>
          {sonuc.metin ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{olcuBagla(ayracBagla(sonuc.metin))}</span> : null}
          {roz ? <span style={{ display: 'inline-flex', alignItems: 'center', height: 'var(--simge-22)', padding: '0 9px', boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-ince) solid ' + roz.bd, background: roz.bg, color: roz.fg, fontSize: 'var(--size-overline)', fontWeight: 600, whiteSpace: 'nowrap' }}>{M(roz.k)}</span> : null}
        </span>
      ) : null}
    </span>
  );
  const degerYaz = (d: ModelRowDeger, i: number) => <span key={i} style={{ fontSize: mobil ? 'var(--size-overline)' : 'var(--size-caption)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{dolu(d) ? <><b style={{ fontWeight: 600 }}>{d.v}</b>{d.birim ? '\u00a0' + d.birim : ''}{d.ek ? <span title="converted" style={{ display: 'block', fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{d.ek}</span> : null}</> : <span aria-label={metin && metin['ds.veri-yok'] || undefined} style={{ color: 'hsl(var(--text-body))' }}>—</span> /* Recep 10-27: veri yoksa boş değil tire (sütun boş görünmesin) */}</span>;
  const fiyatEl = (px: number) => showPrice ? <span style={{ fontSize: px + 'px', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: 'hsl(var(--text-strong))' }}>{formatPrice(urun.fiyat ?? 0, yerel)}</span> : null;
  const kok = secim ? { 'aria-label': tamAd } : { ...(mobil && SB ? uzunBas(() => SB.cevir(urun.sku)) : mobil && ON ? uzunBas(() => ON.ac({ ...urun, kip, onEkle, onAc })) : {}), 'aria-selected': SB && SB.var ? sec : undefined, role: 'link', tabIndex: 0, 'aria-label': tamAd, onClick: SB && SB.var ? (e: React.MouseEvent) => { e.preventDefault(); SB.cevir(urun.sku); } : ac, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') ac(); }, onMouseEnter: () => setHv(true), onMouseLeave: () => setHv(false) };
  const kutu: React.CSSProperties = { boxSizing: 'border-box', background: sec ? 'hsl(var(--p2-tint))' : 'hsl(var(--surface-card))', outline: sec ? '2px solid hsl(var(--primary-navy))' : 'none', outlineOffset: 'calc(-1 * var(--bosluk-2))', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-ince) solid ' + (hv ? 'hsl(var(--border-control))' : 'hsl(var(--border-hairline))'), cursor: secim ? 'default' : 'pointer', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', transition: 'border-color var(--hareket-hizli) var(--hareket-egri)', minWidth: 0 };
  const genis = mobil && boy === 'genis'; /* Amazon açık iş (Recep 10-30): mobil geniş satır · foto 104 kare solda · ad · ana değer · altta fiyat solda, eylemler sağda */
  const fW = genis ? 104 : mobil ? 64 : 72, fH = genis ? 104 : mobil ? 56 : 60;
  const fotoEl = foto ? <span style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--bosluk-2)' }} title={urun.seriGorseli ? M('ds.seri-gorseli') : undefined}><PhotoStage src={foto} alt={urun.seriGorseli ? urun.ad + ' · ' + M('ds.seri-gorseli') : urun.ad} boy="satir" genislik={fW + 'px'} yukseklik={urun.seriGorseli ? fH - 16 : fH} />{urun.seriGorseli ? <span data-seri-gorseli="" style={{ display: 'block', whiteSpace: 'nowrap', fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--text-body))', lineHeight: 1.3 }}>{M('ds.seri-gorseli')}</span> : null}</span> /* 11-21 OPS ek7 8: seri görseli etiketli */ : <span style={{ width: fW + 'px', height: fH + 'px', flex: 'none', borderRadius: 'var(--radius-kucuk)', background: 'var(--foto-sahne-zemin)' }}></span>;
  /* Mobil ad bloğu (ds-cevap 10-24b): ad en çok 2 satır · kod · motor · seri tek satır (kesilir) · değerler bütün olarak kaydırılır, en çok 2 satır. */
  const altSatir = [urun.kod, urun.motor, seriGoster ? urun.seri : null].filter(Boolean).join(' · ');
  const adBlokMobil = (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}>
      <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 'var(--weight-baslik)', lineHeight: 1.25, color: yetmez ? 'hsl(var(--text-muted))' : 'hsl(var(--text-strong))', display: '-webkit-box', WebkitLineClamp: 3 /* URN-422 (5): "(renk n)" ayrımı kesilmesin */, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere', textWrap: 'balance' }}><AdMetni ad={urun.ad} /></span>
      {altSatir ? <span title={altSatir} style={{ display: 'flex', minWidth: 0, fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}><span style={{ flex: 'none' }}>{[urun.kod, urun.motor].filter(Boolean).join(' · ')}{seriGoster && urun.seri && (urun.kod || urun.motor) ? '\u00a0·\u00a0' : ''}</span>{seriGoster && urun.seri ? <span style={{ flex: '0 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{urun.seri}</span> : null}</span> : null}
      {sonuc ? adBlok.props.children[2] : null}
    </span>
  );
  if (mobil) {
    const ikiKat = (satis || bilgi) && !secim /* 11-20 OPS ek3 14b: bilgi (seri) satırında teklif + kıyas iki düğme 390'da sığmıyordu (15 px taşma); eylemler alt satırda */;
    /* Ada 4 (10-27 · mobil-kesif 3): satırı sola çek = Kıyasla (sağdaki eylem açılır), sağa çek = Ekle (teklif/sepet) — 11-24 OPS tur6 12: yorum koda uyduruldu (SwipeRow: sola çekince sağdaki eylem). Düğmeler satırda da duruyor. */
    /* 10-27 (Recep): aynı yöne tekrar çekmek geri alır (listedeyse çıkarır, kıyastaysa çıkarır); her işlemde üstte bildirim + Geri al. */
    const varL = LB ? LB.adet(urun.sku) > 0 : !!L, foto0 = (urun.gorseller || [])[0];
    const ekleCevir = () => { if (varL && LB && LB.onSil) { LB.onSil(urun.sku); setIcL(false); TB?.goster({ metin: M(showPrice ? 'ds.tost-sepetten-cikarildi' : 'ds.tost-cikarildi', { ad: urun.ad }), foto: foto0, geri: () => onEkle?.(urun.sku, showPrice ? 'sepet' : 'teklif') }); } else if (onEkle) { try { const im = foto0 && [...document.querySelectorAll('img')].find((x) => (x.currentSrc || x.src) === foto0 && x.getBoundingClientRect().width > 20); if (im) ucur(foto0, im); } catch { /* uçuş görseli en iyi çabadır */ } /* 11-24: kaydırarak eklemede de foto uçar */ if (listede === undefined) setIcL(true); onEkle(urun.sku, showPrice ? 'sepet' : 'teklif'); TB?.goster({ metin: M(showPrice ? 'ds.tost-sepete-eklendi' : 'ds.tost-eklendi', { ad: urun.ad }) /* 11-24 OPS tur6 3 */, foto: foto0, geri: LB && LB.onSil ? () => LB.onSil?.(urun.sku) : undefined }); } };
    const kiyasCevir = () => { const once = !!K; if (karsilastirmada === undefined) setIcK((v) => !v); onKarsilastir?.(urun.sku); TB?.goster({ metin: M(once ? 'ds.tost-kiyastan-cikti' : 'ds.tost-kiyasa-eklendi', { ad: urun.ad }), foto: foto0, geri: () => onKarsilastir?.(urun.sku) }); };
    const kayd = (icerik: React.ReactElement) => secim ? icerik : <SwipeRow sag={onKarsilastir ? { ad: K ? '✕ ' + M('ds.kaydir-kiyastan-cikar') : '⇄ ' + M('ds.kaydir-kiyasla'), onClick: kiyasCevir, ton: 'ikincil' } : undefined} sol={onEkle ? { ad: varL ? '✕ ' + M(showPrice ? 'ds.kaydir-sepetten-cikar' : 'ds.kaydir-listeden-cikar') /* 11-23 OPS tur2 11: satışta Sepetten çıkar */ : '+ ' + (showPrice ? M('t.sepete-ekle') : M('ds.kaydir-teklife')), onClick: ekleCevir, ton: varL ? 'sil' : 'teklif' } : undefined} style={{ borderRadius: 'var(--radius-kucuk)' }}>{icerik}</SwipeRow>;
    if (genis) {
      const [ana, ...oteki] = degerler.filter(dolu);
      return kayd(
        <div {...kok} style={{ ...kutu, display: 'flex', alignItems: 'stretch', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-6) var(--bosluk-10) var(--bosluk-6) var(--bosluk-6)', ...style }} {...rest}>
          {fotoEl}
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', paddingTop: 'var(--bosluk-2)' }}>
            {adBlokMobil}
            {ana ? <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 'var(--bosluk-10)', maxHeight: '2.8em', overflow: 'hidden', lineHeight: 1.35, marginTop: 'var(--bosluk-2)' }}><span style={{ fontSize: 'var(--size-body-small)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}><b style={{ fontWeight: 700 }}>{ana.v}</b>{ana.birim ? '\u00a0' + ana.birim : ''}</span>{oteki.map(degerYaz)}</span> : null}
            <span style={{ marginTop: 'auto', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 'var(--bosluk-8)', paddingTop: 'var(--bosluk-6)' }}>
              <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>{showPrice ? <>{fiyatEl(17)}<span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}>{kdvEtiket(M)}</span></> : satis && !secim ? <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', overflowWrap: 'anywhere' }}>{urun.teklifNot || M('ds.fiyat-icin-teklif')}</span> : null}</span>
              {eylemler}
            </span>
          </span>
        </div>
      );
    }
    return kayd(
      <div {...kok} style={{ ...kutu, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-6)', padding: 'var(--bosluk-6) var(--bosluk-10) var(--bosluk-6) var(--bosluk-6)', ...style }} {...rest}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', minWidth: 0 }}>
          {fotoEl}
          <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}>{adBlokMobil}{degerler.some(dolu) ? <span style={{ display: 'flex', flexWrap: 'wrap', columnGap: 'var(--bosluk-10)', rowGap: '0', maxHeight: '2.7em', overflow: 'hidden', lineHeight: 1.35, marginTop: 'var(--bosluk-2)', fontSize: 'var(--size-overline)' }}>{degerler.filter(dolu).map(degerYaz)}</span> : null}</span>
          {!ikiKat ? eylemler : null}
        </div>
        {ikiKat ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-6) var(--bosluk-10)', paddingLeft: 'var(--bosluk-6)', paddingTop: 'var(--bosluk-6)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', minWidth: 0 }}>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 'var(--bosluk-6)' }}>
              {showPrice ? <>{fiyatEl(17)}<span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}>{kdvEtiket(M)}</span></> : bilgi ? null : <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', overflowWrap: 'anywhere' }}>{urun.teklifNot || M('ds.fiyat-icin-teklif')}</span>}
            </span>
            {React.cloneElement(eylemler, { style: { ...eylemler.props.style, flex: '0 1 auto', minWidth: 0, flexWrap: 'wrap', justifyContent: 'flex-end', marginLeft: 'auto' } }) /* 11-28 TSR-85 (Recep: kart yana çekiliyor, Karşılaştır yarım): iki düğme 390'da satırı 422 px'e itiyordu; sığmazsa alt alta */}
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div {...kok} style={{ ...kutu, display: 'grid', gridTemplateColumns: secim ? '72px minmax(0,2fr)' + (degerler.length ? ' repeat(' + degerler.length + ', minmax(72px,1fr))' : '') + ' auto' : MODEL_ROW_COLUMNS(degerler.length, bilgi), gap: 'var(--bosluk-16)', alignItems: 'center', padding: 'var(--bosluk-6) var(--bosluk-12) var(--bosluk-6) var(--bosluk-6)', ...style }} {...rest}>
      {fotoEl}
      {adBlok}
      {degerler.map(degerYaz)}
      {secim || bilgi ? null : <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 'var(--cizgi-ince)' }}>{showPrice ? <>{fiyatEl(16)}<span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', whiteSpace: 'nowrap' }}>{kdvEtiket(M)}</span></> : satis ? <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))', textAlign: 'right', overflowWrap: 'anywhere' }}>{urun.teklifNot || M('ds.fiyat-icin-teklif')}</span> : null}</span>}
      <span style={{ display: 'flex', justifyContent: 'flex-end' }}>{eylemler}</span>
    </div>
  );
}
