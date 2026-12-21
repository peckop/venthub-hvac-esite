'use client'

import React from 'react';
import type { FilterGroupsProps } from '../listing/ModelList';
import type { ImageViewerProps } from '../photo/ImageViewer';

/* Bağlam değer tipleri (TSR-105 Dalga 1): kabuk (SiteShell) sağlar; tüketici bileşenler (ModelRow, ProductCard, PageCover, ModelList...) buradan okur. Arşivde tipsizdi; tipler sağlayıcının verdiği ve tüketicilerin kullandığı biçimden çıkarıldı. */
/** Kıyasa eklenen ürünün tepside görünecek adı (iki dilde) ve fotoğrafı; bilmeyen çağıran vermez. */
export type KiyasBilgi = Omit<ListeyeEklenecek, 'sku'>
export interface KiyasDeger { skular: string[]; cevir: (sku: string, bilgi?: KiyasBilgi) => void }
/** Filtre bağlamı: ModelList'in kabuğa bildirdiği süzgeç (FilterGroups props'u + sayı + değer aralığı). */
export interface FiltreKaydi {
  n: number;
  gruplar: FilterGroupsProps['gruplar'];
  secili: NonNullable<FilterGroupsProps['secili']>;
  onDegis: NonNullable<FilterGroupsProps['onDegis']>;
  modeller?: FilterGroupsProps['modeller'];
  dil?: FilterGroupsProps['dil'];
  /** 11-27 TSR-57 1: değer aralığı (Filtrele çekmecesinde de listedekiyle aynı durum). */
  aralik?: React.ReactNode;
  aralikTemizle?: () => void;
  /** Aralık yazısı da değişiklik sayılır (kabuk bununla yeniden çizer). */
  araAnahtar?: string;
}
export interface FiltreDeger { ac: () => void; kaydet: (v: FiltreKaydi | null) => void }
/** Başlık bağlamı: kapak küçük foto + adı kabuğa verir (null: kapak görünür). */
export interface KucukBaslik { foto?: string; ad: string }
export type BaslikDeger = (b: KucukBaslik | null) => void;
/** Görüntü bağlamı: ac({ gorseller, baslangic, onDegis, baslik }) — ImageViewer'ın kabuk, açık ve metin dışındaki props'u. */
export type GoruntuAc = Omit<ImageViewerProps, 'acik' | 'onKapat' | 'metin'>;
export interface GoruntuDeger { ac: (o: GoruntuAc) => void }
/** Önizleme bağlamı (uzun bas): ürün satırı/kartı ya da kategori/seri kartı. Eylemler verilirse yalnız onlar çizilir. */
export interface OnizlemeOge {
  ad: string;
  alt?: string;
  marka?: string;
  kod?: string;
  sku?: string;
  foto?: string;
  gorseller?: string[];
  deger?: { v?: string | null; birim?: string };
  degerler?: Array<{ v?: string | null; birim?: string }>;
  kip?: string;
  eylemler?: Array<{ ad: string; onClick?: () => void }>;
  onEkle?: (sku: string, eylem: 'teklif' | 'sepet') => void;
  onAc?: (sku: string) => void;
}
export interface OnizlemeDeger { ac: (u: OnizlemeOge) => void }
/** Listeye eklenecek ürün: depo adı iki dilde saklar (dil değişince liste çevrilebilsin). */
export interface ListeyeEklenecek {
  sku: string;
  adlar: { tr: string | null; en: string | null };
  /** Ürün sayfası adresi, iki dilde; dil değişince liste doğru adrese gider. */
  adresler?: { tr: string | null; en: string | null };
  foto?: string;
}
/** Liste bağlamı: kabuk listedeki adedi, adet değiştirmeyi ve (depo verdiyse) eklemeyi verir. */
export interface ListeDeger {
  adet: (sku: string) => number;
  onAdet: (sku: string, adet: number) => void;
  onSil?: (sku: string) => void;
  ekle?: (urun: ListeyeEklenecek) => void;
}
/** Bildirim (tek geri al tostu). */
export interface TostIstek { metin: string; foto?: string; geri?: () => void; dinle?: boolean }
export interface ToastDeger { goster: (t: TostIstek) => void }
/** Çoklu seçim kipi. */
export interface SecimDeger { L: string[]; var: boolean; cevir: (sku: string) => void; temizle: () => void }
/** Durum çubuğu: PanelShell sağlar. */
export interface DurumCubuguDeger { yaz: (metin: string) => void; /** Tablonun 'Dar pencere: … gizlendi' notu (PanelShell sağlar; DataTable yazar). */ ek?: (yazi: string) => void }

/* Kıyas bağlamı (Ada 4 · 10-27): kabuk (SiteShell) kıyas listesini sağlar; ModelRow ve ProductCard "Kıyasla" verilmemişse buradan ekler/çıkarır. Sayfa kodu yazmaz. */
export const KiyasBaglam = React.createContext<KiyasDeger | null>(null);
/* Filtre bağlamı (10-27 · DESIGN-MENU Kart Dili Akış 3a/4c): ModelList mobil filtresini kabuğa bildirir; kabuk onu MobileTree panelinin "Filtrele" sekmesinde çizer (tek panel, iki sekme). */
export const FiltreBaglam = React.createContext<FiltreDeger | null>(null);
/* Ölçü bağlamı (10-27): kabuk mobilde true verir; kartlar (ProductCard) yoğun türe geçer — sayfa kodu yazmaz. */
export const OlcuBaglam = React.createContext(false);
/* Başlık bağlamı (Recep 10-27 mobil dil 2A + 7a): mobilde kapak yapışkan çubukların arkasına girince kapak (PageCover) küçük foto + adı kabuğa verir; kabuk header'da logonun yerinde çizer. Kapak kendi bandını çizmez (tek yer). */
export const BaslikBaglam = React.createContext<BaslikDeger | null>(null);
/* Görüntü bağlamı (10-27): tam ekran görüntüleyici (ImageViewer) kabukta, en üst katmanda çizilir — kapak perdesi gibi katmanların altında kalmaz. ac({ gorseller, baslangic, onDegis, baslik }). Kabuk yoksa bileşen kendisi çizer. */
export const GoruntuBaglam = React.createContext<GoruntuDeger | null>(null);
/* Önizleme bağlamı (uzun bas · mobil-kart-kesif 6 · 10-27): kart/satır uzun basınca kabuk önizleme panelini açar. */
export const OnizlemeBaglam = React.createContext<OnizlemeDeger | null>(null);
/* Uzun basma (Recep 10-28 · canlı): 500 ms basılı tutma → f(); kısa dokunuş etkilenmez. Durum elemanın üstünde tutulur (çizim yenilense de kaybolmaz); f() çalışınca hemen ardından gelen tık 700 ms yutulur — seçim açılıp aynı dokunuşun tıkıyla kapanmıyordu. Parmak titremesi payı 12 px. Android'in sistem uzun basması (contextmenu) da aynı tek yoldan. */
export interface UzunBasDurum { t: ReturnType<typeof setTimeout> | undefined; oldu: boolean; x: number; y: number }
export interface UzunBasTutacak {
  onTouchStart: React.TouchEventHandler<HTMLElement>;
  onTouchMove: React.TouchEventHandler<HTMLElement>;
  onTouchEnd: React.TouchEventHandler<HTMLElement>;
  onContextMenu: React.MouseEventHandler<HTMLElement>;
}
export const uzunBas = (f?: (() => void) | null): Partial<UzunBasTutacak> => { if (!f) return {};
  const D = (el: EventTarget): UzunBasDurum => { const o = el as EventTarget & { __vhUB?: UzunBasDurum }; return o.__vhUB || (o.__vhUB = { t: undefined, oldu: false, x: 0, y: 0 }); };
  const calis = (d: UzunBasDurum) => { if (d.oldu) return; clearTimeout(d.t); d.t = undefined; d.oldu = true; try { if (navigator.vibrate) navigator.vibrate(15); } catch {} const yut = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener('click', yut, true); setTimeout(() => document.removeEventListener('click', yut, true), 700); f(); };
  return {
    onTouchStart: (e: React.TouchEvent<HTMLElement>) => { const d = D(e.currentTarget), p = e.touches && e.touches[0]; d.oldu = false; d.x = p ? p.clientX : 0; d.y = p ? p.clientY : 0; clearTimeout(d.t); d.t = setTimeout(() => calis(d), 500); },
    onTouchMove: (e: React.TouchEvent<HTMLElement>) => { const d = D(e.currentTarget), p = e.touches && e.touches[0]; if (p && (Math.abs(p.clientX - d.x) > 12 || Math.abs(p.clientY - d.y) > 12)) { clearTimeout(d.t); d.t = undefined; } },
    onTouchEnd: (e: React.TouchEvent<HTMLElement>) => { const d = D(e.currentTarget); clearTimeout(d.t); d.t = undefined; if (d.oldu && e.cancelable) e.preventDefault(); },
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => { e.preventDefault(); calis(D(e.currentTarget)); },
  }; };
/* Liste bağlamı (+ → adet → ✓ · mobil-eylem-kesif 1): kabuk listedeki adedi ve adet değiştirmeyi verir. */
export const ListeBaglam = React.createContext<ListeDeger | null>(null);
/* Bildirim (tek geri al tostu · mobil-eylem-kesif 4) ve seçim (çoklu seçim kipi · mobil-eylem-kesif 3) bağlamları — kabuk sağlar. */
export const ToastBaglam = React.createContext<ToastDeger | null>(null);
export const SecimBaglam = React.createContext<SecimDeger | null>(null);
/* Yana kaydırma (10-27 · Recep: sahnede ve kartlarda parmakla değişmiyordu): son parmak konumu touchmove'da tutulur; touchend ya da touchcancel'da yön verilir (tarayıcı dikey kaydırmaya geçse de kaybolmaz). f(+1 | -1). */
export const yanaKaydir = (f: (yon: 1 | -1) => void, esik = 36) => { let x0: number | null = null, y0 = 0, xs = 0, ys = 0; const bitir = () => { if (x0 == null) return; const dx = xs - x0, dy = ys - y0; x0 = null; if (Math.abs(dx) > esik && Math.abs(dx) > Math.abs(dy) * 1.2) f(dx < 0 ? 1 : -1); }; return { onTouchStart: (e: React.TouchEvent<HTMLElement>) => { const p = e.touches[0]!; x0 = xs = p.clientX; y0 = ys = p.clientY; }, onTouchMove: (e: React.TouchEvent<HTMLElement>) => { const p = e.touches[0]!; xs = p.clientX; ys = p.clientY; }, onTouchEnd: bitir, onTouchCancel: bitir }; };

/* Uçuş hedefi (Recep 10-27 · mobil dil 11e): ürün fotoğrafının uçacağı yer tek kuralla bulunur. ad verilirse önce o adı taşıyan görünür header öğesi (masaüstü grup şeridi), yoksa [data-vh-ucus-hedef=yedek] (mobil alt çubuk: "urunler" ya da "teklif"). Bulunamazsa null. */
export const ucusHedefi = (ad?: string | null, yedek?: string | null): DOMRect | null => { if (typeof document === 'undefined') return null; const gor = (x: Element) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight; };
  if (ad) { const h = [...document.querySelectorAll<HTMLElement>('a,button')].find((x) => (x.innerText || '').trim() === ad && gor(x) && x.getBoundingClientRect().top < 200); if (h) return (h.querySelector('img,svg') || h).getBoundingClientRect(); }
  const y = yedek && [...document.querySelectorAll('[data-vh-ucus-hedef="' + yedek + '"]')].find(gor); return y ? (y.querySelector('img,svg') || y).getBoundingClientRect() : null; };
/* Listeye uçan ürün (11e): foto kaynaktan hedefe küçülerek uçar (560 ms); hedef kısa bir zıplar. Hareketi azalt açıksa yarı sürede. */
/* 11-24 Recep ('resim küçülerek haznesine gitsin', her ekleme yeri): düğmeden yukarı doğru en yakın görünür fotoğraf; yoksa sayfanın ana ürün fotoğrafı (main içindeki ilk büyük görsel). Tek yer: bütün ekleme düğmeleri bunu çağırır. */
export const ucurBul = (b?: Element | null, foto?: string | null) => { try { let src = foto, kay: Element | null | undefined = b; if (!src && b) { let k = b.parentElement; for (let d = 0; k && d < 6 && !src; d++, k = k.parentElement) { const im = k.querySelector('img'); if (im && im.src && im.getBoundingClientRect().width > 30) { src = im.currentSrc || im.src; kay = im; } } } if (!src && typeof document !== 'undefined') { const im = [...document.querySelectorAll<HTMLImageElement>('main img, [data-vh-icerik] img')].find((x) => { const r = x.getBoundingClientRect(); return r.width > 120 && r.bottom > 0 && r.top < innerHeight; }) || [...document.querySelectorAll<HTMLImageElement>('main img, [data-vh-icerik] img')].find((x) => x.getBoundingClientRect().width > 120); if (im) { src = im.currentSrc || im.src; kay = b || im; } } if (src) ucur(src, kay); } catch {} };
export const ucur = (foto?: string | null, kaynak?: Element | DOMRect | null, yedek = 'teklif') => { try { if (!foto || !kaynak || typeof document === 'undefined') return; const az = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; /* Recep 10-28: pil tasarrufunda da uçar, yarı sürede ve düz yolda */ const t = ucusHedefi(null, yedek); if (!t) return; const r = 'getBoundingClientRect' in kaynak ? kaynak.getBoundingClientRect() : kaynak, w = Math.min(120, Math.max(48, r.width)), h = w;
  const k = document.createElement('div'); Object.assign(k.style, { position: 'fixed', left: (r.left + r.width / 2 - w / 2) + 'px', top: (r.top + r.height / 2 - h / 2) + 'px', width: w + 'px', height: h + 'px', background: 'url(' + foto + ') center / contain no-repeat', zIndex: 9999, pointerEvents: 'none' }); document.body.appendChild(k);
  const dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height / 2), s = Math.max(t.width, t.height) / w;
  const a = k.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: 'translate(' + dx * 0.45 + 'px,' + (dy * 0.45 - 60) + 'px) scale(.7)', opacity: 1, offset: 0.45 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')', opacity: 0.3 }], { duration: az ? 280 : 560, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
  a.onfinish = () => { k.remove(); const el = [...document.querySelectorAll<HTMLElement>('[data-vh-ucus-hedef="' + yedek + '"]')][0]; if (el && el.animate) el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); }; } catch {} };

/* Baş harf (Recep 10-28): giriş yapan kullanıcının adından iki harf — header hesap simgesi ve alt çubuk aynı kuraldan. "Recep Kaya" → RK · tek ad → RE · e-posta → ilk harf. */
export const basHarf = (ad?: unknown): string => { const s = String(ad || '').trim(); if (!s) return ''; if (s.includes('@')) return s.charAt(0).toLocaleUpperCase('tr-TR'); const p = s.split(/\s+/).filter(Boolean); return (p.length > 1 ? p[0]!.charAt(0) + p[p.length - 1]!.charAt(0) : p[0]!.slice(0, 2)).toLocaleUpperCase('tr-TR'); };

/* Kaydırma kilidi (Recep 10-30 iPhone "kilitlendi"): pencereler (Panel, FullMenu…) üst üste açılıp ters sırayla kapansa da kilit sayaçla tutulur; son pencere kapanınca sayfa mutlaka açılır. */
let kilitN = 0, kilitEski = '';
export const kaydirmaKilit = () => { if (typeof document === 'undefined') return () => {}; if (kilitN === 0) { kilitEski = document.body.style.overflow; document.body.style.overflow = 'hidden'; } kilitN++; let bitti = false; return () => { if (bitti) return; bitti = true; kilitN = Math.max(0, kilitN - 1); if (kilitN === 0) document.body.style.overflow = kilitEski === 'hidden' ? '' : kilitEski; }; };
/* Durum çubuğu (11-13 · kabuk kararı 5b): PanelShell sağlar ({ yaz(metin) }); liste araç çubuğu kayıt sayısını buraya yazar, kendi satırında göstermez. Kabuk dışında (null) eski yerinde kalır. */
export const DurumCubuguBaglam = React.createContext<DurumCubuguDeger | null>(null);
