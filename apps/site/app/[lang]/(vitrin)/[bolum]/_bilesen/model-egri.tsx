'use client'

import React from 'react'
import { Performance } from '@/components/ds/product/Performance'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { EgriKademesi } from '@/lib/katalog/sayfa/model-sayfasi'

/**
 * Fan eğrisi bölümünün gövdesi (TSR-150, MD-36..39): DS `Performance` (debi ve basınç girişi, çalışma noktası, hüküm). İstemci ucu: giriş
 * durumu DS'nin kendi durumudur, yalnız ölçü ve sözlük parçası buradan gelir. Eğri kaynağı katalog grafiğidir (`PqCurveNote`, "yaklaşık").
 * Serideki büyük ve küçük model önerileri (`seriBuyugu`, `seriKucugu`) verilmez: öteki modellerin eğrileri bu sayfanın okumasında yoktur.
 */
export interface ModelEgriProps {
  dil: 'tr' | 'en'
  cap?: number
  kademeler: EgriKademesi[]
  metin: Record<string, string>
}

export function ModelEgri({ dil, cap, kademeler, metin }: ModelEgriProps) {
  const mobil = React.useContext(OlcuBaglam)
  return (
    <Performance
      {...(cap === undefined ? {} : { cap })}
      kademeler={kademeler.map((k) => ({ ad: k.ad, pq: k.pq }))}
      mobil={mobil}
      metin={metin}
      yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
      dil={dil === 'tr' ? 'TR' : 'EN'}
    />
  )
}
