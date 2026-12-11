'use client'

import React from 'react';
import { PhotoDots } from '../photo/PhotoDots';

/* CardCarousel · Kaydırmalı pencere (Recep 10-27): kart dizisi. Mobilde yana kayan pencere — her kart genişliğin %84'ü, yanındaki kartın ucu görünür (kaydırılabildiği belli),
 * tek tek oturur (scroll-snap), altta noktalar (PhotoDots; basınca o karta gider). Masaüstünde `sutun` sütunlu ızgara. Kaydırma çubuğu çizilmez.
 * Kartlar children olarak verilir (tek dizi ya da şablon döngüsü). Sarmalayıcılar display:contents: ızgara öğesi kartın kendisi olur, kaç sarmalayıcı gelirse gelsin (doğrulama 10-27: döngü tek çocuk geliyordu, 3 kart tek sütuna sıkışıyordu). */
export interface CardCarouselProps {
  children?: React.ReactNode;
  mobil?: boolean;
  /** Masaüstü sütun sayısı. Varsayılan 3. */
  sutun?: number;
  /** Mobilde kart genişliği. Varsayılan '84%'. */
  genislik?: string;
  /** Kart aralığı (CSS ölçüsü, token). Varsayılan var(--bosluk-12). */
  aralik?: string;
  /** Liste adı (aria-label). */
  etiket?: string;
  /** Arayüz sözcükleri (noktaların etiketleri). */
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}

export function CardCarousel({ children, mobil = false, sutun = 3, genislik = '84%', aralik = 'var(--bosluk-12)', etiket, metin, style }: CardCarouselProps) {
  const kR = React.useRef<HTMLDivElement>(null), [gi, setGi] = React.useState(0), [n, setN] = React.useState(0);
  const ogeler = React.useCallback(function topla(): HTMLElement[] { const el = kR.current; if (!el) return []; const L: HTMLElement[] = []; const gez = (x: Element) => { [...x.children].forEach((c) => { if (c.tagName === 'STYLE') return; if (getComputedStyle(c).display === 'contents') gez(c); else L.push(c as HTMLElement); }); }; gez(el); const k0 = L[0]; if (L.length === 1 && k0 && k0.children.length > 1 && k0 !== el) { k0.style.display = 'contents'; return topla(); } /* döngü gerçek bir sarmalayıcı verirse o da şeffaf olur */ return L; }, []);
  React.useLayoutEffect(() => { queueMicrotask(() => setN(ogeler().length)); }, [ogeler, children, mobil, sutun]);
  React.useEffect(() => { const el = kR.current; if (!el || !mobil) return; const f = () => { const L = ogeler(); if (!L.length) return; const b = el.getBoundingClientRect().left; let en = 0, ed = Infinity; L.forEach((k, i) => { const d = Math.abs(k.getBoundingClientRect().left - b - parseFloat(getComputedStyle(el).paddingLeft || '0')); if (d < ed) { ed = d; en = i; } }); setGi(en); }; el.addEventListener('scroll', f, { passive: true }); return () => el.removeEventListener('scroll', f); }, [mobil, n, ogeler]);
  const git = (i: number) => { const el = kR.current, k = ogeler()[i]; if (el && k) el.scrollTo({ left: el.scrollLeft + k.getBoundingClientRect().left - el.getBoundingClientRect().left - parseFloat(getComputedStyle(el).paddingLeft || '0'), behavior: 'smooth' }); setGi(i); };
  const ic = <div style={{ display: 'contents' }}>{children}</div>;
  if (!mobil) return <div ref={kR} data-vh-pencere-izgara="" role="list" aria-label={etiket} style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(' + sutun + ',minmax(0,1fr))', gap: aralik, alignItems: 'stretch', ...style }}><style>{'[data-vh-pencere-izgara] > * > *{min-width:0}'}</style>{ic}</div>;
  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--bosluk-4)', minWidth: 0, ...style }}>
      <div ref={kR} data-vh-pencere="" role="list" aria-label={etiket} style={{ alignSelf: 'stretch', display: 'grid', gridAutoFlow: 'column', gridAutoColumns: genislik, gap: aralik, alignItems: 'stretch', overflowX: 'auto', overflowY: 'hidden', scrollSnapType: 'x mandatory', scrollPaddingInline: 'var(--space-page-mobile)', margin: '0 calc(-1 * var(--space-page-mobile))', padding: 'var(--cizgi-kalin) var(--space-page-mobile) var(--bosluk-4)', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', overscrollBehaviorX: 'contain' } as React.CSSProperties}>
        <style>{'[data-vh-pencere]::-webkit-scrollbar{display:none}[data-vh-pencere] > * > *{min-width:0;scroll-snap-align:start}'}</style>
        {ic}
      </div>
      {n > 1 ? <PhotoDots adet={n} secili={gi} onSec={git} metin={metin} /> : null}
    </div>
  );
}
