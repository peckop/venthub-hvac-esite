'use client'

import React from 'react';

/* Rozet (kılavuz G): tıklanmaz, oval, büyük harf (lang="tr"), 12.5 px 600, 0.06em. Üç sınıf:
 *  nesnel — ürünün taşıdığı belge/değer (IP54, ErP): --p2-tint + --text-body
 *  hukum  — sistemin sözü (Önerilen): petrol + beyaz (8.94)
 *  soluk  — veri yok / edilgen (Arşiv): --surface-inset + --text-muted (5.19)
 *  tehlike — süresi geçmiş iş (Gecikti): --status-danger kenar ve yazı (5.9)
 * Kiremit rozette yok. Marka ve ürün adı rozete yazılmaz (büyük harfe çevrilmez). */
type Sinif = 'nesnel' | 'hukum' | 'soluk' | 'tehlike'
/* Seviye 2 kararı 10-26: zeminsiz, ince çerçeveli, çipten küçük (çip basılır, rozet basılmaz — gözle ayrılsın). [kenar, yazı] */
const SINIF: Record<Sinif, readonly [string, string]> = {
  nesnel: ['--border-control', '--text-body'],
  hukum: ['--primary-navy', '--primary-navy'],
  soluk: ['--border-hairline', '--text-muted'],
  tehlike: ['--status-danger', '--status-danger'] /* 11-26 TASARIM G10: gecikmiş iş (Gecikti); kırmızı yazı ve kenar, zemin yok (beyazla 5.9) */
};
/* 11-29 G2b (görsel 02): panelin yeni görünümünde dolu hap [zemin, yazı]; site 10-26 kararıyla aynı kalır. Kontrast: petrol+beyaz 9.6 · kırmızı+beyaz ≥ 4.5 */
const HAP: Record<Sinif, readonly [string, string]> = { nesnel: ['--p2-tint', '--text-strong'], hukum: ['--primary-navy', '--text-on-dark'], soluk: ['--surface-inset', '--text-body'], tehlike: ['--status-danger', '--text-on-dark'] };
/* 11-30 d-10: durum hapı (panel yeni görünüm) — belge durumuna göre dolu renk; renk tokens/pano.css --pano-renk-* (Pano sütunu, pay çubuğu ile aynı). Yazı rengi zemine göre (kontrast ≥ 4.5: sarı ve gri zeminde koyu yazı). Durum adı rozette yazar; renk tek başına anlam taşımaz. */
const DURUM_HAP = ['talep', 'taslak', 'onay_bekliyor', 'gonderildi', 'kabul', 'kismi_siparis', 'siparise_dondu', 'is_emrine_dondu', 'kayip', 'iptal', 'suresi_doldu', 'eski_surum'] /* 12-03 OPS-540: renk tokens/durum-renk.css [data-durum] → --d / --d-yazi (tek kaynak; eşleme VHBelge.DURUM_RENK) · VRP-6 (OPS 12-10): is_emrine_dondu — teklif iş emrine döndü, siparise_dondu ile aynı anlam (teklif sonraki işe geçti), aynı ton --durum-siparis; yeni ton yok */;

/** Arşivdeki `...rest` kalıbı: rozet öğesine geçen ek öznitelikler. */
type BadgeEk = Omit<React.HTMLAttributes<HTMLSpanElement>, 'style' | 'children'>

export interface BadgeProps extends BadgeEk {
  children: React.ReactNode;
  /** nesnel: belge/değer (IP54) · hukum: sistemin sözü (Önerilen) · soluk: veri yok/edilgen (Arşiv) · tehlike: süresi geçmiş iş (Gecikti, kırmızı). */
  sinif?: Sinif;
  /** 11-30 d-10: belge durumu (taslak, onay_bekliyor, gonderildi, kabul, kismi_siparis, siparise_dondu, kayip, iptal, suresi_doldu) — panelin yeni görünümünde dolu renkli hap (Pano ile aynı renkler). */
  durum?: string;
  /** Büyük harfe dönüşen öğelerin dili (lang): 'TR' → tr (İ), 'EN' → en (I). Varsayılan 'TR'. */
  dil?: 'TR' | 'EN';
  /** TSR-304d: `otomatik` (varsayılan: panelin yeni görünümünde dolu hap, başka yerde ince kenarlı çip) ya da `cerceve` (her yerde ince kenarlı şeffaf çip: prototip Talepler durum çipi, 1 px kenar, radius-kucuk, dolgu 2/8, 13/600, satır 1,2). */
  gorunum?: 'otomatik' | 'cerceve';
  style?: React.CSSProperties;
}

/* TSR-268: panelin yeni görünümü (dolu hap) istemcide data-gorsel="2" ve [data-panel-shell] ile seçilir. Render sırasında document okumak sunucu çıktısı
 * (zeminsiz) ile ilk istemci çıktısını ayırıyor, hidrasyon uyarısı veriyordu. useSyncExternalStore hidrasyonda sunucu anlık görüntüsünü (false) kullanır,
 * sonra gerçek değere geçer; data-gorsel sonradan değişirse de rozet güncellenir. */
function hapAnlik(): boolean {
  return document.documentElement.dataset.gorsel === '2' && document.querySelector('[data-panel-shell]') !== null;
}
function hapSunucu(): boolean {
  return false;
}
function hapAbone(bildir: () => void): () => void {
  const gozlem = new MutationObserver(bildir);
  gozlem.observe(document.documentElement, { attributes: true, attributeFilter: ['data-gorsel'] });
  return () => gozlem.disconnect();
}

export function Badge({ children, sinif = 'nesnel', durum, dil = 'TR', gorunum = 'otomatik', style, ...rest }: BadgeProps) {
  const [z, m] = SINIF[sinif] || SINIF.nesnel;
  const hapGorunumu = React.useSyncExternalStore(hapAbone, hapAnlik, hapSunucu) && gorunum !== 'cerceve';
  const hap = hapGorunumu ? HAP[SINIF[sinif] ? sinif : 'nesnel'] : null;
  return (
    <span lang={dil === 'EN' ? 'en' : 'tr'} data-rozet={SINIF[sinif] ? sinif : 'nesnel'} /* 11-29 G2b: panelin yeni görünümü rozeti dolu hap çizer (tokens/panel.css); site aynı kalır */ style={{ display: 'inline-flex', alignItems: 'center', background: 'transparent', border: 'var(--cizgi-ince) solid hsl(var(' + z + '))', color: 'hsl(var(' + m + '))', borderRadius: 'var(--radius-kucuk)', padding: 'var(--bosluk-2) var(--bosluk-8)', boxSizing: 'border-box', fontFamily: 'var(--font-sans)', fontSize: 'var(--size-overline)' /* TSR-120: --rozet-boy (olcu.css, 24px) daire ölçüsüdür, yazı boyu değil */, fontWeight: 600, letterSpacing: 'var(--rozet-aralik, 0.06em)', lineHeight: 1.2, textTransform: 'var(--rozet-harf, uppercase)' as React.CSSProperties['textTransform'] /* 11-27 TSR-54: panelde normal harf (tokens/panel.css) */, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', ...(hap ? { background: 'hsl(var(' + hap[0] + '))', color: 'hsl(var(' + hap[1] + '))', borderColor: 'transparent', borderRadius: 'var(--bosluk-96)', padding: 'var(--bosluk-2) var(--bosluk-10)', ...(durum && DURUM_HAP.includes(durum) ? { background: 'var(--d)', color: 'var(--d-yazi)' } : {}) } : {}), ...style }} data-durum={hap && durum && DURUM_HAP.includes(durum) ? durum : undefined} {...rest}>{children}</span>
  );
}
