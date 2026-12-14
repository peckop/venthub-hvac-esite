'use client';

import React from 'react';

/* TSR-114: alan hata satırı "alert" değildir; uyarı yalnız form özetindedir (FormFrame `hata`). Özet yoksa satır
 * aria-live="polite" ile duyurulur. Bölge yazıdan önce DOM'da durmalı (sonradan eklenen bölgeyi ekran okuyucu çoğunlukla
 * okumaz): boşken akış dışında, sıfır boyutta bekler (BOS_SATIR). */
export const FormOzetCtx = React.createContext(false);
/** Alan satırının aria-live değeri: özet varken yok. */
export function useAlanDuyurusu(): 'polite' | undefined {
  return React.useContext(FormOzetCtx) ? undefined : 'polite';
}
export const BOS_SATIR: React.CSSProperties = { position: 'absolute', width: 0, height: 0, margin: 0, padding: 0, overflow: 'hidden' };
