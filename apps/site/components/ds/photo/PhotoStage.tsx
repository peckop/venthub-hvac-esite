'use client'
import React from 'react';
import { MedyaImg } from './MedyaImg';

/* PhotoStage — ürün fotoğrafı sahnesi (foto-ve-kart-kurali-2026-10-23 §1 · Foto Dili Akış 1–5).
 * Zemin --foto-sahne-zemin (inset → page). Sayfa fotoğrafın zeminini kendisi okur (sol üst piksel, CORS ile):
 * zeminsiz → --shadow-foto (küçükte --shadow-foto-kucuk); beyaz zeminli → mix-blend-mode multiply, gölge yok. Dosyaya dokunulmaz.
 * Boy (Seviye 2 kararı 10-26): satir 60 · kart 4:3 oran · kapak 320 (mobil 220; seri kapağı da bu) · urun 400 (mobil 300). Önceki: kart 160–200 sabit · kapak 300 · seri 360.
 * Zemin: canlıda veriden gelir (foto.zemin: 'beyaz' | 'seffaf' → zemin prop). 'otomatik' yalnız veri yokken tarayıcıda okur (geçiş). Mobil: urun/buyuk 300 (ProductCover); PageCover mobilde 220 verir (yukseklik verilince 300'e çekilmez). Köşe: kart içi 12, satırda 10, kapakta 0;
 * mobilde kapak zemini yalnız fotoğrafın arkasında, fotoğraf alanı köşesi 16 (DESIGN-MENU denetim 10-23 madde 5).
 * Fotoğraf yoksa null (K7). <img> kutuyu doldurur (width/height 100% + maxWidth/maxHeight, object-fit contain): lazy yükleme gerçek bir dikdörtgen görür;
 *   boyutu görselden gelen 0×0 kutuda tarayıcı yüklemeyi hiç başlatmıyordu (satır foto, ProductMap, ModelRow).
 * Fotoğraf noktalarında (PhotoDots) kart ve kapak görselleri de bu yüzden boş kalmaz.
 * src değişince zemin kararı hemen o görselin okunmuş değerine döner (yoksa undefined); karar yokken görsel görünmez (yer tutar), 120 ms ile belirir.
 * 11-21: tek istek, baştan crossOrigin; hata → düz yükleme, zemin varsayılan. Okuma başarısızsa (CORS, canvas) multiply varsayılır: zeminsizde etkisiz, beyaz zeminlide doğru — beyaz kutu kalmaz (iş emri #5 madde 3). */
/**
 * PhotoStage — her yerde aynı ürün fotoğrafı sahnesi: açık petrol zemin (inset → page), fotoğrafın zeminini okuyarak
 * zeminsiz → gölge, beyaz zeminli → multiply. Boy kademesi: satir 60 · kart 160–200 · kapak 300 · seri/urun 360 (mobil 300) · buyuk 400.
 * Kaynak: foto-ve-kart-kurali-2026-10-23 §1, Foto Dili Akış 1–5. Fotoğraf yoksa çizilmez.
 */
export interface PhotoStageProps extends Omit<React.ComponentPropsWithoutRef<'div'>, 'children' | 'style'> {
  src?: string | null;
  /** Fotoğraf yoksa aynı boyda boş sahne çiz (satır listelerinde hiza bozulmasın). Varsayılan: çizilmez. */
  bos?: boolean;
  /** Fotoğraf kutuyu tam doldurur (kenar payı yok). Varsayılan: %86 × %90 pay. Kutulu kapakta (PageCover kutulu). */
  doldur?: boolean;
  alt?: string;
  boy?: 'satir' | 'kart' | 'kapak' | 'seri' | 'urun' | 'buyuk';
  /** Boyu ezmek için (px sayı ya da CSS değeri), ör. kart 160/200. */
  yukseklik?: number | string;
  genislik?: string;
  /** otomatik: sol üst pikselden okunur (görsel CORS izni gerekir; okunamazsa zeminsiz sayılır). */
  zemin?: 'otomatik' | 'zeminsiz' | 'beyaz' | 'dolu';
  /** Kapakta zemin dış kaptan geliyorsa false. */
  sahneZemini?: boolean;
  /** seri/urun/buyuk boyunu 300'e indirir. */
  mobil?: boolean;
  kose?: string;
  /** Ekranın altında kalan sıralı kartlar: yükleme tembel (ALT-454; aksi halde ilk HTML her kart için görsel ön yüklemesi koyar). Varsayılan: false. */
  tembel?: boolean;
  /** Sahnenin üstüne konumlanan öğeler (oklar, sayaç). Fotoğrafa rozet bindirilmez (istisna FamilyCard). */
  children?: React.ReactNode;
  /** Parmakla yatay kaydırma: +1 sonraki, -1 önceki fotoğraf (galeri). */
  onKaydir?: (yon: 1 | -1) => void;
  style?: React.CSSProperties;
}
type Boy = NonNullable<PhotoStageProps['boy']>;
type Zemin = boolean | 'dolu' | undefined;
type Surukle = { x: number; y: number; id: number; oynadi: boolean; yut?: boolean };
/* Seviye 2 kararı 10-26: dört kademe. satir 60 sabit · kart 4:3 oran (yükseklik yok) · kapak 320 / mobil 220 (seri = kapak) · urun 400 / mobil 300. */
const BOY: Record<Boy, number | null> = { satir: 60, kart: null, kapak: 320, seri: 320, urun: 400, buyuk: 400 };
const BOY_MOBIL: Partial<Record<Boy, number>> = { kapak: 220, seri: 220, urun: 300, buyuk: 300 };
const KOSE: Record<Boy, string> = { satir: 'var(--bosluk-10)', kart: 'var(--radius-kucuk)', kapak: '0', seri: '0', urun: '0', buyuk: '0' };
const okunan: Record<string, Zemin> = {};
export function PhotoStage({ src, doldur = false, bos = false, alt = '', boy = 'kart', yukseklik, genislik, zemin = 'otomatik', sahneZemini = true, mobil = false, kose, tembel = false, onKaydir, children, style, ...rest }: PhotoStageProps) {
  /* Parmakla kaydırma (Recep 10-27): yatay 40 px'ten uzun ve dikeyden baskın hareket → onKaydir(+1 sonraki / -1 önceki). Dikey kaydırma sayfaya kalır. */
  const dR = React.useRef<Surukle | null>(null);
  /* 11-23 (Recep: 'fotoğrafın üstünde kaydırılamıyor, yalnız büyük görüntüde'): dokunma + fare + kalem tek yol (Pointer Events); önizlemede fareyle sürükleme de çalışır. Sürükleme olduysa ardından gelen tıklama (büyük görüntüyü açan) yutulur. Dokunmada pointercancel gelirse (tarayıcı dikey kaydırmayı aldı) geçiş olmaz. */
  const dokun: React.HTMLAttributes<HTMLDivElement> = onKaydir ? { onPointerDown: (e) => { if (e.button > 0) return; dR.current = { x: e.clientX, y: e.clientY, id: e.pointerId, oynadi: false }; }, onPointerMove: (e) => { const d = dR.current; if (d && d.id === e.pointerId && Math.abs(e.clientX - d.x) > 8) d.oynadi = true; }, onPointerUp: (e) => { const d = dR.current; if (!d || d.id !== e.pointerId) return; const ax = e.clientX - d.x, ay = e.clientY - d.y; if (Math.abs(ax) > 40 && Math.abs(ax) > Math.abs(ay) * 1.5) { onKaydir(ax < 0 ? 1 : -1); d.yut = true; } else if (!d.oynadi) dR.current = null; }, onPointerCancel: () => { dR.current = null; }, onClickCapture: (e) => { const d = dR.current; dR.current = null; if (d && (d.yut || d.oynadi)) { e.stopPropagation(); e.preventDefault(); } }, onDragStart: (e) => e.preventDefault() } : {};
  const [oto, setOto] = React.useState<Zemin>(src ? okunan[src] : undefined);
  const [oSrc, setOSrc] = React.useState(src);
  if (oSrc !== src) { setOSrc(src); setOto(src ? okunan[src] : undefined); }
  /* 11-21 OPS ek7 (onaylı): tek istek — görsel MedyaImg ile baştan crossOrigin yüklenir, zemin aynı görselden okunur; düz kipe dönerse zemin varsayılan (multiply). */
  const anahtar = src ?? '';
  const yuklendi = (im: HTMLImageElement, duz: boolean) => { if (okunan[anahtar] !== undefined) { setOto(okunan[anahtar]); return; } if (duz || zemin !== 'otomatik') { okunan[anahtar] = true; setOto(true); return; } let z: Zemin = true; try { const c = document.createElement('canvas'); c.width = 4; c.height = 4; const x = c.getContext('2d'); if (!x) throw new Error('canvas'); x.drawImage(im, 0, 0, 4, 4, 0, 0, 4, 4); const d = x.getImageData(1, 1, 1, 1).data; z = (d[3] ?? 0) <= 200 ? false : ((d[0] ?? 0) + (d[1] ?? 0) + (d[2] ?? 0)) / 3 >= 236 ? true : 'dolu'; } catch { z = true; } okunan[anahtar] = z; setOto(z); };
  if (!src) return bos ? <span aria-hidden="true" style={{ display: 'block', flex: 'none', width: genislik || '100%', height: typeof yukseklik === 'number' ? yukseklik + 'px' : (yukseklik || 'var(--foto-' + boy + ', 160px)'), borderRadius: kose || 'var(--bosluk-10)', background: 'var(--foto-sahne-zemin)', ...style }}></span> : null /* 11-07 bos: fotoğraf yoksa aynı boyda boş sahne (Aile, Tür şeridi) */;
  /* Üç zemin (Seviye 2 kararı 10-26, veride foto.zemin): seffaf → gölgeli · beyaz → sahneye karışır (multiply) · dolu (kendi gri/renkli fonu) → şimdilik beyaz gibi multiply (v3 ile aynı). */
  const dolu = zemin === 'dolu' || (zemin === 'otomatik' && oto === 'dolu');
  const beyaz = zemin === 'beyaz' || dolu || (zemin === 'otomatik' && oto === true); /* dolu da v3'teki gibi multiply (Recep 10-26: v3 davranışına dönüldü) */
  const bekle = zemin === 'otomatik' && oto === undefined;
  const kucuk = boy === 'satir';
  const oran = boy === 'kart' && yukseklik == null;
  const h = yukseklik ?? (mobil && BOY_MOBIL[boy] != null ? BOY_MOBIL[boy] : BOY[boy]) ?? 180;
  const kapakBoy = boy === 'kapak' || boy === 'seri' || boy === 'urun' || boy === 'buyuk';
  const k = kose ?? (mobil && kapakBoy ? 'var(--radius-kart)' : KOSE[boy] ?? 'var(--radius-kucuk)');
  return (
    <div {...dokun} style={{ touchAction: onKaydir ? 'pan-y' : undefined, position: 'relative', height: oran ? undefined : (typeof h === 'number' ? h + 'px' : h), aspectRatio: oran ? '4 / 3' : undefined, width: genislik ?? (kucuk ? '72px' : '100%'), flex: kucuk ? 'none' : undefined, boxSizing: 'border-box', borderRadius: k, background: sahneZemini ? 'var(--foto-sahne-zemin)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', ...style }} {...rest}>
      <MedyaImg src={src} onYuklendi={yuklendi} onError={() => { if (okunan[anahtar] === undefined) okunan[anahtar] = true; setOto(true); }} alt={alt ?? ''} width={typeof h === 'number' ? Math.round(h * 4 / 3) : 400} height={typeof h === 'number' ? h : 300} decoding="async" loading={kucuk || tembel ? 'lazy' : 'eager'} style={{ width: '100%', height: '100%', maxWidth: doldur ? '100%' : kucuk ? '84%' : boy === 'kart' ? '80%' : '86%', maxHeight: doldur ? '100%' : kucuk ? '84%' : '90%' /* doldur (11-07): kenar payı yok — kutulu kapak (Seri/Ürün) */, objectFit: 'contain', objectPosition: 'center', opacity: bekle ? 0 : 1, transition: 'opacity 120ms var(--hareket-egri)', mixBlendMode: beyaz ? 'multiply' : 'normal', filter: beyaz || dolu ? 'none' : kucuk ? 'var(--shadow-foto-kucuk)' : 'var(--shadow-foto)' }} />
      {children}
    </div>
  );
}
