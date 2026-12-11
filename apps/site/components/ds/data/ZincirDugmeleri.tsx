'use client';

import React from 'react';
import { RowMenu, type RowMenuAction } from './RowMenu';
import { Button } from '../button/Button';
import { zincirSatirlari, type ZincirAdim, type ZincirBelge, type VhOzellikPencere } from './ZincirNoktalari';

/** ZincirDugmeleri · Belge zinciri düğmeleri — belge formunun başlığında sayaçlı akıllı düğmeler (Sipariş 1 · İrsaliye 2 · Fatura 1 · Tahsilat 1). Belgenin kendisi sayılmaz; belgesi olmayan adım çizilmez. Tek belge doğrudan açılır, çok belge menü (ZincirNoktalari ile aynı satırlar). Veri VHBelge.zincirNokta(b, A).zincir. Paket anahtarı zincir.dugme. */
export interface ZincirDugmeleriProps { zincir: import('./ZincirNoktalari').ZincirNoktalariProps['zincir']; mobil?: boolean; etiket?: string }


/* ZincirDugmeleri · Belge zinciri düğmeleri (f-46, Recep karar 45: "Odoo'daki gibi" sayaçlı akıllı düğmeler). Belge formunun başlığında zincirdeki her adım için bir düğme: "Sipariş 1 · İrsaliye 2 · Fatura 1 · Tahsilat 1".
 * Belgenin kendisi sayılmaz. Belgesi olmayan adım çizilmez (Odoo'da da sayacı 0 olan akıllı düğme görünmez; eksik adımı aşama şeridi ve listedeki zincir noktaları zaten gösterir; basılamayan düğme başlıkta yer kaplamaz).
 * Basınca: tek belge → o belge açılır · birden çok → B'deki menünün o adıma ait satırları (RowMenu; satırlar zincirSatirlari, ZincirNoktalari ile tek yer). Tutar yalnız fiyat görme yetkisiyle (veri VHBelge.zincirNokta).
 * Basma alanı panelde --hedef-min (36 px); telefonda tek satırda yana kayar. Paket anahtarı VHOzellik zincir.dugme. */
export function ZincirDugmeleri({ zincir, mobil = false, etiket }: ZincirDugmeleriProps) {
  const [men, setMen] = React.useState<{ x: number; y: number; L: RowMenuAction[] } | null>(null);
  const VO = typeof window !== 'undefined' ? (window as Window & VhOzellikPencere).VHOzellik : undefined;
  const OZ: { tik?: boolean; dugme?: boolean } = VO ? VO.al('zincir') : {};
  if (OZ.dugme === false || !zincir || !zincir.length) return null;
  const D = zincir.map((z) => ({ z, L: (z.belgeler || []).filter((b) => !b.bu) })).filter((x) => x.L.length);
  if (!D.length) return null;
  const bas = (e: React.MouseEvent, x: { z: ZincirAdim; L: ZincirBelge[] }) => { e.stopPropagation(); if (x.L.length === 1) { x.L[0]!.ac(); return; } const r = e.currentTarget.getBoundingClientRect(); setMen({ x: r.left, y: r.bottom + 4, L: zincirSatirlari(x.z, true) }); };
  return (<nav data-zincir-dugme="" aria-label={etiket || 'Belge zinciri'} style={{ display: 'flex', flexWrap: mobil ? 'nowrap' : 'wrap', gap: 'var(--bosluk-8)', overflowX: mobil ? 'auto' : 'visible', WebkitOverflowScrolling: 'touch', paddingBottom: mobil ? 'var(--bosluk-2)' : 0, maxWidth: '100%' }}>{D.map((x, i) => <span key={i} style={{ flex: 'none', display: 'inline-flex' }}><Button tur="sade" onClick={(e) => bas(e, x)} style={{ minHeight: 'var(--hedef-min)', gap: 'var(--bosluk-6)', whiteSpace: 'nowrap' }}><span>{x.z.ad}</span><b style={{ fontVariantNumeric: 'tabular-nums' }}>{x.L.length}</b>{x.L.length > 1 ? <span aria-hidden="true">{'\u25BE'}</span> : null}</Button></span>)}<RowMenu acik={!!men} konum={men} eylemler={men ? men.L : []} etiket={etiket || 'Belge zinciri'} onKapat={() => setMen(null)} /></nav>);
}
