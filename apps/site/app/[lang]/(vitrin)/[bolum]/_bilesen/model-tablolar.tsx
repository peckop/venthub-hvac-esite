'use client'

import React from 'react'
import { CompareTable, type CompareTableProps } from '@/components/ds/data/CompareTable'
import { SpecGrid, type SpecGridProps } from '@/components/ds/data/SpecGrid'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

/**
 * Model sayfasının tabloları (MD-30, 32, 33, 42, 43): sayfa gövdesi sunucu bileşeni olduğundan ölçü (telefon / masaüstü) bağlamı
 * orada okunamaz; DS `CompareTable` ve `SpecGrid` telefon düzenini yalnız `mobil` ile açar. Bu sarmalayıcılar bağlamı okuyup geçirir
 * (prototip Urun.dc.html:117, 128, 131, 133 `mobil: mob`; kalıp: grup-tablo.tsx).
 */

export function ModelKarsilastirmaTablosu(p: Omit<CompareTableProps, 'mobil'>) {
  const mobil = React.useContext(OlcuBaglam)
  return <CompareTable {...p} mobil={mobil} />
}

export function ModelOzellikIzgarasi(p: Omit<SpecGridProps, 'mobil'>) {
  const mobil = React.useContext(OlcuBaglam)
  return <SpecGrid {...p} mobil={mobil} />
}
