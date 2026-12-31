'use client';

import React from 'react';
import { Button } from '../button/Button';
import { RowMenu, type RowMenuAction } from './RowMenu';

/** Belge zinciri noktaları · ZincirNoktalari — durum hücresinde etiketin sağında; geçilen · sıradaki · kalan. Veri VHBelge.zincirNokta(b, A).zincir.
 * f-42: belgeler verilince tıklanır. kip a: her nokta o adımın belgesi · b (varsayılan): zincire basınca adım adım belgeler menüsü (RowMenu). Verilmezse tarayıcıdaki vh-zincir-secenek. */
export interface ZincirBelge { id: string; no: string; tarih?: string; tutar?: string; durumAd?: string; bu?: boolean; ac: () => void }
export interface ZincirNoktalariProps { zincir: { durum: 'tamam' | 'sirada' | 'bos'; ad: string; durumAd: string; belgeler?: ZincirBelge[]; baslat?: { ad: string; onClick: () => void } | null; /** Belge de baslat da yoksa menü satırı yazısı (arşivde tipsizdi). */ bekleAd?: string; /** Zincir düğmesinin erişilebilir adının son parçası ("belgeleri göster"); sözlükten gelir, varsayılan YOK (Türkçe kalmasın). DataTable hücresi yalnız `zincir` taşıdığından zincirin herhangi bir adımında verilebilir. */ belgeleriGosterAd?: string }[]; /** Aynı metin, doğrudan çağıran için. */ belgeleriGosterAd?: string; kip?: 'a' | 'b' }
/** Zincirdeki tek adım. */
export type ZincirAdim = ZincirNoktalariProps['zincir'][number];
/** window.VHOzellik (paket anahtarı: zincir.tik · zincir.dugme); ana sayfa tanımlamadıysa kapalı değil, varsayılan davranış. */
export interface VhOzellikPencere { VHOzellik?: { al: (ad: string) => { tik?: boolean; dugme?: boolean } } }


/* ZincirNoktalari · Belge zinciri noktaları (f-31: DataTable'ın durum hücresinden olduğu gibi taşındı; 11-14 G3 B). Geçilen lacivert · sıradaki kiremit · kalan boş; üstüne gelince "ad: durum" yazısı. Eski liste (DataTable) ve TeklifTablosu bunu kullanır. Veri: VHBelge.zincirNokta(b, A).zincir
 * f-42 Recep: adıma basınca o adımın belgesi. İki seçenek önizlemede (karar Recep'te; seçim sayfası surec/zincir-secenek.html, tarayıcıda vh-zincir-secenek):
 *  a · her nokta düğme: tek belgeli adım o belgeyi açar, çok belgeli adım kısa menü; boş adım basılmaz.
 *  b · zincirin tamamı tek düğme: menüde (RowMenu, satır menüsüyle aynı parça) adım adım belgeler (no · tarih · tutar · durum), sıradaki adımda kaynak belgeyi açan satır. Varsayılan. Paket anahtarı VHOzellik zincir.tik. */
/* f-46: menü satırları tek yer — ZincirNoktalari (B) ve ZincirDugmeleri (belge formu başlığı) aynı satırları kullanır. haric: listeden çıkarılan belge (formun kendisi). */
export function zincirSatirlari(z: ZincirAdim, haric?: boolean): RowMenuAction[] {
  const L = (z.belgeler || []).filter((b) => !(haric && b.bu));
  return L.length ? L.map((b) => ({ grup: z.ad, ad: b.no + (b.tarih ? ' · ' + b.tarih : '') + (b.bu ? ' (bu kayıt)' : ''), tus: [b.tutar, b.durumAd].filter(Boolean).join(' · ') || undefined, simge: null, onClick: b.ac })) : [{ grup: z.ad, ad: z.baslat ? z.baslat.ad : (z.bekleAd || z.durumAd), simge: null, disabled: !z.baslat, onClick: z.baslat ? z.baslat.onClick : undefined }];
}

export function ZincirNoktalari({ zincir, kip, belgeleriGosterAd }: ZincirNoktalariProps) {
  const [men, setMen] = React.useState<{ x: number; y: number; L: RowMenuAction[] } | null>(null);
  if (!zincir || !zincir.length) return null;
  const h = { zincir };
  const VO = typeof window !== 'undefined' ? (window as Window & VhOzellikPencere).VHOzellik : undefined;
  const OZ: { tik?: boolean; dugme?: boolean } = VO ? VO.al('zincir') : {};
  const tik = OZ.tik !== false && zincir.some((z) => z.belgeler);
  const K = kip || (() => { try { return localStorage.getItem('vh-zincir-secenek'); } catch { return null; } })() || 'b';
  const baslik = h.zincir.map((z) => z.ad + ': ' + z.durumAd).join(' · ');
  const gosterAd = belgeleriGosterAd || h.zincir.find((z) => z.belgeleriGosterAd)?.belgeleriGosterAd || '';
  const alan = <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 'var(--hedef-min)', transform: 'translateY(-50%)' }}></span> /* f-42: basma alanı 36 px (--hedef-min), görünür boy 24 px; satır büyümez */;
  const nokta = (z: ZincirAdim, i: number) => <span key={i} aria-hidden="true" style={{ width: 'var(--bosluk-8)', height: 'var(--bosluk-8)', borderRadius: '50%', boxSizing: 'border-box', background: z.durum === 'tamam' ? 'hsl(var(--primary-navy))' : z.durum === 'sirada' ? 'hsl(var(--sirada-renk, var(--action-terracotta-deep)))' : 'transparent', border: z.durum === 'bos' ? 'var(--cizgi-ince) solid hsl(var(--border-control))' : 0, flex: 'none' }}></span>;
  if (!tik) return (<span data-dt-zincir="" role="img" aria-label={baslik} title={baslik} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-2)' }}>{h.zincir.map(nokta)}</span>);
  const sat = (z: ZincirAdim) => zincirSatirlari(z);
  const durdur = (e: React.SyntheticEvent) => { e.stopPropagation(); };
  const tus = (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); };
  const ac = (e: React.SyntheticEvent, L: RowMenuAction[]) => { e.stopPropagation(); e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setMen({ x: r.left, y: r.bottom + 4, L }); };
  const menu = <RowMenu acik={!!men} konum={men} eylemler={men ? men.L : []} etiket={baslik} onKapat={() => setMen(null)} />;
  if (K === 'a') return (<span data-dt-zincir="" data-zincir-kip="a" onClick={durdur} onKeyDown={tus} style={{ display: 'inline-flex', alignItems: 'center', gap: 0 }}>{h.zincir.map((z, i) => { const bl = z.belgeler || [], bos = !bl.length; return <Button tur="ikon" key={i} type="button" disabled={bos} title={z.ad + ': ' + z.durumAd + (bl.length ? ' · ' + bl.map((b) => b.no).join(', ') : '')} aria-label={z.ad + ': ' + z.durumAd} onClick={(e) => { if (bl.length === 1) { e.stopPropagation(); bl[0]!.ac(); } else ac(e, sat(z)); }} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', position: 'relative', width: 'var(--bosluk-16)', minHeight: 'var(--bosluk-24)', padding: 0, margin: 0, border: 0, background: 'transparent', cursor: bos ? 'default' : 'pointer' }}>{bos ? null : alan}{nokta(z, i)}</Button>; })}{menu}</span>);
  return (<span data-dt-zincir="" data-zincir-kip="b" onClick={durdur} onKeyDown={tus} style={{ display: 'inline-flex' }}><button type="button" title={baslik} aria-label={gosterAd ? baslik + ' · ' + gosterAd : baslik} aria-haspopup="menu" aria-expanded={men ? 'true' : 'false'} onClick={(e) => ac(e, h.zincir.flatMap(sat))} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 'var(--bosluk-2)', minHeight: 'var(--bosluk-24)', padding: '0 var(--bosluk-4)', margin: '0 calc(-1 * var(--bosluk-4))', border: 0, borderRadius: 'var(--radius-kucuk)', background: men ? 'hsl(var(--surface-subtle))' : 'transparent', cursor: 'pointer' }}>{alan}{h.zincir.map(nokta)}</button>{menu}</span>);
}
