'use client'

import React from 'react'
import { BrandStory } from '@/components/ds/content/BrandStory'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

/**
 * Marka sayfasının "Kimdir?" bölümü (URN-202; MRK-22..35): DS `BrandStory` (zengin görünüm: üst etiket, "<Marka> hakkında" başlığı, paragraflar, kilometre
 * çizgisi, atıf numaraları ve "Kaynaklar · N" listesi). Her paragraf ve taş kaynak adresi taşır (veri `marka-tanitim.json`; kaynaksız öğe orada elenir),
 * hiçbiri yoksa DS bölümü çizmez. İstemci ucu yalnız telefon kipi için (`OlcuBaglam`); metin düz prop (`INV-YENI-SITE-SOZLUK-3`).
 */
export interface MarkaTanitimiProps {
  baslik: string
  /** Başlığın üstündeki etiket ("Kimdir?"). */
  ust: string
  kaynakBaslik: string
  ad: string
  web?: string
  kurulus?: string
  paragraf: { m: string; k: string[] }[]
  kilometre: { y: string; m: string; k: string[] }[]
}

export function MarkaTanitimi({ baslik, ust, kaynakBaslik, ad, web, kurulus, paragraf, kilometre }: MarkaTanitimiProps) {
  const mobil = React.useContext(OlcuBaglam)
  return (
    <BrandStory
      id="mrk-tanitim"
      gorunum="zengin"
      mobil={mobil}
      baslik={baslik}
      ust={ust}
      kaynakBaslik={kaynakBaslik}
      ad={ad}
      {...(web === undefined ? {} : { web })}
      {...(kurulus === undefined ? {} : { kurulus })}
      paragraf={paragraf}
      kilometre={kilometre}
      /* MRK-31 (kabul D3): prototipte "Kaynaklar · N" KAPALI gelir (aria-expanded=false); `kaynakAcik` verilmez, düğmeyle açılıp kapanır. */
    />
  )
}
