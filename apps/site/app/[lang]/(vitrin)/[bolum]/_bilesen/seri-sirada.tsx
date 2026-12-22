'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { NextSteps } from '@/components/ds/navigation/NextSteps'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir } from '@/components/ds/shell/SectionRail'

/**
 * Seri sayfasının "Sırada ne var?" bandı (TSR-150, SR-89..92). Kartlar düğmedir (DS `NextSteps`): bağlantılı olanlar sayfa geçişiyle açılır
 * (`router.push`), `hedef` verilenler aynı sayfadaki bölüme kaydırır. Yalnız düz veri alır; sözlük metni sunucudan gelir. Teklif listesini açan
 * kart ve "Kataloğu açın" bu dilimde yoktur (kabuk liste paneli ve katalog görüntüleyici ayrı işlerdir, raporda).
 */

export interface SeriSiradaEylem {
  ad: string
  alt?: string
  /** Sayfa geçişi. */
  href?: string
  /** Aynı sayfada kaydırılacak bölüm kimliği. */
  hedef?: string
}

export interface SeriSiradaProps {
  baslik: string
  durum: string
  basaDon: string
  satirBaslik: string
  satirlar: Array<{ ad: string; alt: string; foto?: string; href: string }>
  eylemler: SeriSiradaEylem[]
}

export function SeriSirada({ baslik, durum, basaDon, satirBaslik, satirlar, eylemler }: SeriSiradaProps) {
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  return (
    <NextSteps
      baslik={baslik}
      durum={durum}
      basaDon={basaDon}
      {...(satirlar.length === 0 ? {} : { satirBaslik })}
      satirlar={satirlar.map((s) => ({ ad: s.ad, alt: s.alt, ...(s.foto === undefined ? {} : { foto: s.foto }), onClick: () => router.push(s.href) }))}
      eylemler={eylemler.map((e) => ({
        ad: e.ad,
        ...(e.alt === undefined ? {} : { alt: e.alt }),
        onClick: () => {
          if (e.hedef !== undefined) bolumeKaydir(e.hedef)
          else if (e.href !== undefined) router.push(e.href)
        },
      }))}
      mobil={mobil}
    />
  )
}
