'use client'

import { createContext, useContext, useSyncExternalStore } from 'react'

/**
 * Telefon genişliği (Tailwind `md` altı). Sunucu anlık görüntüsü `IlkMobilBaglam`dan gelir (ALT-375): proxy telefon isteğini
 * `/trm` varyantına yazar, düzen bu bayrağı verir; sunucu çıktısı ve hidrasyonun ilk çizimi telefonda telefon düzenidir,
 * masaüstünde masaüstü düzenidir (sıçrama yok, hidrasyon uyuşmazlığı yok). Bağlam yoksa (varyantsız sayfa, test) varsayılan
 * `false`: eski davranış (masaüstü çiz, bağlanınca `matchMedia`).
 */
const SORGU = '(max-width: 767px)'

/** Sunucunun ilk çizimde kullandığı değer; yalnız vitrin düzeni sağlar (`SiteShell` → `OlcuKoku`). */
export const IlkMobilBaglam = createContext<boolean>(false)

function abone(bildir: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => {}
  const ortam = window.matchMedia(SORGU)
  ortam.addEventListener('change', bildir)
  return () => ortam.removeEventListener('change', bildir)
}

export function useMobil(): boolean {
  const ilk = useContext(IlkMobilBaglam)
  return useSyncExternalStore(
    abone,
    () => typeof window.matchMedia === 'function' && window.matchMedia(SORGU).matches,
    () => ilk,
  )
}
