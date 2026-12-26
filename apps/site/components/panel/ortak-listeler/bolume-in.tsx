'use client'

import { useEffect } from 'react'

import type { Bolum } from '@/lib/panel/ortak-listeler/bolum'

/**
 * Ortak listeler: adreste `?bolum=birim` (Katalog › Ölçü birimleri kısa yolu) ya da `?bolum=yedek` varsa sayfa o bölümün kartına iner (şartname OL-2, OL-3; prototip
 * `ortak-liste-mantik.js` `componentDidMount`). Görsel çıktısı yoktur; yalnız DOM ile eşitleme (kaydırma). Bölüm adı beyaz listedendir (`lib/panel/ortak-listeler/bolum.ts`).
 * Kart yerleştikten sonra kaydırılsın diye kısa gecikme vardır; bileşen kalkarsa zamanlayıcı iptal edilir.
 */
export function BolumeIn({ bolum }: { bolum: Bolum | null }) {
  useEffect(() => {
    if (bolum === null) return undefined
    const zamanlayici = window.setTimeout(() => {
      document.querySelector(`[data-ol-${bolum}]`)?.scrollIntoView({ block: 'start' })
    }, 400)
    return () => window.clearTimeout(zamanlayici)
  }, [bolum])
  return null
}
