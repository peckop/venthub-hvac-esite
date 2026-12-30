'use client'

import React from 'react'

/**
 * TSR-333: Hesapla aracında öneri yenilenirken yerinde duran bekleme hâlinin boyu. Öneri hazırken (`olc` true) kabın gerçek boyunu izler;
 * bekleme sırasında (`olc` false) son ölçülen boy `minHeight` olarak döner, böylece eski öneri kalkıp "Uygun fan aranıyor" gelince
 * altındaki sayfa kaymaz. Ölçü bir ResizeObserver geri çağrısında alınır (efekt gövdesinde durum yazılmaz); gözlemci yoksa (jsdom) boy bilinmez, CSS tabanı geçerli.
 */
export function useSabitBoy<T extends HTMLElement>(olc: boolean): { ref: React.RefObject<T | null>; boy: number | undefined } {
  const ref = React.useRef<T | null>(null)
  const [boy, setBoy] = React.useState<number | undefined>(undefined)
  React.useEffect(() => {
    const el = ref.current
    if (!olc || !el || typeof ResizeObserver === 'undefined') return
    const g = new ResizeObserver((k) => {
      const h = k[k.length - 1]?.target.getBoundingClientRect().height
      if (h !== undefined && h > 0) setBoy(Math.round(h))
    })
    g.observe(el)
    return () => g.disconnect()
  }, [olc])
  return { ref, boy: olc ? undefined : boy }
}
