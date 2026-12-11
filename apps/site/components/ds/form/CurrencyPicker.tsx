'use client';

import React from 'react';
import { Segmented } from './Segmented';

/* CurrencyPicker — para birimi seçici tek parça (11-05). Liste tek yerde: PARA_BIRIMLERI. Seçim çağıranın kaydına yazılır. */
export const PARA_BIRIMLERI: Array<'TRY' | 'USD' | 'EUR'> = ['TRY', 'USD', 'EUR'];
export interface CurrencyPickerProps {
  secili?: 'TRY' | 'USD' | 'EUR' | string;
  onSec?: (para: 'TRY' | 'USD' | 'EUR') => void;
  /** Görünür etiket (yoksa etiket aria-label olur). */
  baslik?: string;
  etiket?: string;
  /** kip (varsayılan) · secim (form yanıtı, ✓). */
  tur?: 'kip' | 'secim';
  metin?: Record<string, string | null>;
  style?: React.CSSProperties;
}
export function CurrencyPicker({ secili = 'TRY', onSec, baslik, etiket, tur = 'kip', metin, style }: CurrencyPickerProps) {
  const M = (k: string) => (metin && metin[k] != null ? metin[k] : (metin && Object.keys(metin).length ? '\u27E6' + k + '\u27E7' : '') /* 11-19: sözlük yüklenirken boş */);
  return <Segmented tur={tur} baslik={baslik} etiket={etiket || baslik || M('pf.para')} secili={secili} onSec={(v) => onSec && onSec(v as 'TRY' | 'USD' | 'EUR')} /* secim türünde ikinci basış null gönderir (seçimi kaldır) */ secenekler={PARA_BIRIMLERI.map((p) => ({ id: p, ad: M('pf.p-' + p) }))} style={style} />;
}
