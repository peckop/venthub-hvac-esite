'use client';

import type { VhPencere } from '../shell/vh-global';

/* 11-30 c-5 OPS-442: silme gibi geri alınmaz işlemden önce onay. Tek yer: RowMenu, DataTable toplu düğmesi ve şerit bunu çağırır; soru penceresini PanelShell çizer ('vh-onay-sor').
 * onay: true (genel "n kayıt silinsin mi?") ya da { baslik, metin, evet }. Kabuk yoksa (kart sayfası) tarayıcı sorusu. */
export function onayla(onay: boolean | { baslik?: string; metin?: string; evet?: string } | null | undefined, fn: () => void, n?: number) {
  if (!onay) { fn(); return; }
  const o: { baslik?: string; metin?: string; evet?: string } = onay === true ? {} : onay;
  if (typeof window !== 'undefined' && (window as VhPencere).__vhOnayKabuk) { window.dispatchEvent(new CustomEvent('vh-onay-sor', { detail: { ...o, n: n == null ? 1 : n, onEvet: fn } })); return; }
  if (typeof window === 'undefined' || window.confirm(o.metin || o.baslik || '?')) fn();
}
