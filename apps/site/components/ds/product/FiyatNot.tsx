'use client';

import React from 'react';
import { Button } from '../button/Button';


/* Fiyat notu tek yer (11-20 H2-8 · ds-karar-2026-11-19-musteri-hesabi md. 2): fiyatın altında küçük tek satır. ProductCover ve MobileBuyBar ortak.
 * onClick varsa bağlantı ("Bayi misiniz? Giriş yapın"; Button baglanti, basma alanı onda); yoksa düz satır ("Bayi fiyatınız ₺…"; liste fiyatı üstü çizilmez). */
export interface FiyatNotProps {
  /** Fiyatın altındaki tek satır; onClick varsa bağlantı, yoksa düz yazı. */
  not?: { metin?: string; onClick?: () => void } | null;
}
export function FiyatNot({ not }: FiyatNotProps) {
  if (!not || !not.metin) return null;
  if (not.onClick) return <Button tur="baglanti" onClick={not.onClick} style={{ alignSelf: 'flex-start', fontSize: 'var(--size-overline)' }}>{not.metin}</Button>;
  return <span style={{ fontSize: 'var(--size-overline)', fontWeight: 700, color: 'hsl(var(--primary-navy))', fontVariantNumeric: 'tabular-nums' }}>{not.metin}</span>;
}
