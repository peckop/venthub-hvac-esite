'use client'

import React from 'react';

/* useDismiss — açılır menü, liste ve panellerin ortak kapanma davranışı (kullanıcı deneyimi kuralı, Recep 10-26):
 * dışarı tıklayınca, Esc'e basınca kapanır; Esc sonrası odak açan düğmeye döner. Seçim yapılınca kapatmak çağıranın işidir.
 * Kullanım: const kokR = React.useRef(null); useDismiss(kokR, acik, () => setAcik(false)); — kokR açan düğmeyi ve menüyü birlikte sarar. */
export function useDismiss(kokR: React.RefObject<HTMLElement | null>, acik: boolean, kapat: () => void) {
  const kapatOlay = React.useEffectEvent(kapat);
  React.useEffect(() => {
    if (!acik) return;
    const dis = (e: Event) => { if (kokR.current && !kokR.current.contains(e.target as Node)) kapatOlay(); };
    const esc = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; kapatOlay(); const d = kokR.current && kokR.current.querySelector<HTMLElement>('[aria-expanded]'); if (d) d.focus(); };
    document.addEventListener('mousedown', dis);
    document.addEventListener('touchstart', dis, { passive: true });
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', dis); document.removeEventListener('touchstart', dis); document.removeEventListener('keydown', esc); };
  }, [acik, kokR]);
}
