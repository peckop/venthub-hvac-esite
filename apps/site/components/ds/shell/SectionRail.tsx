'use client'

import React from 'react';
import { Chip } from '../surface/Chip';
import { useDismiss } from '../surface/useDismiss';
import type { VhPencere } from './vh-global';

export interface SectionRailBolum {
  /** Hedef bölümün id'si. */
  id: string;
  ad: string;
  /** Mobil kısa ad ("Rehber"). */
  kisa?: string;
}
export interface SectionRailKonumOge { ad: string; kisa?: string; href?: string; onClick?: (e: React.MouseEvent) => void }
export interface SectionRailProps {
  /** Masaüstü seri seçimi (konumun sağında Chip grubu). Mobilde çizilmez. */
  seriler?: { secenekler: Array<{ id: string; ad: string }>; secili?: string; onSec?: (id: string) => void; etiket?: string };
  /** Masaüstü konum satırı. Yapılı veri (önerilen): son öğe bulunulan sayfa, bağlantısız. Sığmazsa ortadaki seviyeler "…"ya katlanır: ilk + … + son iki (gerekirse son bir); "…" altında gizli seviyeler listesi (iş emri #9). ReactNode geriye uyum için kalır, katlanmaz. */
  /** Konum standardı: 5 seviyeye kadar sığarsa tam; aşarsa ya da sığmazsa ilk + … + son iki. `kisa` verilirse kısa ad yazılır (tam ad title'da). */
  konum?: SectionRailKonumOge[] | React.ReactNode;
  /** Mobil geri bağlantısı (üst sayfa). */
  geri?: { ad: string; href?: string; onClick?: (e: React.MouseEvent) => void };
  /** Mobil listenin başında bulunulan sayfa adı. */
  sayfaAdi?: string;
  /** Boş olabilir: o zaman şerit yalnız konum (masaüstü) ya da "‹ geri" (mobil) taşır. Kapaklar konum çizmez; konumun tek yeri bu şerit (iş emri #6 madde 4). */
  bolumler: SectionRailBolum[];
  /** Yapılı konumda görünür seviye üst sınırı (varsayılan 4). Aşınca sığsa da katlanır: ilk + … + son iki (iş emri #10 madde 4). */
  enCok?: number;
  /** Kaydırmaya göre etkin bölüm (izleme çağıranın). */
  etkin?: string;
  onSec?: (id: string) => void;
  /** Masaüstünde sığan sekme sayısını elle verir; verilmezse bileşen kalan genişliği ölçer. Kalanlar "Diğer (n)". */
  sigan?: number;
  mobil?: boolean;
  /** Arayüz sözcükleri: sözlük anahtarı → yazı (DESIGN-MENU veri/sozluk-s5.<dil>.json). Parça yazı tutmaz; eksik anahtar ⟦anahtar⟧ çizilir, TR'ye düşülmez. */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}
interface BolumeKaydirEk { pay?: number; ani?: boolean; odak?: boolean | HTMLElement }

/* SectionRail — yapışkan: kabuğun altında durur (top = --kabuk-ust; header gizlenince 0). Takip kararı bileşenin içinde (prop yok). Şablon onu başka bir kutuya sarmaz: yapışkan öğe yalnız kendi kabının içinde kayar.
 * SectionRail — bölüm şeridi (depo components/ui/ScrollObserver.tsx davranışı · S5 6c-6, 6c-10 · Alternatifler 6a · kararlar 14, 16, 19, 38, 42).
 * Kombin (iş emri #7 madde 2, 9–11): kapağın üstünde, kapakla aynı sol hizada — iç boşluk 10 (mobil 8) üst/alt, yanda 0 (sayfa oluğu verir), dış boşluk 0, alt çizgi yok; bağlantı ve düğmelerde el imleci; bölüm yoksa da konum (mobil "‹ geri") çizilir.
 * Masaüstü: yapışkan, zemin surface-page, yükseklik 61; konum satırı solda TAM ve tek satır (kırılmaz, kesilmez · DESIGN-MENU denetim 10-23 madde 3);
 * sekmeler kalan yere sağa yaslı sığar (genişlik ölçülür), sığmayanlar sondan "Diğer (n) ⌄" listesine;
 * sekme 48 px, Onest 15, petrol yazı, dolgu yok; etkin 700 + altında 2 px petrol çizgi, öteki 600 çizgisiz (DESIGN-MENU 23 Ekim). Etkin sekme dışarıda kalmaz. `sigan` verilirse ölçüm yerine o sayı kullanılır.
 * seriler (masaüstü): konumun sağında seri seçimi (Chip grubu, ayraçla). Seri değişince sayfa içeriği o seriye geçer. Mobilde çizilmez: seri geçişi FloatingNav ‹ › (bileşen kararı 10-26).
 * Mobil: tek satır 44 px "‹ geri · Bölüm ⌄ n/m"; basınca şeridin altından liste (dolgu 2 18 10, köşe 0 0 8 8): üstte ‹ geri + sayfa adı, bölüm satırı 44 px 14/400 petrol;
 * bulunulan 48 px 16/700, solda 2 px petrol çizgi. Kaydırma izleme (ScrollObserver) çağıranın: etkin + onSec. */
/* Bölüme kaydır (11-28 TSR-84 · TSR-86): sitede ve panelde tek kaydırma yardımcısı. Kayan kap: en yakın kayan ata, yoksa pencere (mobil önizlemede iç çerçeve; window.scrollTo orada işlemiyordu). Pay: --capa-pay (başlığın tam boyu + şerit + 16): yukarı giderken dönen başlık hedefi örtmez. Bölüm kimliği 'vh-bolum-git' olayıyla şeride bildirilir; şerit o sekmeyi hemen ve kalıcı işaretler. Şablonlar window.VHKatalog.kaydir ile çağırır. */
const kayanKap = (el: Element | null): HTMLElement | null => { let k: HTMLElement | null = el && el.parentElement; while (k && k !== document.body && k !== document.documentElement && !(/(auto|scroll)/.test(getComputedStyle(k).overflowY) && k.scrollHeight > k.clientHeight)) k = k.parentElement; return k && k !== document.body && k !== document.documentElement ? k : null; };
const capaPay = (el: Element) => { const p = document.createElement('div'); p.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:0;height:var(--capa-pay)'; (el.parentElement || document.body).appendChild(p); const h = p.offsetHeight; p.remove(); return h; };
export const bolumeKaydir = (hedef: string | Element, ek: BolumeKaydirEk = {}): boolean => {
  if (typeof document === 'undefined') return false;
  const el: Element | null = typeof hedef !== 'string' ? hedef : (document.getElementById(hedef) || (() => { try { return document.querySelector(hedef); } catch { return null; } })());
  if (!el) return false;
  const k = kayanKap(el), ust = k ? k.getBoundingClientRect().top : 0, pay = ek.pay != null ? ek.pay : capaPay(el), dy = el.getBoundingClientRect().top - ust - pay, az = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (Math.abs(dy) > 1) (k || window).scrollBy({ top: dy, behavior: az || ek.ani ? 'auto' : 'smooth' });
  /* 11-28 OPS zip 32 6-7 (kök neden): pay token'dan (--capa-pay) tahmin ediliyordu; yukarı giderken geri dönen başlık + sekme çubuğu gerçekte daha uzun (1604'te 205 px) → başlık 141 px altta kalıyordu. Kaydırma durunca üstte gerçekten sabit duran öğelerin (fixed/sticky, üst kenara yapışık) alt kenarı ölçülür; bölüm başlığı onun 16 px altına düzeltilir. Başlık çubuğu dönerken (geçiş) ikinci ölçüm. */
  const duzelt = () => { try { const W = window.innerWidth, H = window.innerHeight; let alt = k ? k.getBoundingClientRect().top : 0; for (const x of [W * 0.25, W * 0.5, W * 0.75]) { let y = alt + 1; for (let n = 0; n < 6 && y < H / 2; n++) { const L = document.elementsFromPoint(x, y); let b: number | null = null; for (const e of L) { if (e === el || el.contains(e)) break; let p: Element | null = e; while (p && p !== document.body) { const cs = getComputedStyle(p); if ((cs.position === 'fixed' || cs.position === 'sticky') && cs.visibility !== 'hidden') { const r = p.getBoundingClientRect(); if (r.top <= y && r.bottom > y && r.height < H / 2) { b = Math.max(b || 0, r.bottom); } break; } p = p.parentElement; } } if (b == null) break; y = b + 1; } alt = Math.max(alt, y - 1); } const fark = el.getBoundingClientRect().top - alt - 16; if (Math.abs(fark) > 4) (k || window).scrollBy({ top: fark, behavior: 'auto' }); } catch {} };
  /* 11-28 OPS zip 33 4: ilk tıkta yukarı doğru düzeltme kaydırması, yukarı kaydırmada geri gelen site başlığını açıyordu (bant 141 px büyüyor) → başlık yine gizli. Düzeltme kararlı olana dek (en çok 4 tur, 160 ms arayla) yinelenir; kaydırma bitince (scrollend) bir tur daha. */
  let tur = 0; /* Zamanlayıcı geç çalışabilir: bileşen sökülmüş (öğe belgeden çıkmış) ya da test/ortam kapanmış (document yok) ise sessizce biter; yoksa kapanmış ortamda 'document is not defined' fırlar (TSR-193). */ const canli = () => typeof document !== 'undefined' && el.isConnected; const yine = () => { if (!canli()) return; const once = (k || document.scrollingElement || document.documentElement).scrollTop; duzelt(); const sonra = (k || document.scrollingElement || document.documentElement).scrollTop; if (Math.abs(sonra - once) > 1 && ++tur < 4) setTimeout(yine, 160); };
  setTimeout(yine, az || ek.ani ? 60 : 520); setTimeout(yine, az || ek.ani ? 380 : 900); try { (k || window).addEventListener('scrollend', () => setTimeout(yine, 60), { once: true }); } catch {}
  if (el.id) try { window.dispatchEvent(new CustomEvent('vh-bolum-git', { detail: { id: el.id } })); } catch {}
  const od = ek.odak; if (od) setTimeout(() => { if (!canli()) return; try { (od === true ? (el as HTMLElement) : od).focus({ preventScroll: true }); } catch {} }, 0);
  return true;
};
if (typeof window !== 'undefined') (window as VhPencere).VHBolumeKaydir = bolumeKaydir;
export function SectionRail({ konum, geri, seriler, bolumler = [], etkin: etkinProp, onSec, sigan, mobil = false, metin, style }: SectionRailProps) {
  const [acik, setAcik] = React.useState(false);
  /* Kaydırma izleme (Recep 10-27 "hep Ürün hakkında'da takılı"): çağıran etkin vermezse şerit kendisi izler — şeridin alt kenarını geçen son bölüm etkin. Hiçbir şablon izleme yazmıyordu; tek yer burası. Kaydırma pencerede ya da iç kapta olabilir (capture). */
  const [izE, setIzE] = React.useState<string | null>(null), idler = bolumler.map((b) => b.id).join('|');
  /* 11-28 TSR-84 (Recep "tıkladığımın değil bir sonrakinin altında çizgi"): eşik şeridin altı + 12 idi; bölüm --capa-pay ile durduğu için (başlık gizliyken şeridin 24–44 px altı) girilmemiş sayılıyordu. Eşik artık kaydırma payının kendisi (tek ölçü). Sekmeye basınca o sekme kilitlenir; kilit yalnız kullanıcı kendisi kaydırınca (tekerlek, dokunma, tuş) açılır. */
  const bolumlerR = React.useRef(bolumler);
  React.useEffect(() => { bolumlerR.current = bolumler; });
  React.useEffect(() => {
    const bolumler = bolumlerR.current; /* efekt yalnız etkinProp/idler/mobil değişince yeniden kurulur; o andaki bölüm listesi okunur (dizi kimliği bağımlılık değil) */
    if (etkinProp !== undefined || !bolumler.length || typeof document === 'undefined') return;
    let raf = 0, kilit = false, pay: number | null = null;
    const f = () => { if (kilit) return; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (kilit) return; const ilk = bolumler.map((b) => document.getElementById(b.id)).find(Boolean); if (!ilk) return; const k = kayanKap(ilk); if (pay == null) pay = capaPay(ilk); const alt = (k ? k.getBoundingClientRect().top : 0) + pay + 8; let s = bolumler[0]!.id; for (const b of bolumler) { const d = document.getElementById(b.id); if (d && d.getBoundingClientRect().top <= alt) s = b.id; } const son = k || document.scrollingElement; if (son && son.scrollHeight > son.clientHeight + 4 && son.scrollTop + son.clientHeight >= son.scrollHeight - 4) { const L = bolumler.filter((b) => document.getElementById(b.id)); if (L.length) s = L[L.length - 1]!.id; } setIzE((o) => (o === s ? o : s)); }); };
    const git = (e: Event) => { const d = (e as CustomEvent<{ id?: string } | null>).detail, id = d && d.id; if (!id || !bolumler.some((b) => b.id === id)) return; kilit = true; cancelAnimationFrame(raf); setIzE(id); };
    const coz = () => { kilit = false; }, tus = (e: KeyboardEvent) => { if (/^(Arrow|Page|Home|End|Space| )/.test(e.key || e.code || '')) kilit = false; }, yb = () => { pay = null; f(); };
    f(); document.addEventListener('scroll', f, { capture: true, passive: true }); window.addEventListener('resize', yb); window.addEventListener('vh-bolum-git', git); document.addEventListener('wheel', coz, { capture: true, passive: true }); document.addEventListener('touchstart', coz, { capture: true, passive: true }); document.addEventListener('keydown', tus, true);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('scroll', f, { capture: true }); window.removeEventListener('resize', yb); window.removeEventListener('vh-bolum-git', git); document.removeEventListener('wheel', coz, { capture: true }); document.removeEventListener('touchstart', coz, { capture: true }); document.removeEventListener('keydown', tus, true); };
  }, [etkinProp, idler, mobil]);
  /* 11-22 (Recep): mobil "uygulama gibi" sekme ekranı (her bölüm tek ekran, yana kaydırınca geçiş, sekme sonu ipucu) söküldü; bölümler alt alta, şerit kaydırmayı izler. */
  /* 12B perde: sayfada kayan kapak perdesi ([data-vh-cekmece]) varsa şerit perdenin üst kenarında başlar, perde üst çubuğa değince yapışır. Yer kaplamaz (alt boşluğu eksi). */
  const [cek, setCek] = React.useState(false);
  React.useEffect(() => {
    if (!mobil || typeof document === 'undefined') return;
    let raf = 0; const f = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const el = mAcR.current; setCek(false); if (!el) return; el.style.transform = ''; el.removeAttribute('data-yapisik'); /* 11-23 (Recep, gerçek telefon: 'sayfayı kaydırınca sekme yazıları yerinden oynuyor'): şerit çekmeceyi JS ile (her kaydırma karesinde translateY) izliyordu; telefonda kaydırma JS'ten bir kare önde gittiği için titriyordu. Artık yalnız CSS sticky: üstte sabit, kendi kendine kaymaz. */ }); };
    f(); const t = setTimeout(f, 400); document.addEventListener('scroll', f, { capture: true, passive: true }); window.addEventListener('resize', f);
    return () => { clearTimeout(t); cancelAnimationFrame(raf); document.removeEventListener('scroll', f, { capture: true }); window.removeEventListener('resize', f); };
  }, [mobil]);
  const etkin = etkinProp !== undefined ? etkinProp : izE;
  /* Takip kuralı (Recep 10-26): şerit her sayfada, her zaman takip eder — konum satırı tek başına da olsa. Sekmeler (sağ taraf) yalnız veri varsa çizilir; bu takibi değiştirmez. Sayfa karar veremez. */
  const yapiskan = true;
  const [olcuN, setOlcuN] = React.useState<number | null>(null);
  const navR = React.useRef<HTMLElement | null>(null);
  const sR = React.useRef<HTMLDivElement | null>(null), kokR = React.useRef<HTMLDivElement | null>(null), konumR = React.useRef<HTMLElement | null>(null), olcR = React.useRef<HTMLDivElement | null>(null), kOlcR = React.useRef<HTMLDivElement | null>(null), kAcR = React.useRef<HTMLSpanElement | null>(null);
  const yapili = Array.isArray(konum), KL: SectionRailKonumOge[] = yapili ? (konum as SectionRailKonumOge[]).filter((x) => x && x.ad != null) : [];
  const [katla, setKatla] = React.useState(0); /* 0: tam · 1: ilk + … + son iki · 2: ilk + … + son bir */
  const [kAcik, setKAcik] = React.useState(false);
  const dAcR = React.useRef<HTMLSpanElement | null>(null), mAcR = React.useRef<HTMLDivElement | null>(null), mNavR = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => { const n = mNavR.current; if (!n) return; const b = n.querySelector<HTMLElement>('[aria-current="location"]'); if (!b) return; const l = b.offsetLeft - n.offsetLeft, r = l + b.offsetWidth; if (l < n.scrollLeft || r > n.scrollLeft + n.clientWidth) n.scrollTo({ left: Math.max(0, l - 24), behavior: 'smooth' }); }, [etkinProp, izE, mobil]); /* mobil: etkin sekme yana kayan satırda görünür kalır */
  useDismiss(kAcR, kAcik, () => setKAcik(false));
  useDismiss(dAcR, acik && !mobil, () => setAcik(false));
  useDismiss(mAcR, acik && mobil, () => setAcik(false));
  const bolumAdlari = bolumler.map((b) => b.ad).join('|'), konumAnahtar = yapili ? KL.map((x) => x.ad).join('|') : konum, konumVar = !!konum, seriAnahtar = seriler ? seriler.secenekler.map((x) => x.ad).join('|') + seriler.secili : '';
  React.useLayoutEffect(() => {
    if (mobil || typeof sigan === 'number' || !kokR.current || !olcR.current) return;
    const hesap = () => {
      const k = kokR.current, o = olcR.current; if (!k || !o) return;
      const cs = getComputedStyle(k), ic = k.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const w = [...o.children].map((c) => (c as HTMLElement).offsetWidth), dW = w.pop()!, N = w.length;
      let kW = konumR.current ? konumR.current.offsetWidth : 0;
      if (yapili && kOlcR.current && KL.length > 3) {
        /* Katlama (iş emri #9): konum + en az bir sekme + "Diğer (n)" sığmıyorsa orta seviyeler "…"ya. Ölçü: her öğe, ayraç, "…" düğmesi. */
        const c = [...kOlcR.current.children].map((x) => (x as HTMLElement).offsetWidth), ay = c[KL.length]!, el = c[KL.length + 1]!, oW = c.slice(0, KL.length);
        const gen = (gor: number[], nokta: boolean) => gor.reduce((a, i) => a + oW[i]!, 0) + (gor.length - 1 + (nokta ? 1 : 0)) * ay + (nokta ? el : 0);
        const sekmeMin = N ? (w[0]! + (N > 1 ? 4 + w[1]! : 0) + (N > 2 ? 4 + dW : 0)) : 0, /* en az iki sekme görünür kalır */ L = KL.length;
        const secenek: Array<[number, number]> = [[gen([...Array(L).keys()], false), 0], [gen([0, L - 2, L - 1], true), 1], [gen([0, L - 1], true), 2]];
        const asti = L > 5; /* Konum standardı (Recep 10-26): 5 seviyeye kadar sığarsa tam; 5'i aşan yol ya da sığmayan yol ilk + … + son iki. Öğe `kisa` verirse kısa ad yazılır, tam ad title'da. */
        const sWk = sR.current ? sR.current.offsetWidth + 16 : 0;
        const sec = secenek.find(([g], j) => (!asti || j > 0) && g + 16 + sekmeMin + sWk <= ic) || secenek[2]!;
        if (sec[1] !== katla) setKatla(sec[1]);
        kW = sec[0];
      }
      const sW = sR.current ? sR.current.offsetWidth + 16 : 0;
      const kalan = ic - (konumVar ? kW + 16 : 0) - sW;
      /* Recep 10-26: şerit her genişlikte tek satır (--rail-boy). Sığmayan sekmeler "Diğer"e; alt satıra inme yok. */
      let top = 0, n = 0;
      for (let i = 0; i < N; i++) { const ek = (i ? 4 : 0) + w[i]!, son = i === N - 1; if (top + ek + (son ? 0 : 4 + dW) <= kalan) { top += ek; n = i + 1; } else break; }
      setOlcuN(Math.max(1, n));
    };
    hesap();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(hesap) : null; if (ro) ro.observe(kokR.current);
    return () => { if (ro) ro.disconnect(); };
  }, [mobil, sigan, bolumAdlari, konumAnahtar, katla, seriAnahtar, yapili, KL.length, konumVar]);
  React.useLayoutEffect(() => { /* güvenlik: ölçüm sonrası gerçek taşma kalırsa bir sekme daha Diğer'e (1220'de 25 px taşma, #10 ölçüm 10-25) */
    const k = kokR.current; if (mobil || typeof sigan === 'number' || !k || olcuN == null || olcuN <= 1) return;
    const nv = navR.current, kr = k.getBoundingClientRect(), pr = parseFloat(getComputedStyle(k).paddingRight) || 0;
    if (k.scrollWidth > k.clientWidth + 0.5 || (nv && nv.getBoundingClientRect().right > kr.right - pr + 0.5)) setOlcuN(olcuN - 1); /* sekme şeridi kabın sağ iç kenarını geçerse (960/1020'de 4–11 px) */
  }, [mobil, sigan, olcuN, bolumAdlari, konumAnahtar, katla, seriAnahtar, yapili, konumVar]); /* TSR-105: eslint exhaustive-deps bağımlılıksız efekt + setState'i yasaklar; bağımlılık listesi ölçümün girdileri + olcuN (her çizimde değil, girdi değişince) */
  const M = (k: string, v?: Record<string, string | number>): string => { let s: string | null | undefined = metin && metin[k]; if (s == null) return (metin && Object.keys(metin).length ? '⟦' + k + '⟧' : '') /* 11-19: sözlük yüklenirken boş */; if (v) for (const x in v) s = s.split('{' + x + '}').join(String(v[x])); return s; }; /* metin: sözlük anahtarı → yazı (çağıran verir). Eksik anahtar ⟦anahtar⟧ çizilir; TR'ye düşülmez (ds-kural-metin 10-24). */
  if (!bolumler.length && !konum && !geri) return null; /* bölümsüz şerit: yalnız konum (masaüstü) ya da "‹ geri" (mobil) — kapaklar konum çizmez (iş emri #6 madde 4) */
  const ei = Math.max(0, bolumler.findIndex((b) => b.id === etkin));
  /* Bölüme git (11-08 · Recep "sekmeye basınca hareket yok"): çağıran onSec vermezse şerit kendisi kaydırır — bölüm şeridin altında başlar. Mobil sekme kipinde sekme değişir. Tek yer; sayfa kaydırma yazmaz. */
  const kaydir = (id: string) => { if (bolumeKaydir(id)) try { history.replaceState(history.state, '', '#' + id); } catch {} };
  const git = (id: string) => { setAcik(false); if (onSec) onSec(id); kaydir(id); /* 11-28: kaydırma hep şeritte; onSec yalnız sayfa durumunu (açık bölüm vb.) bildirir */ };
  if (mobil) {
    /* Boş şerit çizilmez (10-27 ölçüm: geri ve bölüm yokken 61 px boş bant + çizgi kalıyordu). Konum satırı mobilde zaten çizilmez. */
    if (!geri && !bolumler.length && !seriler) return null; /* Recep 10-27: şerit varken küçülen başlık çizilmez (PageCover [data-vh-rail] arar); sol hep "‹ geri" */
    /* Mobil (mobil dil 6B · 12B): tek satır 44 px — solda ‹ (geri, 44 × 44), yanında yana kayan sekmeler (seçili petrol 700 + 2 px alt çizgi, masaüstü sekmesiyle aynı dil). Kapak perdesi varsa perdenin üst kenarı gibi durur (köşe 22), yapışınca köşesiz. */
    const tikla = (b: SectionRailBolum) => git(b.id);
    return (
      <div key="seritM" ref={mAcR} data-vh-rail="" style={{ position: 'sticky', top: 'var(--kabuk-ust, 0px)', zIndex: 26, marginTop: 0, marginRight: 'calc(-1 * var(--space-page-mobile))', marginLeft: 'calc(-1 * var(--space-page-mobile))', marginBottom: cek ? 'calc(-1 * var(--hedef-min))' : 0 /* uzun biçim: kısa `margin` ile sayfanın `style` marginTop/Bottom'u aynı nesnede çakışıyor, telefonda sayfa boşluğu uygulanmıyordu (kabul 375, 23 Aralık) */, background: 'hsl(var(--surface-card))', borderBottom: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: cek ? 'var(--radius-kart-buyuk) var(--radius-kart-buyuk) 0 0' : 0, fontFamily: 'var(--font-sans)', willChange: cek ? 'transform' : undefined, ...style }}>
        <style>{'[data-vh-rail][data-yapisik]{border-radius:0 !important}'}</style>
        <div style={{ display: 'flex', alignItems: 'stretch', height: 'var(--hedef-min)' }}>
          {geri ? <a href={geri.href || '#'} onClick={geri.onClick} aria-label={geri.ad} title={geri.ad} style={{ flex: 'none', width: 'var(--hedef-min)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(var(--primary-navy))', fontSize: 'var(--size-h3)', textDecoration: 'none', cursor: 'pointer' }}>‹</a> : <span style={{ flex: 'none', width: 'var(--space-page-mobile)' }}></span>}
          {bolumler.length ? <nav ref={mNavR} aria-label={M('ds.bolumler')} style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'stretch', gap: 'var(--bosluk-4)', paddingRight: 'var(--space-page-mobile)', overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none', overscrollBehaviorX: 'contain' }}>
            {bolumler.map((b, i) => { const on = i === ei; return <button key={b.id} type="button" aria-current={on ? 'location' : undefined} onClick={() => tikla(b)} style={{ flex: 'none', padding: '0 var(--bosluk-10)', border: 0, borderBottom: 'var(--cizgi-kalin) solid ' + (on ? 'hsl(var(--primary-navy))' : 'transparent'), borderRadius: 0, background: 'transparent', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: on ? 700 : 500, color: on ? 'hsl(var(--primary-navy))' : 'hsl(var(--text-body))', whiteSpace: 'nowrap', cursor: 'pointer' }}>{b.kisa || b.ad}</button>; })}
          </nav> : <span style={{ alignSelf: 'center', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 'var(--size-caption)', color: 'hsl(var(--primary-navy))' }}>{geri ? geri.ad : ''}</span>}
        </div>
      </div>
    );
  }
  const n = typeof sigan === 'number' ? Math.max(1, Math.min(sigan, bolumler.length)) : olcuN != null ? Math.min(olcuN, bolumler.length) : bolumler.length;
  /* URN-336 (seri sayfası açılış sıçraması 0,131; ölçüm 1366, betiksiz sunucu çıktısı): ölçüm hidrasyondan sonra (useLayoutEffect) bittiği için sunucu çıktısı TÜM sekmeleri çizer; sığmayınca `flexWrap` ikinci satıra indirir (şerit 72 px), ölçüm sonrası tek satıra döner (48 px). Ölçüm bitene kadar şerit tek satırda kalır: sarma yok, taşan kırpılır, sekme düğmeleri görünmez (konum ve seri çipleri yerinde durur; sekmeler ölçümden sonra yerine gelir). `sigan` sayısı verilmişse n baştan bellidir: dokunulmaz. */
  const olcumsuz = olcuN == null && typeof sigan !== 'number';
  let gorunen = bolumler.slice(0, n), diger = bolumler.slice(n);
  if (diger.some((b) => b.id === etkin)) { const E = bolumler[ei]!; gorunen = gorunen.slice(0, -1).concat(E); diger = bolumler.filter((b) => !gorunen.includes(b)); }
  const sekme = (b: SectionRailBolum) => {
    const on = b.id === etkin;
    return <button key={b.id} type="button" aria-current={on ? 'location' : undefined} onClick={() => git(b.id)} style={{ flex: 'none', height: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', boxSizing: 'border-box', border: 0, borderBottom: 'var(--cizgi-kalin) solid ' + (on ? 'hsl(var(--primary-navy))' : 'transparent'), borderRadius: 0, background: 'transparent', color: 'hsl(var(--primary-navy))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: on ? 700 : 600, whiteSpace: 'nowrap', cursor: 'pointer', transition: 'border-color var(--hareket-hizli) var(--hareket-egri)' }}>{b.ad}</button>;
  };
  return (
    <div key="seritD" ref={kokR} style={{ position: yapiskan ? 'sticky' : 'relative', top: 'var(--kabuk-ust, 0px)', transition: 'top var(--hareket-normal) var(--hareket-egri)', zIndex: 15, minHeight: 'var(--rail-boy)', boxSizing: 'border-box', padding: 'var(--bosluk-2) 0', margin: 0, /* aralık kabukta (SiteShell serit + --kapak-ust) */ background: 'hsl(var(--surface-page))', borderBottom: 0, display: 'flex', flexWrap: olcumsuz ? 'nowrap' : 'wrap', overflow: olcumsuz ? 'hidden' : undefined, alignItems: 'center', gap: 'var(--bosluk-4) var(--bosluk-16)', fontFamily: 'var(--font-sans)', ...style }} data-vh-olcumsuz={olcumsuz ? '' : undefined}>
      {konum && !yapili ? <span ref={konumR} data-vh-konum="" style={{ flex: 'none', whiteSpace: 'nowrap', fontSize: 'var(--size-body-small)', lineHeight: 'normal' /* TSR-196 A: kırıntı satırı 18 (prototip); devralınan satır aralığı 20 veriyordu (GR-17, AR-5, MK-3) */, color: 'hsl(var(--primary-navy))' }}><style>{'[data-vh-konum] a{cursor:pointer;color:inherit}'}</style>{konum as React.ReactNode}</span> : null}
      {yapili ? (() => {
        const L = KL.length, gizli = katla === 1 ? KL.slice(1, L - 2) : katla === 2 ? KL.slice(1, L - 1) : [], gor = katla === 1 ? [0, -1, L - 2, L - 1] : katla === 2 ? [0, -1, L - 1] : [...Array(L).keys()];
        const oge = (x: SectionRailKonumOge, i: number) => i === L - 1 || !(x.href || x.onClick) ? <span key={i} aria-current={i === L - 1 ? 'page' : undefined} title={x.kisa ? x.ad : undefined}>{x.kisa || x.ad}</span> : <a key={i} href={x.href || '#'} onClick={x.onClick} title={x.kisa ? x.ad : undefined} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}><span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'calc(var(--hedef-dokunma, 44px) + 1px)', transform: 'translateY(-50%)' }}></span>{x.kisa || x.ad}</a> /* 11-06 denetim: konum yazısı 19 px, basma alanı 44 */;
        const ay = (k: number) => <span key={'a' + k} aria-hidden="true" style={{ padding: '0 var(--bosluk-6)' }}>›</span>;
        const parca: React.ReactNode[] = []; gor.forEach((i, k) => { if (k) parca.push(ay(k)); if (i === -1) parca.push(<span key="nokta" ref={kAcR} style={{ position: 'relative', display: 'inline-flex' }}><button type="button" aria-label={M('ds.konum-gizli-seviyeler')} aria-expanded={kAcik} onClick={() => setKAcik((v) => !v)} style={{ position: 'relative', minWidth: 0, height: 'var(--bosluk-28)', padding: '0 var(--bosluk-2)', border: 0, borderRadius: 'var(--radius-kucuk)', background: kAcik ? 'hsl(var(--surface-inset))' : 'transparent', font: 'inherit', color: 'inherit', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'var(--hedef-min)', height: 'var(--hedef-min)', transform: 'translate(-50%,-50%)' }}></span>…</button>{kAcik ? <nav aria-label={M('ds.konum-gizli-seviyeler')} style={{ position: 'absolute', top: 'calc(100% + var(--bosluk-8))', left: 0, zIndex: 40, minWidth: 'var(--kart-min-220)', padding: 'var(--bosluk-6)', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', boxShadow: 'var(--shadow-overlay)', display: 'flex', flexDirection: 'column' }}>{gizli.map((x, j) => <a key={j} href={x.href || '#'} onClick={(e) => { setKAcik(false); if (x.onClick) x.onClick(e); }} style={{ display: 'flex', alignItems: 'center', minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', borderRadius: 'var(--radius-kucuk)', color: 'hsl(var(--primary-navy))', textDecoration: 'none', whiteSpace: 'nowrap', cursor: 'pointer' }}>{x.ad}</a>)}</nav> : null}</span>); else parca.push(oge(KL[i]!, i)); });
        return <nav ref={konumR} data-vh-konum="" aria-label={M('tx.e_konumN')} style={{ flex: 'none', display: 'flex', alignItems: 'center', whiteSpace: 'nowrap', fontSize: 'var(--size-body-small)', lineHeight: 'normal' /* TSR-196 A: kırıntı satırı 18 (prototip); devralınan satır aralığı 20 veriyordu (GR-17, AR-5, MK-3) */, color: 'hsl(var(--primary-navy))' }}><style>{'[data-vh-konum] a{cursor:pointer;color:inherit;text-decoration:none}[data-vh-konum] a:hover{text-decoration:underline}'}</style>{parca}</nav>;
      })() : null}
      {seriler && seriler.secenekler && seriler.secenekler.length > 1 ? <div ref={sR} role="group" aria-label={seriler.etiket} style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-6)', paddingLeft: 'var(--bosluk-16)', borderLeft: 'var(--cizgi-ince) solid hsl(var(--border-hairline))' }}>{seriler.secenekler.map((s) => <Chip key={s.id} secili={s.id === seriler.secili} onClick={() => seriler.onSec && seriler.onSec(s.id)}>{s.ad}</Chip>)}</div> : null}
      <div aria-hidden="true" style={{ position: 'absolute', left: 0, top: 0, width: 0, height: 0, overflow: 'hidden' }}>{/* ölçüm kopyaları kırpılır: sayfaya yana taşma vermez (900/960'ta 11 px, #10 ölçüm) */}
      {yapili ? <div ref={kOlcR} aria-hidden="true" style={{ position: 'absolute', visibility: 'hidden', pointerEvents: 'none', left: 0, top: 0, display: 'flex', whiteSpace: 'nowrap', fontSize: 'var(--size-body-small)' }}>{KL.map((x, i) => <span key={i}>{x.kisa || x.ad}</span>)}<span style={{ padding: '0 var(--bosluk-6)' }}>›</span><span style={{ minWidth: 'var(--bosluk-28)', padding: '0 var(--bosluk-6)', boxSizing: 'border-box' }}>…</span></div> : null}
      <div ref={olcR} aria-hidden="true" style={{ position: 'absolute', visibility: 'hidden', pointerEvents: 'none', left: 0, top: 0, display: 'flex', whiteSpace: 'nowrap' }}>{bolumler.map((b) => <span key={b.id} style={{ flex: 'none', padding: '0 var(--bosluk-12)', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 700 }}>{b.ad}</span>)}<span style={{ flex: 'none', padding: '0 var(--bosluk-16)', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 600 }}>{M('ds.diger-n', { n: bolumler.length })}</span></div>
      </div>
      <nav ref={navR} aria-label={M('ds.bolumler')} style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 'var(--bosluk-4)', minWidth: 0, flex: 'none', visibility: olcumsuz ? 'hidden' : undefined }}>
        {gorunen.map(sekme)}
        {diger.length ? (
          <span ref={dAcR} style={{ position: 'relative', flex: 'none' }}>
            <button type="button" aria-expanded={acik} onClick={() => setAcik((v) => !v)} style={{ height: 'var(--hedef-min)', padding: '0 var(--bosluk-16)', border: 0, background: 'transparent', borderBottom: 'var(--cizgi-kalin) solid transparent', borderRadius: 0, color: 'hsl(var(--primary-navy))', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-body-small)', fontWeight: 600, whiteSpace: 'nowrap', cursor: 'pointer' }}>{M('ds.diger-n', { n: diger.length })}</button>
            {acik ? <div style={{ position: 'absolute', right: 0, top: 'calc(100% + var(--bosluk-6))', minWidth: 'var(--kart-min-220)', padding: 'var(--bosluk-6)', display: 'flex', flexDirection: 'column', background: 'hsl(var(--surface-card))', border: 'var(--cizgi-ince) solid hsl(var(--border-hairline))', borderRadius: 'var(--radius-kart)', boxShadow: 'var(--shadow-overlay)' }}>{diger.map((b) => <button data-ds-ozel="ozel" key={b.id} type="button" onClick={() => git(b.id)} style={{ minHeight: 'var(--hedef-min)', padding: '0 var(--bosluk-12)', border: 0, borderRadius: 'var(--radius-kucuk)', background: 'transparent', font: 'inherit', fontSize: 'var(--size-body-small)', color: 'hsl(var(--primary-navy))', textAlign: 'left', cursor: 'pointer' }}>{b.ad}</button>)}</div> : null}
          </span>
        ) : null}
      </nav>
    </div>
  );
}
