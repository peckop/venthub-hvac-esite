'use client'

import React from 'react'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SeriSirada } from './seri-sirada'

/**
 * Marka sayfasının "Sırada ne var?" bandı (URN-202; MRK-55..57): YALNIZ telefonda çizilir (prototip `sonraki('marka')` masaüstünde `null`). Kartlar:
 * "Markalar →" (alt metin yok: "Temsil ettiğimiz markalar." yazılmaz, OPS kuralı) ve liste doluyken "Teklif listesine git (n ürün)" (boşken kart yok).
 * Görünüm ve gezinme `SeriSirada` ile ortaktır. Metin düz prop (`INV-YENI-SITE-SOZLUK-3`).
 */
export interface MarkaSiradaProps {
  baslik: string
  basaDon: string
  markalarAd: string
  markalarHref?: string
  listeAd: string
  listeAlt: string
}

export function MarkaSirada({ baslik, basaDon, markalarAd, markalarHref, listeAd, listeAlt }: MarkaSiradaProps) {
  const mobil = React.useContext(OlcuBaglam)
  if (!mobil) return null
  return (
    // MRK-55/56 (375): prototip son bölümden bu bandı `--sayfa-ara` (telefonda 24) ile ayırır; aralık artık marka sayfası kökünün
    // sütun boşluğundan gelir (`SAYFA_ARALIGI`, MRK-22/36), bu bantta ayrı üst boşluk yok.
    <div data-marka-sirada="">
      <SeriSirada
        baslik={baslik}
        durum=""
        basaDon={basaDon}
        satirBaslik=""
        satirlar={[]}
        eylemler={[{ ad: markalarAd, ...(markalarHref === undefined ? {} : { href: markalarHref }) }]}
        liste={{ ad: listeAd, alt: listeAlt, bosGizle: true }}
      />
    </div>
  )
}
