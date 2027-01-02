'use client';

import React from 'react';
import { MedyaImg } from '../photo/MedyaImg';
import { SectionHeading } from '../content/SectionHeading';
import { ExpandCard } from '../surface/ExpandCard';
import { Button } from '../button/Button';
import { AdMetni } from './AdMetni'; /* URN-422 */
import { olcuHucresiBagla } from './olcu'; /* URN-422 */

/**
 * Mobil (≤4 sütun, kartIci): ad sütunu yok — yapışkan model şeridi + her özellik bloğu (ad · birim üstte, değerler altında modellerin hizasında; secili sütun açık zemin). 5+ sütunda kaydırmalı tablo.
 * CompareTable — sitedeki her karşılaştırma tablosunun tek kalıbı (seri farkı, model karşılaştırma, ses, teknik kıyas).
 * Başlık üstten/sola hizalı (marka + kısa ad), hücrede yalnız sayı, birim satır adının altında, değere göre renk yok, gezinince satır + sütun izlenir.
 * `baslik` verilince açılır satır içinde (SSS düğmesiyle aynı 36 px düğme). Kaynak: DESIGN-MENU CLAUDE.md tablo standardı · S5 "Seriler arasındaki fark".
 */
export interface CompareTableKolon {
  /** Küçük, büyük harf: "VORTICE". */
  marka?: string;
  /** Kısa ad: "Lineo Quiet". */
  kisa: string;
  /** Tam ad (üzerine gelince). */
  tam?: string;
  /** Başlığa basınca ilgili sayfa. */
  onAc?: (e: React.MouseEvent) => void;
  /** kartIci: model kartı başlıkta (Kıyasla; ad sütunu 160, model sütunu en az 200).  Foto, kod ve eylemlerden biri verilirse sütun başlığı modelin kartı olur; kart ile değerler aynı sütunda hizalı, sola yaslı. */
  foto?: string;
  kod?: string;
  /** tur 'kaldir': sağ üstte ✕ (ad aria-label olur); öteki eylemler sade düğme, kartın altında. */
  eylemler?: Array<{ ad: string; onClick: () => void; tur?: 'kaldir' }>;
}
export interface CompareTableSatir {
  /** "Debi" — anlamı söyler. */
  ad: string;
  /** "m³/h" — satır adının altında. */
  birim?: string;
  /** Kolon sırasıyla yalnız sayı: "260–2.890". */
  degerler: Array<string | number | null | undefined>;
  /** İsteğe bağlı satır grubu adı (E-2, Recep 10-25): ardışık aynı gruptaki satırların üstüne bir kez, tam genişlik, sola hizalı ara başlık (13/600 büyük harf, altta tek ince çizgi, değere göre renk yok). */
  grup?: string;
}
export interface CompareTableProps {
  /** Hücreler yazı (sayı değil): satır kırılır, sütunlar geniş (en az 160 px, kalan alanı paylaşır). Ör. grup sayfası "Hangi tür nerede kullanılır?" (Recep 10-30). */
  yaziHucre?: boolean;
  kolonlar: CompareTableKolon[];
  satirlar: CompareTableSatir[];
  /** Tablonun altındaki not ("Aralıklar: …"). */
  not?: string;
  /** Verilirse tablo açılır satırın içinde durur. */
  baslik?: string;
  altBaslik?: string;
  acik?: boolean;
  onAcik?: (acik: boolean) => void;
  mobil?: boolean;
  /** Büyük harfe dönüşen öğelerin dili (lang): 'TR' → tr (İ), 'EN' → en (I). Varsayılan 'TR'. */
  dil?: 'TR' | 'EN';
  /** Kart içinde tek dil (Tablo Kabı Yan Yana 2a/2b): hücre zemini yok, sütunlar kartın sağ kenarına kadar (minmax(72px,1fr), dolgu sütunu yok), ad sütunu 240 (mobil 130), satır ≥ 52, not içeride 13 px. Kartı kendisi çizer; sayfa kart yazmaz. Satır adı sütunu yana kayarken yerinde durur; sağda gizli sütun varsa sağ kenar solar (kaydırma ipucu). Varsayılan false: bugünkü hücreli biçim (aile/seri "Seriler arasındaki fark"). baslik verilirse yok sayılır. */
  kartIci?: boolean;
  /** kartIci: vurgulanan sütun (0'dan). --p2-tint, başlık altı 2 px petrol. */
  secili?: number;
  /** kartIci: seçili sütun başlığının altındaki yazı ("bu model"). */
  seciliEtiket?: string;
  style?: React.CSSProperties;
  /** Satır adı sütununun başlığı görünmez; ekran okuyucuya okunan ad (varsayılan: dile göre "Özellik" / "Feature"). */
  ozellikEtiketi?: string;
}


/* CompareTable — karşılaştırma tablosu standardı (CLAUDE.md "Karşılaştırma tablosu standardı" · S5 "Seriler arasındaki fark" · karar 10).
 * Açılır satır içinde durur (baslik verilince): satır 64, dolgu 14 18; 36 px açma düğmesi SSS ile aynı (1 px border-control, ince ok; açıkken petrol dolu).
 * Sütun başlığı üstten/sola hizalı, eşit yükseklik (≥64): üstte marka 13/600 0,06em büyük harf, altta kısa ad 15/600; tam ad title'da; altta 2 px çizgi (hairline; gezinince petrol).
 * Hücre sola hizalı, tek satır, yalnız sayı (15/600 tabular); birim satır adının altında 13 (#10 madde 5.6). Değere göre renk yok.
 * Gezinme: satır + sütun --surface-inset; üzerindeki hücre --p2-tint + 2 px petrol çerçeve. Hücre zemini --surface-subtle, köşe 10, ara 4.
 * K7: en az bir sütunda değer varsa satır çizilir, boş hücre boş kalır. Yana taşma 0; sığmazsa yalnız tablo kayar. */
/* kartIci (tablo tek dil · Tablo Kabı Yan Yana 2a/2b, not 10-25): kartı kendisi çizer (Recep 10-27: sayfa kart yazmaz), içinde kenardan kenara. Satır adı sütunu kayarken yerinde durur; sağda gizli sütun varsa sağ kenar solar. Hücre zemini yok; her satır altında 1 px --border-row, sütun başlığı altında 2 px hairline.
 *   Izgara (Recep 10-26 · A): ad 240 (mobil 130) · değer minmax(112,max-content) (mobil 84); tablo içeriği kadar, sola yaslı. Değer ve sütun başlığı sağa hizalı (basamaklar alt alta). Birim 14 px. secili: o sütun --p2-tint, başlık altı 2 px petrol, altında seciliEtiket ("bu model").
 *   Ad 15/400 text-body, birim altında 13; değer 15/600 tabular text-strong. Satır en az 52; yan boşluk ad 20, değer 16. Gezinme: satır + sütun --surface-subtle, hücre --p2-tint + 2 px petrol.
 *   Kaydırma çubuğu çizilmez (Recep 10-25: mobilde parmakla kayar); dikey kaydırma yok.
 *   Not verilirse tablonun altında, 13 px, 12/20 boşluk (ürün sayfası kaynağı bölüm altında yazar, not vermez). Sığmazsa yalnız tablo kayar. Varsayılan (kartıcı false) değişmedi. */
const KART_ICI_AD = { masaustu: 240, mobil: 130, kart: 160 };
/* E-2 (Recep 10-25): satırda isteğe bağlı `grup` → grup değişince tam genişlik ara başlık (sola hizalı, 13/600 büyük harf text-body, altta tek 1 px border-row; değere göre renk yok). Sayfa ayrıca çizmez. */
type HucreDeger = CompareTableSatir['degerler'][number];
const grupBas = (gor: CompareTableSatir[], ri: number) => { const g = gor[ri]!.grup; return g && (ri === 0 || gor[ri - 1]!.grup !== g) ? g : null; };
/* TSR-105 (gerçek table yapısı): önceki sürümde ızgara hücreleri `role=row` + `display: contents` sarmalayıcılara alınmıştı; display: contents öğelerde rol kaybı riski (eski Safari/WebKit) vardı.
 * Şimdi native table / thead / tbody / tr / th[scope] / td kullanılır; ARIA rolü yazılmaz. Görünüş değerleri aynı kalır; ızgara izleri (grid-template-columns, gap) tablo yerleşimine çevrildi (table-layout: fixed + col, border-spacing). */
const TABLO_SIFIR: React.CSSProperties = { borderCollapse: 'separate', borderSpacing: 0, padding: 0 };
/* Boş sütun başlığının erişilebilir adı: görsel olarak gizli metin (boş başlık hücresi ekran okuyucuda adsızdı). */
const GIZLI_METIN: React.CSSProperties = { position: 'absolute', width: 1, height: 1, margin: -1, padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 };
const OZELLIK_ETIKETI = { TR: 'Özellik', EN: 'Feature' };
/* Satır grubu başına bir tbody: ara başlık th[scope=rowgroup] (tüm sütunları kaplar), ardından grubun satırları. */
interface Bolum { grup: string | null; satirlar: Array<{ r: CompareTableSatir; ri: number }> }
const bolumle = (gor: CompareTableSatir[]): Bolum[] => { const b: Bolum[] = []; gor.forEach((r, ri) => { const g = grupBas(gor, ri); if (g || !b.length) b.push({ grup: g, satirlar: [] }); b[b.length - 1]!.satirlar.push({ r, ri }); }); return b; };
const GrupSatir = ({ ad, dil, pad, kolSayisi }: { ad: string; dil?: 'TR' | 'EN'; pad: string; kolSayisi: number }) => <tr><th scope="rowgroup" colSpan={kolSayisi} lang={dil === 'EN' ? 'en' : 'tr'} style={{ padding: pad, borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', lineHeight: 1.3, color: 'hsl(var(--text-body))', textAlign: 'left' }}>{ad}</th></tr>;
interface CardIciTabloProps { yaziHucre?: boolean; kolonlar: CompareTableKolon[]; gor: CompareTableSatir[]; not?: string; mobil: boolean; dil: 'TR' | 'EN'; dolu: (v: HucreDeger) => boolean; secili?: number; seciliEtiket?: string; style?: React.CSSProperties; ozellikEtiketi?: string }
/** Gezinme izi: üstündeki satır ve sütun (null: o eksen yok). */
type GezinmeIzi = { r?: number | null; c?: number | null };
function CardIciTablo({ yaziHucre = false, kolonlar, gor, not, mobil, dil, dolu, secili, seciliEtiket, style, ozellikEtiketi }: CardIciTabloProps) {
  const [hv, setHv0] = React.useState<GezinmeIzi>({}), setHv = mobil ? () => {} : setHv0; /* Recep 10-27: dokunmatikte gezinme izi (çerçeveli hücre) dokunulan yerde takılı kalıyordu; mobilde iz yok */
  /* Kaydırma ipucu (Recep 10-27 · tablo standardı): sağda gizli sütun varsa sağ kenarda solma; satır adı sütunu yerinde durur (sticky). */
  const kayR = React.useRef<HTMLDivElement>(null), [devam, setDevam] = React.useState(false), [kayH, setKayH] = React.useState(0) /* LINT-DÜZELTME (react-hooks/refs): kaydırma kabının boyu çizimde ref'ten okunuyordu; ölçüm efekte taşındı, solma şeridi aynı boyda çizilir. */;
  React.useEffect(() => { const el = kayR.current; if (!el) return; const f = () => { setDevam(el.scrollWidth - el.clientWidth - el.scrollLeft > 4); setKayH(el.offsetHeight); }; f(); el.addEventListener('scroll', f, { passive: true }); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(f) : null; if (ro) ro.observe(el); return () => { el.removeEventListener('scroll', f); if (ro) ro.disconnect(); }; }, [kolonlar.length, mobil]);
  const yapis: React.CSSProperties = { position: 'sticky', left: 0, zIndex: 1, boxShadow: 'var(--cizgi-ince) 0 0 hsl(var(--border-row))' };
  const n = kolonlar.length;
  /* LINT-DÜZELTME (react-hooks/rules-of-hooks): sığma ölçümü (sigar) arşivde erken return'lerden sonra, koşullu çağrılıyordu; kanca sırası sabit kalsın diye yukarı alındı. Mobil dallarda kayR boş olduğundan efekt hemen çıkar, davranış aynı. */
  const [sigar, setSigar] = React.useState(false);
  React.useEffect(() => { const el = kayR.current; if (!el || typeof ResizeObserver === 'undefined') return undefined; const olc = () => { const tb = el.querySelector('table') /* f-72: ilk çocuk <style> idi (genişlik 0 → hep 'sığar'); tablo kendisi ölçülür */; setSigar(!!tb && tb.scrollWidth <= el.clientWidth + 1); }; olc(); const ro = new ResizeObserver(olc); ro.observe(el); if (el.querySelector('table')) ro.observe(el.querySelector('table')!); return () => ro.disconnect(); }, [n, sigar]) /* f-71: aile sayfasında 12 sütunlu tablo (2560 px) 468 px kartta 'sığar' sanılıp kesiliyordu, 10 model erişilemiyordu → tablo da izlenir, kip değişince yeniden ölçülür */;
  /* TSR-105: mobil kipte değer hücresi sütun ve satır adına headers ile bağlanır (satır adı ayrı satırda, tam genişlik). */
  const uid = React.useId();
  /* Model kartı başlıkta (Recep 10-27 · Kıyasla paneli): kolonda foto/kod/eylemler varsa sütun başlığı modelin kartıdır; kart ile sütun aynı ızgarada hizalı, birlikte kayar. Başlık ve değerler sola yaslı. */
  const kart = kolonlar.some((k) => k.foto || k.kod || (k.eylemler && k.eylemler.length)), kMin = mobil ? 84 : kart ? 200 : 112, ad = mobil ? KART_ICI_AD.mobil : kart ? KART_ICI_AD.kart : KART_ICI_AD.masaustu; /* Recep 10-27 (2): kıyas paneli dar ve sade — ad sütunu 160, model sütunu en az 200 */
  const bolumler = bolumle(gor);
  /* Mobil kıyas (Recep 10-27 · "hiçbir şey anlaşılmıyor"): ad sütunu yok. Üstte yapışkan model şeridi (n eşit sütun: marka, ad, ✕); her özellik bir blok — adı tam genişlik üstte, değerler altında modellerin hizasında. Yatay kaydırma yok. */
  if (mobil && n <= 4) { /* Recep 10-27 (2): mobil standart — bütün kart içi tablolar (seri farkı, ürün sayfası seri tablosu, Kıyasla) bu düzende; 5+ sütunda devrik bloklar (10-30) */
    /* Eski ızgara: n eşit sütun, sütun arası 16, vurgu kutusu içeriğin 6 px dışına taşar. Tablo: border-spacing 4 + vurgu kutusu içi 6 dolgu aynı genişlikleri verir; tablo her yandan 10 px taşırılarak içerik kenarı korunur. */
    return (
      <div style={{ position: 'relative', fontFamily: 'var(--font-sans)', ...style }}>
        <table style={{ ...TABLO_SIFIR, tableLayout: 'fixed', borderSpacing: 'var(--bosluk-4) 0', width: 'calc(100% + 2 * var(--bosluk-10))', margin: '0 calc(-1 * var(--bosluk-10))' }}>
          <thead>
            <tr>
              {kolonlar.map((k, ci) => { const sil = (k.eylemler || []).find((x) => x.tur === 'kaldir'); return (
                <th key={ci} id={uid + '-c' + ci} scope="col" title={k.tam || k.kisa} style={{ position: 'sticky', top: 'calc(-1 * var(--kaydirma-ust, 0px))' /* 11-21 OPS ek5 7: kaydırma kabının üst dolgusu (Panel 16) kadar yukarı; aradaki şeritte grup başlığı yarım görünüyordu */, zIndex: 2, minWidth: 0, padding: 'var(--bosluk-10) 0', background: 'hsl(var(--surface-card))', borderBottom: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))', textAlign: 'left', fontWeight: 400, verticalAlign: 'top' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 'var(--bosluk-2)', minWidth: 0, padding: '0 var(--bosluk-6)', borderRadius: 'var(--bosluk-6)', background: ci === secili ? 'hsl(var(--p2-tint))' : 'transparent' }}>
                    {/* URN-422 (madde 3): × ayrı satırda, sağda; model adı ve marka sütunun tamamını alır (375'te 4 sütun: ad 56 px'e düşüyordu) */}
                    {sil ? <Button tur="kapat" aria-label={sil.ad} title={sil.ad} onClick={sil.onClick} style={{ alignSelf: 'flex-end', flex: 'none', margin: '0 calc(-1 * var(--bosluk-12)) calc(-1 * var(--bosluk-6)) 0' }}>✕</Button> : null}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0, flex: '1 1 auto' }}>
                      {k.marka ? <span lang="en" /* 11-26 tur9: marka özel ad, TR büyük harfte VORTİCE olmasın */ style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{k.marka}</span> : null}
                      <button data-ds-ozel="ozel" type="button" onClick={k.onAc} disabled={!k.onAc} style={{ position: 'relative', padding: 0, border: 0, background: 'transparent', font: 'inherit', textAlign: 'left', cursor: k.onAc ? 'pointer' : 'default', fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.25, color: 'hsl(var(--text-strong))', display: '-webkit-box', WebkitLineClamp: 3 /* URN-422: 375'te üç satıra izin */, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere', textWrap: 'balance' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', minHeight: '100%', transform: 'translateY(-50%)' }}></span><AdMetni ad={k.kisa} /></button>
                      {ci === secili && seciliEtiket ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{seciliEtiket}</span> : null}
                    </div>
                  </div>
                </th>
              ); })}
            </tr>
          </thead>
          {bolumler.map((b, bi) => (
            <tbody key={bi}>
              {b.grup ? <tr><th scope="rowgroup" colSpan={n} lang={dil === 'EN' ? 'en' : 'tr'} style={{ padding: 'var(--bosluk-18) 0 var(--bosluk-4)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))', textAlign: 'left' }}>{b.grup}</th></tr> : null}
              {b.satirlar.map(({ r, ri }) => (
                <React.Fragment key={ri}>
                  <tr><th id={uid + '-r' + ri} scope="row" colSpan={n} style={{ padding: 'var(--bosluk-10) var(--bosluk-6) var(--bosluk-4)' /* TSR-318: prototipte satır adı sarmalın kenarında (x=16); tablo 10 px taşar, vurgu kutuları 6 px dışarıdadır: ad kutunun içeriğiyle hizalı */, textAlign: 'left', fontWeight: 400, fontSize: 'var(--size-caption)', lineHeight: 1.3, color: 'hsl(var(--text-body))' }}>{r.ad}{r.birim ? ' · ' + r.birim : ''}</th></tr>
                  <tr>{kolonlar.map((k, ci) => { const v = (r.degerler || [])[ci]; return <td key={ci} headers={uid + '-r' + ri + ' ' + uid + '-c' + ci} style={{ minWidth: 0, padding: '0 0 var(--bosluk-10)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', verticalAlign: 'top' }}><span style={{ display: 'block', padding: '0 var(--bosluk-6)', borderRadius: 'var(--bosluk-6)', background: ci === secili ? 'hsl(var(--p2-tint))' : 'transparent', fontSize: 'var(--size-body)', fontWeight: 600, lineHeight: 1.3, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))', overflowWrap: 'anywhere' }}>{dolu(v) ? (typeof v === 'string' ? olcuHucresiBagla(v) : v) /* URN-422 (madde 4): harf+değer, birim ve ayraç bağlı */ : '—'}</span></td>; })}</tr>
                </React.Fragment>
              ))}
            </tbody>
          ))}
        </table>
        {not ? <p style={{ margin: 0, padding: 'var(--bosluk-12) 0 0', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{not}</p> : null}
      </div>
    );
  }
  if (mobil) { /* Recep 10-30 "sağa çekmek zor, aşağı doğru daha iyi": 5+ sütunda da yana kaydırma yok — tablo devrilir, her sütun (kademe, model) bir blok: başlık üstte, altında özellik · değer satırları. TSR-105: her blok kendi table'ı (model başlığı th[scope=col], satır adları th[scope=row]). */
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', fontFamily: 'var(--font-sans)', ...style }}>
        {kolonlar.map((k, ci) => (
          <table key={ci} aria-label={k.tam || k.kisa} style={{ ...TABLO_SIFIR, width: '100%', borderRadius: 'var(--bosluk-10)', background: ci === secili ? 'hsl(var(--p2-tint))' : 'hsl(var(--surface-subtle))', padding: 'var(--bosluk-10) var(--bosluk-12)' }}>
            <thead>
              <tr>
                <th scope="col" colSpan={2} style={{ padding: '0 0 var(--bosluk-6)', borderBottom: 'var(--cizgi-orta) solid hsl(var(--primary-navy))', textAlign: 'left', fontWeight: 400 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
                    <button type="button" onClick={k.onAc} disabled={!k.onAc} title={k.tam || k.kisa} style={{ position: 'relative', padding: 0, border: 0, background: 'transparent', font: 'inherit', textAlign: 'left', cursor: k.onAc ? 'pointer' : 'default', fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.25, color: 'hsl(var(--text-strong))', minWidth: 0, overflowWrap: 'anywhere' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', minHeight: '100%', transform: 'translateY(-50%)' }}></span>{k.marka ? k.marka + ' ' : ''}{k.kisa}</button>
                    {ci === secili && seciliEtiket ? <span style={{ flex: 'none', fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{seciliEtiket}</span> : null}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {gor.map((r, ri) => { const v = (r.degerler || [])[ci], alt = ri < gor.length - 1 ? 'var(--cizgi-ince) solid hsl(var(--border-row))' : 0; return (
                <tr key={ri}>
                  <th scope="row" style={{ height: 'var(--hedef-min)', boxSizing: 'border-box', padding: 'var(--bosluk-6) var(--bosluk-10) var(--bosluk-6) 0', borderBottom: alt, textAlign: 'left', verticalAlign: 'baseline', fontWeight: 400, fontSize: 'var(--size-caption)', lineHeight: 1.3, color: 'hsl(var(--text-body))' }}>{r.ad}{r.birim ? ' · ' + r.birim : ''}</th>
                  <td style={{ width: '1%', whiteSpace: 'nowrap', height: 'var(--hedef-min)', boxSizing: 'border-box', padding: 'var(--bosluk-6) 0', borderBottom: alt, textAlign: 'right', verticalAlign: 'baseline', fontSize: 'var(--size-body)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{dolu(v) ? (typeof v === 'string' ? olcuHucresiBagla(v) : v) /* URN-422 (madde 4): harf+değer, birim ve ayraç bağlı */ : '—'}</td>
                </tr>
              ); })}
            </tbody>
          </table>
        ))}
        {not ? <p style={{ margin: 0, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{not}</p> : null}
      </div>
    );
  }
  const ton = (r?: number | null, c?: number | null) => (hv.r === r && hv.c === c && r != null && c != null ? 'hsl(var(--p2-tint))' : (r != null && hv.r === r) || (c != null && hv.c === c) ? 'hsl(var(--surface-subtle))' : c != null && c === secili ? 'hsl(var(--p2-tint))' : 'transparent');
  const hucre: React.CSSProperties = { height: 'var(--kontrol-52)', boxSizing: 'border-box', verticalAlign: 'middle', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-row))', transition: 'background 140ms, outline-color 140ms' };
  const yapisUst = 'var(--yapis-ust, calc(-1 * var(--kaydirma-ust, 0px)))' /* 11-21 OPS ek6 4: kart başlıklı (sığar) düzende de Panel dolgusu örtülür */;
  return (
    <div data-ic-kart="" style={{ position: 'relative', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart, var(--bosluk-16))', overflow: sigar ? 'clip' : 'hidden', fontFamily: 'var(--font-sans)', ...style }}>
      <div ref={kayR} data-vh-tablo-kay="" onMouseLeave={() => setHv({})} style={{ overflowX: sigar ? 'visible' : 'auto', overflowY: sigar ? 'visible' : 'hidden' /* 11-20 OPS görsel 3: tablo sığıyorsa kaydırma kabı yok → model başlığı sayfa kayarken yapışık kalır */, scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch', overscrollBehaviorX: 'contain' }}><style>{'[data-vh-tablo-kay]::-webkit-scrollbar{display:none}'}</style>
        {/* Eski ızgara: ad px + n × minmax(kMin, 1fr). Tablo: table-layout fixed, ilk col ad px, öteki sütunlar kalan genişliği eşit paylaşır; minWidth aynı. */}
        <table style={{ ...TABLO_SIFIR, tableLayout: 'fixed', width: '100%', minWidth: (ad + n * kMin) + 'px' }}>
          <colgroup><col style={{ width: ad + 'px' }} />{kolonlar.map((_k, ci) => <col key={ci} />)}</colgroup>
          <thead>
            <tr>
              <th scope="col" style={{ ...yapis, ...(sigar ? { top: yapisUst } : {}), zIndex: 3, padding: 0, background: 'hsl(var(--surface-card))', borderBottom: 'var(--cizgi-kalin) solid hsl(var(--border-hairline))' }}><span style={GIZLI_METIN}>{ozellikEtiketi ?? OZELLIK_ETIKETI[dil]}</span></th>
              {kart ? kolonlar.map((k, ci) => { const ey = k.eylemler || [], sil = ey.find((x) => x.tur === 'kaldir'), dig = ey.filter((x) => x.tur !== 'kaldir'); return (
                <th key={ci} scope="col" title={k.tam || k.kisa} onMouseEnter={() => setHv({ r: null, c: ci })} style={{ position: sigar ? 'sticky' : 'relative', ...(sigar ? { top: yapisUst, zIndex: 2 } : {}), padding: 0, verticalAlign: 'top', textAlign: 'left', fontWeight: 400, borderBottom: 'var(--cizgi-kalin) solid ' + (hv.c === ci || ci === secili ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))'), background: hv.c === ci ? 'hsl(var(--surface-subtle))' : ci === secili ? 'hsl(var(--p2-tint))' : sigar ? 'hsl(var(--surface-card))' : 'transparent', transition: 'background 140ms, border-color 140ms' }}>
                  {sil ? <Button tur="kapat" aria-label={sil.ad} title={sil.ad} onClick={sil.onClick} style={{ position: 'absolute', top: 'var(--bosluk-4)', right: 'var(--bosluk-4)' }}>✕</Button> : null}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--bosluk-4)', minWidth: 0, padding: mobil ? 'var(--bosluk-12) var(--bosluk-14)' : 'var(--bosluk-16) var(--bosluk-16) var(--bosluk-14)', boxSizing: 'border-box' }}>
                    {k.foto ? <MedyaImg src={k.foto} alt="" /* TSR-105 axe duplicate-img-label: th artık adı içerikten alır, görselin alt'ı bitişikteki ad düğmesiyle aynı metni tekrarlıyordu; süs görseli */ loading="lazy" style={{ display: 'block', width: 'var(--gorsel-72)', height: 'var(--gorsel-72)', objectFit: 'contain', marginBottom: 'var(--bosluk-8)' }} /> : <span aria-hidden="true" style={{ display: 'block', width: 'var(--gorsel-72)', height: 'var(--gorsel-72)', marginBottom: 'var(--bosluk-8)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-page))' }}></span> /* 11-24 Recep: görseli olmayan kolonda da aynı yer (adlar hizalı) */}
                    {k.marka ? <span lang="en" /* 11-26 tur9: marka özel ad, TR büyük harfte VORTİCE olmasın */ style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))', paddingRight: sil ? 'var(--hedef-min)' : 0 }}>{k.marka}</span> : null}
                    <button data-ds-ozel="ozel" type="button" onClick={k.onAc} disabled={!k.onAc} style={{ position: 'relative', display: 'block', padding: 0, border: 0, background: 'transparent', font: 'inherit', textAlign: 'left', cursor: k.onAc ? 'pointer' : 'default', fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.3, color: 'hsl(var(--text-strong))', overflowWrap: 'anywhere', textWrap: 'pretty' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', minHeight: '100%', transform: 'translateY(-50%)' }}></span>{k.kisa}{k.onAc ? <span aria-hidden="true" style={{ color: 'hsl(var(--primary-navy))' }}>{' →'}</span> : null}</button>
                    {k.kod ? <span style={{ fontSize: 'var(--size-caption)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-body))' }}>{k.kod}</span> : null}
                    {dig.length ? <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)', marginTop: 'auto', paddingTop: 'var(--bosluk-8)' }}>{dig.map((x, ei) => <Button key={ei} tur="sade" onClick={x.onClick} style={{ marginLeft: 'calc(-1 * var(--bosluk-12))' }}>{x.ad}</Button>)}</div> : null}
                    {ci === secili && seciliEtiket ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{seciliEtiket}</span> : null}
                  </div>
                </th>
              ); }) : kolonlar.map((k, ci) => (
                <th key={ci} scope="col" style={{ ...(sigar ? { position: 'sticky', top: yapisUst, zIndex: 2 } : {}), padding: 0, verticalAlign: 'bottom', textAlign: 'right', fontWeight: 400, borderBottom: 'var(--cizgi-kalin) solid ' + (hv.c === ci || ci === secili ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))'), background: hv.c === ci ? 'hsl(var(--surface-subtle))' : ci === secili ? 'hsl(var(--p2-tint))' : sigar ? 'hsl(var(--surface-card))' : 'transparent', transition: 'background 140ms, border-color 140ms' }}>
                  <button type="button" title={k.tam || k.kisa} onClick={k.onAc} aria-disabled={k.onAc ? undefined : 'true'} /* 11-06 denetim: işi olmayan başlık basılmaz (disabled değil: sütun vurgusu üzerine gelince çalışsın) */ onMouseEnter={() => setHv({ r: null, c: ci })} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'flex-end', gap: '3px', width: '100%', minWidth: 0, minHeight: 'var(--kontrol-56)', padding: mobil ? 'var(--bosluk-10) var(--bosluk-12)' : 'var(--bosluk-10) var(--bosluk-16)', boxSizing: 'border-box', border: 0, background: 'transparent', font: 'inherit', textAlign: 'right', cursor: k.onAc ? 'pointer' : 'default' }}>
                    {k.marka ? <span lang="en" /* 11-26 tur9: marka özel ad, TR büyük harfte VORTİCE olmasın */ style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{k.marka}</span> : null}
                    <span style={{ maxWidth: '100%', fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.25, color: 'hsl(var(--text-strong))', textWrap: 'balance', overflowWrap: 'break-word' /* 11-02: tek sözcük ('Punto') bölünmez */, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' /* Recep 10-27: tek satırda komşu sütunun üstüne taşıyordu; en çok 2 satır, tam ad title'da */ }}>{k.kisa}</span>
                    {ci === secili && seciliEtiket ? <span style={{ fontSize: 'var(--size-overline)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{seciliEtiket}</span> : null}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          {bolumler.map((b, bi) => (
            <tbody key={bi}>
              {b.grup ? <GrupSatir ad={b.grup} dil={dil} pad="18px 20px 8px" kolSayisi={n + 1} /> : null}
              {b.satirlar.map(({ r, ri }) => (
                <tr key={ri}>
                  <th scope="row" onMouseEnter={() => setHv({ r: ri, c: null })} style={{ ...hucre, ...yapis, textAlign: 'left', fontWeight: 400, padding: mobil ? '8px 14px' : '8px 20px', background: ton(ri, null) === 'transparent' ? 'hsl(var(--surface-card))' : ton(ri, null) }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', gap: 'var(--cizgi-ince)' }}>
                      <span title={r.ad} style={{ fontSize: 'var(--size-body-small)', fontWeight: 400, lineHeight: 1.3, color: 'hsl(var(--text-body))', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{r.ad}</span>
                      {r.birim ? <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{r.birim}</span> : null}
                    </div>
                  </th>
                  {kolonlar.map((k, ci) => { const v = (r.degerler || [])[ci], ust = hv.r === ri && hv.c === ci; return <td key={ci} onMouseEnter={() => setHv({ r: ri, c: ci })} style={{ ...hucre, textAlign: kart ? 'left' : 'right', padding: yaziHucre ? 'var(--bosluk-10) var(--bosluk-16)' : '0 var(--bosluk-16)', whiteSpace: yaziHucre || String(v == null ? '' : v).length > 18 ? 'normal' : 'nowrap' /* 11-21 OPS ek5 8: uzun değer (Ölçüler: A · B · C · Ø…) komşu sütuna taşıyordu; kısa sayı bölünmez */, minWidth: 0, overflowWrap: 'anywhere', lineHeight: yaziHucre || String(v == null ? '' : v).length > 18 ? 1.4 : undefined, background: ton(ri, ci), outline: 'var(--cizgi-kalin) solid ' + (ust ? 'hsl(var(--primary-navy))' : 'transparent'), outlineOffset: 'calc(-1 * var(--bosluk-2))', fontSize: 'var(--size-body-small)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' }}>{dolu(v) ? (typeof v === 'string' ? olcuHucresiBagla(v) : v) /* URN-422 (madde 4): harf+değer, birim ve ayraç bağlı */ : '—' /* 11-26 tur9: boş hücre her tabloda aynı (—) */}</td>; })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      {devam ? <span aria-hidden="true" style={{ position: 'absolute', top: 0, right: 0, width: 'var(--kontrol-32)', height: kayH ? kayH + 'px' : '100%', pointerEvents: 'none', background: 'linear-gradient(to right, hsl(var(--surface-card) / 0), hsl(var(--surface-card)))' }}></span> : null}
      {not ? <span style={{ display: 'block', padding: mobil ? '12px 14px' : '12px 20px', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-row))', fontSize: 'var(--size-overline)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{not}</span> : null}
    </div>
  );
}
export function CompareTable({ yaziHucre = false, kolonlar = [], satirlar = [], not, baslik, altBaslik, acik, onAcik, mobil = false, dil = 'TR', kartIci = false, secili, seciliEtiket, style, ozellikEtiketi }: CompareTableProps) {
  const [hv, setHv] = React.useState<GezinmeIzi>({});
  const [icA, setIcA] = React.useState(false);
  const dolu = (v: HucreDeger) => v !== undefined && v !== null && String(v).trim() !== '';
  const gor = satirlar.filter((r) => r && (r.degerler || []).some(dolu));
  if (kolonlar.length < 2 || !gor.length) return null;
  if (kartIci && !baslik) return <CardIciTablo yaziHucre={yaziHucre} kolonlar={kolonlar} gor={gor} not={not} mobil={mobil} dil={dil} dolu={dolu} secili={secili} seciliEtiket={seciliEtiket} style={style} ozellikEtiketi={ozellikEtiketi} />;
  const A = acik ?? icA;
  const ilk = mobil ? 130 : 170, kol = mobil ? 104 : 108;
  const n = kolonlar.length, bolumler = bolumle(gor);
  /* Eski ızgara: ad minmax(180,260) + n × minmax(108,150) (yazı hücresinde minmax(160,1fr)), aralık 4, sola yaslı. Tablo: table-layout fixed + col, border-spacing 4 (kenar boşluğu −4 ile alınır); ad sütunu en geniş boya göre yüzde, öteki sütunlar kalanı eşit paylaşır. */
  const tMax = 260 + n * 150 + (n + 2) * 4;
  const tablo = (
    <>{/* kaydırma çubuğu gizli (Recep 10-25) */}<style>{'[data-vh-tablo-kay]::-webkit-scrollbar{display:none}'}</style>
    <div data-vh-tablo-kay="" onMouseLeave={() => setHv({})} style={{ overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch', overscrollBehaviorX: 'contain', padding: baslik ? '12px 14px 16px' : 0, borderTop: baslik ? '1px solid hsl(var(--border-row))' : 0 }}>
      <table style={{ ...TABLO_SIFIR, tableLayout: 'fixed', borderSpacing: 'var(--bosluk-4)', margin: 'calc(-1 * var(--bosluk-4))', width: 'calc(100% + var(--bosluk-8))', minWidth: ((mobil ? ilk + n * (kol + 4) : yaziHucre ? 260 + n * 160 : 180 + n * 112) + 8) + 'px' /* değer 108–150 (11-02: '220–1.700' ve iki sözcüklü ad kırılmasın), ad 180–260, boşluk sağda */, maxWidth: mobil || yaziHucre ? undefined : tMax + 'px' }}>
        <colgroup><col style={{ width: mobil ? ilk + 'px' : yaziHucre ? '260px' : (260 / (260 + n * 150) * 100).toFixed(3) + '%' }} />{kolonlar.map((_k, ci) => <col key={ci} />)}</colgroup>
        <thead>
          <tr>
            <th scope="col" style={{ padding: 0 }}><span style={GIZLI_METIN}>{ozellikEtiketi ?? OZELLIK_ETIKETI[dil]}</span></th>
            {kolonlar.map((k, ci) => (
              <th key={ci} scope="col" style={{ padding: 0, verticalAlign: 'top', textAlign: 'left', fontWeight: 400 }}>
                {/* TSR-304 (GR-54..56 devamı): prototip `columnheader` düğmesi (bundle.js CompareTable): kenarlık, köşe ve zemin DÜĞMENİN kendisinde, border-box minHeight 64 (alt kenarlık dahil).
                    Önceki hâlde kenarlık th'deydi: düğme 62, th 64 ölçülüyordu; şimdi ölçülen düğme de 64 (th'nin kutusu düğmeyle aynı). */}
                <button type="button" title={k.tam || k.kisa} onClick={k.onAc} aria-disabled={k.onAc ? undefined : 'true'} /* 11-06 denetim: işi olmayan başlık basılmaz (disabled değil: sütun vurgusu üzerine gelince çalışsın) */ onMouseEnter={() => setHv({ r: null, c: ci })} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'flex-start', gap: '3px', width: '100%', height: '100%', minHeight: 'var(--bosluk-64)', padding: 'var(--bosluk-10) var(--bosluk-12)', boxSizing: 'border-box', border: 0, borderBottom: 'var(--cizgi-kalin) solid ' + (hv.c === ci ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-hairline))'), borderRadius: 'var(--radius-kucuk) var(--radius-kucuk) 0 0', background: hv.c === ci ? 'hsl(var(--surface-inset))' : 'transparent', transition: 'background 140ms, border-color 140ms', font: 'inherit', textAlign: 'left', cursor: k.onAc ? 'pointer' : 'default' }}>
                  {k.marka ? <span lang="en" /* 11-26 tur9: marka özel ad, TR büyük harfte VORTİCE olmasın */ style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--text-body))' }}>{k.marka}</span> : null}
                  <span style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.25, color: 'hsl(var(--text-strong))', textWrap: 'balance', overflowWrap: 'break-word' /* 11-02: tek sözcük ('Punto') bölünmez */ }}>{k.kisa}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        {bolumler.map((b, bi) => (
          <tbody key={bi}>
            {b.grup ? <GrupSatir ad={b.grup} dil={dil} pad={b.satirlar[0]!.ri === 0 ? '10px 10px 6px' : '18px 10px 6px'} kolSayisi={n + 1} /> : null}
            {b.satirlar.map(({ r, ri }) => (
              <tr key={ri}>
                <th scope="row" onMouseEnter={() => setHv({ r: ri, c: null })} style={{ height: 'var(--bosluk-48)', boxSizing: 'border-box', verticalAlign: 'middle', textAlign: 'left', fontWeight: 400, padding: '0 var(--bosluk-10)', borderRadius: 'var(--radius-kucuk)', background: hv.r === ri ? 'hsl(var(--surface-inset))' : 'transparent', transition: 'background 140ms' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 'var(--cizgi-ince)' }}>
                    <span title={r.ad} style={{ fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.25, color: 'hsl(var(--text-strong))', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{r.ad}</span>
                    {r.birim ? <span style={{ fontSize: 'var(--size-overline)', color: 'hsl(var(--text-body))' }}>{r.birim}</span> : null}
                  </div>
                </th>
                {kolonlar.map((k, ci) => {
                  const v = (r.degerler || [])[ci], ust = hv.r === ri && hv.c === ci, iz = hv.r === ri || hv.c === ci;
                  return <td key={ci} onMouseEnter={() => setHv({ r: ri, c: ci })} style={{ height: 'var(--bosluk-48)', boxSizing: yaziHucre ? 'content-box' : 'border-box' /* GR-54..56 (kabul D3): prototip yazı hücresi 48 İÇERİK + 2×10 dolgu = 68 (kutu content-box); tek satırlı hücrede satır 68, 48 değil */, verticalAlign: 'middle', textAlign: 'left', padding: yaziHucre ? 'var(--bosluk-10) var(--bosluk-12)' : '0 var(--bosluk-12)', whiteSpace: yaziHucre || String(v == null ? '' : v).length > 18 ? 'normal' : 'nowrap' /* 11-21 OPS ek5 8: uzun değer (Ölçüler: A · B · C · Ø…) komşu sütuna taşıyordu; kısa sayı bölünmez */, minWidth: 0, overflowWrap: 'anywhere', lineHeight: yaziHucre || String(v == null ? '' : v).length > 18 ? 1.4 : undefined, borderRadius: 'var(--radius-kucuk)', background: ust ? 'hsl(var(--p2-tint))' : iz ? 'hsl(var(--surface-inset))' : 'hsl(var(--surface-subtle))', outline: 'var(--cizgi-kalin) solid ' + (ust ? 'hsl(var(--primary-navy))' : 'transparent'), outlineOffset: 'calc(-1 * var(--bosluk-2))', fontSize: 'var(--size-body-small)', fontWeight: 600, fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))', transition: 'background 140ms, outline-color 140ms' }}>{dolu(v) ? (typeof v === 'string' ? olcuHucresiBagla(v) : v) /* URN-422 (madde 4): harf+değer, birim ve ayraç bağlı */ : '—' /* 11-26 tur9: boş hücre her tabloda aynı (—) */}</td>;
                })}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      {not ? <span style={{ display: 'block', marginTop: 'var(--bosluk-10)', fontSize: 'var(--size-overline)', lineHeight: 1.5, color: 'hsl(var(--text-body))', textWrap: 'pretty' }}>{not}</span> : null}
    </div>
    </>
  );
  if (!baslik) return <div style={{ fontFamily: 'var(--font-sans)', ...style }}>{tablo}</div>;
  /* Başlık SectionHeading, açılır satır ExpandCard (bileşen kararı 10-26: tek başlık, tek açılır kart). */
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)', fontFamily: 'var(--font-sans)', ...style }}>
      <SectionHeading baslik={baslik} mobil={mobil} />
      <ExpandCard baslik={altBaslik || baslik} acik={A} onAcik={(v) => { if (acik === undefined) setIcA(v); if (onAcik) onAcik(v); }}>{tablo}</ExpandCard>
    </section>
  );
}
