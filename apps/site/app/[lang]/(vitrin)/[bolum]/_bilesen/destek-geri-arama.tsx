'use client'

import type { ReactNode } from 'react'
import { Button } from '@/components/ds/button/Button'
import { GERI_ARAMA_OLAYI } from '@/components/kabuk/geri-arama'

/**
 * Destek "Acil mi?" kartındaki "Beni arayın" düğmesi (DS-38; prototip `Button cerceveli` + `vh-geri-arama-ac` olayı). Olayı kabuktaki geri
 * arama paneli (`GeriArama`) dinler; gönderim ucu açılana kadar panelin gönder düğmesi kapalı kalıpla devre dışıdır.
 */
export function DestekGeriAramaDugmesi({ children }: { children: ReactNode }) {
  return (
    <Button tur="cerceveli" onClick={() => window.dispatchEvent(new Event(GERI_ARAMA_OLAYI))} style={{ alignSelf: 'flex-start' }}>
      {children}
    </Button>
  )
}
