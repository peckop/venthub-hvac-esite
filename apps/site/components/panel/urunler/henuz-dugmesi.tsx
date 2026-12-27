'use client'

import { useContext, type ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { ToastBaglam } from '@/components/ds/shell/KiyasBaglam'

/**
 * Arka ucu henüz olmayan eylem (İçe aktar, Dışa aktar): prototipteki gibi ETKİN görünür; basınca panelin ortak
 * "Henüz açık değil" bildirimi çıkar (kabuk `KabukTost`). Bildirim bağlamı yoksa (kabuk dışı) sessiz kalır.
 */
export function HenuzDugmesi({ tur = 'cerceveli', yazi, children }: { tur?: 'cerceveli' | 'ana'; yazi: string; children: ReactNode }) {
  const tost = useContext(ToastBaglam)
  return (
    <Button tur={tur} onClick={() => tost?.goster({ metin: yazi })}>
      {children}
    </Button>
  )
}

/** Sıralama arka ucu olmayan sütun için bildirim çağrısı (`ListeOrtak.onKapaliSirala`). */
export function useHenuzBildirimi(yazi: string): () => void {
  const tost = useContext(ToastBaglam)
  return () => tost?.goster({ metin: yazi })
}
