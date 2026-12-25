'use client'

import type { ReactNode } from 'react'
import { IlkMobilBaglam } from '../kabuk/mobil-mi'

/**
 * Sunucu düzeninin ilk-mobil bağlamını sağlayan ince istemci sarmalayıcı: `IlkMobilBaglam` `'use client'` modülünden gelir,
 * sunucu bileşeni `.Provider`'ı doğrudan çizemez (güvenlik okuması E1). Vitrin aynı işi `OlcuKoku` ile yapar.
 */
export function MobilSaglayici({ mobil, children }: { mobil: boolean; children: ReactNode }) {
  return <IlkMobilBaglam.Provider value={mobil}>{children}</IlkMobilBaglam.Provider>
}
