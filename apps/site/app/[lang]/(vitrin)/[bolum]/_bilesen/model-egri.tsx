'use client'

import React from 'react'
import { Performance, type PerformanceIhtiyac } from '@/components/ds/product/Performance'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { EgriKademesi } from '@/lib/katalog/sayfa/model-sayfasi'
import type { PerformanceOneri } from '@/components/ds/product/Performance'

/**
 * Fan eğrisi bölümünün gövdesi (TSR-150, MD-36..39): DS `Performance` (debi ve basınç girişi, çalışma noktası, hüküm). İstemci ucu: giriş
 * durumu DS'nin kendi durumudur, yalnız ölçü ve sözlük parçası buradan gelir. Eğri kaynağı katalog grafiğidir (`PqCurveNote`, "yaklaşık").
 * Serideki büyük ve küçük model önerileri (`seriBuyugu`, `seriKucugu`) model sayfasında verilmez: öteki modellerin eğrileri bu sayfanın okumasında yoktur.
 * Seri sayfası `seriBuyugu` verir (URN-287): serideki modellerin eğrileri orada okunmuştur; yoksa "model yok" hükmü yanlış yazılırdı.
 * `ihtiyac` ve `onIhtiyac` verilirse çalışma noktası dışarıdan yönetilir (seri sayfası: liste süzmesiyle ortak durum, URN-278); verilmezse DS kendi tutar.
 */
export interface ModelEgriProps {
  dil: 'tr' | 'en'
  cap?: number
  kademeler: EgriKademesi[]
  metin: Record<string, string>
  ihtiyac?: PerformanceIhtiyac
  onIhtiyac?: (v: PerformanceIhtiyac) => void
  /** Yalnız seri sayfası: hiçbir kademe yetmezse seride yeten büyük model (DS `Performance` `seriBuyugu`). */
  seriBuyugu?: (debi: number, basinc: number) => PerformanceOneri | null
}

export function ModelEgri({ dil, cap, kademeler, metin, ihtiyac, onIhtiyac, seriBuyugu }: ModelEgriProps) {
  const mobil = React.useContext(OlcuBaglam)
  return (
    <Performance
      {...(cap === undefined ? {} : { cap })}
      {...(ihtiyac === undefined ? {} : { ihtiyac })}
      {...(onIhtiyac === undefined ? {} : { onIhtiyac })}
      {...(seriBuyugu === undefined ? {} : { seriBuyugu })}
      kademeler={kademeler.map((k) => ({ ad: k.ad, pq: k.pq, ...(k.pw === undefined ? {} : { pw: k.pw }) }))}
      mobil={mobil}
      metin={metin}
      yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
      dil={dil === 'tr' ? 'TR' : 'EN'}
    />
  )
}
