'use client'

import type { ReactNode } from 'react'

import { DepoKapsamiBaglam } from './DepoKapsami'

/**
 * Liste tercihleri depo kapsamını istemci ağacına taşır (ALT-478, TSR-299). Sunucu bileşeni (panel düzeni) kapsamı doğrulanmış oturumdan hesaplar
 * (`lib/panel/liste/depo-kapsami-sunucu.ts`) ve bu sağlayıcıya verir; sağlayıcı kimlik üretmez, yalnız değeri taşır. Düzen yalnız bu dosyayı içe aktarır
 * (istemci sınırı): `createContext` içeren `DepoKapsami.ts` sunucu bileşenine girmez.
 */
export function DepoKapsamiSaglayici({ kapsam, children }: { kapsam: string | null; children: ReactNode }) {
  return <DepoKapsamiBaglam.Provider value={kapsam}>{children}</DepoKapsamiBaglam.Provider>
}
