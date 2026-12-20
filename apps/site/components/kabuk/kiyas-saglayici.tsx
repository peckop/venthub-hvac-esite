'use client'

import { createContext, type ReactNode } from 'react'
import { KiyasBaglam, type KiyasBilgi, type KiyasDeger } from '../ds/shell/KiyasBaglam'
import type { KiyasOge } from '../ds/shell/KiyasTepsisi'

export type { KiyasBilgi, KiyasOge }

/**
 * Kıyas listesinin kabuğa bağlanma noktası (`KabukListesiSaglayici` ile aynı kalıp). Depoyu çağıran tutar: sunucu çiziminde
 * ve ilk istemci çiziminde boş `ogeler` verilmeli, depo tarayıcıda okununca dolu verilir (hidrasyon uyuşmazlığı olmaz).
 * Sağlayıcı yoksa tepsi ve kartlardaki "Karşılaştır" düğmesi çizilmez.
 */
export interface KabukKiyasi {
  /** En çok 4 model: tepsi telefonda daha fazlasını sığdırmaz; sınırı çağıran (depo) uygular. */
  ogeler: KiyasOge[]
  /** Listedeyse çıkarır, değilse ekler. `bilgi` yalnız eklerken ve çağıran biliyorsa gelir. */
  cevir: (sku: string, bilgi?: KiyasBilgi) => void
  temizle: () => void
  /** Tepsideki "Kıyasla" düğmesi (en az 2 model). Bu ve `panelAdres` verilmezse düğme çizilmez. */
  onKiyasla?: (skular: string[]) => void
  /** Karşılaştır sayfasının adresi; verilirse `onKiyasla` yerine oraya gidilir. */
  panelAdres?: (skular: string[]) => string
}

/** Kabuğun tepsisi okur; sağlayıcı yoksa `null`. */
export const KabukKiyasBaglam = createContext<KabukKiyasi | null>(null)

export function KabukKiyasSaglayici({ kiyas, children }: { kiyas: KabukKiyasi; children: ReactNode }) {
  const deger: KiyasDeger = { skular: kiyas.ogeler.map((x) => x.sku), cevir: kiyas.cevir }
  return (
    <KabukKiyasBaglam.Provider value={kiyas}>
      <KiyasBaglam.Provider value={deger}>{children}</KiyasBaglam.Provider>
    </KabukKiyasBaglam.Provider>
  )
}
