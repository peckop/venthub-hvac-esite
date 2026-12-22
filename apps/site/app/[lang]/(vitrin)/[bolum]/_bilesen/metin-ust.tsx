'use client'

import React from 'react'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'

/**
 * Metin sayfalarının (yasal, hakkımızda; URN-208) üst bölümü: konum satırı, isteğe bağlı sekmeler ve sayfa başlığı. İstemci ucu
 * yalnız telefon kipi için (`SiteHaritasiUst` ile aynı gerekçe). Sekmeler sunucuda çizilip `children` olarak gelir.
 */
export function MetinUst({
  baslik,
  alt,
  konum,
  metin,
  children,
}: {
  baslik: string
  alt?: string
  konum: { ad: string; href?: string }[]
  metin: Record<string, string>
  children?: React.ReactNode
}) {
  const mobil = React.useContext(OlcuBaglam)
  return (
    <div style={{ marginTop: 'calc(-1 * var(--kapak-ust))' /* 12-21 kabul: kabuk içeriğe zaten --kapak-ust üst boşluk veriyor; şerit kabuktaki gibi başlığın hemen altında olmalı, boşluk şeridin altında (konum +17, H1 +19, telefonda +10) */ }}>
      <SectionRail mobil={mobil} metin={metin} konum={konum} bolumler={[]} />
      <div className="flex flex-col gap-bosluk-20" style={{ marginTop: 'var(--kapak-ust)' }}>
        {children}
        <div style={alt === undefined ? undefined : { maxWidth: 760 }}>
          <PageTitle mobil={mobil} baslik={baslik} alt={alt} />
        </div>
      </div>
    </div>
  )
}
