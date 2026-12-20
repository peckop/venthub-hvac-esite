'use client'
import React from 'react';

/* MedyaImg — ürün ve medya görselinin tek <img>'i (11-21 OPS ek7, onaylı). Baştan crossOrigin="anonymous" yüklenir (aynı adres bir kez, tek kip).
 * Yükleme hata verirse crossOrigin'siz düz yüklemeye döner; görsel kaybolmaz. onYuklendi(img, duz): duz=true ise piksel okunamaz (zemin varsayılan).
 * Sayaç (ölçüm): window.__vhFoto { cors, duz, hata, adres }. Logo ve arayüz simgesi (yerel SVG) bu bileşeni kullanmaz. */
/**
 * MedyaImg — ürün/medya görselinin tek <img>'i: baştan crossOrigin="anonymous", hata olursa crossOrigin'siz düz yüklemeye döner (görsel kaybolmaz).
 * PhotoStage ve doğrudan görsel çizen bütün yüzeyler bunu kullanır. Logo ve yerel arayüz simgesi kullanmaz.
 */
export interface MedyaImgProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  /** Yüklenince: img ve düz kip mi (düzse piksel okunamaz). */
  onYuklendi?: (img: HTMLImageElement, duz: boolean) => void;
}
type FotoSayac = { cors: number; duz: number; hata: number; adres: Record<string, 'cors' | 'duz' | 'hata'> };
const duzA: Record<string, 1> = {};
export function MedyaImg({ src, onYuklendi, onLoad, onError, ...rest }: MedyaImgProps) {
  const [duz, setDuz] = React.useState(() => !!(src && duzA[src]));
  const [s0, setS0] = React.useState(src);
  if (s0 !== src) { setS0(src); setDuz(!!(src && duzA[src])); }
  const say = (k: 'cors' | 'duz' | 'hata') => { try { const W = window as Window & { __vhFoto?: FotoSayac }; const S = (W.__vhFoto = W.__vhFoto || { cors: 0, duz: 0, hata: 0, adres: {} }); S[k]++; S.adres[src ?? ''] = k; } catch {} };
  /* Hidrasyondan önce biten görselin `load`/`error` olayı React bağlanmadan geçer (sahne opaklık 0'da kalırdı). Bağlanınca yalnız bir kez bakılır:
   * yüklendiyse `load` yeniden gönderilir (onLoad ve onYuklendi normal yoldan çalışır); doğal eni 0 ise kaynak yeniden verilir, sonucu (hata ya da
   * yükleme) tarayıcının gerçek olayı söyler. Sonradan kurulan <img> (src ya da kip değişimi) olayını kendisi alır. */
  const gorselR = React.useRef<HTMLImageElement>(null);
  React.useEffect(() => {
    const im = gorselR.current;
    if (!im || !im.complete) return;
    if (im.naturalWidth > 0) im.dispatchEvent(new Event('load'));
    else im.src = im.getAttribute('src') ?? '';
  }, []);
  if (!src) return null;
  return <img ref={gorselR} draggable={false} key={duz ? 'd' : 'c'} src={src} crossOrigin={duz ? undefined : 'anonymous'} {...rest}
    onLoad={(e) => { say(duz ? 'duz' : 'cors'); onYuklendi?.(e.currentTarget, duz); onLoad?.(e); }}
    onError={(e) => { if (!duz) { duzA[src] = 1; setDuz(true); } else { say('hata'); onError?.(e); } }} />;
}
