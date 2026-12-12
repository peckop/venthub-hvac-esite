'use client'

import { useSyncExternalStore } from 'react'

/** Telefon genişliği (Tailwind `md` altı). Sunucu anlık görüntüsü masaüstüdür: ilk çıktı iki yanda aynıdır. */
const SORGU = '(max-width: 767px)'

function abone(bildir: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => {}
  const ortam = window.matchMedia(SORGU)
  ortam.addEventListener('change', bildir)
  return () => ortam.removeEventListener('change', bildir)
}

export function useMobil(): boolean {
  return useSyncExternalStore(
    abone,
    () => typeof window.matchMedia === 'function' && window.matchMedia(SORGU).matches,
    () => false,
  )
}
