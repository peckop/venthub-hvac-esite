'use client';

/* Sayı yazımı — tek kaynak (Recep 10-26). Para: yerel binlik ayracı (TR nokta: ₺70.977,23). Ölçü/teknik değer: da yerel binlik ayracı (TR nokta: 1.485 m³/h · EN virgül: 1,485) — Recep 10-27 "noktalı olmalı" (önceki bölünmez boşluk kuralı kaldırıldı). Bileşen ve şablonlar yalnız bunu kullanır. */
/* KDV etiketi tek yer (11-21 OPS ek7 1 · pricing-standard §4-5): sitede tutar ayara göre KDV dahil ya da hariç; dahil tutarın yanında 'KDV dahil', hariç tutarın yanında '+ KDV %n'. Ayar VHKatalog.kdvDahil() (kiracı ayarı). */
export const kdvDahilMi = () => { try { const W = window as Window & { VHKatalog?: { kdvDahil?: () => unknown } }; return !!(typeof window !== 'undefined' && W.VHKatalog && W.VHKatalog.kdvDahil && W.VHKatalog.kdvDahil()); } catch { return false; } };
export const kdvEtiket = (M: (k: string, o?: { n: number }) => string, n = 20, dahil = kdvDahilMi()) => (dahil ? M('pf.kdv-dahil') : M('ds.kdv-n', { n }));
export const formatPrice = (n: number | string, yerel = 'tr-TR') => '₺' + Number(n).toLocaleString(yerel, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatNumber = (v: number | string | null | undefined, d?: number, yerel = 'tr-TR', enAz = 0) => (v == null || v === '' ? null : typeof v !== 'number' && isNaN(Number(v)) ? String(v) : new Intl.NumberFormat(yerel, { maximumFractionDigits: d || 0, minimumFractionDigits: Math.min(enAz, d || 0) }).format(Number(v)));
