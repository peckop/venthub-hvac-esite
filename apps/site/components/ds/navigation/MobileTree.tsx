'use client'

import React from 'react';
import { LevelIcon, type Seviye } from '../hierarchy/LevelIcon';
import { Panel } from '../surface/Panel';
import { TextField } from '../form/TextField';
import { PhotoStage } from '../photo/PhotoStage';
import { Button } from '../button/Button';
import { FilterGroups, useYanFiltre, type YanFiltreVeri } from '../listing/ModelList';

/** ModelList'in yayınladığı yan süzgeç kanalı (aynı pencere nesnesi; kanalın kurucusu ModelList'te, burada yalnız ağaç açık/kapalı bildirilir). */
interface YanKanalTip { v: YanFiltreVeri | null; s: Set<(v: YanFiltreVeri | null) => void>; koy: (v: YanFiltreVeri | null) => void; agac: boolean; sa: Set<(b: boolean) => void>; agacKoy: (b: boolean) => void }
const yanAgacBildir = (b: boolean) => { if (typeof window === 'undefined') return; const W = window as Window & { __vhYanFiltre?: YanKanalTip }; if (!W.__vhYanFiltre) W.__vhYanFiltre = { v: null, s: new Set(), koy(v) { this.v = v; this.s.forEach((f) => f(v)); }, agac: false, sa: new Set(), agacKoy(x) { if (this.agac === x) return; this.agac = x; this.sa.forEach((f) => f(x)); } }; W.__vhYanFiltre.agacKoy(b); };

/* MobileTree — mobil katalog ağacı (kart-dili-kararlar 10-24 · Kart Dili Akış v2 3a). FloatingNav'ın sol parçası açar; alttan panel "Kategori".
 * Satır iki parça: ad → o sayfaya gider (en az 44 px); sağda 44 px "⌄" yalnız o dalı yerinde açar (200 ms döner). Çocuksuz satırda ok yok.
 * Seviyeler: ürün grubu › ürün türü › ürün ailesi (yalnız 2+ seri; tek seri aile değildir, serisi doğrudan türün altına çıkar) › seri › model (en çok 12).
 * Girinti 12 + seviye × 16 px. Ad 15 (kök) / 14; ağırlık ürünler 600, grup–seri 500, model 400. Sağda sayı 12 text-body.
 * Bulunulan dal açık gelir (seri hariç); bulunulan satır: solda 3 px petrol çizgi, surface-subtle zemin, 700 petrol.
 * Her seviyenin simgesi o seviyenin ilk satırında (yazıyla birlikte), sonraki aynı seviyeli satırlarda yer boş kalır.
 * bolumler verilirse üçüncü sekme "Bu sayfada" (uzun sayfada bölüm geçişi; ayrı çubuk yok). siralama verilirse Filtrele sekmesinin başında "Sırala" grubu (kabuk kararı 10-26).
 * yan=true (Recep 10-30 · masaüstü katalog sayfaları, tek kaynak): yapışkan beyaz kart, üstte "Ağaçta ara" kutusu (süzme parçanın içinde) + "‹" daralt; "Ürünler" kökü çizilmez.
 *   Kaynak S5 Öneri (Recep 10-30): kartsız, "Kategoriler" + "‹ Gizle"; kapalı 44 px şerit (ok + dikey KATEGORİLER); seriler marka başlığı altında; ok solda, sayısız; seçim cihazda (vh-agac-dar). ilkDar: kayıt yokken daralmış gelir. genisEsik altında hep şerit, basınca soldan panel.
 * panel (alttan, mobil · Recep 10-30 S5 Öneri "ÜRÜNLER"): Kategori sekmesi iki sütun — solda gruplar, sağda türler fotoğraflı kart (açınca Tüm … → + seriler); bulunulan yerde "Buradasınız".
 * panel=true: perde + 20 px üst köşeli alt panel, tutamak, isteğe bağlı "Kategori | Filtrele" sekmeleri (filtre içeriği çağırandan). */
export interface MobileTreeDugum {
  id: string;
  ad: string;
  seviye?: 'urunler' | 'urun-grubu' | 'urun-turu' | 'urun-ailesi' | 'seri' | 'model';
  /** Sağdaki sayı (model sayısı). */
  n?: number | string;
  /** Tür düğümünde temsil fotoğrafı (mobil panel kartı). */
  foto?: string;
  /** Seri düğümünde marka: yan ağaçta seriler marka başlığı altında toplanır, ad markasız yazılır. */
  marka?: string;
  href?: string;
  onClick?: (e: React.MouseEvent) => void;
  cocuklar?: MobileTreeDugum[];
}
export interface MobileTreeProps {
  dugumler: MobileTreeDugum[];
  /** Bulunulan düğümün id'si. */
  bulunulan?: string;
  onGit?: (d: MobileTreeDugum) => void;
  /** Alt panel olarak çiz (perde, tutamak, sekmeler). */
  panel?: boolean;
  acik?: boolean;
  onKapat?: () => void;
  /** filtre verilirse "Kategori | Filtrele" sekmeleri. */
  sekme?: 'kategori' | 'filtre' | 'bolum';
  onSekme?: (s: 'kategori' | 'filtre' | 'bolum') => void;
  /** Filtrele sekmesinin içi (FilterGroups). */
  filtre?: React.ReactNode;
  filtreSayisi?: number;
  /** Filtrele sekmesinin altı (Temizle + "n modeli göster"). */
  filtreAlt?: React.ReactNode;
  /** Filtre sekmesinin alt düğmeleri (Panel eylemler kalıbı): { ikincil: Temizle, ana: N modeli göster }. */
  filtreEylem?: { ana?: { ad: string; onClick?: () => void; tur?: 'ana' | 'cerceveli' }; ikincil?: { ad: string; onClick?: () => void } };
  /** Verilirse üçüncü sekme "Bu sayfada": sayfanın bölümleri (uzun sayfalar). Seçilince panel kapanır. */
  bolumler?: Array<{ ad: string; href?: string; onClick?: (e: React.MouseEvent) => void }>;
  /** Bulunulan bölümün sırası (0 tabanlı). */
  bolumSecili?: number;
  /** Verilirse Filtrele sekmesinin başında "Sırala" grubu. */
  siralama?: { secenekler: Array<{ deger: string; ad: string }>; secili?: string; onSec?: (deger: string) => void };
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  /** Masaüstü sol ağaç: yapışkan kart + "Ağaçta ara" (süzme içeride); "Ürünler" kökü çizilmez. Katalog sayfalarının tek sol ağacı. */
  yan?: boolean;
  /** yan: yapışma üst boşluğu (px, kabuk yüksekliği). Varsayılan 130. */
  ustBosluk?: number;
  /** panel ile: ağaç soldan açılan kenar panelinde (Ağaçta ara dahil). Tablet/küçük dizüstü (768–1179). */
  soldan?: boolean;
  /** yan: kayıt yokken daralmış gelsin (seri sayfası). Seçim cihazda tek kayıt, bütün sayfalarda ortak. */
  ilkDar?: boolean;
  /** yan: açıkken genişlik px. Varsayılan 260 (kodda; arşiv d.ts'inde 320 yazıyordu, 10-31 sonrası 260 tek yer). */
  genislik?: number;
  /** yan: bu genişliğin altında hep şerit; basınca soldan panel. Varsayılan 1180. */
  genisEsik?: number;
  style?: React.CSSProperties;
}
interface Satir { d: MobileTreeDugum; lvl: number; coc: boolean; a: boolean }
interface YanBaslik { baslik: string; lvl: number; key: string }
const SV: Seviye[] = ['urunler', 'urun-grubu', 'urun-turu', 'urun-ailesi', 'seri', 'model'];
const duzle = (L: MobileTreeDugum[]): MobileTreeDugum[] => L.flatMap((d) => d.seviye === 'urun-ailesi' && (d.cocuklar || []).length < 2 ? (d.cocuklar || []) : [d]).map((d) => ({ ...d, cocuklar: d.cocuklar ? duzle(d.seviye === 'seri' ? d.cocuklar.slice(0, 12) : d.cocuklar) : d.cocuklar }));
const yol = (L: MobileTreeDugum[], id: string | undefined, y: MobileTreeDugum[] = []): MobileTreeDugum[] | null => { for (const d of L) { if (d.id === id) return [...y, d]; const r = d.cocuklar ? yol(d.cocuklar, id, [...y, d]) : null; if (r) return r; } return null; };
export function MobileTree({ dugumler = [], bulunulan, onGit, panel = false, acik = true, onKapat, sekme = 'kategori', onSekme, filtre, filtreSayisi, filtreAlt, bolumler, bolumSecili, siralama, metin, style , filtreEylem, yan = false, ustBosluk, soldan = false, ilkDar = false, genislik = 260 /* Recep 10-31: her sayfada 260 (tek yer) */, genisEsik = 1180}: MobileTreeProps) {
  const M = (k: string, v?: Record<string, string | number>): string => { let s = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  const [q, setQ] = React.useState('');
  const yanF = useYanFiltre();
  /* yan: açılır/kapanır (Recep 10-30) — seçim cihazda tek kayıt (vh-agac-dar), bütün ağaçlı sayfalarda ortak; dar ekranda (< genisEsik) hep şerit, basınca soldan panel */
  /* İlk render sunucuyla aynı varsayılanı çizer (ilkDar, 1440); kayıtlı seçim ve gerçek genişlik bağlandıktan sonra okunur — hidrasyon uyuşmazlığı olmasın (TSR kartı, 21 Aralık). */
  /* useSyncExternalStore: sunucu ve hidrasyon karesi `getServerSnapshot` değerini kullanır, sonra tarayıcı değerine geçer (efektte setState yok). */
  const abone = React.useCallback((f: () => void) => { if (!yan) return () => undefined; window.addEventListener('resize', f); window.addEventListener('storage', f); return () => { window.removeEventListener('resize', f); window.removeEventListener('storage', f); }; }, [yan]);
  const kayitDar = React.useSyncExternalStore<boolean | null>(abone, () => { try { const v = localStorage.getItem('vh-agac-dar'); return v == null ? null : v === '1'; } catch { return null; } }, () => null);
  const [secimDar, setSecimDar] = React.useState<boolean | null>(null);
  const darS = secimDar ?? kayitDar ?? !!ilkDar;
  const gen = React.useSyncExternalStore(abone, () => window.innerWidth, () => 1440);
  const [yPanel, setYPanel] = React.useState(false);
  /* mobil panel iki sütun (Recep 10-30 · S5 Öneri "ÜRÜNLER"): seçili grup ve açık tür; varsayılan bulunulan yol */
  const yolIds = React.useMemo(() => (yol(duzle(dugumler), bulunulan) || []).map((d) => d.id), [dugumler, bulunulan]);
  const [mG, setMG] = React.useState<string | null>(null), [mT, setMT] = React.useState<string | null | undefined>(undefined);
  /* 11-27 TSR-56 1: grup değişince sağ bölme başa döner (sol ve sağ aynı kaydırıcıdaydı; seçilen grubun bağlantıları görünür alanın üstünde kalıyordu). Sol sütun yapışık, kendi içinde kayar. */
  const ikiR = React.useRef<HTMLDivElement>(null);
  const basa = () => setTimeout(() => { let el: HTMLElement | null = ikiR.current; while (el && el !== document.body) { const o = getComputedStyle(el).overflowY; if ((o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight) { el.scrollTop = 0; break; } el = el.parentElement; } }, 0);
  const darYaz = (v: boolean) => { setSecimDar(v); try { localStorage.setItem('vh-agac-dar', v ? '1' : '0'); } catch { /* kayıt yazılamıyorsa seçim yalnız bu oturumda kalır (arşivle aynı) */ } };
  const yanAcik = !!yan && !((gen < genisEsik) || darS);
  React.useEffect(() => { if (yan) yanAgacBildir(yanAcik); }, [yan, yanAcik]);
  React.useEffect(() => () => { if (yan) yanAgacBildir(false); }, [yan]); /* ModelList süzgeci: ağaç açıksa ağacın altında, değilse listenin yanında */
  const D0 = React.useMemo(() => { const L = duzle(dugumler), l0 = L.length === 1 ? L[0] : undefined; return (yan || soldan) && l0 && l0.cocuklar ? l0.cocuklar : L; }, [dugumler, yan, soldan]);
  const D = React.useMemo(() => { const ql = q.trim().toLocaleLowerCase('tr'); if (!ql) return D0; const suz = (L: MobileTreeDugum[]): MobileTreeDugum[] => L.map((d): MobileTreeDugum | null => { const c = d.cocuklar ? suz(d.cocuklar) : []; return String(d.ad).toLocaleLowerCase('tr').includes(ql) || c.length ? { ...d, cocuklar: c.length ? c : d.cocuklar } : null; }).filter((d): d is MobileTreeDugum => d !== null); return suz(D0); }, [D0, q]);
  const ilk = React.useMemo(() => { const y = yol(D, bulunulan) || [], o: Record<string, boolean> = {}; y.forEach((d, i) => { if (i < y.length - 1 || d.seviye !== 'seri') o[d.id] = true; }); return o; }, [D, bulunulan]);
  const [ac, setAc] = React.useState<Record<string, boolean>>(ilk), [ilkOnceki, setIlkOnceki] = React.useState(ilk);
  if (ilkOnceki !== ilk) { setIlkOnceki(ilk); setAc(ilk); } /* ilk değişince açık dallar sıfırlanır (arşivde efektle; render sırasında ayarlama, davranış aynı) */
  const satirlar: Satir[] = [];
  const yaz = (L: MobileTreeDugum[], lvl: number) => L.forEach((d) => { const coc = (d.cocuklar || []).length > 0, a = !!ac[d.id]; satirlar.push({ d, lvl, coc, a }); if (coc && a) yaz(d.cocuklar || [], lvl + 1); });
  yaz(D, 0);
  const agac = (
    <div role="tree" aria-label={M('ds.kategoriler')} style={{ display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-sans)' }}>
      {satirlar.map(({ d, lvl, coc, a }) => {
        const on = d.id === bulunulan, sv = d.seviye || SV[Math.min(lvl, 5)], ikVar = sv === 'urun-grubu' || sv === 'urunler' /* Recep 10-30: simge her grup satırında (önce yalnız seviyenin ilk satırında — gruplar farklı hizada görünüyordu); alt seviyeler yalnız girintiyle */;
        const fw = on ? 700 : sv === 'urunler' ? 600 : sv === 'model' ? 400 : 500;
        return (
          <div key={d.id} role="treeitem" aria-expanded={coc ? a : undefined} aria-current={on ? 'page' : undefined} style={{ display: 'flex', alignItems: 'stretch', borderLeft: '3px solid ' + (on ? 'hsl(var(--primary-navy))' : 'transparent'), background: on ? 'hsl(var(--surface-subtle))' : 'transparent' }}>
            <a href={d.href} onClick={(e) => { if (onGit) { e.preventDefault(); onGit(d); } else if (d.onClick) d.onClick(e); }} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-4) var(--bosluk-8) var(--bosluk-4) ' + (12 + lvl * 16) + 'px', boxSizing: 'border-box', textDecoration: 'none', color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-strong))', fontSize: lvl ? 'var(--size-caption)' : 'var(--size-body-small)', fontWeight: fw, lineHeight: 1.3 }}>
              <span style={{ flex: 'none', width: 'var(--bosluk-18)', height: 'var(--bosluk-18)' }}>{ikVar ? <LevelIcon seviye={sv} boyut={18} /> : null}</span>
              <span style={{ flex: 1, minWidth: 0, textWrap: 'pretty' }}>{d.ad}</span>
              {d.n != null ? <span style={{ flex: 'none', fontSize: 'var(--size-overline)', fontWeight: 400, color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{d.n}</span> : null}
            </a>
            {coc ? <Button tur="ikon" type="button" onClick={() => setAc((o) => ({ ...o, [d.id]: !a }))} aria-label={(a ? M('ds.daralt', { ad: d.ad }) : M('ds.genislet', { ad: d.ad }))} style={{ flex: 'none', width: 'var(--hedef-min)', minHeight: 'var(--hedef-min)', padding: 0, border: 0, background: 'transparent', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-body-small)', cursor: 'pointer' }}><span aria-hidden="true" style={{ display: 'inline-block', transform: a ? 'rotate(180deg)' : 'none', transition: 'transform 200ms var(--hareket-egri)' }}>⌄</span></Button> : <span aria-hidden="true" style={{ flex: 'none', width: 'var(--hedef-min)' }}></span>}
          </div>
        );
      })}
    </div>
  );
  /* 11-28 TSR-94 (1): "Buradasınız" yazan satır her sütunda görünür alana getirilir (çekmece açılınca, grup/tür değişince). Yalnız sütunun kendi kayan kabı kayar (sayfa kaymaz); satır kabın üst üçte birine, kabın yapışık başlığı varsa onun altına. */
  React.useEffect(() => { const z = setTimeout(() => { const kok = ikiR.current; if (!kok) return; kok.querySelectorAll('[data-buradasiniz]').forEach((b) => { const s = b.closest('a,button') || b; let k: HTMLElement | null = s.parentElement; while (k && k !== document.body) { const o = getComputedStyle(k).overflowY; if ((o === 'auto' || o === 'scroll') && k.scrollHeight > k.clientHeight + 1) break; k = k.parentElement; } if (!k || k === document.body) return; const kr = k.getBoundingClientRect(), sr = s.getBoundingClientRect(); if (sr.top >= kr.top + 8 && sr.bottom <= kr.bottom - 8) return; k.scrollTop += sr.top - kr.top - Math.max(16, (kr.height - sr.height) / 3); }); }, 80); return () => clearTimeout(z); }, [acik, mG, mT, bulunulan]) /* kancalar erken dönüşlerden önce (hook sırası sabit) */;
  if (yan) {
    /* Yan ağaç (Recep 10-30 · kaynak S5 Öneri, güncel): kart yok, sayfa zemininde. Açık: "Kategoriler" 17/600 + "‹ Gizle" (13/600, oval, üstüne gelince çerçeve).
     * Kapalı: 44 px şerit — üstte ‹ döndürülmüş ok, altında dikey KATEGORİLER (mono 12/600, 0,08em). Satır: ok solda, ad; sayı ve simge yok; bulunulan solda 2 px petrol + 700.
     * Seriler marka başlığı altında (VORTICE · LINEO…), ad markasız. Tümünü aç/kapat yok (S5 Öneri'de yok). */
    const hepDar = gen < genisEsik, dar = hepDar || darS, KAT = M('ds.kategoriler');
    const MBR = (ad: string, mk?: string) => { if (!mk) return ad; const r = String(ad).replace(new RegExp('^' + String(mk).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+', 'i'), ''); return r || ad; };
    let sonMk: string | null = null, sonUst: number | null = null;
    const yanSat: Array<Satir | YanBaslik> = [];
    (yanF && yanF.gruplar && yanF.gruplar.length ? satirlar.filter((x) => x.lvl === 0) : satirlar) /* Recep 10-30: süzgeç açıkken ağaç yalnız grup adları — süzgeç tam görünsün */.forEach((x) => { const mk = x.d.seviye === 'seri' ? x.d.marka : null; const ust = x.lvl; if (mk && (mk !== sonMk || ust !== sonUst)) yanSat.push({ baslik: String(mk).toLocaleUpperCase('en-US'), lvl: x.lvl, key: 'mb:' + x.d.id }); sonMk = mk || null; sonUst = mk ? ust : null; yanSat.push(x); });
    const yanAgac = (
      <div role="tree" aria-label={KAT} style={{ display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-sans)' }}>
        {yanSat.map((x) => { if ('baslik' in x) return <span key={x.key} aria-hidden="true" style={{ padding: 'var(--bosluk-8) 0 var(--bosluk-2) calc(' + (x.lvl * 18 + 2) + 'px + var(--hedef-min))', fontSize: 'var(--size-overline)', fontWeight: 700, letterSpacing: 'var(--track-overline)', color: 'hsl(var(--text-body))' }}>{x.baslik}</span>;
          const { d, lvl, coc, a } = x, on = d.id === bulunulan, ad = d.seviye === 'seri' ? MBR(d.ad, d.marka) : d.ad; return (
          <div key={d.id} role="treeitem" aria-expanded={coc ? a : undefined} aria-current={on ? 'page' : undefined} title={ad !== d.ad ? d.ad : undefined} style={{ display: 'flex', alignItems: 'center', minHeight: 'var(--hedef-min)', paddingLeft: (lvl * 18) + 'px', borderLeft: '2px solid ' + (on ? 'hsl(var(--primary-navy))' : 'transparent') }}>
            {coc ? <Button tur="ikon" type="button" onClick={() => setAc((o) => ({ ...o, [d.id]: !a }))} aria-label={a ? M('ds.daralt', { ad: d.ad }) : M('ds.genislet', { ad: d.ad })} style={{ flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', width: 'var(--hedef-min)', height: 'var(--hedef-min)', padding: 0, border: 0, background: 'transparent', color: 'hsl(var(--text-body))', cursor: 'pointer' }}><svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true" style={{ display: 'block', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', transform: a ? 'rotate(90deg)' : 'none', transition: 'transform 200ms var(--hareket-egri)' }}><path d="M9 6l6 6-6 6"></path></svg></Button> : <span aria-hidden="true" style={{ flex: 'none', width: 'var(--hedef-min)' }}></span>}
            <a href={d.href} aria-current={on ? 'page' : undefined} /* 11-20 OPS ek3 13: bağlantının kendisinde */ onClick={(e) => { if (onGit) { e.preventDefault(); onGit(d); } else if (d.onClick) d.onClick(e); }} onMouseEnter={(e) => { e.currentTarget.style.color = 'hsl(var(--primary-navy))'; }} onMouseLeave={(e) => { e.currentTarget.style.color = on || !lvl ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))'; }} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', minHeight: '40px', padding: 'var(--bosluk-6) var(--bosluk-8) var(--bosluk-6) 0', boxSizing: 'border-box', textDecoration: 'none', color: on || !lvl ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))', fontSize: lvl ? 'var(--size-body-small)' : 'var(--size-body)', fontWeight: on ? 700 : (lvl ? 400 : 600), lineHeight: 1.3, textWrap: 'pretty' }}>{ad}</a>
          </div>
        ); })}
      </div>
    );
    const ac = () => (hepDar ? setYPanel(true) : darYaz(false)), acEt = M('ds.genislet', { ad: KAT });
    return (
      <>
        <aside aria-label={KAT} style={{ position: 'sticky', top: ustBosluk === undefined ? 'calc(var(--kabuk-ust, 0px) + var(--rail-boy, 0px) + var(--bosluk-16))' : ustBosluk + 'px', width: dar ? '44px' : genislik + 'px', transition: 'width var(--hareket-normal, 250ms) var(--hareket-egri)', display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', maxHeight: ustBosluk === undefined ? 'calc(100vh - var(--kabuk-ust, 0px) - var(--rail-boy, 0px) - var(--bosluk-16) - 20px)' : 'calc(100vh - ' + (ustBosluk + 20) + 'px)', overflowY: dar ? 'hidden' : 'auto', overflowX: 'hidden', overscrollBehavior: 'contain', scrollbarWidth: 'none', boxSizing: 'border-box', ...style }}>
          {dar ? (
            <>
              <button type="button" onClick={ac} aria-label={acEt} aria-expanded={false} title={acEt} onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'hsl(var(--border-control))'; e.currentTarget.style.background = 'hsl(var(--surface-subtle))'; }} onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'transparent'; e.currentTarget.style.background = 'transparent'; }} style={{ flex: 'none', width: '44px', height: '44px', padding: 0, border: 'var(--cizgi-ince) solid transparent', borderRadius: '22px', background: 'transparent', color: 'hsl(var(--text-strong))', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true" style={{ display: 'block', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'square', strokeLinejoin: 'miter', transform: 'rotate(180deg)' }}><path d="M15 4l-8 8 8 8"></path></svg></button>
              <button data-ds-ozel="ozel" type="button" onClick={ac} tabIndex={-1} aria-hidden="true" /* 11-20 OPS ek3 13: yazılı ikinci düğme aynı işi yapar; ekran okuyucu ve Tab yalnız ilkini görür */ style={{ alignSelf: 'center', width: '44px', minHeight: '44px', padding: 'var(--bosluk-14) 0', border: 0, background: 'transparent', cursor: 'pointer', writingMode: 'vertical-rl', transform: 'rotate(180deg)', display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontSize: 'var(--size-overline)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'hsl(var(--text-strong))' }}>{KAT}</button>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}>
                <span style={{ fontSize: 'var(--size-editorial)', fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 'normal' /* GR-18: prototipte preflight yok, satır yüksekliği normal (21,7) */, color: 'hsl(var(--text-strong))' }}>{KAT}</span>
                <button type="button" onClick={() => darYaz(true)} aria-label={M('ds.daralt', { ad: KAT })} aria-expanded={true} title={M('ds.daralt', { ad: KAT })} onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'hsl(var(--border-control))'; e.currentTarget.style.background = 'hsl(var(--surface-subtle))'; }} onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'transparent'; e.currentTarget.style.background = 'transparent'; }} style={{ flex: 'none', minWidth: '44px', height: '44px', padding: '0 var(--bosluk-10)', border: 'var(--cizgi-ince) solid transparent', borderRadius: '22px', background: 'transparent', color: 'hsl(var(--text-strong))', font: 'inherit', fontSize: 'var(--size-overline)', fontWeight: 600, cursor: 'pointer' }}>‹ {M('t.gizle')}</button>
              </div>
              <TextField deger={q} onDeger={(v) => setQ(v ?? '')} yerTutucu={M('ds.agacta-ara')} aria-label={M('ds.agacta-ara')} metin={metin} />
              {yanAgac}
              {yanF && yanF.gruplar && yanF.gruplar.length ? <div role="region" aria-label={M('ds.filtrele')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', marginTop: 'var(--bosluk-12)', paddingTop: 'var(--bosluk-16)', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}><span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 'var(--bosluk-8)' }}><b style={{ fontSize: 'var(--size-editorial)', fontWeight: 600 }}>{M('ds.filtrele')}</b><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{M((Number(yanF.n) === 1 && metin?.['ds.n-model-1'] ? 'ds.n-model-1' : 'ds.n-model'), { n: yanF.n })}</span></span><FilterGroups gruplar={yanF.gruplar} secili={yanF.secili} onDegis={yanF.onDegis} modeller={yanF.modeller} dil={yanF.dil} /></div> : null /* Recep 10-30: Tüm modeller açıkken süzgeç ağacın altında (ayrı sütun yok) */}
            </>
          )}
        </aside>
        {yPanel ? <MobileTree panel soldan acik onKapat={() => setYPanel(false)} dugumler={dugumler} bulunulan={bulunulan} onGit={onGit} metin={metin} /> : null}
      </>
    );
  }
  if (!panel) return <div style={style}>{agac}</div>;
  if (!acik) return null;
  const sekL: Array<['kategori' | 'filtre' | 'bolum', string]> = [['kategori', M('ds.kategoriler')]];
  if (filtre || siralama) sekL.push(['filtre', (filtreSayisi ? M('ds.filtrele-n', { n: filtreSayisi }) : M('ds.filtrele'))]);
  if (bolumler && bolumler.length) sekL.push(['bolum', M('t.bu-sayfada-2')]);
  const sek = sekL.length > 1 ? sekL : null;
  const siraEl = siralama && siralama.secenekler && siralama.secenekler.length ? (
    <div role="radiogroup" aria-label={M('t.sirala')} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)', paddingBottom: 'var(--bosluk-14)', marginBottom: 'var(--bosluk-6)', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
      <span style={{ fontSize: 'var(--size-overline)', fontWeight: 700, letterSpacing: 'var(--track-overline)', textTransform: 'uppercase', color: 'hsl(var(--primary-navy))' }}>{M('t.sirala')}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--bosluk-8)' }}>{siralama.secenekler.map((s) => { const on = s.deger === siralama.secili; return <button key={s.deger} type="button" role="radio" aria-checked={on} onClick={() => siralama.onSec && siralama.onSec(s.deger)} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-14)', borderRadius: 'var(--radius-kart-buyuk)', border: 'var(--cizgi-ince) solid ' + (on ? 'transparent' : 'hsl(var(--border-control))'), background: on ? 'hsl(var(--primary-navy))' : 'transparent', color: on ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-strong))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: on ? 600 : 500, cursor: 'pointer' }}>{s.ad}</button>; })}</div>
    </div>
  ) : null;
  const bolEl = bolumler && bolumler.length ? (
    <nav aria-label={M('t.bu-sayfada-2')} style={{ display: 'flex', flexDirection: 'column' }}>{bolumler.map((b, i) => { const on = i === bolumSecili; return <a key={i} href={b.href || '#'} onClick={(e) => { if (b.onClick) { e.preventDefault(); b.onClick(e); } onKapat?.(); }} aria-current={on ? 'location' : undefined} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-4) var(--bosluk-16) var(--bosluk-4) 13px', borderLeft: '3px solid ' + (on ? 'hsl(var(--primary-navy))' : 'transparent'), background: on ? 'hsl(var(--surface-subtle))' : 'transparent', textDecoration: 'none', color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-strong))', fontSize: 'var(--size-caption)', fontWeight: on ? 700 : 500 }}><span style={{ flex: 'none', width: 'var(--simge-22)', fontSize: 'var(--size-overline)', fontWeight: 500, color: 'hsl(var(--text-body))', fontVariantNumeric: 'tabular-nums' }}>{String(i + 1).padStart(2, '0')}</span>{b.ad}</a>; })}</nav>
  ) : null;
  /* Panel bileşeniyle (tek kaynak, 10-26): perde, Esc, odak, kaydırma kilidi Panel'de. Sekmeler başlık yerinde. */
  const sekEl = sek ? (
    <div role="tablist" style={{ display: 'grid', gridTemplateColumns: 'repeat(' + sek.length + ', minmax(0,1fr))', gap: 'var(--bosluk-4)', padding: 'var(--bosluk-4)', borderRadius: 'var(--radius-kart-buyuk)', background: 'hsl(var(--surface-subtle))', minWidth: 0 }}>
      {sek.map(([k, ad]) => { const on = sekme === k; return <button key={k} type="button" role="tab" aria-selected={on} onClick={() => onSekme && onSekme(k)} style={{ minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-4) var(--bosluk-6)', lineHeight: 1.2, overflowWrap: 'anywhere', borderRadius: 'var(--radius-kart-buyuk)', border: 0, background: on ? 'hsl(var(--surface-card))' : 'transparent', color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-body))', boxShadow: on ? 'var(--shadow-ince)' : 'none', font: 'inherit', fontSize: 'var(--agac-yazi)', fontWeight: 600, cursor: 'pointer' }}>{ad}</button>; })}
    </div>
  ) : M('ds.kategoriler');
  /* İki sütun (yalnız alttan mobil panel): solda gruplar (bulunulan: 3 px petrol + "Buradasınız"), sağda türler fotoğraflı kart; açık kartta "Tüm … →" + seriler. */
  const d0 = D.length === 1 ? D[0] : undefined, kokL = d0 && d0.cocuklar ? d0.cocuklar : D, kok = d0 && d0.cocuklar ? d0 : null;
  const gSec = kokL.find((g) => g.id === mG) || kokL.find((g) => yolIds.includes(g.id)) || kokL[0];
  const tBul = ((gSec && gSec.cocuklar) || []).find((t) => yolIds.includes(t.id));
  const tAcik = mT !== undefined ? mT : (tBul && tBul.id) || null;
  const gitD = (d: MobileTreeDugum) => (e: React.MouseEvent) => { if (onGit) { if (e && e.preventDefault) e.preventDefault(); onGit(d); } else if (d.onClick) d.onClick(e); };
  const BUR = <span data-buradasiniz="" style={{ fontSize: 'var(--agac-yazi)', fontWeight: 600, color: 'hsl(var(--primary-navy))' }}>{M('ds.buradasiniz')}</span>;
  const nM = (n: number | string | undefined) => (n != null ? M((Number(n) === 1 && metin?.['ds.n-model-1'] ? 'ds.n-model-1' : 'ds.n-model'), { n }) : '');
  const ikiSutun = gSec ? (
    /* TSR-136: taban 320'de 7.5rem kalır, 375'te 132 px (prototipin ölçülen sütunu); 127,5 px'te "Havalandırma" bölünüyordu. */
    <div ref={ikiR} style={{ display: 'grid', gridTemplateColumns: 'minmax(clamp(7.5rem, 36%, 8.25rem), 34%) minmax(0,1fr)',alignItems: 'start', minHeight: '100%', fontFamily: 'var(--font-sans)' }}>
      <nav aria-label={M('ds.kategoriler')} style={{ position: 'sticky', top: 0, maxHeight: 'var(--agac-sol-max, 70vh)', overflowY: 'auto', overscrollBehavior: 'contain', alignSelf: 'start', display: 'flex', flexDirection: 'column', background: 'hsl(var(--surface-subtle))', borderRight: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
        {kok ? <a href={kok.href} onClick={gitD(kok)} style={{ flex: 'none', display: 'flex', alignItems: 'center', boxSizing: 'content-box' /* TSR-303: prototipte <a> içerik kutusu; 52 + 16 dolgu = 68 (sitede 52 çiziliyordu) */, minHeight: '52px', padding: 'var(--bosluk-8) var(--bosluk-10) var(--bosluk-8) var(--bosluk-12)', borderLeft: '3px solid transparent', textDecoration: 'none', fontSize: 'var(--agac-yazi)', color: 'hsl(var(--text-body))', lineHeight: 1.3, overflowWrap: 'anywhere' }}>{kok.ad}</a> : null}
        {kokL.map((g) => { const on = g.id === gSec.id, bur = yolIds.includes(g.id); return (
          <button key={g.id} type="button" onClick={() => { setMG(g.id); setMT(null); basa(); }} aria-current={on ? 'true' : undefined} style={{ flex: 'none' /* 11-28 zip 23 (2): kayan sütunda satır sıkışmasın, yazıya göre büyüsün (4 satırda yazı alttakinin üstüne biniyordu) */, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px', minHeight: '56px', padding: 'var(--bosluk-10) var(--bosluk-8) var(--bosluk-10) var(--bosluk-12)', border: 0, borderLeft: '3px solid ' + (on ? 'hsl(var(--primary-navy))' : 'transparent'), background: on ? 'hsl(var(--surface-card))' : 'transparent', textAlign: 'left', font: 'inherit', fontSize: 'var(--agac-yazi)', fontWeight: on ? 700 : 500, lineHeight: 1.3, overflowWrap: 'anywhere', hyphens: 'auto', color: on ? 'hsl(var(--text-strong))' : 'hsl(var(--text-body))', cursor: 'pointer' }}>{g.ad}{bur ? BUR : null}</button>
        ); })}
      </nav>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-12)', minWidth: 0 }}>
        <a href={gSec.href} onClick={gitD(gSec)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-4)', textDecoration: 'none', fontSize: 'var(--agac-yazi)', fontWeight: 700, color: 'hsl(var(--primary-navy))' }}><span style={{ flex: '1 1 auto', minWidth: 0, overflowWrap: 'anywhere' }}>{M('ds.tum-ad', { ad: gSec.ad })}</span><span aria-hidden="true">→</span></a>
        {(gSec.cocuklar || []).map((t) => { const coc = (t.cocuklar || []).length > 0, a = coc && tAcik === t.id; const bas = (
            <>
              <span style={{ flex: 'none', width: '56px', height: '56px', borderRadius: 'var(--radius-kart)', overflow: 'hidden', display: 'flex' }}>{t.foto ? <PhotoStage src={t.foto} alt="" boy="satir" genislik="56px" yukseklik={56} /> : <span style={{ width: '100%', height: '100%', background: 'var(--foto-sahne-zemin)' }}></span>}</span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px', textAlign: 'left' }}><span style={{ fontSize: 'var(--agac-ad)', fontWeight: 700, lineHeight: 1.3, color: 'hsl(var(--text-strong))', textWrap: 'pretty', overflowWrap: 'anywhere', hyphens: 'auto' }}>{t.ad}</span><span style={{ fontSize: 'var(--agac-yazi)', color: 'hsl(var(--text-body))' }}>{nM(t.n)}</span>{yolIds.includes(t.id) ? BUR : null}</span>
              {coc ? <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true" style={{ flex: 'none', margin: '0 4px', stroke: 'hsl(var(--primary-navy))', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', transform: a ? 'rotate(-90deg)' : 'rotate(90deg)', transition: 'transform 200ms var(--hareket-egri)' }}><path d="M9 6l6 6-6 6"></path></svg> : <svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true" style={{ flex: 'none', margin: '0 4px', stroke: 'hsl(var(--primary-navy))', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M9 6l6 6-6 6"></path></svg>}
            </>
          ); const ust: React.CSSProperties = { display: 'flex', gap: 'var(--bosluk-10)', width: '100%', minHeight: '72px', padding: 'var(--bosluk-8)', boxSizing: 'border-box', alignItems: 'center' /* zoom: kart yazıyla büyür */, border: 0, background: 'transparent', font: 'inherit', textDecoration: 'none', cursor: 'pointer' };
          return (
            <div key={t.id} style={{ display: 'flex', flexDirection: 'column', borderRadius: 'var(--radius-kart)', border: (a ? '1.5px solid hsl(var(--primary-navy))' : 'var(--cizgi-ince) solid hsl(var(--border-hairline))'), background: 'hsl(var(--surface-card))', overflow: 'hidden' }}>
              {coc ? <button type="button" onClick={() => setMT(a ? null : t.id)} aria-expanded={a} style={ust}>{bas}</button> : <a href={t.href} onClick={gitD(t)} style={ust}>{bas}</a>}
              {a ? (
                <div style={{ display: 'flex', flexDirection: 'column', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>
                  <a href={t.href} onClick={gitD(t)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-8)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-8) var(--bosluk-12)', textDecoration: 'none', fontSize: 'var(--agac-yazi)', fontWeight: 700, color: 'hsl(var(--text-strong))' }}><span style={{ flex: '1 1 auto', minWidth: 0, overflowWrap: 'anywhere' }}>{M('ds.tum-ad', { ad: t.ad })}</span><span aria-hidden="true">→</span></a>
                  {(t.cocuklar || []).map((s) => { const on = s.id === bulunulan; return (
                    <a key={s.id} href={s.href} onClick={gitD(s)} aria-current={on ? 'page' : undefined} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', minHeight: 'var(--hedef-min)', padding: 'var(--bosluk-8) var(--bosluk-12) var(--bosluk-8) 9px', borderTop: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderLeft: '3px solid ' + (on ? 'hsl(var(--primary-navy))' : 'transparent'), background: on ? 'hsl(var(--surface-subtle))' : 'transparent', textDecoration: 'none' }}><span style={{ flex: 'none', width: '40px', height: '40px', borderRadius: 'var(--radius-kucuk)', overflow: 'hidden', display: 'flex' }}>{s.foto ? <PhotoStage src={s.foto} alt="" boy="satir" genislik="40px" yukseklik={40} /> : <span style={{ width: '100%', height: '100%', background: 'var(--foto-sahne-zemin)' }}></span>}</span>{/* 11-28 TSR-67: tür kartıyla aynı resim dili, küçük; resmi olmayan seride boş yer tutucu */}<span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}><span style={{ fontSize: 'var(--agac-ad)', fontWeight: on ? 700 : 500, color: 'hsl(var(--text-strong))', overflowWrap: 'anywhere' }}>{s.ad}</span><span style={{ fontSize: 'var(--agac-yazi)', color: 'hsl(var(--text-body))' }}>{nM(s.n)}</span>{on ? BUR : null}</span></a>
                  ); })}
                </div>
              ) : null}
            </div>
          ); })}
      </div>
    </div>
  ) : agac;
  return (
    <Panel acik sorma mobil={!soldan} taraf={soldan ? 'sol' : 'sag'} genislik={360} onKapat={onKapat} metin={metin} baslik={sekEl} style={style} altBolum={sek && sekme === 'filtre' && filtreAlt ? filtreAlt : undefined} eylemler={sek && sekme === 'filtre' && filtreEylem ? filtreEylem : undefined}>
      <div style={{ margin: 'calc(-1 * var(--bosluk-12)) calc(-1 * var(--bosluk-16))' }}>{sek && sekme === 'filtre' ? <div style={{ padding: 'var(--bosluk-12) var(--bosluk-16)' }}>{siraEl}{filtre}</div> : sek && sekme === 'bolum' ? bolEl : !soldan ? ikiSutun : soldan ? <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-12)' }}><TextField deger={q} onDeger={(v) => setQ(v ?? '')} yerTutucu={M('ds.agacta-ara')} aria-label={M('ds.agacta-ara')} metin={metin} />{agac}</div> : agac}</div>
    </Panel>
  );
}
