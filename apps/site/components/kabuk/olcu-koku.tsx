'use client'

import type { ReactNode } from 'react'
import { OlcuBaglam } from '../ds/shell/KiyasBaglam'
import { useMobil } from './mobil-mi'

/**
 * Vitrin kabuğunun kök öğesi (TSR-144): telefonda `data-olcu="mobil"` (ölçü jetonları, `tokens/olcu.css`) ve `OlcuBaglam`
 * (DS kartlarının yoğun telefon görünümü) sağlar; DS `SiteShell` ile aynı işaretler. Ölçüt `useMobil`: sunucu ve hydrate
 * çıktısı masaüstüdür, telefonda bağlandıktan sonra geçilir (içerik gizlenmez). Çocuklar sunucuda çizilmeye devam eder.
 */
export function OlcuKoku({ children }: { children: ReactNode }) {
  const mobil = useMobil()
  return (
    <OlcuBaglam.Provider value={mobil}>
      <div data-kabuk="vitrin" data-olcu={mobil ? 'mobil' : undefined} className="flex min-h-screen flex-col bg-surface-page font-sans text-text-body">
        {children}
      </div>
    </OlcuBaglam.Provider>
  )
}
