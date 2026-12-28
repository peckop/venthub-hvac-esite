'use client'

import type { ReactNode } from 'react'

import { useDarEkran } from '@/components/panel/liste/dar-ekran'

/**
 * Merkezi katalog ürününün "{g} fotoğraf · {b} belge" özet satırı. Prototipte bu satır YALNIZ 375 px'te vardır (Tasarım ölçümü, 28 Aralık); geniş ekranda çizilmez.
 * Ekran genişliği istemcide okunur, bu yüzden sunucu bileşeni olan sekme gövdesinden ayrı küçük istemci bileşenidir (`dar-ekran` `useSyncExternalStore` kullanır).
 */
export function GorselOzetSatiri({ children }: { children: ReactNode }) {
  const dar = useDarEkran()
  if (!dar) return null
  return (
    <p data-gorsel-ozet="" style={{ margin: 0, fontSize: 'var(--size-body-small)', color: 'hsl(var(--text-body))' }}>
      {children}
    </p>
  )
}
