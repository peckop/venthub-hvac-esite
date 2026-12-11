'use client';

import React from 'react';
import { Button } from '../button/Button';
import type { ListeDeger } from '../shell/KiyasBaglam';

/* AdetHap · listedeki ürünün adet hapı (11-23 OPS dış göz 6: kart ve model satırı aynı parça). Dolu hap "✓ n" → basınca Azalt/Artır açılır; adet 1'de çöp (çıkar). Kapanma 2,2 sn (çağıran). */
export interface AdetHapProps {
  urun: { sku: string; ad: string };
  kip?: string;
  M: (k: string, v?: Record<string, string | number>) => string;
  LB: ListeDeger | null;
  acik?: boolean;
  onGoster: () => void;
  onKapat?: () => void;
  dur?: (e: React.SyntheticEvent) => void;
}
export function AdetHap({ urun, kip, M, LB, acik, onGoster, onKapat, dur = (e) => e && e.stopPropagation && e.stopPropagation() }: AdetHapProps) {
  if (!LB || !urun) return null;
  const adetGoster = onGoster;
  if (acik) return (<span onClick={dur} style={{ display: 'inline-flex', alignItems: 'center', height: 'var(--kontrol-36)', borderRadius: 'var(--bosluk-18)', background: 'hsl(var(--primary-navy))', color: 'hsl(var(--text-on-dark))', fontWeight: 700 }}>{(() => { const bir = LB.adet(urun.sku) <= 1; /* Recep 10-27: adet 1'de − yerine çöp → listeden çıkar (iptal); geri alma tostu kabukta */ return <Button tur="ikon" type="button" aria-label={(bir ? M(kip === 'satis' ? 't.sepetten-cikar' : 't.listeden-cikar') /* 11-21 OPS ek7 3: dil kipe göre (çekmeceyle aynı) */ : M('t.adedi-azalt')) + ' · ' + urun.ad /* 11-21 OPS ek5 13: ürün adıyla (kartlar arasında ayırt edilsin) */} onClick={(e) => { dur(e); if (bir) { if (LB.onSil) LB.onSil(urun.sku); onKapat?.() /* 11-23 OPS tur2 1: çağıranın durumu çağıranda kapanır (listede tanımsızdı) */; return; } LB.onAdet(urun.sku, LB.adet(urun.sku) - 1); adetGoster(); }} style={{ position: 'relative', width: '34px', height: 'var(--kontrol-36)', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 'var(--size-simge-yazi)', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'max(100%, var(--hedef-min))', height: 'max(100%, var(--hedef-min))', transform: 'translate(-50%,-50%)' }}></span>{bir ? <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" style={{ stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5.5M14 11v5.5"></path></svg> : '−'}</Button>; })()}<span style={{ minWidth: 'var(--bosluk-18)', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{LB.adet(urun.sku)}</span><Button tur="ikon" type="button" aria-label={M('t.adedi-artir') + ' · ' + urun.ad} onClick={(e) => { dur(e); LB.onAdet(urun.sku, LB.adet(urun.sku) + 1); adetGoster(); }} style={{ position: 'relative', width: '34px', height: 'var(--kontrol-36)', border: 0, background: 'transparent', color: 'inherit', font: 'inherit', fontSize: 'var(--size-simge-yazi)', cursor: 'pointer' }}><span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'max(100%, var(--hedef-min))', height: 'max(100%, var(--hedef-min))', transform: 'translate(-50%,-50%)' }}></span>+</Button></span>);
  if (LB.adet(urun.sku) > 0) return (<button type="button" aria-expanded="false" aria-label={M('ds.teklif-adet-et') + ' · ' + urun.ad} title={M('ds.teklif-adet-et')} onClick={(e) => { dur(e); adetGoster(); }} /* 11-21 OPS ek7 2: dolu hap basınca Azalt/Artır açılır (ek4'teki 'basınca çıkar' kaldırıldı); çıkarma açılan hapta, adet 1'de çöp */ style={{ position: 'relative', height: 'var(--kontrol-36)', padding: '0 var(--bosluk-12)', border: 0, borderRadius: 'var(--bosluk-18)', background: 'hsl(var(--brand-cyan-ink))', color: 'hsl(var(--text-on-dark))', font: 'inherit', fontSize: 'var(--size-caption)', fontWeight: 700, cursor: 'pointer', fontVariantNumeric: 'tabular-nums' }}><span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: '50%', width: 'max(100%, var(--hedef-min))', height: 'max(100%, var(--hedef-min))', transform: 'translate(-50%,-50%)' }}></span>{'✓ ' + LB.adet(urun.sku)}</button>);
  return null;
}
