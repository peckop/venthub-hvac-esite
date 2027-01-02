'use client'
import React from 'react';
import { FiltreBaglam, type FiltreDeger, type FiltreKaydi } from '../shell/KiyasBaglam';
import { SectionHeading } from '../content/SectionHeading';
import { ModelRow, MODEL_ROW_COLUMNS, type ModelRowSonuc, type ModelRowUrun } from './ModelRow';
import type { PerformanceKademe } from '../product/Performance';
import { Pagination } from './Pagination';
import { Panel } from '../surface/Panel';
import { Button } from '../button/Button';
import { calismaNoktasi } from '../data/fanEgrisi';
import { useDismiss } from '../surface/useDismiss';

/* ModelList — model listesi 4c (kart-dili-kararlar 10-24 · Kart Dili Akış v2 3a): tek liste, filtre solda, 24 model/sayfa (SEO, Recep 10-24 · iş emri #5), numaralı.
 * Masaüstü: başlık (Schibsted 24/700) + sayı sağda · gövde 240 px filtre kartı | liste (gap 24). Filtre kartı beyaz, hairline, 16 köşe, dolgu 16;
 *   Sıra (iş emri #17 A): bileşen sıralamaz, verilen sırayı korur; çağıran her sıralamada ikinci anahtar SKU kullanır (VHKatalog.sirala).
 *   grup adı 12.5/600 0,06em büyük harf petrol; satır 44 px: 18 px kutu (5 köşe, 1.5 kenar) · ad 14 · sayı 12. İşaret listeyi anında daraltır, sayfa 1'e döner.
 *   Liste: sütun başlıkları 12/600 text-body (ModelRow ile aynı ızgara) · satırlar gap 8 · altta ‹ 1 2 … N › (44 px).
 * Mobil (390): başlık 20 · seri çipleri yapışkan şerit (36 görünür / 44 basılır; Tümü + seriler) · satırlar · "‹ Sayfa 2 / 4 ›".
 *   Filtre alttan açılan "Filtrele" panelinde (FloatingNav sağ parçası ya da `filtreDugmesi`): gruplar 20 px kutu, 15 px ad; altta Temizle + "n modeli göster".
 *   Liste altında 150 px boşluk (yüzen düğme + alt çubuk). Arayüzde "Filtrele"; "Süzgeç" yazılmaz.
 * Model: ModelRow urun + `suz` ({ grupId: deger }) ile filtrelenir; sıralama çağıranda (varsayılan debi ↑).
 * ihtiyac ({ debi, basinc }) + modelde `kademeler` (fan eğrisi) verilirse liste eğriye göre süzülür ve sıralanır (yukarıdaki not). */
export interface ModelListUrun extends ModelRowUrun {
  /** Filtre değerleri: { seri: 'lineo-quiet', motor: 'EC', cap: 125 }. */
  suz?: Record<string, string | number>;
  /** Fan eğrisi (hız kademeleri): ihtiyaç süzmesi bununla hesaplanır. Yoksa ihtiyaç girilince model gizlenir. */
  kademeler?: PerformanceKademe[];
}
export interface FiltreGrubu {
  id: string;
  /** "Ürün", "Marka", "Motor", "Çap". */
  baslik: string;
  secenekler: Array<{ deger: string | number; ad: string; n?: number }>;
}
type Secili = Record<string, Array<string | number>>;
export interface ModelListProps {
  /** Karar 27B: çip satırını sayfa çiziyor (kart/liste geçişinde aynı yerde); ModelList kendisi çizmez. */
  ciplerDisarida?: boolean;
  /** Masaüstü, ağaçlı sayfa: süzgeç sütunu çizilmez; süzgeç ağacın altında (MobileTree yan) görünür, yalnız liste açıkken (Recep 10-30). */
  filtreYan?: boolean;
  /** Mobilde süzgeç şeridinin yapıştığı üst boşluk = mobil header boyu (px). Varsayılan 61 (Kombin madde 12). */
  mobilUst?: number;
  /** Ürün grubu sayfasında "Tüm modeller", ürün türü ve seride "Modeller". */
  baslik?: string;
  /** onAcik verilirse liste katlıdır: başlık düğme olur (SectionHeading katli). Kapalıyken satırlar DOM'da kalır (SEO). Ürün grubunda kapalı başlar (Recep 10-28). */
  acik?: boolean;
  onAcik?: (acik: boolean) => void;
  modeller: ModelListUrun[];
  gruplar?: FiltreGrubu[];
  /** Değer sütunu başlıkları (masaüstü): ["Debi", "Basınç", "Ses"]. */
  sutunlar?: string[];
  /** Mobilde yapışkan çip şeridine giden grup id'si (genelde "seri"). */
  serit?: string;
  secili?: Secili;
  onSecili?: (s: Secili) => void;
  sayfa?: number;
  onSayfa?: (s: number) => void;
  /** Varsayılan 12. */
  sayfaBoyutu?: number;
  /** İhtiyaç (debi m³/h + statik basınç Pa): modeller kendi fan eğrisine göre süzülür ve sıralanır (en küçük yeten önce, sınırda sonda); satıra kademe + Yeter/Sınırda yazılır. Hesap Performance ile aynı (fanEgrisi). Kod, boş dize ('') gelen değeri de karşılar. */
  ihtiyac?: { debi: number | string | null; basinc: number | string | null };
  /** AL-31: verilirse ihtiyaç satırında "Seçimi kaldır" (`ds.bul-kaldir`) çıkar ve ihtiyacı (debi, basınç) temizlemek çağıranın işidir. */
  onIhtiyacTemizle?: () => void;
  /** 'bilgi': tanıtım sayfası (Aile) — fiyat ve teklif/sepet yok (ModelRow). */
  kip?: 'teklif' | 'satis' | 'bilgi';
  onEkle?: (sku: string, eylem: 'teklif' | 'sepet') => void;
  onKarsilastir?: (sku: string) => void;
  onAc?: (sku: string) => void;
  seriGoster?: boolean;
  mobil?: boolean;
  /** Mobilde listenin üstüne "Filtrele" düğmesi (FloatingNav yoksa). */
  filtreDugmesi?: boolean;
  /** Mobil "Filtrele" paneli (FloatingNav'dan açılır). */
  panelAcik?: boolean;
  onPanel?: (acik: boolean) => void;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  /** Sayı biçimi (Intl yerel kodu). Varsayılan 'tr-TR'. */
  yerel?: string;
  /** Büyük harfe dönüşen öğelerin dili (lang): 'TR' → tr (İ), 'EN' → en (I). Varsayılan 'TR'. */
  dil?: 'TR' | 'EN';
  style?: React.CSSProperties;
}
export interface FilterGroupsProps {
  gruplar: FiltreGrubu[];
  secili?: Secili;
  onDegis?: (s: Secili) => void;
  /** Sayıları canlı hesaplamak için. */
  modeller?: ModelListUrun[];
  mobil?: boolean;
  /** Büyük harfe dönüşen öğelerin dili (lang): 'TR' → tr (İ), 'EN' → en (I). Varsayılan 'TR'. */
  dil?: 'TR' | 'EN';
  style?: React.CSSProperties;
}
export interface FilterChipsProps {
  gruplar?: FiltreGrubu[];
  secili?: Secili;
  onDegis?: (s: Secili) => void;
  modeller?: ModelListUrun[];
  dil?: 'TR' | 'EN';
  metin?: Record<string, string | null>;
}
/** MobileTree yan: ModelList'in yayınladığı süzgeç (filtreYan). */
export type YanFiltreVeri = Pick<FiltreKaydi, 'gruplar' | 'secili' | 'onDegis' | 'modeller' | 'dil' | 'n'>;
const kutu = (on: boolean, px: number): React.CSSProperties => ({ flex: 'none', width: px + 'px', height: px + 'px', boxSizing: 'border-box', borderRadius: 'var(--radius-kucuk)', border: 'var(--cizgi-orta) solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-overline)', display: 'flex', alignItems: 'center', justifyContent: 'center' });
const suzD = (m: ModelListUrun, g: string): string | number => { const v = (m.suz || {})[g]; return v === '' || v == null ? '\u2014' : v; } /* 11-23 OPS dış göz 27: değeri olmayan model 'Belirtilmemiş' (—) seçeneğine düşer */;
const say = <U extends ModelListUrun>(modeller: U[], F: Secili, haric?: string): U[] => modeller.filter((m) => Object.keys(F).every((g) => g === haric || !(F[g] || []).length || (F[g] || []).includes(suzD(m, g))));
export function FilterGroups({ dil = 'TR', gruplar = [], secili = {}, onDegis, modeller = [], mobil = false, style }: FilterGroupsProps) {
  const tik = (g: string, d: string | number) => { const L = (secili[g] || []).slice(), i = L.indexOf(d); if (i >= 0) L.splice(i, 1); else L.push(d); onDegis?.({ ...secili, [g]: L }); };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: mobil ? '14px' : '18px', fontFamily: 'var(--font-sans)', ...style }}>
      {gruplar.filter((g) => (g.secenekler || []).length >= 2).map((g) => {
        const uy = say(modeller, secili, g.id);
        return (
          <div key={g.id} role="group" aria-label={g.baslik} style={{ display: 'flex', flexDirection: 'column', gap: mobil ? '2px' : '6px' }}>
            <span lang={dil === 'EN' ? 'en' : 'tr'} style={{ fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{g.baslik}</span>
            {g.secenekler.map((o) => {
              const on = (secili[g.id] || []).includes(o.deger), n = uy.filter((m) => suzD(m, g.id) === o.deger).length /* 11-23 OPS tur2 7: sayı her zaman o anki listeden (çağıranın sabit sayısı o.n süzmeyi bilmiyordu; Belirtilmemiş de aynı kuralla) */;
              return (
                <button key={o.deger} type="button" role="checkbox" aria-checked={on} onClick={() => tik(g.id, o.deger)} style={{ display: 'flex', alignItems: 'center', gap: mobil ? '12px' : '10px', minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'transparent', font: 'inherit', fontSize: mobil ? 'var(--size-body-small)' : 'var(--size-caption)', color: 'hsl(var(--text-strong))', textAlign: 'left', cursor: 'pointer' }}>
                  <span aria-hidden="true" style={kutu(on, mobil ? 20 : 18)}>{on ? '✓' : ''}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>{o.ad}</span>
                  <span style={{ fontSize: mobil ? 'var(--size-overline)' : 'var(--size-overline)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{n}</span>
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
/* Yan süzgeç kanalı (Recep 10-30 "ilave sütun istemem"): masaüstünde ağaçlı sayfalarda süzgeç ağacın altında (MobileTree yan). Liste açıkken yayınlanır, kapalıyken/çıkınca silinir. */
interface YanKanal { v: YanFiltreVeri | null; s: Set<(v: YanFiltreVeri | null) => void>; koy: (v: YanFiltreVeri | null) => void; agac: boolean; sa: Set<(b: boolean) => void>; agacKoy: (b: boolean) => void }
const yanKanal = (): YanKanal | null => { if (typeof window === 'undefined') return null; const W = window as Window & { __vhYanFiltre?: YanKanal }; if (!W.__vhYanFiltre) W.__vhYanFiltre = { v: null, s: new Set(), koy(v) { this.v = v; this.s.forEach((f) => f(v)); }, agac: false, sa: new Set(), agacKoy(b) { if (this.agac === b) return; this.agac = b; this.sa.forEach((f) => f(b)); } }; return W.__vhYanFiltre; };
/* LINT-DÜZELTME: yan süzgeç ve ağaç kanalı, efekt içinde setState yerine useSyncExternalStore ile okunur (react-hooks/set-state-in-effect); kanal ve davranış aynı. */
const yanFiltreAbone = (cb: () => void) => { const K = yanKanal(); if (!K) return () => {}; K.s.add(cb); return () => { K.s.delete(cb); }; };
const yanAgacAbone = (cb: () => void) => { const K = yanKanal(); if (!K) return () => {}; K.sa.add(cb); return () => { K.sa.delete(cb); }; };
export function useYanFiltre() { return React.useSyncExternalStore(yanFiltreAbone, () => { const K = yanKanal(); return K ? K.v : null; }, () => null); }
export function useYanAgac() { return React.useSyncExternalStore(yanAgacAbone, () => { const K = yanKanal(); return K ? K.agac : false; }, () => false); }
function YanBildir({ veri }: { veri: YanFiltreVeri | null }) { React.useEffect(() => { const K = yanKanal(); if (K) K.koy(veri); }); React.useEffect(() => () => { const K = yanKanal(); if (K) K.koy(null); }, []); return null; }
export function ModelList({ ciplerDisarida = false, filtreYan: filtreYanIstek = false, baslik, modeller = [], gruplar = [], sutunlar = [], serit, secili, onSecili, sayfa, onSayfa, sayfaBoyutu = 24, kip = 'teklif', onEkle, onKarsilastir, onAc, seriGoster = true, mobil = false, filtreDugmesi = false, panelAcik, onPanel, mobilUst = 61, ihtiyac, onIhtiyacTemizle, acik, onAcik, metin, yerel = 'tr-TR', dil = 'TR', style }: ModelListProps) {
  const agacAcik = useYanAgac(), filtreYan = filtreYanIstek && agacAcik && !mobil; /* ağaç daraltılmışsa süzgeç listenin yanında kalır */
  const katli = typeof onAcik === 'function' ? { acik: !!acik, onDegisim: onAcik } : null; /* Recep 10-28 D: Tüm modeller açılıp kapanır; kapalıyken de DOM'da (SEO) */
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const [icF, setIcF] = React.useState<Secili>({});
  const [icS, setIcS] = React.useState(1);
  const [icP, setIcP] = React.useState(false);
  const F = secili ?? icF, P = panelAcik ?? icP, cur = sayfa ?? icS;
  const koyS = (k: number) => { if (sayfa === undefined) setIcS(k); onSayfa?.(k); };
  const koyF = (y: Secili) => { if (secili === undefined) setIcF(y); onSecili?.(y); koyS(1); };
  /* LINT-DÜZELTME: koyP useCallback ile sarıldı; aşağıdaki efektin bağımlılığında durabilsin (react-hooks/exhaustive-deps). */
  const koyP = React.useCallback((v: boolean) => { if (panelAcik === undefined) setIcP(v); onPanel?.(v); }, [panelAcik, onPanel]);
  const FB = React.useContext(FiltreBaglam); /* kabuk varsa filtre kabuğun MobileTree panelinde çizilir (tek panel) */
  React.useEffect(() => { if (!mobil || FB) return; const f = () => koyP(true); window.addEventListener('vh-filtre-ac', f); return () => window.removeEventListener('vh-filtre-ac', f); }, [mobil, FB, koyP]);
  /* İhtiyaç süzmesi (Recep 10-27): debi + basınç verilince her model kendi fan eğrisiyle (kademeler) hesaplanır — components/data/fanEgrisi.jsx, Performance ile aynı hesap.
   * Yetmeyen ve eğrisi olmayan model gizlenir; uyanlar ihtiyaca en yakın (en küçük yeten) önce, sınırdakiler sonda. Satıra kademe + hüküm yazılır. "Hepsini göster" ile gizlenenler geri gelir. */
  const [hepsi, setHepsi] = React.useState(false);
  const Q = ihtiyac && Number(ihtiyac.debi) > 0 ? Number(ihtiyac.debi) : null, Pb = ihtiyac && ihtiyac.basinc != null && ihtiyac.basinc !== '' && Number(ihtiyac.basinc) >= 0 ? Number(ihtiyac.basinc) : null;
  const egriVar = modeller.some((m) => m.kademeler && m.kademeler.length), ihtAktif = Q != null && Pb != null && egriVar;
  const sonucOf: Record<string, { metin: string; durum: string; r: number }> = {}; if (ihtAktif) modeller.forEach((m) => { const c = calismaNoktasi(m.kademeler, Q, Pb); if (c) sonucOf[m.sku] = { metin: c.ad, durum: c.h === 'buyuk' ? 'yeter' : c.h, r: c.r }; });
  const uyan = ihtAktif ? modeller.filter((m) => sonucOf[m.sku] && sonucOf[m.sku]!.durum !== 'yetmez').sort((a, b) => { const x = sonucOf[a.sku]!, y = sonucOf[b.sku]!, ox = x.durum === 'sinirda' ? 1 : 0, oy = y.durum === 'sinirda' ? 1 : 0; return ox - oy || (ox ? y.r - x.r : x.r - y.r) || String(a.sku).localeCompare(String(b.sku)); }) : modeller;
  const liste = ihtAktif && !hepsi ? uyan : modeller;
  /* 11-27 TSR-57 1: değer sütunlarında aralık süzgeci (en az – en çok) ve sütun sıralama. Değer satırdaki gösterilen değerden okunur (sayı + birim). */
  const [srt, setSrt] = React.useState<{ i: number; yon: 1 | -1 } | null>(null), [ara, setAra] = React.useState<Record<string, { min?: string; max?: string }>>({});
  const sayiOf = (m: ModelListUrun, i: number): number | null => { const v = m.degerler && m.degerler[i] && m.degerler[i].v; if (v == null || v === '') return null; const t = String(v).replace(/\s/g, '').match(/[\d.,]+/); if (!t) return null; let x = t[0] as string; x = x.includes(',') ? x.replace(/\./g, '').replace(',', '.') : /\.\d{3}(\D|$)/.test(x) ? x.replace(/\./g, '') : x; const n = parseFloat(x); return Number.isFinite(n) ? n : null; };
  const araAktif = Object.keys(ara).filter((i) => ara[i] && ((ara[i].min ?? '') !== '' || (ara[i].max ?? '') !== ''));
  const araUy = (m: ModelListUrun) => araAktif.every((i) => { const r = ara[i]!, n = sayiOf(m, +i), lo = (r.min ?? '') === '' ? null : +String(r.min).replace(',', '.'), hi = (r.max ?? '') === '' ? null : +String(r.max).replace(',', '.'); if (n == null) return false; return (lo == null || n >= lo) && (hi == null || n <= hi); });
  const liste2 = (() => { const L = araAktif.length ? liste.filter(araUy) : liste; if (!srt) return L; return L.slice().sort((x, y) => { const a1 = sayiOf(x, srt.i), b1 = sayiOf(y, srt.i); if (a1 == null && b1 == null) return 0; if (a1 == null) return 1; if (b1 == null) return -1; return srt.yon * (a1 - b1); }); })();
  const sayiliS = sutunlar.map((_, i) => modeller.some((m) => sayiOf(m, i) != null));
  const birimOf = (i: number) => { const m = modeller.find((x) => x.degerler && x.degerler[i] && x.degerler[i]!.birim); return m ? m.degerler![i]!.birim : ''; };
  const sirala = (i: number) => { setSrt((o) => (o && o.i === i ? (o.yon === 1 ? { i, yon: -1 } : null) : { i, yon: 1 })); koyS(1); };
  const uy = say(liste2, F), N = Math.max(1, Math.ceil(uy.length / sayfaBoyutu)), c = Math.min(cur, N);
  const gor = uy.slice((c - 1) * sayfaBoyutu, c * sayfaBoyutu);
  const nF = Object.values(F).reduce((a, L) => a + (L || []).length, 0);
  const suzVar = gruplar.some((g) => (g.secenekler || []).length >= 2) /* 11-23 OPS tur2 17: seçilecek süzgeç yoksa Filtrele düğmesi ve sekmesi yok (Isıtıcı serisi boş çekmece açıyordu) */;
  const cipSuz = !mobil && suzVar /* Karar 27B (Recep 11-23): masaüstünde süzgeç listenin üstünde çip satırı; sütun yok. Telefonda Filtrele paneli. */;
  const sayiEt = M('ds.n-model', { n: uy.length });
  const b = baslik ?? M('t.modeller');
  const sg = serit ? gruplar.find((g) => g.id === serit) : null;
  const seritL = sg ? ([{ deger: null, ad: M('t.tumu') }] as Array<{ deger: string | number | null; ad: string }>).concat(sg.secenekler) : [];
  const cip = (o: { deger: string | number | null; ad: string }) => { const L = F[sg!.id] || [], on = o.deger == null ? !L.length : L.length === 1 && L[0] === o.deger; return (
    <button key={String(o.deger)} type="button" aria-pressed={on} onClick={() => koyF({ ...F, [sg!.id]: o.deger == null ? [] : [o.deger] })} style={{ position: 'relative', flex: 'none', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-14)', boxSizing: 'border-box', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>
      <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{o.ad}
    </button>); };
  /* Dar kap (seri sayfası 900, süzgeç yanında): masaüstü satır ızgarası sığmıyorsa satırlar mobil düzene geçer; yana taşma 0 (#10 ölçüm 10-25, 900'de 138 px taşıyordu). */
  const nS = sutunlar.length || 2, gerek = 72 + 170 + nS * 72 + 150 + 96 + (nS + 4) * 16 + 18;
  const sR = React.useRef<HTMLDivElement>(null); const [dar, setDar] = React.useState(false);
  React.useLayoutEffect(() => { const el = sR.current; if (!el || mobil) return; const h = () => setDar(el.clientWidth < gerek); h(); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(h) : null; if (ro) ro.observe(el); return () => { if (ro) ro.disconnect(); }; }, [mobil, gerek]);
  const satirMobil = mobil || dar;
  const inp: React.CSSProperties = { width: '100%', minWidth: 0, height: mobil ? 'var(--hedef-min)' : 'var(--kontrol-36)', padding: '0 var(--bosluk-8)', boxSizing: 'border-box', border: 'var(--cizgi-ince) solid hsl(var(--border-input, var(--border-control)))', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-card))', font: 'inherit', fontSize: mobil ? '1rem' : 'var(--size-body-small)', fontVariantNumeric: 'tabular-nums', color: 'hsl(var(--text-strong))' };
  const araYaz = (i: number, k: 'min' | 'max', v: string) => { setAra((o) => ({ ...o, [i]: { ...(o[i] || {}), [k]: v.replace(/[^\d.,]/g, '') } })); koyS(1); };
  const araEl = sutunlar.some((_, i) => sayiliS[i]) && modeller.length > 3 ? (
    <div role="group" aria-label={M('ds.aralik')} data-model-aralik="" style={{ display: 'grid', gridTemplateColumns: mobil ? 'minmax(0,1fr)' : 'repeat(auto-fit, minmax(13rem, 1fr))', gap: 'var(--bosluk-8) var(--bosluk-16)' }}>
      {sutunlar.map((sAd, i) => sayiliS[i] ? <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(5.5rem, auto) minmax(0,1fr) auto minmax(0,1fr)', alignItems: 'center', gap: 'var(--bosluk-6)', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}><span style={{ fontWeight: 600, color: 'hsl(var(--text-strong))' }}>{sAd}{birimOf(i) ? ' (' + birimOf(i) + ')' : ''}</span><input inputMode="decimal" aria-label={sAd + ' · ' + M('ds.en-az')} placeholder={M('ds.en-az')} value={(ara[i] && ara[i].min) || ''} onChange={(e) => araYaz(i, 'min', e.target.value)} style={inp} /><span aria-hidden="true">–</span><input inputMode="decimal" aria-label={sAd + ' · ' + M('ds.en-cok')} placeholder={M('ds.en-cok')} value={(ara[i] && ara[i].max) || ''} onChange={(e) => araYaz(i, 'max', e.target.value)} style={inp} /></div> : null)}
      {araAktif.length ? <div style={{ display: 'flex' }}><Button tur="baglanti" onClick={() => { setAra({}); koyS(1); }}>{M('ds.aralik-temizle')}</Button></div> : null}
    </div>) : null /* 11-27 TSR-57 1 */;
  const ustBilgi = <div role="status" data-model-ust="" style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{M('ds.n-model', { n: uy.length })}{N > 1 ? ' · ' + M('ds.sayfa-n', { n: c, N }) /* 11-27 C 5.1: s5 sözlüğü {n} / {N} kullanıyor; ham '{a} / {b}' çıkıyordu */ : ''}</div> /* 11-27 TSR-57 2: toplam ve sayfa üstte de */;
  const satirlar = (
    <div ref={sR} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', minWidth: 0 }}>
      {!satirMobil && sutunlar.length ? (
        <div style={{ display: 'grid', gridTemplateColumns: MODEL_ROW_COLUMNS(sutunlar.length, kip === 'bilgi'), alignItems: 'center', gap: 'var(--bosluk-16)', padding: '0 var(--bosluk-12) 0 var(--bosluk-6)', fontSize: 'var(--size-caption)', fontWeight: 600, color: 'hsl(var(--text-body))' }}>
          <span aria-hidden="true"></span><span>{M('ds.model-sutun')}</span>{sutunlar.map((s, i) => sayiliS[i] ? <button key={i} type="button" onClick={() => sirala(i)} aria-label={M('ds.sirala-sutun', { a: s })} aria-pressed={!!(srt && srt.i === i)} style={{ position: 'relative', justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-4)', minHeight: 'var(--kontrol-32, 32px)', padding: 0, border: 0, background: 'none', font: 'inherit', color: srt && srt.i === i ? 'hsl(var(--primary-navy))' : 'inherit', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', inset: '-6px -4px' }}></span>{s}<span aria-hidden="true">{srt && srt.i === i ? (srt.yon === 1 ? '↑' : '↓') : '↕'}</span></button> : <span key={i}>{s}</span>)}<span style={{ textAlign: 'right' }}>{kip === 'satis' ? M('t.fiyat') : ''}</span>{kip === 'bilgi' ? null : <span></span>}
        </div>
      ) : null}
      {gor.map((m) => <ModelRow key={m.sku} urun={m} sonuc={sonucOf[m.sku] ? { metin: sonucOf[m.sku]!.metin, durum: sonucOf[m.sku]!.durum as ModelRowSonuc['durum'] } : null} kip={kip} mobil={satirMobil} seriGoster={seriGoster} degerSayisi={sutunlar.length || 2} onEkle={onEkle} onKarsilastir={onKarsilastir} onAc={onAc} metin={metin} yerel={yerel} />)}
      {!gor.length ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-10)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-6) 0 var(--bosluk-14)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))', fontSize: 'var(--size-caption)' }}><span>{M('ds.secimle-model-yok')}</span><button data-ds-ozel="ozel" type="button" onClick={() => koyF({})} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-10)', border: 0, background: 'transparent', font: 'inherit', fontWeight: 600, color: 'hsl(var(--primary-navy))', cursor: 'pointer' }}>{M('t.temizle')}</button></div> : null}
      <Pagination toplam={uy.length} boyut={sayfaBoyutu} sayfa={c} onSayfa={koyS} kisa={mobil} metin={metin} style={{ marginTop: 'var(--bosluk-8)' }} />
    </div>
  );
  return (
    <section style={{ position: 'relative', display: 'flex', flexDirection: 'column', minWidth: 0, gap: 'var(--bosluk-14)', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', paddingBottom: mobil ? '0px' : 0, ...style }}>
      <SectionHeading katli={katli || undefined} baslik={b} mobil={mobil} sag={<span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{sayiEt}</span>} />
      <div style={katli ? { display: 'grid', gridTemplateColumns: 'minmax(0,1fr)' /* 11-28 OPS zip 32 8 (TSR-85 kök neden): örtük sütun içeriğin en küçük boyuna (422) açılıyordu, satır 390 ekranı 48 px taşıyordu */, gridTemplateRows: katli.acik ? '1fr' : '0fr', transition: 'grid-template-rows 280ms ease' } : { display: 'contents' }}><div aria-hidden={katli && !katli.acik ? true : undefined} inert={katli && !katli.acik ? true : undefined /* LINT-DÜZELTME: React 19'da inert boolean; '' verilince etkisiz kalıyordu (kapalı liste etkileşimli kalırdı) */} style={katli ? { overflow: katli.acik ? 'visible' : 'hidden' /* açıkken mobil yapışkan şerit çalışsın */, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' } : { display: 'contents' }}>
      {ihtAktif ? <div role="status" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-4) var(--bosluk-12)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-6) 0 var(--bosluk-14)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--p2-tint))', fontSize: 'var(--size-caption)', color: 'hsl(var(--text-strong))' }}><span>{M('ds.ihtiyaca-uyan', { n: say(uyan, F).length /* 11-23 OPS tur3 7: süzgeç seçiliyken ekrandaki listeyle aynı sayı */, q: Number(Q).toLocaleString(yerel), p: Number(Pb).toLocaleString(yerel) })}</span><span style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-4) var(--bosluk-12)' }}>{uyan.length < modeller.length ? <Button tur="baglanti" onClick={() => { setHepsi(!hepsi); koyS(1); }}>{hepsi ? M('ds.ihtiyac-yalniz-uyan') : M('ds.ihtiyac-hepsi', { n: modeller.length })}</Button> : null}{onIhtiyacTemizle && M('ds.bul-kaldir') ? <Button tur="baglanti" onClick={() => { setHepsi(false); koyS(1); onIhtiyacTemizle(); }}>{M('ds.bul-kaldir')}</Button> : null}</span></div> : null}
      {mobil && sg && sg.secenekler.length > 1 ? <div style={{ position: 'sticky', top: mobilUst, zIndex: 3, margin: '0 calc(-1 * var(--space-page-mobile))', padding: 'var(--bosluk-10) var(--space-page-mobile)', background: 'hsl(var(--surface-page))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', display: 'flex', gap: 'var(--bosluk-8)', overflowX: 'auto', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y', scrollbarWidth: 'none' }}>{seritL.map(cip)}</div> : null}
      {mobil && filtreDugmesi && suzVar ? <button data-ds-ozel="ozel" type="button" onClick={() => (FB && FB.ac ? FB.ac() : koyP(true))} style={{ height: 'var(--hedef-min)', borderRadius: 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', background: nF ? 'hsl(var(--primary-navy))' : 'hsl(var(--surface-card))', color: nF ? 'hsl(var(--text-on-dark))' : 'hsl(var(--primary-navy))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, cursor: 'pointer' }}>{nF ? M('ds.filtrele-n', { n: nF }) : M('ds.filtrele')}</button> : null}
      {cipSuz && !ciplerDisarida ? <FilterChips gruplar={gruplar} secili={F} onDegis={koyF} modeller={liste} dil={dil} metin={metin} /> : null /* ciplerDisarida: sayfa çip satırını kart ve liste için tek yerde çizer (11-23 Recep: hiza aynı) */}
      {araEl}{ustBilgi}
      {mobil || cipSuz ? satirlar : (
        <div style={{ display: 'grid', gridTemplateColumns: gruplar.length && !filtreYan ? '240px minmax(0,1fr)' : 'minmax(0,1fr)', gap: 'var(--bosluk-24)', alignItems: 'start' }}>
          {filtreYan && gruplar.length ? <YanBildir veri={katli && !katli.acik ? null : { gruplar, secili: F, onDegis: koyF, modeller: liste, dil, n: uy.length }} /> : null}
          {gruplar.length && !filtreYan ? <aside aria-label={M('ds.filtrele')} style={{ padding: 'var(--bosluk-16)', background: 'hsl(var(--surface-card))', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}><FilterGroups gruplar={gruplar} secili={F} onDegis={koyF} modeller={liste} dil={dil} /></aside> : null}
          {satirlar}
        </div>
      )}
      </div></div>
      {mobil && FB ? <FiltreBildir FB={FB} veri={suzVar || araEl ? { gruplar, secili: F, onDegis: koyF, modeller: liste, n: uy.length, dil, aralik: araEl ? <div style={{ paddingBottom: 'var(--bosluk-14)', marginBottom: 'var(--bosluk-6)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>{araEl}</div> : null, aralikTemizle: () => { setAra({}); koyS(1); }, araAnahtar: JSON.stringify(ara) } : null} /> : null}
      {mobil && !FB ? (
        <Panel acik={!!P} sorma mobil onKapat={() => koyP(false)} metin={metin} baslik={M('ds.filtrele')}
          eylemler={{ ikincil: { ad: M('t.temizle'), onClick: () => koyF({}) }, ana: { ad: M('ds.n-modeli-goster', { n: uy.length }), onClick: () => koyP(false), tur: 'cerceveli' } }}>
          {araEl}<FilterGroups gruplar={gruplar} secili={F} onDegis={koyF} modeller={liste} mobil dil={dil} />
        </Panel>
      ) : null}
    </section>
  );
}

/* Karar 27B (Recep 11-23): süzgeç listenin üstünde tek satır çip. Çipe basınca o grubun seçenekleri açılır (FilterGroups, sayılar aynı kural); seçilen değer çipte yazar, × kaldırır. Karar verilince ya kalır ya silinir. */
function SuzgecCip({ g, F, koyF, liste, dil, M }: { g: FiltreGrubu; F: Secili; koyF: (f: Secili) => void; liste: ModelListUrun[]; dil: 'TR' | 'EN'; M: (k: string, v?: Record<string, string | number>) => string }) {
  const [acik, setAcik] = React.useState(false), kR = React.useRef<HTMLSpanElement>(null);
  useDismiss(kR, acik, () => setAcik(false));
  const L = F[g.id] || [], adlar = L.map((d) => g.secenekler.find((o) => o.deger === d)?.ad || d), on = L.length > 0;
  const kutu: React.CSSProperties = { position: 'relative', height: 'var(--kontrol-36)', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-6)', padding: '0 var(--bosluk-12)', boxSizing: 'border-box', borderRadius: 'var(--radius-kart)', border: 'var(--cizgi-ince) solid ' + (on ? 'hsl(var(--primary-navy))' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--p2-tint))' : 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' };
  return (
    <span ref={kR} style={{ position: 'relative', flex: 'none', display: 'inline-flex', gap: 'var(--bosluk-2)' }}>
      <button type="button" aria-expanded={acik} onClick={() => setAcik(!acik)} style={kutu}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{on ? g.baslik + ': ' + adlar.join(', ') : g.baslik}<span aria-hidden="true" style={{ color: 'hsl(var(--primary-navy))' }}>▾</span></button>
      {on ? <button data-vh-kapat="" type="button" aria-label={M('t.temizle') + ' · ' + g.baslik} onClick={() => koyF({ ...F, [g.id]: [] })} style={{ ...kutu, width: 'var(--kontrol-36)', padding: 0, justifyContent: 'center' }}><span aria-hidden="true" style={{ position: 'absolute', inset: 'calc((var(--kontrol-36) - var(--hedef-min)) / 2)' }}></span>×</button> : null}
      {acik ? <div style={{ position: 'absolute', top: 'calc(100% + var(--bosluk-6))', left: 0, zIndex: 20, minWidth: '240px', maxHeight: '360px', overflowY: 'auto', padding: 'var(--bosluk-12) var(--bosluk-16)', boxSizing: 'border-box', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', boxShadow: 'var(--shadow-overlay)' }}><FilterGroups gruplar={[g]} secili={F} onDegis={koyF} modeller={liste} dil={dil} /></div> : null}
    </span>
  );
}

/* FilterChips — süzgeç çip satırı (seçenek 27b): kart ve liste görünümü aynı parçayı kullanır. Sayılar ekrandaki listeden (FilterGroups kuralı). */
export function FilterChips({ gruplar = [], secili, onDegis, modeller = [], dil = 'TR', metin }: FilterChipsProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return ''; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }, F = secili || {}, koyF = (f: Secili) => onDegis && onDegis(f);
  const nF = Object.values(F).reduce((a, L) => a + (L || []).length, 0);
  return <div role="group" aria-label={M('ds.filtrele')} data-suzgec-cip="" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8)' }}>{gruplar.filter((g) => (g.secenekler || []).length >= 2).map((g) => <SuzgecCip key={g.id} g={g} F={F} koyF={koyF} liste={modeller} dil={dil} M={M} />)}{nF ? <Button tur="baglanti" onClick={() => koyF({})}>{M('t.temizle')}</Button> : null}</div>;
}

/* ModelList → kabuk: filtre verisi her çizimde bildirilir, sayfadan çıkınca silinir. */
function FiltreBildir({ FB, veri }: { FB: FiltreDeger; veri: FiltreKaydi | null }) {
  React.useEffect(() => { FB.kaydet(veri); });
  React.useEffect(() => () => FB.kaydet(null), [FB]);
  return null;
}
