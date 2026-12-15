'use client'

import React from 'react';
import { ExpandRow } from '../button/ExpandRow';
import { SectionRail, type SectionRailProps } from './SectionRail';
import { ShellBand } from './ShellBand';
import { BottomTabBar, type AltSekme } from '../navigation/BottomTabBar';
import { KiyasBaglam, FiltreBaglam, OlcuBaglam, OnizlemeBaglam, ListeBaglam, ToastBaglam, SecimBaglam, BaslikBaglam, GoruntuBaglam , basHarf, ucurBul, type FiltreKaydi, type GoruntuAc, type KucukBaslik, type OnizlemeOge, type TostIstek } from './KiyasBaglam';
import { ImageViewer } from '../photo/ImageViewer';
import { LoadingSkeleton } from '../data/LoadingSkeleton';
import { Panel } from '../surface/Panel';
import { useBelgePencere } from './BelgePencere';
import { TextField } from '../form/TextField';
import { Segmented } from '../form/Segmented';
import { PhotoStage } from '../photo/PhotoStage';
import { ScanSheet } from '../navigation/ScanSheet';
import { FilterGroups } from '../listing/ModelList';
import { Button } from '../button/Button';
import { MobileTree, type MobileTreeDugum } from '../navigation/MobileTree';
import type { FloatingNavProps } from '../navigation/FloatingNav';
import { SearchBox, type SearchBoxProps } from '../navigation/SearchBox';
import { FullMenu } from './FullMenu';
import { QuotePanel, type QuotePanelProps, type QuotePanelUrun } from './QuotePanel';
import type { MegaMenuTur } from './MegaMenu';
import type { VhPencere } from './vh-global';
import { basaKaydir } from '../navigation/basaKaydir';
import { MobileBuyBar, type MobileBuyBarProps } from '../product/MobileBuyBar';
import { guvenliAdres } from '../listing/guvenliAdres';

type Metin = Record<string, string | null>;
type MouseOlay = (e: React.MouseEvent) => void;
/** Kıyas listesindeki ürün (tepsi). */
interface KiyasOge { sku: string; ad: string; foto?: string }
interface SonBakilanOge { sku: string; ad: string; foto?: string; onClick?: MouseOlay }
/** Kabuk bildirimi (tek geri al tostu) + anahtar (yeniden çizim). */
type Tost = TostIstek & { k: number };
/** Beni arayın (geri arama talebi) paneli durumu. */
interface GeriArama { tel: string; zaman: string; bitti: boolean; hata?: boolean }
/** Alt bilgi bağlantısı. */
/** Kiracının sosyal bağlantısı (Mağaza ayarları › Instagram, LinkedIn): `k` kısa anahtar (data-sosyal), `ad` görünen ad. */
export interface SosyalBaglanti { k: string; ad: string; href: string }
interface AltBaglanti { ad: string; href?: string; onClick?: (e?: { preventDefault?: () => void }) => void }
/** Telefonla devam et (VHKatalog.esle) taşıyıcısı: önizlemede aynı tarayıcı, canlıda Supabase Realtime kanalı. vh-global.ts'te esle işlev olarak tipli; kabuk nesne olarak kullanır, bu yüzden çalışma anı denetimiyle daraltılır. */
interface Eslesme {
  yeni: () => string;
  dinle: (id: string, f: (kod: string) => void) => (() => void) | undefined;
  gonder: (id: string, kod: string) => void;
  adres: (id: string) => string | null;
}
/** Adresten gelen eşleşme kanalı kimliği (?es=): yalnız bu biçim kabul edilir (TSR-105 güvenlik). */
const ES_KIMLIK = /^[A-Za-z0-9_-]{8,64}$/;
const esleMi = (x: unknown): x is Eslesme => typeof x === 'object' && x !== null && 'yeni' in x && 'dinle' in x && 'gonder' in x && 'adres' in x;
/** vh-global.ts'te git tek parametreli tipli; kabuk (tip, id) verir. */
const gitIkiMi = (x: unknown): x is (tip: string, id?: string) => void => typeof x === 'function';
const VHK = (): VhPencere['VHKatalog'] => (typeof window === 'undefined' ? undefined : (window as VhPencere).VHKatalog);
/* TSR-105 U1 (SSR/hidrasyon): çizimde tarayıcıdan okunan değerler useSyncExternalStore ile okunur; sunucu anlık görüntüsü sabit olduğundan ilk çıktı iki tarafta aynıdır. */
const sessizAbone = (): (() => void) => () => {};
const bosSorgu = (): string => '';
const yokDeger = (): boolean => false;
const adresSorgusu = (): string => { try { return /\/arama\//.test(location.pathname) ? new URLSearchParams(location.search).get('q') || '' : ''; } catch { return ''; } };
const sesTanimaVar = (): boolean => !!((window as VhPencere).SpeechRecognition || (window as VhPencere).webkitSpeechRecognition);
const genislikAbone = (f: () => void): (() => void) => { window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); };
const pencereGenisligi = (): number => window.innerWidth;
const varsayilanGenislik = (): number => 1440;

/** SiteShell — bütün şablonların ortak kabuğu: header · içerik kabı (en çok 1440) · footer; mobilde alt sekme çubuğu + yüzen düğme. Header ve alt çubuk aşağı kaydırınca gizlenir. Yapışkan alt öğeler top: var(--kabuk-ust) kullanır. Şablon yalnız içeriği verir. */
export interface SiteShellProps {
  /** Mobil Ürünler ağacında bulunulan yer (ağaç düğüm kimliği: g:/t:/s:). VHKatalog.kabuk() verir (agacYer). */
  agacYer?: string;
  /** Altlıkta "Bayi başvurusu" bağlantısı (11-20 H2-9; Mağaza › Bayi koşulları'nda başvuru açıksa; VHKatalog.kabuk verir). */
  bayiBasvuru?: boolean;
  /** f-128 OPS-581 firma değiştirici (üst çubuk): kişinin birden çok hesabı varsa (kişisel + firma üyelikleri). VHKatalog.firmaSecici. */
  firma?: { etiket: string; secenekler: Array<{ id: string; ad: string }>; secili: string; onSec: (id: string) => void } | null;
  /** Giriş yapan kullanıcı (ya da onu veren işlev): header ve alt çubukta baş harfler. Yoksa insan simgesi. */
  kullanici?: { ad?: string; soyad?: string; eposta?: string } | (() => { ad?: string; soyad?: string; eposta?: string } | null) | null;
  /** Duyuru şeridi: header'ın üstünde tek satır; metin yoksa çizilmez; ✕ ile oturum boyunca kapanır. Metin kiracı/kampanya verisinden. */
  duyuru?: { metin: string; bag?: { ad: string; href?: string; onClick?: MouseOlay } } | null;
  /** Mobil: header'da ⌕ yerine logo ile aynı satırda geniş arama kutusu (ana sayfa · mobil dil 8B). Ürün adı header'a geçince yine ⌕. */
  aramaKutu?: boolean;
  /** Girişli mi (alt menü Hesap: girişsizse panel, girişliyse sayfa). */
  oturumVar?: () => boolean;
  /** Hesap sayfasının panel (katman) adresi. */
  hesapPanel?: () => string;
  /** Kıyas listesi (Ada 4): tepsi + ModelRow varsayılan "Kıyasla". VHKatalog.kabuk() verir. */
  kiyas?: { al: () => KiyasOge[]; cevir: (sku: string) => void; temizle: () => void; abone: (f: () => void) => () => void; onKiyasla?: (skular: string[]) => void; /** Karşılaştır panel kipinin adresi: verilirse panel bu sayfanın üstünde açılır. */ panelAdres?: (skular: string[]) => string };
  /** (d.ts'te yoktu, .jsx kullanıyor) true: kıyas tepsisi çizilmez. */
  kiyasGizle?: boolean;
  /** (d.ts'te yoktu, .jsx kullanıyor) Hızlı iletişim: ☰ menü, "Bize ulaşın" paneli ve header bağlantıları. */
  iletisim?: { tel?: string; whatsapp?: string; eposta?: string };
  /** Ana ekrana ekle (PWA) manifest adresi; kiracıya göre. */
  manifest?: string;
  /** Karar 26B (11-23): masaüstünde liste doluysa altta liste tepsisi (ana sayfa verir; bant yerine). */
  listeTepsi?: boolean;
  /** Teklif/sepet listesi: verilirse header sayacı listeden sayılır ve basınca QuotePanel açılır. urunler dizi ya da fonksiyon; abone(cb) değişince yeniden çizer (dönüşü: aboneliği kaldır). Panel verileri (projeler, talepler, saklananlar) fonksiyon olarak verilir (.jsx kullanıyor; d.ts'te yoktu). */
  liste?: {
    urunler: QuotePanelUrun[] | (() => QuotePanelUrun[]);
    onAdet?: (sku: string, adet: number) => void;
    onSil?: (sku: string) => void;
    onAc?: (sku: string) => void;
    onTamamla?: () => void;
    onGonder?: QuotePanelProps['onGonder'];
    iller?: QuotePanelProps['iller'];
    bilgi?: QuotePanelProps['bilgi'];
    onKvkk?: (onOnay: () => void) => void;
    abone?: (cb: () => void) => () => void;
    onGeriKoy?: QuotePanelProps['onGeriKoy'];
    onTemizle?: QuotePanelProps['onTemizle'];
    onPaylas?: QuotePanelProps['onPaylas'];
    projeler?: () => NonNullable<QuotePanelProps['projeler']>;
    aktifProje?: () => string;
    onProjeSec?: QuotePanelProps['onProjeSec'];
    onProjeEkle?: QuotePanelProps['onProjeEkle'];
    talepler?: () => NonNullable<QuotePanelProps['talepler']>;
    onTekrar?: QuotePanelProps['onTekrar'];
    saklananlar?: () => QuotePanelUrun[];
    onSakla?: QuotePanelProps['onSakla'];
    onSaklaGeri?: QuotePanelProps['onSaklaGeri'];
    onSaklaSil?: QuotePanelProps['onSaklaSil'];
    birlikte?: QuotePanelProps['birlikte'];
    onEkle?: QuotePanelProps['onEkle'];
  };
  /** Bölüm şeridi (konum · seriler · sekmeler). Kabuk header'ın altına koyar; içerik şeridin (yoksa header'ın) --kapak-ust (20 px) altında başlar. Sayfa şeridi ayrıca çizmez. */
  serit?: SectionRailProps;
  children?: React.ReactNode;
  /** Arayüz sözcükleri (sözlük). Alt bilgi f.* anahtarlarından. */
  metin?: Metin;
  dil?: 'TR' | 'EN';
  kip?: 'teklif' | 'satis';
  /** Teklif/Sepet sayacı (header + alt çubuk). */
  sayac?: number;
  mobil?: boolean;
  /** Header logosu (açık zemin) ve footer logosu (koyu zemin). Kiracı temasından gelir. */
  logoAcik?: string;
  logoKoyu?: string;
  /** Marka işareti (mobil alt çubuk Ana sayfa simgesi). */
  logoIsaret?: string;
  logoHref?: string;
  /** Masaüstü alt bilgide yasal satırın altına yeni sekmede açılan sosyal bağlantılar. Boşsa hiçbir şey çizilmez; yalnız http ve https adresli öğe çizilir (diğeri atlanır). Mobilde alt bilgi çizilmediği için etkisizdir. */
  sosyal?: SosyalBaglanti[];
  /** Header arama öğesi (masaüstü; verilmezse yerleşik kutu). */
  arama?: React.ReactNode;
  /** Header araması: SearchBox props olduğu gibi. Verilirse aramaKur/arama/aramaMobil yok sayılır. (d.ts: Record<string, unknown>; SearchBoxProps'a daraltıldı.) */
  aramaProps?: SearchBoxProps;
  /** Header araması kurucusu: sorgu kabukta tutulur; (q, koy) → SearchBox props (gruplar, dogrudan, bunuMu…). koy(q) sorguyu değiştirir ("Bunu mu demek istediniz"). Mobilde header'da ⌕ · sesle · tara. */
  aramaKur?: (q: string, koy: (q: string) => void) => SearchBoxProps;
  /** Mobil header'da arama düğmesi. */
  aramaMobil?: React.ReactNode;
  /** Alt bilgi "Ürünler" sütunu: ürün grupları (katalogdan). */
  gruplar?: Array<{ id: string; ad: string; model?: number; turler?: MegaMenuTur[]; href?: string; onClick?: MouseOlay; ikonAd?: string; foto?: string }>;
  /** Mobil ürün menüsü ağacı (MobileTree düğümleri). Alt çubuk "Ürünler" her sayfada bunu açar; yuzen.agac varsa o kullanılır. */
  agac?: MobileTreeDugum[];
  /** Ürün menüsü sağ sütunu: son baktığınız ürünler (en çok 4). Fonksiyon ise menü açılınca çağrılır. */
  sonBakilan?: SonBakilanOge[] | (() => SonBakilanOge[]);
  sonTemizle?: () => void;
  /** Yasal metin açılır pencere adresi (Metin katman kipi). window 'vh-yasal-ac' {sayfa} olayında açılır; "Okudum, onaylıyorum" 'vh-yasal-onay' olayını yayar (VHKatalog.yasalAc). */
  yasalPanel?: (sayfa: string) => string;
  /** Ürün grubu şeridi simge klasörü (…/assets/icons/). */
  ikonKok?: string;
  /** Şeritte etkin ürün grubu (kimlik). */
  bulunulanGrup?: string;
  /** Kabuk içi bağlantılar: 'anasayfa' | 'grup' | 'markalar' | 'bilgi' | 'hesapla' | 'iletisim' | 'destek' | 'nasil-teklif' | 'metin' | 'urunler' | 'teklif' | 'sepet' | 'hesap' | 'menu' | alt sekme kimlikleri. */
  onGit?: (tip: string, id?: string) => void;
  /** Ana sayfa adresi (logo). */
  anaHref?: string;
  onDil?: (dil: 'TR' | 'EN') => void;
  /** Mobil alt sekme çubuğunda seçili sekme. */
  altSekme?: AltSekme | false;
  /** Mobil satın alma çubuğu (ürün sayfası): kabuk altta sabit çizer, alt bilgi payını yüksekliğinden ölçer. Sayfa boşluk div'i yazmaz. */
  satinAl?: Omit<MobileBuyBarProps, 'metin'>;
  /** Mobil yüzen düğme (FloatingNav). Kabuk 'sabit' ve 'alttan' verir. agac/bulunulan (.jsx kullanıyor; d.ts'te yoktu): ürün menüsü ağacı ve bulunulan yer. */
  yuzen?: Omit<FloatingNavProps, 'sabit' | 'alttan' | 'metin'> & { agac?: MobileTreeDugum[]; bulunulan?: string };
  /** Tasarım önizlemesi: mobil iken 390 px telefon çerçevesinde çizer. Canlıda verilmez. */
  onizleme?: boolean;
  /** false: header ve alt çubuk gizlenmez. */
  gizlenir?: boolean;
  style?: React.CSSProperties;
}

/* SiteShell — bütün şablonların ortak kabuğu (kabuk kararı 10-26 · surec/ds-karar-2026-10-26-kabuk.md).
 * Masaüstü: ShellBand header (yapışkan; aşağı kaydırınca gizlenir) · içerik kabı (en çok --icerik-max 1440, oluk --space-page) · ShellBand footer. Bantlar kenardan kenara, içerikleri aynı 1440 çizgisinde.
 * Mobil: 56 px header (aynı gizlenme) · içerik (oluk --space-page-mobile, altta 150 px boşluk) · footer · BottomTabBar (aynı anda gizlenir) · FloatingNav (`yuzen` verilirse; çubuk gizliyken alttan 16, görünürken 76).
 * Header standardı (Recep 10-26 · 10-30): her zaman iki kat (ShellBand ikiKat: üstte logo · arama · hesap · Teklif · menü, altında Ürünler ⌄ + doğrudan bağlantılar). Satış kipinde bunların üstüne mini bant gelir (içerik kararı bekliyor).
 *   Ürün grubu simgeleri ikonKok + venthub-kat-<simge>-24-lacivert.svg (eskiden Kabuk şablonundaydı).
 * Gizlenme kuralı (Kart Dili Akış v3): aşağı 4 px'ten fazla kayınca gizli; yukarı kayınca, ilk 80 px'te ve sayfa dibinde görünür. 200 ms.
 * Yapışkan alt öğeler (SectionRail) top: var(--kabuk-ust) kullanır: header görünürken yüksekliği, gizliyken 0.
 * onizleme + mobil: 390 px telefon çerçevesi (ortalı, kendi içinde kayar; sabit öğeler çerçevede kalır). Yalnız tasarım önizlemesi içindir; canlıda mobil ekran zaten dardır.
 * Kaydırma kaynağı: en yakın kayan ata (overflow-y auto/scroll), yoksa pencere.
 * Adresler: gruplar[].href ve anaHref çağırandan (VHKatalog.adres); bağlantılar gerçek <a href> olur (SEO, yeni sekmede aç). onClick yalnız önizleme gezinmesi.
 * altSekme={false}: mobil alt sekme çubuğu çizilmez. satinAl (MobileBuyBar props): mobilde altta sabit satın alma çubuğu kabukta çizilir; alt bilgi payı çubuğun ölçülen yüksekliğinden (sayfa boşluk yazmaz).
 * Header araması (SearchBox) kabuk içinde: masaüstünde kutu, mobilde header'da ⌕ · sesle · tara. aramaKur(q, koy) verilirse sorgu kabukta tutulur (VHKatalog.kabuk() verir, her sayfa); aramaProps verilirse olduğu gibi kullanılır.
 * Alt bilgi yapısı burada sabit, yazılar sözlükten (f.*), ürün grupları çağırandan (katalog). Satış kipinde Destek'e Garanti · Teslimat, Yasal'a İade · Mesafeli · Ön bilgilendirme eklenir. */
/* 11-20 OPS ek4 1: soğuk açılışta bağlam modülü geç gelirse kabuk düşmesin (Durum · hata "reading Provider") */
type Saglayici<T> = { Provider: React.ComponentType<{ value: T; children?: React.ReactNode }> };
const SAFB = <T,>(C: React.Context<T> | undefined): Saglayici<T> => (C && C.Provider != null ? C : { Provider: ({ children }) => children });
/* Başa dön (11-23 Recep, surec/sayfa-sonu-gorunum-2026-11-23.html): iki ekran aşağı inince ve sayfa en az dört ekran uzunsa sağ altta 48 px; basınca yumuşak kayar. */
function BasaDon({ metin }: { metin?: Metin }) {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => { const f = () => { const h = window.innerHeight || 1, d = document.documentElement.scrollHeight; setOn(window.scrollY > h * 2 && d > h * 4); }; f(); window.addEventListener('scroll', f, { passive: true }); window.addEventListener('resize', f); return () => { window.removeEventListener('scroll', f); window.removeEventListener('resize', f); }; }, []);
  const ad = (metin && metin['ss.basa-don']) || '';
  return <button type="button" data-vh-basa-don="" aria-label={ad} title={ad} tabIndex={on ? 0 : -1} aria-hidden={on ? undefined : 'true'} onClick={(e) => basaKaydir(e.currentTarget)} style={{ position: 'fixed', right: 'var(--bosluk-24)', bottom: 'var(--bosluk-24)', zIndex: 40, width: 'var(--hedef-48, 48px)', height: 'var(--hedef-48, 48px)', borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-row))', boxShadow: 'var(--golge-yuzen)', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-h4, 20px)', cursor: 'pointer', opacity: on ? 1 : 0, transform: on ? 'none' : 'translateY(8px)', pointerEvents: on ? 'auto' : 'none', transition: 'opacity var(--hareket-normal, 250ms) var(--hareket-egri), transform var(--hareket-normal, 250ms) var(--hareket-egri)' }}><span aria-hidden="true">↑</span></button>;
}

export function SiteShell({ firma, kiyasGizle = false, listeTepsi = false, agacYer, bayiBasvuru = false, kullanici, duyuru, aramaKutu = false, oturumVar, hesapPanel, yasalPanel, iletisim, kiyas, manifest, children, serit, liste, metin, dil = 'TR', kip = 'teklif', sayac, mobil = false, logoAcik, logoKoyu, logoIsaret, logoHref, sosyal = [], arama, aramaProps, aramaKur, gruplar = [], agac, sonBakilan, sonTemizle, anaHref, ikonKok, bulunulanGrup, onGit, onDil, altSekme = 'urunler', satinAl, yuzen, gizlenir = true, onizleme = false, style }: SiteShellProps) {
  const SAFB_GoruntuBaglam = SAFB(GoruntuBaglam); const SAFB_BaslikBaglam = SAFB(BaslikBaglam); const SAFB_OlcuBaglam = SAFB(OlcuBaglam); const SAFB_OnizlemeBaglam = SAFB(OnizlemeBaglam); const SAFB_ListeBaglam = SAFB(ListeBaglam); const SAFB_ToastBaglam = SAFB(ToastBaglam); const SAFB_SecimBaglam = SAFB(SecimBaglam); const SAFB_KiyasBaglam = SAFB(KiyasBaglam); const SAFB_FiltreBaglam = SAFB(FiltreBaglam);
  const M = React.useCallback((k: string, v?: Record<string, string | number>): string => { let x = metin && metin[k]; if (x == null) return (metin && Object.keys(metin).length ? '\u27E6' + k + '\u27E7' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const z in v) x = String(x).split('{' + z + '}').join(String(v[z])); return x; }, [metin]);
  const DL = String(dil).toUpperCase() as 'TR' | 'EN';
  const belgeEl = useBelgePencere({ M, metin, mobil }); /* 11-20 H2: Hesap › Belgelerim önizlemesi (panelle aynı pencere) */
  const [gizli, setGizli] = React.useState(false);
  /* Önizleme hata yakalayıcı (Recep 10-30 iPhone donması): yalnız yayındaki önizleme sitesinde; hata olursa altta kısa yazı (ekran görüntüsüyle bildirilsin). Canlıda yok. */
  const [hataY, setHataY] = React.useState<string | null>(null);
  React.useEffect(() => { if (typeof location === 'undefined' || !/onizleme|vercel\.app/i.test(location.hostname)) return undefined; const yaz = (m: unknown) => setHataY(String(m || '').slice(0, 220) + ' · ' + (navigator.userAgent.match(/(iPhone OS [\d_]+|Android [\d.]+|Version\/[\d.]+)/g) || []).join(' ')); const e1 = (e: ErrorEvent) => yaz((e.message || e.type) + (e.filename ? ' @ ' + (String(e.filename).split('/').pop() ?? '') + ':' + e.lineno : '')), e2 = (e: PromiseRejectionEvent) => yaz('promise: ' + ((e.reason && (e.reason.message || e.reason)) || '')); window.addEventListener('error', e1); window.addEventListener('unhandledrejection', e2); return () => { window.removeEventListener('error', e1); window.removeEventListener('unhandledrejection', e2); }; }, []);
  const [menuAcik, setMenuAcik] = React.useState(false);
  const [aramaAcik, setAramaAcik] = React.useState(false), [hqYaz, setHq] = React.useState<string | null>(null); /* 11-26 tur9: arama sonuç sayfasında kutu sorguyu gösterir (boş kalıyordu) */
  /* TSR-105 U1 (SSR/hidrasyon): adres çubuğundaki sorgu useSyncExternalStore ile okunur; sunucu anlık görüntüsü '' olduğundan sunucu ve istemci ilk çıktısı aynıdır, bağlanınca sorgu görünür. Kullanıcı yazınca (hqYaz) yazdığı değer önceliklidir. Davranış farkı: arama sayfasında kutu ilk çizimde boş, bağlanınca bir çizim sonra dolar. */
  const adresQ = React.useSyncExternalStore(sessizAbone, adresSorgusu, bosSorgu), hq = hqYaz ?? adresQ; /* header araması kabukta (Recep 10-27): sorgu burada, satırlar aramaKur'dan; 30 ms bekleme SearchBox'ta */
  const [, kTik] = React.useReducer((x: number) => x + 1, 0); const kAbone = kiyas && kiyas.abone; React.useEffect(() => (kAbone ? kAbone(kTik) : undefined), [kAbone]);
  const KL: KiyasOge[] = kiyas && kiyas.al ? kiyas.al() : [];
  const [agacAcik, setAgacAcik] = React.useState(false);
  const [agacSekme, setAgacSekme] = React.useState<'kategori' | 'filtre' | 'bolum'>('kategori');
  const filtreR = React.useRef<FiltreKaydi | null>(null);
  const [FV, setFV] = React.useState<FiltreKaydi | null>(null);
  const filtreB = React.useMemo(() => ({ ac: () => { setAgacSekme('filtre'); setAgacAcik(true); }, kaydet: (v: FiltreKaydi | null) => { const o = filtreR.current; filtreR.current = v; if (!!o !== !!v || (v && o && (o.n !== v.n || o.secili !== v.secili || o.araAnahtar !== v.araAnahtar))) setFV(v); } /* 11-28 zip 23 (3): aralık yazısı da değişiklik sayılır (Debi'ye tek karakter yazıp silince sayı değişmediği için çekmece eski değeri gösteriyordu) */ }), [setAgacSekme, setAgacAcik]);
  const fSay = FV && FV.secili ? Object.values(FV.secili).reduce((t: number, x: unknown) => t + (Array.isArray(x) ? x.length : x ? 1 : 0), 0) : 0; /* yüzen düğmenin sol parçası: var olan MobileTree paneli */
  const [kiyasP, setKiyasP] = React.useState<string | null>(null); /* Karşılaştır panel kipi (var olan şablon) bu sayfanın üstünde */
  /* Recep 10-27: panelde Temizle / Kaldır kabuğun kıyas listesine (tepsi) yansır; tek liste. */
  const kiyasR = React.useRef(kiyas); React.useEffect(() => { kiyasR.current = kiyas; });
  /* Arama tek davranış (Recep 10-30): "Model koduyla ara" gibi kısa yollar ayrı sayfaya değil header aramasına götürür — masaüstünde kutuya odak, mobilde arama penceresi açılır. Tam liste için öneri penceresinin "Tüm sonuçlar" satırı Arama sayfasını açar. */
  React.useEffect(() => { const f = () => { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {} const i = document.querySelector<HTMLInputElement>('header input[type="search"]'); if (i) { i.focus(); return; } const b = document.querySelector<HTMLButtonElement>('header button[aria-label="' + M('t.ara-2') + '"]'); if (b) b.click(); }; window.addEventListener('vh-arama-ac', f); return () => window.removeEventListener('vh-arama-ac', f); }, [M]);
  React.useEffect(() => { const f = (ev: Event) => { const e = ev as CustomEvent<{ sayfa?: string } | null>; const id = (e.detail && e.detail.sayfa) || 'kvkk'; if (yasalPanel) setKiyasP(yasalPanel(id)); else if (onGit) onGit('metin', id); }; window.addEventListener('vh-yasal-ac', f); return () => window.removeEventListener('vh-yasal-ac', f); }, [yasalPanel, onGit]); /* KVKK açılır pencere (Recep 10-30): aynı çerçeve yöntemi; yoksa sayfaya gider */
  React.useEffect(() => { const f = (e: MessageEvent) => { if (e.origin !== window.location.origin) return; /* TSR-105 güvenlik: yalnız aynı kaynak */ const kf = document.querySelector<HTMLIFrameElement>('iframe[name="vh-kiyas"]'); if (kf ? e.source !== kf.contentWindow : (!e.source || window.parent === window || e.source !== window.parent)) return; /* kıyas çerçevesi açıkken yalnız o çerçevenin mesajı; çerçeve yokken yalnız üst pencere (kabuk bir çerçevenin içindeyse) — kendi penceresi ve aynı kökenli başka kaynak reddedilir (TSR-105 U3) */ const d = e && e.data; if (d === 'vh-kiyas-kapat') { setKiyasP(null); return; } if (d && d.tip === 'vh-yasal-onay') { window.dispatchEvent(new CustomEvent('vh-yasal-onay', { detail: { sayfa: d.sayfa } })); return; } if (!d || d.tip !== 'vh-kiyas-degis') return; const K = kiyasR.current; if (!K) return; const y = d.skular || []; if (!y.length) { if (K.temizle) K.temizle(); } else { (K.al ? K.al() : []).forEach((x) => { if (y.indexOf(x.sku) < 0 && K.cevir) K.cevir(x.sku); }); } if (d.kapat) setKiyasP(null); }; window.addEventListener('message', f); return () => window.removeEventListener('message', f); }, []);
  const kiyasDeger = kiyas ? { skular: KL.map((x) => x.sku), cevir: kiyas.cevir } : null;
  React.useEffect(() => { if (!manifest || typeof document === 'undefined' || document.querySelector('link[rel="manifest"]')) return; const l = document.createElement('link'); l.rel = 'manifest'; l.href = manifest; document.head.appendChild(l); const nv = getComputedStyle(document.documentElement).getPropertyValue('--primary-navy').trim(); if (nv) { const m = document.createElement('meta'); m.name = 'theme-color'; m.content = 'hsl(' + nv + ')'; document.head.appendChild(m); } /* renk yalnız token'dan (#0B3D58 yedeği kalktı · DESIGN-MENU 10-27) */ }, [manifest]); /* Ana ekrana ekle (PWA · Ada 10-27): kiracı manifesti */
  React.useEffect(() => { if (!manifest || typeof navigator === 'undefined' || !navigator.serviceWorker || location.protocol !== 'https:') return; try { navigator.serviceWorker.register(new URL('../../sw.js', new URL(manifest, location.href)).toString(), { scope: new URL('../../', new URL(manifest, location.href)).pathname }).catch(() => {}); } catch {} }, [manifest]); /* çevrimdışı (Ada 10-27): sw.js — yalnız HTTPS */
  const [oniz, setOniz] = React.useState<OnizlemeOge | null>(null); const onizB = React.useMemo(() => ({ ac: (u: OnizlemeOge) => setOniz(u) }), []);
  const [tost, setTost] = React.useState<Tost | null>(null);
  const tostB = React.useMemo(() => ({ goster: (t: TostIstek) => { setTost({ ...t, k: Date.now() }); } }), []);
  React.useEffect(() => { if (!tost || tost.dinle) return; const z = setTimeout(() => setTost(null), 6000); return () => clearTimeout(z); }, [tost]); /* 6 sn sonra kapanır; "dinliyor" tostu kendi onend'iyle kapanır */
  /* TSR-105 U1 (SSR/hidrasyon): ses tanıma desteği çizimde window'dan okunmaz; sunucu ve istemci ilk çıktısı aynı (düğme yok), destek bağlanınca efektle işaretlenir. Davranış farkı: "Sesle ara" düğmesi bağlandıktan sonra bir çizim sonra görünür. */
  const sesVar = React.useSyncExternalStore(sessizAbone, sesTanimaVar, yokDeger);
  const koyHq = React.useCallback((v: string) => { setHq(v); setAramaAcik(true); }, []);
  const AK = React.useMemo(() => (aramaKur ? aramaKur(hq, koyHq) : null), [hq, aramaKur, koyHq]);
  const AP: SearchBoxProps | null = aramaProps || (AK ? { ...AK, deger: hq, onDeger: koyHq, acik: aramaAcik, onAcik: (v: boolean) => setAramaAcik(!!v) } : null);
  const sesle = () => { try { const SR = ((window as VhPencere).SpeechRecognition || (window as VhPencere).webkitSpeechRecognition)!, r = new SR(); r.lang = DL === 'EN' ? 'en-GB' : 'tr-TR'; r.onresult = (e) => { const q = e.results && e.results[0] && e.results[0][0] && e.results[0][0].transcript; if (q && AK) koyHq(q); else if (q && onGit) onGit('arama', q); }; r.onerror = (e?: { error?: string }) => tostB.goster({ metin: M(e && e.error === 'not-allowed' ? 'ds.sesle-izin' : 'ds.sesle-duyulmadi') }); r.onend = () => setTost((t) => (t && t.dinle ? null : t)); r.start(); setTost({ metin: M('ds.sesle-dinliyor'), dinle: true, k: Date.now() }); } catch { tostB.goster({ metin: M('ds.sesle-yok') }); } }; /* sesle sor (mobil-eylem-kesif 5) · 10-28: dinliyor / hata bildirimi */
  const [tara, setTara] = React.useState(false);
  /* Telefonla devam et (Recep 10-28): masaüstünde tarama açılınca QR (tek kullanımlık eşleşme no); telefon okutur, kendi kamerasıyla tarar, kod bilgisayara düşer. Taşıyıcı VHKatalog.esle (önizlemede aynı tarayıcı; canlıda Supabase Realtime kanalı). */
  const esleHam = VHK()?.esle, ES = esleMi(esleHam) ? esleHam : undefined;
  const [esId, setEsId] = React.useState<string | null>(null), [esTel, setEsTel] = React.useState(false);
  const [esOnay, setEsOnay] = React.useState(false); /* TSR-105 güvenlik: adresten gelen eşleşme kanalı için tarama, kullanıcı onaylamadan başlamaz */
  const taraBul = (kod: string) => { setTara(false); if (esTel && ES && esId) { ES.gonder(esId, kod); setEsTel(false); tostB.goster({ metin: M('ds.tara-gonderildi') }); } /* telefon da ürünü açar: taşıyıcı (Supabase) yokken bilgisayara ulaşmasa da iş yarım kalmaz */ const V = VHK(); const r = V && V.ara ? V.ara(kod, DL) : null; const m0 = (r && r.model && r.model[0]) as { sku?: string; id?: string } | null | undefined; if (m0 && onGit) onGit('urun', m0.sku || m0.id); else if (onGit) onGit('arama', kod); };
  const taraBulR = React.useRef(taraBul);
  React.useEffect(() => { taraBulR.current = taraBul; });
  React.useEffect(() => { if (!ES) return; try { const q = new URLSearchParams(location.search); const e = q.get('es'); if (q.get('tara') === '1' && e && ES_KIMLIK.test(e)) queueMicrotask(() => { setEsId(e); setEsTel(true); setEsOnay(true); }); } catch {} }, [ES]); /* telefon tarafı: QR adresi ?tara=1&es=… */
  React.useEffect(() => { if (!tara || mobil || esTel || !ES) return; let iptal = false; const id = ES.yeni(); queueMicrotask(() => { if (!iptal) setEsId(id); }); const coz = ES.dinle(id, (kod) => taraBulR.current(kod)); return () => { iptal = true; if (coz) coz(); setEsId(null); }; }, [tara, mobil, esTel, ES]); /* masaüstü tarafı: dinle */
  const aramaEylem = [sesVar ? { ad: M('ds.sesle'), onClick: sesle, simge: <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true" style={{ stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }}><rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"></path></svg> } : null, { ad: M('ds.tara'), onClick: () => { setAramaAcik(false); setTara(true); }, simge: <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true" style={{ stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M7 12h10"></path></svg> }].filter((x) => x != null); /* sesle · tara: masaüstü ve mobil aynı (Recep 10-28: masaüstünde yoktu) */
  const [secim, setSecim] = React.useState<string[]>([]);
  const secimB = React.useMemo(() => ({ L: secim, var: secim.length > 0, cevir: (sku: string) => setSecim((x) => (x.includes(sku) ? x.filter((y) => y !== sku) : x.concat(sku))), temizle: () => setSecim([]) }), [secim]);
  const [belge, setBelge] = React.useState<{ ad: string; href: string } | null>(null);
  /* Beni arayın = geri arama talebi (Recep 10-27: kullanıcının telefonu firmayı aramamalı): numara + uygun zaman → kayıt; canlıda talep tablosu. */
  const [geri, setGeri] = React.useState<GeriArama | null>(null), [ulas, setUlas] = React.useState(false), [ulasKonu, setUlasKonu] = React.useState('');
  React.useEffect(() => { const f = (ev: Event) => { const e = ev as CustomEvent<{ konu?: string } | null>; setMenuAcik(false); setUlasKonu((e && e.detail && e.detail.konu) || ''); setUlas(true); }; window.addEventListener('vh-ulas-ac', f); return () => window.removeEventListener('vh-ulas-ac', f); }, []); /* Bize ulaşın paneli: WhatsApp · Beni arayın · E-posta · Teklif · Destek */
  React.useEffect(() => { const f = () => { setMenuAcik(false); setGeri({ tel: (() => { try { const O = VHK()?.oturum; return (O && O.oner()!.tel) || ''; } catch { return ''; } })() /* 11-25 Recep: ön doldurma tek yerden (oturum.oner) */, zaman: 'simdi', bitti: false }); }; window.addEventListener('vh-geri-arama-ac', f); return () => window.removeEventListener('vh-geri-arama-ac', f); }, []);
  React.useEffect(() => { const f = (e: Event) => setBelge((e as CustomEvent<{ ad: string; href: string } | null>).detail || null); window.addEventListener('vh-belge-ac', f); return () => window.removeEventListener('vh-belge-ac', f); }, []); /* etiket / QR tarama (Ada 5) */
  const [tepsiKapali, setTepsiKapali] = React.useState(false), [listeAcik, setListeAcik] = React.useState(false), [, tik] = React.useReducer((x: number) => x + 1, 0);
  React.useEffect(() => { const f = () => setListeAcik(true); window.addEventListener('vh-liste-ac', f); return () => window.removeEventListener('vh-liste-ac', f); }, []); /* Recep 10-27: sayfadan liste panelini açma (toplu alım vb.) — tek yol */ /* teklif/sepet paneli kabukta (Recep 10-27); liste verisi dışarıdan (liste.urunler · abone) */
  const lAbone = liste && liste.abone;
  React.useEffect(() => (lAbone ? lAbone(tik) : undefined), [lAbone]);
  const LU = liste ? (typeof liste.urunler === 'function' ? liste.urunler() : liste.urunler || []) : null; /* ☰ menü paneli (Recep 10-27): kabukta, ortak Panel; bağlantılar alt bilgi sütunlarıyla aynı veri (tekrar yok) */
  const gen = React.useSyncExternalStore(genislikAbone, pencereGenisligi, varsayilanGenislik); /* TSR-105 U1: sunucu anlık görüntüsü 1440; gerçek genişlik bağlanınca okunur */
  const tablet = !mobil && gen < 1180; /* ekran eşiği (VHKatalog.ekran): tablette marka üstte, bağlantı sütunları tek satır */
  const hR = React.useRef<HTMLDivElement>(null);
  const [hH, setHH] = React.useState(mobil ? 48 : 74);
  React.useLayoutEffect(() => {
    const el = hR.current; if (!el) return;
    const f = () => setHH(el.offsetHeight || (mobil ? 48 : 74)); f();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect();
  }, [mobil]);
  /* 7b basılma (Recep 10-27 · canlı): dokunulan düğme/bağlantıya data-basili — görünüm tokens/olcu.css. En az 120 ms görünür (hızlı dokunuşta da hissedilir). */
  React.useEffect(() => { if (!mobil || typeof document === 'undefined') return; let el: Element | null = null, t0 = 0; const bas = (e: Event) => { const tg = e.target as Element | null; const x = tg && tg.closest && tg.closest('button:not(:disabled),a,[role="button"]'); if (!x) return; el = x; t0 = Date.now(); x.setAttribute('data-basili', ''); }; const bit = () => { const x = el; el = null; if (!x) return; setTimeout(() => x.removeAttribute('data-basili'), Math.max(0, 120 - (Date.now() - t0))); }; document.addEventListener('pointerdown', bas, true); document.addEventListener('pointerup', bit, true); document.addEventListener('pointercancel', bit, true); document.addEventListener('scroll', bit, true); return () => { document.removeEventListener('pointerdown', bas, true); document.removeEventListener('pointerup', bit, true); document.removeEventListener('pointercancel', bit, true); document.removeEventListener('scroll', bit, true); }; }, [mobil]);
  /* Sayfa başı (Recep 10-27 · canlı): her sayfa en üstten açılır — tarayıcının eski kaydırma konumunu geri getirmesi kapalı. Adreste #bölüm varsa oraya gidilir (SectionRail). Tek yer: kabuk. */
  React.useLayoutEffect(() => { if (typeof window === 'undefined') return; try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch {} if (!window.location.hash) window.scrollTo(0, 0); const f = (e: PageTransitionEvent) => { if (e.persisted && !window.location.hash) window.scrollTo(0, 0); }; window.addEventListener('pageshow', f); return () => window.removeEventListener('pageshow', f); }, []);
  const kokR = React.useRef<HTMLDivElement>(null);
  /* Alt pay tek yerde (Recep 10-27 "bu kadar boşluk olamaz"): sayfa boşluk div'i yazmaz. Alt bilgi, ekranın altındaki sabit çubukların ölçülen yüksekliği kadar pay alır; içerik ile alt bilgi arasında ek boşluk yok. */
  const altR = React.useRef<HTMLDivElement>(null), [altH, setAltH] = React.useState(0), satinAlVar = !!satinAl;
  React.useLayoutEffect(() => { const el = altR.current; if (!el) { setAltH(0); return; } const f = () => setAltH(el.offsetHeight || 0); f(); if (typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, [mobil, satinAlVar]);
  const altPay = (mobil && satinAl ? altH : mobil && altSekme !== false ? 76 : 0) + (mobil && yuzen ? 56 : 0) + 14;
  React.useEffect(() => {
    if (!gizlenir || typeof window === 'undefined' || !kokR.current) return;
    let k: HTMLElement | null = kokR.current.parentElement;
    while (k && k !== document.body && !/(auto|scroll)/.test(getComputedStyle(k).overflowY)) k = k.parentElement;
    const kap = k && k !== document.body ? k : null, hedef: EventTarget = kap || window;
    const oku = (): [number, number, number] => kap ? [kap.scrollTop, kap.scrollHeight, kap.clientHeight] : [window.scrollY, document.documentElement.scrollHeight, window.innerHeight];
    let son = oku()[0];
    const f = () => {
      const [st, sh, ch] = oku(), dip = sh - st - ch < 8, d = st - son;
      if (dip || st < 80) { setGizli(false); son = st; } else if (d > 4) { setGizli(true); son = st; } else if (d < -4) { setGizli(false); son = st; }
    };
    hedef.addEventListener('scroll', f, { passive: true }); return () => hedef.removeEventListener('scroll', f);
  }, [gizlenir, mobil, onizleme]);
  const [gor, setGor] = React.useState<GoruntuAc | null>(null); const gorB = React.useMemo(() => ({ ac: (o: GoruntuAc) => setGor(o) }), []); /* tam ekran görüntüleyici (GoruntuBaglam) */
  const [kBas, setKBas] = React.useState<KucukBaslik | null>(null); /* küçülen başlık (BaslikBaglam · mobil dil 7a) */
  const g = gizlenir && gizli && !(mobil && kBas); /* ad header'dayken header gizlenmez (uygulama üst çubuğu) */
  const git = (tip: string, id?: string) => (e?: { preventDefault?: () => void }) => { if (e && e.preventDefault) e.preventDefault(); if (onGit) onGit(tip, id); };
  const satis = kip === 'satis';
  /* Ürün menüsü (Recep 10-30): ikinci kat "Ürünler ⌄" MegaMenu — gruplar + türler kataloğdan (kabuk), kısa yollar var olan sayfalara. */
  const urunMenu = !mobil ? { gruplar: gruplar.map((x) => ({ ...x, turler: x.turler || [], ikon: ikonKok ? ikonKok + 'venthub-kat-' + (x.ikonAd || 'fan') /* simge adı katalogdan (VHKatalog GRUP_IKON, 11-10 tek kaynak) */ + '-24-lacivert.svg' : undefined, onClick: x.onClick || git('grup', x.id) })), bulunulanGrup, yerel: String(dil).toUpperCase() === 'EN' ? 'en-GB' : 'tr-TR', kisaYollar: [{ ad: M('ds.kisa-kodla-ara'), alt: M('ds.mega-kod-alt'), onClick: () => window.dispatchEvent(new Event('vh-arama-ac')) }, { ad: M('ds.kisa-uygun-urun'), alt: M('ds.mega-hesap-alt'), onClick: git('hesaplayici') }, { ad: M('ds.kisa-alanlar'), alt: M('ds.mega-alan-alt'), onClick: git('uygulama-alanlari') }], tumu: { ad: M('tx.e_agac'), onClick: git('urunler') }, sonBakilan, sonTemizle } : undefined;
  const UI = ikonKok ? ikonKok + 'ui/' : null, ui = (n: string) => (UI ? UI + n : undefined);
  const ikinciSag = urunMenu ? [{ ad: M('ds.rehberler'), ikon: ui('venthub-ui-yardim-22.svg'), onClick: git('bilgi') }, { ad: M('t.hesapla'), ikon: ui('venthub-ui-hesapla-22.svg'), onClick: git('hesapla') }, { ad: M('ds.belgeler'), ikon: ui('venthub-ui-indir-22.svg'), onClick: git('belgeler') }, iletisim && iletisim.tel ? { ad: M('ds.telefonla-ara'), ikon: ui('ui-telefon.svg'), href: 'tel:' + String(iletisim.tel).replace(/\s/g, '') } : null, iletisim && iletisim.whatsapp ? { ad: 'WhatsApp', ikon: ui('venthub-ui-iletisim-22.svg'), href: 'https://wa.me/' + iletisim.whatsapp, dis: true } : null].filter((x) => x != null) : undefined; /* Recep 10-30: Atölye + İletişim + İndir ikinci kata, doğrudan */
  const ikinciSira = urunMenu ? [{ ad: M('ds.uygulama-alanlari'), onClick: git('uygulama-alanlari') }, { ad: M('f.markalar'), onClick: git('markalar') }, { ad: M('f.nasil'), onClick: git('nasil-teklif') }] : undefined;
    /* Geri (Recep 10-27 · canlı): mobilde ana sayfa dışındaki her sayfada header'ın solunda ‹. Önceki sayfa sitedense ona döner; doğrudan açıldıysa üst sayfaya (serit.geri), o da yoksa ana sayfaya. Tek yer: kabuk. */
  const GU = serit && serit.geri, geriB = mobil && altSekme !== 'anasayfa' ? { ad: GU ? GU.ad : M('tx.e_anasayfa'), onClick: (e: React.MouseEvent) => { e.preventDefault(); let ayni = false; try { ayni = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch {} if (GU && GU.onClick) GU.onClick(e) /* 11-24 OPS tur4 3: düğme yazdığı yere gider (üst kat); geçmişe dönüş yalnız üst kat yoksa */; else if (!GU && ayni && history.length > 1) history.back(); else if (GU && GU.href && GU.href !== '#') location.href = GU.href; else if (onGit) onGit('anasayfa'); else if (anaHref) location.href = anaHref; } } : null;
  /* Giriş yapan kullanıcı (Recep 10-28): header'da ve alt çubukta baş harfler; ad üstüne gelince. kullanici() çağırandan (VHKatalog.kabuk → oturum). */
  const KU = typeof kullanici === 'function' ? kullanici() : kullanici, kuAd = KU ? [KU.ad, KU.soyad].filter(Boolean).join(' ') || KU.eposta || '' : '', kuB = KU ? { harf: (typeof basHarf === 'function' ? basHarf(kuAd) : String(kuAd || '?').slice(0, 1).toLocaleUpperCase('tr-TR')), ad: kuAd } : null;
  /* Duyuru şeridi (Recep 10-28 · S5'ten): header'ın üstünde tek satır; veri yoksa çizilmez; ✕ ile oturum boyunca kapanır; header ile birlikte gizlenir. */
  const [duyKapaliM, setDuyKapaliM] = React.useState<string | null>(() => { try { return sessionStorage.getItem('vh-duyuru-kapali'); } catch { return null; } }), duyKapali = !!(duyuru && duyuru.metin) && duyKapaliM === duyuru.metin; /* kapalı metin saklanır; sözlük geç gelse de doğru karar */
  const duyEl = duyuru && duyuru.metin && !duyKapali ? <div role="region" data-koyu="" aria-label={M('ds.duyuru')} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: 'var(--bosluk-36, 36px)', padding: mobil ? '0 var(--bosluk-4) 0 var(--space-page-mobile)' : '0 max(var(--space-page), calc((100% - var(--icerik-max)) / 2))', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-caption)' }}><span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center' /* 11-08 Recep: metin ile "Nasıl çalışır" aynı hizada */, justifyContent: mobil ? 'flex-start' : 'center', gap: 'var(--bosluk-10)', whiteSpace: 'nowrap', overflow: 'hidden', lineHeight: 1.3 }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{duyuru.metin}</span>{duyuru.bag ? <a href={duyuru.bag.href || '#'} onClick={duyuru.bag.onClick ? (e) => { e.preventDefault(); duyuru.bag!.onClick!(e); } : undefined} style={{ position: 'relative', flex: 'none', display: 'inline-flex', alignItems: 'center', minHeight: 'var(--bosluk-36, 36px)', color: 'hsl(var(--text-on-dark))', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{duyuru.bag.ad + ' →'}</a> : null}</span><button data-vh-kapat="" type="button" aria-label={M('t.duyuruyu-kapat')} onClick={() => { setDuyKapaliM(duyuru.metin); try { sessionStorage.setItem('vh-duyuru-kapali', duyuru.metin); } catch {} }} style={{ position: 'relative', flex: 'none', width: 'var(--hedef-min)', height: 'var(--bosluk-36, 36px)', border: 0, background: 'transparent', color: 'hsl(var(--text-on-dark))', fontSize: 'var(--size-body)', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>×</button>{/* 11-06 denetim: şerit 36 px kalır, basma alanı 44 */}</div> : null;
  const atolyeB = { ad: M('ds.atolye'), alt: M('ds.atolye-alt'), alti: [{ ad: M('ds.rehberler'), alt: M('ds.rehberler-alt'), onClick: git('bilgi') }, { ad: M('t.hesapla'), alt: M('ds.hesapla-alt-kisa'), onClick: git('hesapla') }, { ad: M('ds.belgeler'), alt: M('ds.belgeler-alt'), onClick: git('belgeler') }] };
  const sutunlar: Array<{ b: string; l: AltBaglanti[] }> = [
    { b: M('f.urunler'), l: [{ ad: M('tx.e_agac').replace(/\s*→\s*$/, ''), onClick: git('urunler') }, { ad: M('ds.uygulama-alanlari'), onClick: git('uygulama-alanlari') }, { ad: M('f.markalar'), onClick: git('markalar') }] } /* 'Nasıl teklif alınır' Destek sütununda (tek yer) · Recep 10-30: alt bilgi ürün gruplarını tek tek saymaz — header ikinci katıyla aynı yollar */,
    { b: M('ds.kaynaklar'), l: atolyeB.alti.map((x) => ({ ad: x.ad, onClick: x.onClick })) } /* Recep 10-30 (A): "Atölye" adı kalktı; sütun Kaynaklar */,
    { b: M('f.destek'), l: [{ ad: M('f.soru'), onClick: git('iletisim') }, { ad: M('f.sss'), onClick: git('destek') }, { ad: M('f.nasil'), onClick: git('nasil-teklif') }, ...(satis ? [{ ad: M('f.garanti'), onClick: git('metin', 'garanti') }, { ad: M('f.teslimat'), onClick: git('metin', 'teslimat') }] : [])] },
    { b: M('f.sirket'), l: [{ ad: M('f.hak'), onClick: git('metin', 'hakkimizda') }, { ad: M('f.iletisim'), onClick: git('iletisim') }, ...(bayiBasvuru ? [{ ad: M('hb.bv-link'), onClick: git('site-bayi-basvuru') }] : []) /* 11-20 H2-9 */, { ad: M('f.harita'), onClick: git('urunler') }] }
  ];
  const yasal: Array<[string, string]> = [['f.kvkk', 'kvkk'], ['f.gizlilik', 'gizlilik'], ['f.cerez', 'cerez'], ['f.kullanim', 'kullanim'], ...(satis ? ([['f.iade', 'iade'], ['f.mesafeli', 'mesafeli'], ['f.onbilgi', 'onbilgi']] as Array<[string, string]>) : []), ['f.cerezTercih', 'cerez-tercih']];
  /* Recep 11-10 (alt bilgi "bu kadar boşluk gerek var mı"): satır görünür 32 px; basma alanı 44 px görünmez katmanla (basma alanı kararı 11-06) */
  const hedef = <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>;
  const lnk: React.CSSProperties = { position: 'relative', minHeight: 'var(--rozet-boy-genis)', display: 'flex', alignItems: 'center', padding: '2px 0', boxSizing: 'border-box', lineHeight: 1.35, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-on-dark-muted))', textDecoration: 'none' };
  const dilEl = <span role="group" aria-label={M('f.dil')} style={{ display: 'flex', gap: 'var(--bosluk-4)', marginLeft: mobil ? 0 : '-6px' }}>{(['TR', 'EN'] as const).map((d) => <button key={d} type="button" onClick={onDil ? () => onDil(d) : undefined} aria-pressed={d === DL} style={{ minWidth: 'var(--hedef-min)', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-6)', border: 0, borderBottom: 'var(--cizgi-ince) solid ' + (d === DL ? 'hsl(var(--text-on-dark))' : 'transparent'), background: 'transparent', fontFamily: 'var(--font-mono)', fontSize: 'var(--size-caption)', fontWeight: 600, letterSpacing: '0.06em', color: d === DL ? 'hsl(var(--text-on-dark))' : 'hsl(var(--text-on-dark-muted))', cursor: 'pointer' }}>{d}</button>)}</span>;
  const telif = <span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-on-dark-muted))', whiteSpace: 'nowrap' }}>{M('f.telif')}</span>;
  const sosyalL = (Array.isArray(sosyal) ? sosyal : []).flatMap((x) => { const h = x && typeof x.href === 'string' ? guvenliAdres(x.href) : undefined; return h && /^https?:\/\//i.test(h.trim()) && !/^https?:\/\/[^/?#]*@/i.test(h.trim()) ? [{ ...x, href: h.trim() }] : []; }); /* yalnız http ve https (kullanıcı bilgili adres, https://u:p@host, de düşer); göreli, //host, mailto, tel ve tehlikeli şema atlanır */
  const destek = sutunlar[2]!.l, yasalL = yasal.map(([k, id]) => ({ ad: M(k), onClick: git('metin', id) }));
  /* Mobil alt bilgi (DESIGN-MENU paket-B Alt Bilgi): logo, açıklama ve ürün sütunları yok (ürünler alt sekme çubuğunda). İki sütun bağlantı: Soru sor · SSS · yasal · Çerez tercihleri · Nasıl teklif alınır; altta telif + dil. */
  const altBilgi = mobil ? (
    /* Mobil alt bilgi (Recep 10-27 "masaüstü olduğu belli"): marka + kısa söz · iki hızlı iletişim kutusu · katlanır iki grup (Yardım, Yasal) · dil + telif. Bağlantı ızgarası yok. */
    <>
      {null /* iletişim alt bilgide değil: alt menüdeki "Bize ulaşın" panelinde (Recep 10-27) */}
      {([[M('t.yardim'), destek], [M('ds.yasal'), yasalL]] as Array<[string, AltBaglanti[]]>).map(([b, L], k) => <ExpandRow key={k} tur="kucuk" koyu baslik={b} style={{ borderTop: k ? 'var(--cizgi-ince) solid hsl(var(--text-on-dark) / 0.16)' : 0 }} sonSatir="yok"><div style={{ display: 'flex', flexDirection: 'column' }}>{L.map((x, j2) => <a key={j2} href="#" onClick={x.onClick} style={{ ...lnk, padding: 'var(--bosluk-8) 0', fontSize: 'var(--size-body-small)' }}>{x.ad}</a>)}</div></ExpandRow>)}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--bosluk-12)', minHeight: 'var(--hedef-min)', borderTop: 'var(--cizgi-ince) solid hsl(var(--text-on-dark) / 0.16)', fontSize: 'var(--size-caption)' }}>{telif}{dilEl}</div>
    </>
  ) : (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: tablet ? 'repeat(' + sutunlar.length + ', minmax(0,1fr))' : 'minmax(220px,1.4fr) repeat(' + sutunlar.length + ', minmax(0,1fr))', gap: tablet ? '24px 24px' : '24px 40px' /* Recep 10-28 (canlı): tablette sütunlar tek satır (3 sütunda Şirket alta düşüp dağınık duruyordu); sütun sayısı veriden */, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-12)', paddingRight: 'var(--bosluk-12)', gridColumn: tablet ? '1 / -1' : undefined }}>
          {logoKoyu ? <a href={anaHref || '#'} onClick={git('anasayfa')} style={{ position: 'relative', display: 'block', alignSelf: 'flex-start' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{/* 11-07: alt bilgi logosu 28 görünür, basma 44 */}<img src={logoKoyu} alt="VentHub" style={{ height: 'var(--bosluk-28)', display: 'block' }} /></a> : null}
          <span style={{ fontSize: 'var(--size-body-small)', lineHeight: 1.55, color: 'hsl(var(--text-on-dark-muted))', maxWidth: '30ch' }}>{M(satis ? 'f.aciklamaS' : 'f.aciklamaT')}</span>
          {dilEl}
        </div>
        {sutunlar.map((s, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)', minWidth: 0 }}>
            <span style={{ fontWeight: 600, paddingBottom: 'var(--bosluk-6)', lineHeight: 1.3, color: 'hsl(var(--text-on-dark))' }}>{s.b}</span>
            {s.l.map((x, j) => <a key={j} href={x.href || '#'} onClick={x.onClick} style={lnk}>{hedef}{x.ad}</a>)}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-24)', borderTop: 'var(--cizgi-ince) solid hsl(var(--surface-dark-inset))', paddingTop: 'var(--bosluk-14)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 var(--bosluk-20)', flex: '1 1 auto', minWidth: 0 }}>{yasalL.map((x, j) => <a key={j} href="#" onClick={x.onClick} style={{ ...lnk, position: 'relative', padding: 0, fontSize: 'var(--size-caption)', whiteSpace: 'nowrap' }}>{hedef}{x.ad}</a>) /* 11-10 dar ölçüm: yasal satırı 32 px, basma alanı 44 görünmez katmanla */}</div>
        {telif}
      </div>
      {sosyalL.length ? <nav data-ds-sosyal="" aria-label={M('ds.sosyal')} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--bosluk-8) var(--bosluk-24)', fontSize: 'var(--size-body-small)' }}>{sosyalL.map((x) => <a key={x.k + x.href} href={x.href} target="_blank" rel="noopener noreferrer" data-sosyal={x.k} style={{ ...lnk, textDecoration: 'underline', textUnderlineOffset: '3px' }}>{x.ad} {'\u2197'}<span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}> ({M('ds.yeni-sekme')})</span></a>)}</nav> : null /* TSR-128 (Tur 44): kiracının sosyal bağlantıları; boşsa çizilmez */}
    </>
  );
  React.useEffect(() => { const d = document.documentElement; d.setAttribute('data-yuz', 'site'); return () => d.removeAttribute('data-yuz'); }, []); /* 11-20 OPS ek3 10/8: site yüzü işareti; 44 px basma alanı kuralı masaüstü sitede de (tokens/taban.css) */
  const kabuk = (
    <SAFB_GoruntuBaglam.Provider value={gorB}><SAFB_BaslikBaglam.Provider value={mobil ? setKBas : null}><SAFB_OlcuBaglam.Provider value={!!mobil}><SAFB_OnizlemeBaglam.Provider value={mobil ? onizB : null}><SAFB_ListeBaglam.Provider value={liste && liste.onAdet ? { adet: (sku: string) => { const x = (LU || []).find((y) => y.sku === sku); return x ? x.adet : 0; }, onAdet: liste.onAdet, onSil: liste.onSil } : null}><SAFB_ToastBaglam.Provider value={tostB /* 11-24 Recep: masaüstünde de bildirim + Geri al */}><SAFB_SecimBaglam.Provider value={mobil ? secimB : null}><SAFB_KiyasBaglam.Provider value={kiyasDeger}><SAFB_FiltreBaglam.Provider value={mobil && yuzen && yuzen.agac ? filtreB : null}><div ref={kokR} data-olcu={mobil ? 'mobil' : undefined} lang={DL.toLowerCase()} style={{ '--kabuk-ust': (g ? 0 : hH) + 'px', '--kabuk-tam': hH + 'px' /* 11-24 OPS tur6 7: başlığın tam boyu (gizliyken de) — çapa payı yukarı kaydırmada dönen başlığı da sayar */, minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'hsl(var(--surface-page))', fontFamily: 'var(--font-sans)', color: 'hsl(var(--text-strong))', ...style } as React.CSSProperties}>
      <div ref={hR} style={{ position: 'sticky', top: 0, zIndex: 40, transform: g ? 'translateY(-100%)' : 'none', transition: 'transform var(--hareket-normal) var(--hareket-egri)' }}>
        {duyEl}<ShellBand rol="header" kullanici={kuB} onIndir={mobil ? undefined : git('belgeler')} /* Recep 10-30: mobil header'da indir yok (☰ menüde İndirme Merkezi); yer ana sayfadaki geniş aramaya kalır */ geri={geriB} kucukBaslik={mobil ? kBas : null} ikiKat urunMenu={urunMenu} ikinciSira={ikinciSira} ikinciSag={ikinciSag} metin={metin} mobil={mobil} logoSrc={logoAcik} logoHref={logoHref} onLogo={onGit ? git('anasayfa') : undefined} kip={kip} sayac={LU ? LU.filter((x) => !satis || x.fiyat != null).reduce((t, x) => t + (x.adet || 0), 0) : sayac} /* 11-24 OPS tur7 11: satışta sepet sayacı yalnız fiyatlı ürünü sayar; fiyatsız ürün teklif listesinde kalır */ arama={mobil ? false : (AP ? <SearchBox {...AP} mobil={false} eylemler={aramaEylem} style={{ flex: '1 1 240px', minWidth: '140px', maxWidth: '620px', ...(AP.style || {}) }} /> : (arama ?? true))} sayacMobil={mobil && (!!satinAl || altSekme === false)} /* B6 11-26: alt sekme yokken sayaç başlıkta */ onSayacClick={liste ? () => setListeAcik(true) : git(satis ? 'sepet' : 'teklif')} onIletisim={git('iletisim')} onHesap={git('hesap')} firma={firma} /* f-128 OPS-581 */ onMenu={() => setMenuAcik(true)} genisOrta={mobil && aramaKutu && !kBas}>{mobil && arama !== false ? (AP ? <SearchBox {...AP} mobil genisKutu={aramaKutu && !kBas} eylemler={aramaEylem} /> : <Button tur="ikon" type="button" onClick={() => onGit && onGit('arama')} aria-label={M('t.ara-2')} style={{ flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', border: 0, background: 'transparent', color: 'hsl(var(--primary-navy))', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true" style={{ stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }}><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg></Button>) : null /* mobil header: yalnız ⌕ (Recep 10-27); basınca kutu ⌕'den sola açılır, sesle ve tara kutunun içinde */}</ShellBand>
      </div>
      <main style={{ flex: '1 0 auto', width: '100%', boxSizing: 'border-box', padding: mobil ? '0 var(--space-page-mobile) calc(' + (altPay + 8 + (KL.length && !kiyasGizle ? 68 : 0)) + 'px + env(safe-area-inset-bottom, 0px))' /* 11-27 TSR-56 8: kıyas tepsisi açıkken altta tepsi boyu (56 + 12) kadar pay; liste satırını örtmez */ /* Recep 10-27: mobilde alt bilgi yok (uygulama gibi); sabit alt çubukların payı içerikte */ : '0 max(var(--space-page), calc((100% - var(--icerik-max)) / 2)) var(--bosluk-40, 40px)' /* Recep 10-28: masaüstünde içerik ile alt bilgi arası kısaldı */ }}>{serit ? <SectionRail {...serit} geri={mobil ? undefined : serit.geri} mobil={serit.mobil ?? mobil} /> : null /* mobilde geri header'da (uygulama gibi) */}<div data-vh-icerik="" style={{ paddingTop: 'var(--kapak-ust)' }}>{metin && Object.keys(metin).length ? children : <LoadingSkeleton isaret={logoIsaret} mobil={mobil} /> /* mobil dil 7d + 11f: sözlük gelmeden içerik yerine iskelet (⟦anahtar⟧ yazıları görünmez) */}</div>{/* Recep 10-26: üst hiza merkezde — şerit (serit) kabukta, içerik her sayfada şeridin (yoksa header'ın) 20 px altında başlar */}</main>
      {mobil ? null : /* Recep 10-27: mobilde alt bilgi çizilmez — Yardım ve Yasal bağlantıları tam ekran menüde (FullMenu altBaglantilar) */ <ShellBand rol="footer" mobil={mobil} style={mobil ? { padding: 'var(--bosluk-12) var(--space-page-mobile) calc(' + altPay + 'px + env(safe-area-inset-bottom, 0px))', gap: '0' } : undefined} /* alttaki sabit çubukların payı tek yerde (altPay) */>{altBilgi}</ShellBand>}
      <ImageViewer {...(gor || { gorseller: [] })} acik={!!gor} onKapat={() => setGor(null)} metin={metin} />
      <FullMenu altBaglantilar={mobil ? [{ b: M('t.yardim'), l: destek }, { b: M('ds.yasal'), l: yasalL }] : undefined} acik={menuAcik} onKapat={() => setMenuAcik(false)} mobil={mobil} dil={DL} logo={logoKoyu} metin={metin} onDil={onDil} onTeklif={git(satis ? 'sepet' : 'teklif')} gruplar={gruplar.map((x) => ({ id: x.id, ad: x.ad, foto: x.foto, href: x.href, onClick: x.onClick || git('grup', x.id) }))} iletisim={iletisim} baglantilar={[{ ad: M('ds.uygulama-alanlari'), alt: M('ds.ua-liste-alt'), onClick: git('uygulama-alanlari') }, { ad: M('js.Markalar'), alt: M('js.Marka sayfaları ve ürünleri'), onClick: git('markalar') }, ...atolyeB.alti /* Recep 10-30 (A): ☰ menüde Rehberler · Hesapla · İndirme Merkezi ayrı satır; Atölye çatısı kalktı */, { ad: M(satis ? 'js.Sepet' : 'js.Teklif listesi'), alt: M('js.Seçtiğiniz modeller tek listede'), onClick: liste ? () => setListeAcik(true) : git(satis ? 'sepet' : 'teklif') }, { ad: M('js.İletişim'), alt: M('js.Teknik soru ve teklif talebi'), onClick: git('iletisim') }, { ad: M('js.Hakkımızda'), alt: M('js.VentHub ve bu site hakkında'), onClick: git('metin', 'hakkimizda') }]} /> {/* ☰ tam ekran menü (Recep 10-27, DESIGN-MENU paket-B Tam Ekran Menu) */}
      {liste ? <QuotePanel acik={listeAcik} onKapat={() => setListeAcik(false)} kip={satis ? 'satis' : 'teklif'} urunler={LU ?? []} onAdet={liste.onAdet} onSil={liste.onSil} onGeriKoy={liste.onGeriKoy} onTemizle={liste.onTemizle} onPaylas={liste.onPaylas} projeler={liste.projeler ? liste.projeler() : []} aktifProje={liste.aktifProje ? liste.aktifProje() : ''} onProjeSec={liste.onProjeSec} onProjeEkle={liste.onProjeEkle} talepler={liste.talepler ? liste.talepler() : []} onTekrar={liste.onTekrar} saklananlar={liste.saklananlar ? liste.saklananlar() : []} onSakla={liste.onSakla} onSaklaGeri={liste.onSaklaGeri} onSaklaSil={liste.onSaklaSil} onAc={(sku) => { setListeAcik(false); if (liste.onAc) liste.onAc(sku); }} onTamamla={() => { setListeAcik(false); if (liste.onTamamla) liste.onTamamla(); }} onGonder={satis ? undefined : liste.onGonder} birlikte={liste.birlikte} onEkle={liste.onEkle} iller={liste.iller} bilgi={liste.bilgi} onKvkk={liste.onKvkk} mobil={mobil} metin={metin} /> : null}
      
      
      {belgeEl}
      {oniz ? <Panel acik mobil onKapat={() => setOniz(null)} metin={metin} baslik={oniz.ad} alt={oniz.alt || [oniz.marka, oniz.kod || oniz.sku].filter(Boolean).join(' · ')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-stack)' }}>
          {(oniz.gorseller || (oniz.foto ? [oniz.foto] : []))[0] ? <PhotoStage src={(oniz.gorseller || [oniz.foto])[0]} alt={oniz.ad} boy="kapak" mobil /> : null}
          {(oniz.degerler || (oniz.deger ? [oniz.deger] : [])).filter((d) => d && d.v != null).length ? <div style={{ display: 'flex', gap: 'var(--bosluk-8)', overflowX: 'auto' }}>{(oniz.degerler || (oniz.deger ? [oniz.deger] : [])).filter((d) => d && d.v != null).map((d, i) => <span key={i} style={{ flex: 'none', padding: 'var(--bosluk-8) var(--bosluk-12)', borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{d.v} <span style={{ fontWeight: 400, fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{d.birim}</span></span>)}</div> : null}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>
            {oniz.eylemler ? oniz.eylemler.map((x, i) => <Button key={i + ':' + (x.ad || '')} tur={i ? 'sade' : 'cerceveli'} tam onClick={() => { setOniz(null); if (x.onClick) x.onClick(); }}>{x.ad}</Button>) : null /* Recep 10-28: seri / kategori kartında uzun basınca gidilecek yer seçilir */}
            {!oniz.eylemler && oniz.onEkle ? <Button tur="ana" tam onClick={(e) => { ucurBul(e.currentTarget, oniz.foto); oniz.onEkle!(oniz.sku!, 'teklif'); setOniz(null); }}>{'+ ' + M('ds.kaydir-teklife')}</Button> : null}
            {!oniz.eylemler && kiyas ? <Button tur="cerceveli" tam onClick={() => { kiyas.cevir(oniz.sku!); setOniz(null); }}>{'⇄ ' + M('ds.kaydir-kiyasla')}</Button> : null}
            {!oniz.eylemler && oniz.onAc ? <Button tur="sade" tam onClick={() => { const u = oniz; setOniz(null); u.onAc!(u.sku!); }}>{M('ds.onizleme-ac')}</Button> : null}
          </div>
        </div>
      </Panel> : null}
      {tost ? <div key={tost.k} role="status" style={{ position: 'fixed', left: mobil ? 'var(--bosluk-14)' : 'auto', right: mobil ? 'var(--bosluk-14)' : 'max(var(--bosluk-24), calc((100vw - var(--icerik-max)) / 2 + var(--bosluk-24)))', width: mobil ? undefined : '380px', top: 'calc(var(--kabuk-ust, 0px) + var(--bosluk-10))' /* masaüstünde sağ üstte, Teklif/Sepet düğmesinin altında, 380 px */ /* üstte: alttaki düğme yığınına binmez (10-27) */, zIndex: 70, borderRadius: 'var(--bosluk-16)', background: 'hsl(var(--text-strong))', color: 'hsl(var(--text-on-dark))', overflow: 'hidden', fontFamily: 'var(--font-sans)', boxShadow: '0 var(--bosluk-12) var(--bosluk-24) calc(-1 * var(--bosluk-10)) hsl(var(--text-strong) / 0.5)' }}><div style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-10)', padding: 'var(--bosluk-10) var(--bosluk-8) var(--bosluk-10) var(--bosluk-14)' }}>{tost.foto ? <span style={{ flex: 'none', width: 'var(--kontrol-32)', height: 'var(--kontrol-32)', borderRadius: 'var(--bosluk-8)', background: 'hsl(var(--surface-card)) center / 80% no-repeat', backgroundImage: 'url(' + tost.foto + ')' }}></span> : null}<span style={{ flex: 1, minWidth: 0, fontSize: 'var(--size-body-small)' }}>{tost.metin}</span>{tost.geri ? <button data-ds-ozel="ozel" type="button" onClick={() => { tost.geri!(); setTost(null); }} style={{ height: 'var(--kontrol-36)', padding: '0 var(--bosluk-12)', border: 0, borderRadius: 'var(--bosluk-12)', background: 'hsl(var(--text-on-dark) / 0.14)', color: 'hsl(var(--brand-cyan))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, cursor: 'pointer' }}>{M('ds.teklif-geri-al')}</button> : null}</div><div style={{ height: '3px', background: 'hsl(var(--brand-cyan))', animation: 'vhTostSure 6s linear forwards', transformOrigin: 'left' }}></div><style>{'@keyframes vhTostSure{from{transform:scaleX(1)}to{transform:scaleX(0)}}'}</style></div> : null /* tek geri al tostu (kabuk) */}
      {mobil && secim.length ? <><div style={{ position: 'fixed', left: 0, right: 0, top: 0, zIndex: 72, height: 'var(--kontrol-52)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 var(--bosluk-8)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-sans)' }}><Button tur="kapat" koyuZemin onClick={() => setSecim([])} aria-label={M('js.Kapat')}>✕</Button><b style={{ fontSize: 'var(--size-body)' }}>{M('ds.secim-n', { n: secim.length })}</b><span style={{ width: 'var(--hedef-min)' }}></span></div>
        <div style={{ position: 'fixed', left: 'var(--bosluk-12)', right: 'var(--bosluk-12)', bottom: 'calc(var(--bosluk-12) + env(safe-area-inset-bottom, 0px))', zIndex: 72, display: 'grid', gridTemplateColumns: kiyas ? '1fr 1fr' : '1fr', gap: 'var(--bosluk-8)', padding: 'var(--bosluk-8)', borderRadius: 'var(--simge-22)', background: 'hsl(var(--surface-card))', boxShadow: '0 var(--bosluk-10) 30px calc(-1 * var(--bosluk-10)) hsl(var(--primary-navy) / 0.35), 0 0 0 var(--cizgi-ince) hsl(var(--border-hairline))' }}>{liste && liste.onEkle ? <Button tur="ana" onClick={(e) => { ucurBul(e.currentTarget); secim.forEach((x) => liste.onEkle!(x)); const n = secim.length; setSecim([]); tostB.goster({ metin: M('ds.secim-eklendi', { n }) }); }}>{'+ ' + M('ds.kaydir-teklife')}</Button> : null}{kiyas ? <Button tur="cerceveli" onClick={() => { secim.slice(0, 4).forEach((x) => kiyas.cevir(x)); setSecim([]); }}>{'⇄ ' + M('ds.kaydir-kiyasla')}</Button> : null}</div></> : null /* çoklu seçim kipi */}
      {ulas ? <Panel acik mobil={mobil} genislik={440} onKapat={() => setUlas(false)} metin={metin} baslik={M('ds.ulas-baslik')} alt={M('ds.ulas-alt')}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-8)' }}>{[
          iletisim && iletisim.whatsapp ? { ad: 'WhatsApp', alt: M('ds.ulas-whatsapp'), ik: '💬', href: 'https://wa.me/' + iletisim.whatsapp + (ulasKonu ? '?text=' + encodeURIComponent(ulasKonu) : ''), dis: true } : null,
          iletisim && iletisim.tel ? { ad: M('ds.beni-arayin'), alt: M('ds.beni-arayin-alt'), ik: '☎', f: () => { setUlas(false); window.dispatchEvent(new Event('vh-geri-arama-ac')); } } : null,
          iletisim && iletisim.eposta ? { ad: M('ds.ulas-eposta'), alt: iletisim.eposta, ik: '✉', href: 'mailto:' + iletisim.eposta + (ulasKonu ? '?subject=' + encodeURIComponent(ulasKonu) : '') } : null,
          { ad: M('ds.ulas-teklif'), alt: M('ds.ulas-teklif-alt'), ik: '≡', f: () => { setUlas(false); if (liste) setListeAcik(true); else if (onGit) onGit('teklif'); } },
          { ad: M('ds.ulas-destek'), alt: M('ds.ulas-destek-alt'), ik: '?', f: () => { setUlas(false); if (onGit) onGit('destek'); } }
        ].filter((x) => x != null).map((x, _i) => <a key={_i + ':' + (x.ad || '')} href={x.href || '#'} target={x.dis ? '_blank' : undefined} rel="noopener" onClick={x.f ? (e) => { e.preventDefault(); x.f(); } : undefined} style={{ display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', minHeight: 'var(--gorsel-60)', padding: 'var(--bosluk-8) var(--bosluk-12)', borderRadius: 'var(--radius-kart)', background: 'hsl(var(--surface-subtle))', textDecoration: 'none', color: 'hsl(var(--text-strong))' }}><span aria-hidden="true" style={{ flex: 'none', width: 'var(--bosluk-40)', height: 'var(--bosluk-40)', borderRadius: 'var(--bosluk-20)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--size-editorial)' }}>{x.ik}</span><span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-2)' }}><b style={{ fontSize: 'var(--size-body-small)' }}>{x.ad}</b><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{x.alt}</span></span><span aria-hidden="true" style={{ color: 'hsl(var(--primary-navy))' }}>›</span></a>)}</div>
      </Panel> : null}
      {geri ? <Panel acik mobil={mobil} genislik={440} onKapat={() => setGeri(null)} metin={metin} baslik={M('ds.beni-arayin')} alt={geri.bitti ? undefined : M('ds.geri-arama-not')}>
        {geri.bitti ? <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-10)', alignItems: 'center', textAlign: 'center', padding: 'var(--bosluk-12) 0' }}><span aria-hidden="true" style={{ width: 'var(--bosluk-48)', height: 'var(--bosluk-48)', borderRadius: 'var(--bosluk-24)', background: 'hsl(var(--brand-cyan-ink))', color: 'hsl(var(--text-on-dark))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 'var(--size-simge-yazi-buyuk)' }}>✓</span><b>{M('ds.geri-arama-alindi')}</b><span style={{ fontSize: 'var(--size-caption)', color: 'hsl(var(--text-body))' }}>{M('ds.geri-arama-alindi-alt', { tel: geri.tel })}</span><Button tur="cerceveli" onClick={() => setGeri(null)}>{M('js.Kapat')}</Button></div>
        : <form onSubmit={(e) => { e.preventDefault(); const t = String(geri.tel).replace(/[\s\-().]/g, ''); if (!/^\+?\d{10,}$/.test(t)) { setGeri({ ...geri, hata: true }); return; } try { const L = JSON.parse(localStorage.getItem('vh-geri-arama') || '[]'); L.unshift({ tel: geri.tel, zaman: geri.zaman, sayfa: location.pathname, t: Date.now() }); localStorage.setItem('vh-geri-arama', JSON.stringify(L.slice(0, 10))); const O = VHK()?.oturum; if (O && O.hatirla) O.hatirla({ tel: geri.tel }); } catch {} setGeri({ ...geri, bitti: true }); }} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--form-aralik)' }}>
          <TextField etiket={M('tx.e_telefonN')} tip="tel" otomatik="tel" zorunlu hata={!!geri.hata} deger={geri.tel} onDeger={(v) => setGeri({ ...geri, tel: v, hata: false })} yerTutucu={M('ds.teklif-telefon-ph')} aciklama={geri.hata ? M('ds.teklif-telefon-hata') : undefined} metin={metin} />
          <Segmented tur="secim" baslik={M('ds.geri-arama-zaman')} secenekler={[{ id: 'simdi', ad: M('ds.geri-arama-simdi') }, { id: 'ogleden-sonra', ad: M('ds.geri-arama-ogleden-sonra') }, { id: 'yarin', ad: M('ds.geri-arama-yarin') }]} secili={geri.zaman} onSec={(id) => setGeri({ ...geri, zaman: id })} />
          <Button tur="ana" tam type="submit">{M('ds.geri-arama-gonder')}</Button>
          {iletisim && iletisim.tel ? <a href={'tel:' + String(iletisim.tel).replace(/\s/g, '')} style={{ alignSelf: 'center', minHeight: 'var(--hedef-min)', display: 'flex', alignItems: 'center', fontSize: 'var(--size-caption)', color: 'hsl(var(--primary-navy))' }}>{M('ds.bizi-arayin', { tel: iletisim.tel })}</a> : null}
        </form>}
      </Panel> : null /* geri arama talebi */}
      {belge ? <Panel acik mobil onKapat={() => setBelge(null)} metin={metin} baslik={belge.ad} eylemler={{ ana: { ad: M('ds.belge-indir'), href: belge.href, tur: 'cerceveli' } }}><iframe title={belge.ad} src={belge.href} style={{ width: '100%', height: '62vh', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'hsl(var(--surface-subtle))' }}></iframe></Panel> : null /* belge görüntüleyici */}
      {esOnay ? <Panel acik={true} mobil={mobil} genislik={440} onKapat={() => { setEsOnay(false); setEsTel(false); setEsId(null); }} metin={metin} baslik={M('ds.tara')} altBolum={<Button tur="ana" tam onClick={() => { setEsOnay(false); setTara(true); }}>{M('js.esles-onayla')}</Button>}><p style={{ margin: 0, fontSize: 'var(--size-body)', lineHeight: 1.5, color: 'hsl(var(--text-strong))', textWrap: 'pretty' }}>{M('js.esles-onay')}</p></Panel> : null}
      {tara ? <ScanSheet metin={metin} esAdres={esId && !esTel ? ES!.adres(esId) : null} esTel={esTel} onKapat={() => { setTara(false); setEsTel(false); }} onBul={taraBul} /> : null}
      {KL.length ? <div aria-hidden="true" data-kiyas-pay="" style={{ height: mobil ? (KL.length >= 2 ? 'calc(2 * var(--hedef-min) + var(--bosluk-40))' /* iki satırlı tepsi */ : 'calc(var(--kontrol-56) + var(--bosluk-12))') : 'calc(var(--kontrol-56) + var(--bosluk-40))' }}></div> : null /* 11-20 OPS görsel 15: tepsi sayfanın son satırını ve alt bilgi bağlantılarını örtüyordu; sayfa tepsi boyu kadar uzar */}
      {KL.length && !kiyasGizle ? <div role="region" data-kiyas-tepsi="" aria-label={(metin && metin['ds.kiyas-tepsi']) || ''} style={{ position: 'fixed', left: mobil ? '16px' : '50%', right: mobil ? '16px' : 'auto', transform: mobil ? 'none' : 'translateX(-50%)', bottom: mobil ? (satinAl ? 'calc(' + ((altH || 72) + 12) + 'px + ' + (yuzen ? 56 : 0) + 'px)' /* B10 11-26: ürün sayfasında satın alma çubuğunun üstünde (önce çubuğu örtüyordu) */ : 'calc(' + (yuzen ? (g ? 76 : 146) : (g ? 16 : 86)) + 'px + env(safe-area-inset-bottom, 0px))') : '24px', zIndex: 47, minHeight: 'var(--kontrol-56)', display: 'flex', flexWrap: mobil && KL.length >= 2 ? 'wrap' : 'nowrap' /* 11-28 OPS zip 32 9 (kök neden): telefonda bütün öğeler flex:none, 2+ modelde toplam 382 px > 358 → "Tümünü temizle" kesik. 2+ modelde iki satır: 1) resimler · Tümünü temizle, 2) n model · Kıyasla (kalan genişlik) */, alignItems: 'center', gap: 'var(--bosluk-6) var(--bosluk-10)', padding: 'var(--bosluk-6) var(--bosluk-6) var(--bosluk-6) var(--bosluk-10)', boxSizing: 'border-box', borderRadius: 'var(--bosluk-18)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', boxShadow: '0 var(--bosluk-12) var(--bosluk-24) calc(-1 * var(--bosluk-10)) hsl(var(--primary-navy) / 0.6)', fontFamily: 'var(--font-sans)', transition: 'transform var(--hareket-normal) var(--hareket-egri)' }}>
        <span style={{ display: 'flex', gap: 'var(--bosluk-4)', order: 0 }}>{KL.map((x) => <button key={x.sku} type="button" data-kiyas-kaldir="" aria-label={((metin && metin['ds.kiyas-kaldir']) || '{a}').replace('{a}', x.ad || x.sku)} title={x.ad} onClick={() => kiyas!.cevir && kiyas!.cevir(x.sku)} style={{ position: 'relative', flex: 'none', width: 'var(--hedef-min)', height: 'var(--hedef-min)', padding: 0, border: 'var(--cizgi-kalin) solid hsl(var(--primary-navy))', borderRadius: 'var(--bosluk-12)', background: 'hsl(var(--surface-card)) center / 76% no-repeat', backgroundImage: x.foto ? 'url(' + x.foto + ')' : 'none', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', top: '-6px', right: '-6px', width: 'var(--bosluk-20)', height: 'var(--bosluk-20)', display: 'grid', placeItems: 'center', borderRadius: '50%', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', border: 'var(--cizgi-ince) solid hsl(var(--primary-navy))', fontSize: 'var(--size-caption)', fontWeight: 700, lineHeight: 1 }}>✕</span></button>)}</span>{/* 11-28 (Recep telefonda): her seçili model tek dokunuşla kaldırılır (resmin köşesinde ✕, 44 px düğme) */}
        {mobil && KL.length >= 2 ? <span aria-hidden="true" style={{ order: 2, flexBasis: '100%', height: 0 }}></span> : null}{mobil && KL.length < 2 ? null : <span style={{ order: 3, flex: mobil ? 'none' : 1, minWidth: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, lineHeight: 1.25, whiteSpace: 'nowrap' /* 11-28: '2 model' 25 px'e sıkışıp kırılıyordu */ }}>{((metin && metin[mobil ? 'ds.kiyas-n-kisa' : 'ds.kiyas-n']) || (metin && metin['ds.kiyas-n']) || '{n}').replace('{n}', String(KL.length))}</span>}{/* 11-27 TSR-56 7: telefonda tek modelde etiket yok (düğme "1 model daha seçin" aynı şeyi söylüyor); 2+ modelde kısa "n model" */}
        <button data-ds-ozel="ozel" type="button" onClick={() => { const L = KL.map((x) => x.sku); if (L.length < 2) { const V0 = VHK(), b0 = V0 && V0.bul ? (V0.bul(L[0]!) as { f?: string } | null) : null, ml = ['#modeller', '#k-seri', '#k-modeller'].map((q) => document.querySelector(q)).find(Boolean); if (ml && (window as VhPencere).VHBolumeKaydir) { (window as VhPencere).VHBolumeKaydir!(ml); return; } /* 11-28 TSR-62: sayfada model seçici varsa ona (önceki sürüm yalnız ?seri= adresinde ve sabit 72 px payla kaydırıyordu; aile ve ürün sayfasında yukarı gidiyordu) */ if (V0 && b0 && b0.f) { const gt: unknown = V0.git; if (gitIkiMi(gt)) gt.call(V0, 'seri', b0.f); } return; } /* 11-28: zaten serinin sayfasındaysa model listesine kaydırır (sayfa en üste gidiyordu) */ /* 11-28: tek modelde ana düğme "Model ekle" — seçili modelin serisini açar (oradan ikinci model seçilir); pasif düğme yerine yol */ const K = kiyas!; if (K.panelAdres) setKiyasP(K.panelAdres(L)); else if (K.onKiyasla) K.onKiyasla(L); }} style={{ height: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', border: 0, borderRadius: 'var(--bosluk-14)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--primary-navy))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, lineHeight: 1.2, cursor: 'pointer', whiteSpace: mobil ? 'normal' : 'nowrap', order: 4, flex: mobil ? '1 1 auto' : 'none', minWidth: 0, textAlign: 'center' }}>{(metin && metin[KL.length < 2 ? ((() => { try { return localStorage.getItem('vh-onizle-s6') === 'a'; } catch { return false; } })() ? 'ds.kiyas-benzer' /* f-81 S6 önizleme a: aynı yol, ad "Benzer modelleri göster" */ : 'ds.kiyas-model-ekle') : 'ds.kaydir-kiyasla']) || ''}</button>
        <button type="button" data-kiyas-temizle="" onClick={() => kiyas!.temizle && kiyas!.temizle()} style={{ order: mobil && KL.length >= 2 ? 1 : 5, marginLeft: mobil && KL.length >= 2 ? 'auto' : 0, flex: 'none', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-10)', border: 0, borderRadius: 'var(--bosluk-14)', background: 'transparent', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer', whiteSpace: 'nowrap' }}>{(metin && metin['ds.kiyas-tumunu']) || ''}</button>{/* 11-28: "Tümünü temizle" açık yazı (petrol çubukta petrol ✕ görünmüyordu, 1:1) — beyaz üstünde petrol 8,9:1 */}
      </div> : null /* kıyas tepsisi (Ada 4 · 10-27) */}
      {listeTepsi && !mobil && LU && LU.length && !listeAcik && !tepsiKapali ? <div role="region" aria-label={M(satis ? 't.sepetiniz' : 't.teklif-listeniz')} data-liste-tepsi="" style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: KL.length ? 'calc(24px + var(--kontrol-56) + var(--bosluk-12))' : '24px', zIndex: 46, minHeight: 'var(--kontrol-56)', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-12)', padding: 'var(--bosluk-6) var(--bosluk-6) var(--bosluk-6) var(--bosluk-10)', boxSizing: 'border-box', borderRadius: 'var(--bosluk-18)', background: 'hsl(var(--surface-card))', color: 'hsl(var(--text-strong))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', boxShadow: 'var(--shadow-overlay)', fontFamily: 'var(--font-sans)' }}>
        <span style={{ display: 'flex' }}>{LU.slice(0, 4).map((x, i) => <span key={x.sku} title={x.ad} style={{ width: 'var(--bosluk-40)', height: 'var(--bosluk-40)', marginLeft: i ? '-10px' : 0, borderRadius: 'var(--bosluk-12)', border: 'var(--cizgi-kalin) solid hsl(var(--surface-card))', background: 'hsl(var(--surface-page)) center / 80% no-repeat', backgroundImage: x.foto ? 'url(' + x.foto + ')' : 'none' }}></span>)}</span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 'var(--size-body-small)', fontWeight: 600, whiteSpace: 'nowrap' }}>{M(satis ? 'ds.sepet-devam-alt' : 'ds.liste-devam-alt', { n: LU.reduce((t, y) => t + (y.adet || 1), 0) })}</span>
        <Button tur="ana" onClick={() => (satis && liste!.onTamamla ? liste!.onTamamla() : setListeAcik(true))}>{M(satis ? 't.sepete-git-2' : 'ds.liste-ac')}</Button>
        <Button tur="kapat" aria-label={M('t.kapat')} onClick={() => setTepsiKapali(true)}>✕</Button>
      </div> : null /* Karar 26B (Recep 11-23): ana sayfada liste bandı yerine alt tepsi. Beyaz yüzey + ana düğme (header Sepet ile aynı vurgu). Satışta "Sepete git" doğrudan sepet/ödeme sayfasına, teklifte "Listeyi aç" paneli açar. */}
      {kiyasP ? <iframe name="vh-kiyas" title={(metin && metin['t.karsilastirma']) || ''} src={kiyasP} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0, zIndex: 80, background: 'transparent', colorScheme: 'normal' }}></iframe> : null}
      {mobil && satinAl ? <div ref={altR} style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 30 }}><MobileBuyBar metin={metin} {...satinAl} /></div> : null /* ürün sayfası satın alma çubuğu kabukta (alt pay ölçülür) */}
      {!mobil ? <BasaDon metin={metin} /> : null /* 11-23 Recep: yüzen 'Başa dön' yalnız masaüstü uzun sayfada; mobilde alt çubuk + NextSteps içindeki bağlantı */}
      {mobil && altSekme !== false ? <BottomTabBar hesapHarf={kuB ? kuB.harf : undefined} metin={metin} isaretSrc={logoIsaret} secili={altSekme} urunRozet={fSay || 0} kip={satis ? 'satis' : 'teklif'} sayac={LU ? LU.filter((x) => !satis || x.fiyat != null).reduce((t, x) => t + (x.adet || 0), 0) : sayac} /* 11-24 OPS tur7 11: satışta sepet sayacı yalnız fiyatlı ürünü sayar; fiyatsız ürün teklif listesinde kalır */ gizli={g} onSec={(k) => { if (k === 'iletisim') { setUlas(true); return; } if (k === 'hesap' && hesapPanel && !(oturumVar && oturumVar())) { setKiyasP(hesapPanel()); return; } /* girişsiz: giriş paneli; girişli: Hesap sayfası */ if (k === 'liste') { if (liste) setListeAcik(true); else if (onGit) onGit(satis ? 'sepet' : 'teklif'); return; } if (k === 'urunler' && ((yuzen && yuzen.agac) || agac)) { setAgacSekme('kategori'); setAgacAcik(true); return; } /* Recep 10-30: Ürünler sekmesi ürün menüsünü açar; Ürünler sayfası menünün başındaki satırdan */ if (onGit) onGit(k); }} /> : null}
      {/* Recep 10-30: yüzen Filtrele kalktı — Ürünler sekmesi menüyü açar, panelde "Kategoriler | Filtrele" sekmeleri var; seçili filtre sayısı Ürünler sekmesinde rozet. Listenin başındaki Filtrele aynı paneli açar. */}
      {mobil && ((yuzen && yuzen.agac) || agac) ? <MobileTree panel acik={agacAcik} onKapat={() => setAgacAcik(false)} dugumler={((yuzen && yuzen.agac) || agac)!} bulunulan={agacYer || (yuzen && yuzen.bulunulan) || (bulunulanGrup ? 'g:' + bulunulanGrup : undefined) /* 11-22: yer katalogda çözülür (VHKatalog.agacYer) */} sekme={agacSekme} onSekme={setAgacSekme} filtreSayisi={fSay || undefined} filtre={FV ? <>{FV.aralik || null}<FilterGroups gruplar={FV.gruplar} secili={FV.secili} onDegis={FV.onDegis} modeller={FV.modeller} mobil dil={FV.dil} /></> : undefined} /* 11-27 TSR-57 1: değer aralığı Filtrele çekmecesinde de (listedekiyle aynı durum) */ filtreEylem={FV ? { ikincil: { ad: M('t.temizle'), onClick: () => { FV.onDegis({}); if (FV.aralikTemizle) FV.aralikTemizle(); } }, ana: { ad: M('ds.n-modeli-goster', { n: FV.n }), onClick: () => setAgacAcik(false), tur: 'cerceveli' } } : undefined} onGit={(d) => { setAgacAcik(false); if (d.onClick) (d.onClick as () => void)(); }} metin={metin} /> : null}
      {hataY ? <div role="alert" onClick={() => setHataY(null)} style={{ position: 'fixed', left: '8px', right: '8px', top: '8px', zIndex: 99, padding: '8px 12px', borderRadius: '10px', background: 'hsl(var(--text-strong))', color: 'hsl(var(--text-on-dark))', fontFamily: 'var(--font-mono)', fontSize: 'var(--size-overline)', lineHeight: 1.4, wordBreak: 'break-word' }}>⚠ {hataY}</div> : null}
    </div></SAFB_FiltreBaglam.Provider></SAFB_KiyasBaglam.Provider></SAFB_SecimBaglam.Provider></SAFB_ToastBaglam.Provider></SAFB_ListeBaglam.Provider></SAFB_OnizlemeBaglam.Provider></SAFB_OlcuBaglam.Provider></SAFB_BaslikBaglam.Provider></SAFB_GoruntuBaglam.Provider>
  );
  if (!(mobil && onizleme)) return kabuk;
  return (
    <div style={{ minHeight: '100vh', display: 'flex', justifyContent: 'center', background: 'hsl(var(--surface-subtle))' }}>
      <div style={{ width: '390px', maxWidth: '100%', height: '100vh', overflow: 'hidden', transform: 'translateZ(0)', boxShadow: '0 0 0 var(--cizgi-ince) hsl(var(--border-hairline))' }}>
        <div ref={(el) => { if (el && !el.dataset.vhBas) { el.dataset.vhBas = '1'; if (!window.location.hash) el.scrollTop = 0; } }} style={{ height: '100%', overflowY: 'auto', overflowX: 'hidden', overscrollBehaviorY: 'contain', scrollbarWidth: 'none' /* önizleme çerçevesi: sayfa başı burada da (kayan kutu bu) · Recep 10-27: kaydırma çubuğu 15 px yer kaplıyor, içerik 375'e daralıp sağda taşıyordu */ }}>{kabuk}</div>
      </div>
    </div>
  );
}
