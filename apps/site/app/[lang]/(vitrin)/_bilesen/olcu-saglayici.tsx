'use client'

import type { ReactNode } from 'react'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { useMobil } from '@/components/kabuk/mobil-mi'

/**
 * Ana sayfanın "telefon mu" bilgisi (URN-212): DS parçaları (`ProductCard`, `BrandTile`, `StepCard`) yoğun telefon görünümünü
 * `OlcuBaglam` bağlamından okur; prototipte bunu kabuk (`SiteShell`) sağlar, yeni sitenin kabuğu sağlamaz. Sunucu bileşenleri
 * `children` olarak geçer (sunucuda çizilmeye devam eder); ilk çizim masaüstüdür, telefonda bağlanınca yoğun görünüme geçer
 * (`useMobil` belgesi). Yerleşim (sütun sayısı, kayan şerit) `md:` sınıflarıyla seçilir, bu bilgiye bağlı değildir.
 */
export function OlcuSaglayici({ children }: { children: ReactNode }) {
  const mobil = useMobil()
  return <OlcuBaglam.Provider value={mobil}>{children}</OlcuBaglam.Provider>
}
