'use client'

import React from 'react'
import { BrandCover, type BrandCoverDal } from '@/components/ds/cover/BrandCover'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'

/**
 * Marka sayfasının üst bölümü (URN-202; MRK-1..21): konum satırı (Anasayfa › Markalar › marka adı, son öğe bağlantısız) ve kapak. İstemci ucu yalnız
 * ölçü bağlamı için: kapak (`BrandCover`) telefon kipini `mobil` prop'uyla ister ve sunucu bileşeni görüntü alanını bilmez; kabuğun `OlcuBaglam`ı burada
 * okunup kapağa verilir (MRK-4, 5, 12). Metinler ve veri düz prop olarak sunucudan gelir (`INV-YENI-SITE-SOZLUK-3`: tam sözlük istemciye taşınmaz).
 */
export interface MarkaKapagiProps {
  konum: { ad: string; href?: string }[]
  /** Konum şeridinin sözlük metni (`MetinUst` ile aynı anahtarlar). */
  konumMetin: Record<string, string>
  ad: string
  logo?: string
  cumle?: string
  kunye: { k: string; v: string }[]
  web?: string
  dallar: BrandCoverDal[]
}

export function MarkaKapagi({ konum, konumMetin, ad, logo, cumle, kunye, web, dallar }: MarkaKapagiProps) {
  const mobil = React.useContext(OlcuBaglam)
  return (
    <div style={{ marginTop: 'calc(-1 * var(--kapak-ust))' /* kabuk içeriğe zaten --kapak-ust üst boşluk verir; şerit başlığın hemen altında olmalı (MetinUst ile aynı) */ }}>
      <SectionRail mobil={mobil} metin={konumMetin} konum={konum} bolumler={[]} />
      <div style={{ marginTop: 'var(--kapak-ust)' }}>
        <BrandCover
          ad={ad}
          mobil={mobil}
          {...(logo === undefined ? {} : { logo })}
          {...(cumle === undefined ? {} : { cumle })}
          kunye={kunye}
          {...(web === undefined ? {} : { web: { href: web } })}
          dallar={dallar}
        />
      </div>
    </div>
  )
}
