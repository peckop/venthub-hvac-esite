'use client'

import React from 'react'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'

/**
 * Site haritasının üst bölümü (URN-242): konum satırı ve sayfa başlığı. İstemci ucu yalnız telefon kipi için: DS `SectionRail`
 * konumu telefonda çizmez (kabuğun ‹ düğmesi), `PageTitle` başlığı telefonda küçük boyda yazar. Metinler sunucudan gelir.
 */
export function SiteHaritasiUst({
  baslik,
  alt,
  anaSayfa,
  metin,
}: {
  baslik: string
  alt: string
  anaSayfa: { ad: string; href: string }
  metin: Record<string, string>
}) {
  const mobil = React.useContext(OlcuBaglam)
  return (
    <div style={{ marginTop: 'calc(-1 * var(--kapak-ust))' /* 12-21 kabul: kabuk zaten --kapak-ust üst boşluk veriyor (metin-ust ile aynı) */ }}>
      <SectionRail mobil={mobil} metin={metin} konum={[anaSayfa, { ad: baslik }]} bolumler={[]} />
      {/* Kabuktaki düzen: içerik konum satırının (telefonda başlığın) `--kapak-ust` altında başlar. */}
      <div style={{ marginTop: 'var(--kapak-ust)', maxWidth: 760 }}>
        <PageTitle mobil={mobil} baslik={baslik} alt={alt} />
      </div>
    </div>
  )
}
