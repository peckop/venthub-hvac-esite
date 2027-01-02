'use client'

import React from 'react'
import { CompareTable } from '@/components/ds/data/CompareTable'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { TuruKosulSatiri } from '@/lib/katalog/sayfa/grup-bulucu'

/**
 * "Hangi tür nerede kullanılır?" (URN-258, GR-54..56): DS `CompareTable` açılır satır içinde, `yaziHucre` (hücreler yazı), açık gelir.
 * Başlık h2 ve açma düğmesinde aynı metindir (şartname GR-54: "aynı metin ikinci kez"). Üç sütun: ne için, nerede durur, nereye kurulur; satır adı tür adıdır. Dar ekranda tablo kendi kabında yana kayar (DS).
 */

export interface GrupTabloProps {
  dil: 'tr' | 'en'
  baslik: string
  sutunlar: { ne: string; nerede: string; nereye: string }
  satirlar: readonly TuruKosulSatiri[]
}

export function GrupTablo({ dil, baslik, sutunlar, satirlar }: GrupTabloProps) {
  const mobil = React.useContext(OlcuBaglam)
  const [acik, setAcik] = React.useState(true)
  return (
    <section id="k-tur-nerede" data-bolum="" style={{ scrollMarginTop: 'var(--capa-pay)' }}>
      <CompareTable
        yaziHucre
        baslik={baslik}
        acik={acik}
        onAcik={setAcik}
        mobil={mobil}
        dil={dil === 'tr' ? 'TR' : 'EN'}
        kolonlar={[{ kisa: sutunlar.ne }, { kisa: sutunlar.nerede }, { kisa: sutunlar.nereye }]}
        satirlar={satirlar.map((s) => ({ ad: s.ad, degerler: [s.ne, s.nerede, s.nereye] }))}
      />
    </section>
  )
}
