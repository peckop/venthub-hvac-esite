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
  /** Tepsideki "Kıyasla" düğmesini (en az 2 model) üstlenir; verilmezse düğme kabuğun kıyas panelini açar (URN-327, `kiyas-paneli.tsx`). */
  onKiyasla?: (skular: string[]) => void
  /** Karşılaştır SAYFASININ adresi: yalnız model sayfası "Sırada ne var" bandının "Kıyasla (n)" eylemi tam sayfaya gider (model-sirada.tsx). Tepsi bunu kullanmaz. */
  panelAdres?: (skular: string[]) => string
}

/**
 * Model sayfası "Sırada ne var" bandının "Kıyasla (n model)" kartı kabuğun kıyas panelini açar (URN-434, OPS-969): panel durumu kabuktaki `BantTepsileri`ndedir,
 * sayfa gövdesi ona bu olayla ulaşır. `detail.skular` kıyas listesidir (kart modeli depoya katmıştır, kabuğun okuması bir tık geriden gelebilir); kabuk olayı
 * üstlenirse `ustlenildi`yi `true` yapar. Üstlenen yoksa (kabuk tepsisi yok) çağıran bağlantı adresine gider.
 */
export const KIYAS_PANELI_AC = 'vh-kiyas-paneli-ac'
export interface KiyasPaneliAcDetay {
  skular: string[]
  ustlenildi: boolean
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
