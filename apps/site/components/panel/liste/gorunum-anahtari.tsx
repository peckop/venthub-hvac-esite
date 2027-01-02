'use client'

import type { CSSProperties } from 'react'

import { Segmented } from '@/components/ds/form/Segmented'

import type { ListeMetni } from './metin'
import type { ListeEkGorunumu } from './tipler'

/**
 * Tablo · Kart görünüm anahtarı (prototip: etiketli, simge değil; araç çubuğunda süzgeç düğmelerinden sonra, seçenek başına 76 px).
 * Seri · Model anahtarıyla aynı DS parçası (`Segmented`, kip). Ek görünümler (Pano, Takvim…) AYNI hapta, tablo ve karttan sonra çizilir;
 * `kapali` ek görünüm görünür ama seçilemez. Telefonda çizilmez (liste kendiliğinden kart düzenindedir).
 */
const GENIS_HAP = { '--hap-yan': 'var(--bosluk-24)' } as CSSProperties

export function GorunumAnahtari({
  deger,
  onDegisim,
  metin,
  ekGorunumler = [],
  onEkGorunum,
  simgeler,
}: {
  /** Tablo · Kart simge adresleri; verilirse prototip gibi 18 px simge + yan boşluk 12, verilmezse yan boşluk 24 (aynı genişlik). */
  simgeler?: { tablo: string; kart: string }
  /** 'tablo', 'kart' ya da seçili ek görünümün kimliği. */
  deger: string
  onDegisim: (v: 'tablo' | 'kart') => void
  metin: ListeMetni
  ekGorunumler?: readonly ListeEkGorunumu[]
  onEkGorunum?: (id: string) => void
}) {
  const M = (k: string): string => metin[k] ?? ''
  return (
    <Segmented
      tur="kip"
      etiket={M('t.gorunum')}
      style={simgeler === undefined ? GENIS_HAP : undefined}
      secenekler={[
        { id: 'tablo', ad: M('ds.tablo'), simge: simgeler?.tablo },
        { id: 'kart', ad: M('t.kart'), simge: simgeler?.kart },
        ...ekGorunumler.map((g) => ({ id: g.id, ad: g.ad, simge: g.simge, kapali: g.kapali === true ? true : undefined, ipucu: g.ipucu })),
      ]}
      secili={deger}
      onSec={(id) => {
        if (id === 'tablo' || id === 'kart') {
          onDegisim(id)
          return
        }
        const ek = ekGorunumler.find((g) => g.id === id)
        if (ek !== undefined && ek.kapali !== true) onEkGorunum?.(id)
      }}
    />
  )
}
