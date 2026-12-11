'use client';

import React from 'react';

/**
 * PanoOzet · Pano özet satırı — DataTable Pano görünümünün üst satırı (açık teklif, kazanma oranı, ortalama kâr, süresi dolacak, cevapsız).
 * onClick verilen öğe düğme (hızlı süzgeç; secili: basılı); uyari: değer kırmızı. Sayfa PanelShell baslikEk ile başlık satırına verebilir.
 */
export interface PanoOzetOge { ad: string; deger: string; uyari?: boolean; secili?: boolean; ipucu?: string; onClick?: () => void }
export interface PanoOzetProps { ozet?: PanoOzetOge[]; /** 11-30 d-8: ozet boşsa durum payı çubuğu (oran %; renk data-durum, tokens/pano.css). */ pay?: Array<{ id: string; oran: number; ipucu?: string; /** f-64: verilirse çubuğun altında açıklama satırı (nokta · ad · deger). */ ad?: string; deger?: string }>; payAd?: string }


/* PanoOzet · Pano özet satırı (11-30 d-7). Teklif panosunun üst satırı: "Ad: değer" öğeleri; onClick verilen öğe düğme (hızlı süzgeç), uyari değeri kırmızı. Stil tokens/pano.css (vh-pano-ozet). Pano bunu kendi üstünde çizer; sayfa PanelShell baslikEk ile başlık satırına da verebilir (dar pencerede alta iner). */
export function PanoOzet({ ozet = [], pay = [], payAd }: PanoOzetProps) {
  if (!ozet.length && !pay.length) return null;
  if (!ozet.length) { const cubuk = <div className="vh-pano-pay" role="img" aria-label={payAd || ''} data-pano-pay="">{pay.map((p) => <span key={p.id} data-durum={p.id} title={p.ipucu} style={{ width: p.oran + '%' } /* çalışma anı: tutar payı */}></span>)}</div> /* 11-30 d-8: durum payı çubuğu (Pano ve Tablo aynı parça) */;
    /* f-64 (görünüş turu 7j, Tahsilat yaşlandırma): pay öğesi ad verirse çubuğun altında açıklama satırı (renk noktası · ad · değer) */
    if (!pay.some((p) => p.ad)) return cubuk;
    return <div className="vh-pano-pay-kap">{cubuk}<ul className="vh-pano-pay-etiket">{pay.filter((p) => p.ad).map((p) => <li key={p.id}><span data-durum={p.id} aria-hidden="true"></span>{p.ad}{p.deger ? <strong>{p.deger}</strong> : null}</li>)}</ul></div>; }
  return (
    <div className="vh-pano-ozet" data-pano-ozet="">
      {ozet.map((o, i) => (o.onClick
        ? <button key={i} type="button" className="vh-pano-o" data-uyari={o.uyari ? '' : undefined} aria-pressed={o.secili ? 'true' : 'false'} title={o.ipucu || undefined} onClick={o.onClick}>{o.ad}: <strong>{o.deger}</strong></button>
        : <span key={i} className="vh-pano-o" title={o.ipucu || undefined}>{o.ad}: <strong>{o.deger}</strong></span>))}
    </div>
  );
}
