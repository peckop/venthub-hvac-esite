'use client'

import { useContext, type CSSProperties, type ReactNode } from 'react'

import { Button } from '@/components/ds/button/Button'
import { ToastBaglam } from '@/components/ds/shell/KiyasBaglam'

/**
 * Arka ucu henüz olmayan eylem (İçe aktar, Dışa aktar, + Özellik ekle, Sıra okları, Kaldır): prototipteki gibi ETKİN görünür; basınca panelin ortak
 * "Henüz açık değil" bildirimi çıkar (kabuk `KabukTost`). Bildirim bağlamı yoksa (kabuk dışı) sessiz kalır. `disabled`: şablonun kendi durumu (ilk satırın ↑, son satırın ↓).
 */
export function HenuzDugmesi({
  tur = 'cerceveli',
  yazi,
  children,
  disabled = false,
  etiket,
  stil,
}: {
  tur?: 'cerceveli' | 'ana' | 'sade' | 'baglanti' | 'sil'
  yazi: string
  children: ReactNode
  disabled?: boolean
  /** Görünür metni olmayan ya da simge düğmesinde ekran okuyucu adı (şablon `aria-label`). */
  etiket?: string
  /** Düğmenin ölçüsünü şablona eşitlemek için (ör. metin bağlantısı görünümünde 17 px yükseklik). */
  stil?: CSSProperties
}) {
  const tost = useContext(ToastBaglam)
  return (
    <Button tur={tur} disabled={disabled} aria-label={etiket} style={stil} onClick={() => tost?.goster({ metin: yazi })}>
      {children}
    </Button>
  )
}

/** Sıralama arka ucu olmayan sütun için bildirim çağrısı (`ListeOrtak.onKapaliSirala`). */
export function useHenuzBildirimi(yazi: string): () => void {
  const tost = useContext(ToastBaglam)
  return () => tost?.goster({ metin: yazi })
}
