'use client'

import React from 'react'
import { SeriesHeader } from '@/components/ds/cover/SeriesHeader'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir, SectionRail, type SectionRailBolum } from '@/components/ds/shell/SectionRail'

/**
 * Seri sayfasının üst bölümü (TSR-150, SR-14, 15, 18..22, 24..29; prototip `Aile.dc.html` seri kipi). İstemci ucu yalnız ölçü (telefon /
 * masaüstü) ve "Modeller ↓" kaydırması için: yapışkan konum + bölüm şeridi (`SectionRail`) ve kapak (`SeriesHeader`: marka logosu, seri adı,
 * açıklama, değer hücreleri). Seri sayfasında teklif ya da sepet düğmesi yoktur. Değeri olmayan hücre çizilmez; açıklama yoksa alt satır yoktur.
 */

export interface SeriUstProps {
  dil: 'tr' | 'en'
  /** Seri adı (marka öneki çıkarılmış; marka adı logo varsa yalnız ekran okuyucuya kalır). */
  ad: string
  marka?: string
  markaLogo?: string
  tanim: string | null
  kapakFoto?: string
  /** Kapak fotoğrafının alt metni (seri adı, dile göre). */
  kapakAlt: string
  degerler: Array<{ e: string; v: string | null }>
  konum: Array<{ ad: string; href?: string }>
  geri: { ad: string; href?: string }
  bolumler: SectionRailBolum[]
  /** "Modeller ↓" düğmesinin yazısı ve hedef bölüm kimliği. */
  modellerDugmesi: string
  modellerHedefi: string
  metin: Record<string, string>
}

export function SeriUst({ dil, ad, marka, markaLogo, tanim, kapakFoto, kapakAlt, degerler, konum, geri, bolumler, modellerDugmesi, modellerHedefi, metin }: SeriUstProps) {
  const mobil = React.useContext(OlcuBaglam)
  const dilKodu = dil === 'tr' ? 'TR' : 'EN'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-14)' }}>
      <SectionRail mobil={mobil} metin={metin} konum={konum} geri={geri} sayfaAdi={ad} bolumler={bolumler} />
      <SeriesHeader
        dil={dilKodu}
        seriAdi={ad}
        {...(marka === undefined ? {} : { marka })}
        {...(markaLogo === undefined ? {} : { markaLogo })}
        {...(tanim === null ? {} : { seriTanimi: tanim })}
        {...(kapakFoto === undefined ? {} : { foto: { src: kapakFoto, alt: kapakAlt } })}
        degerler={degerler}
        onBul={() => {
          bolumeKaydir(modellerHedefi)
        }}
        bulEtiketi={modellerDugmesi}
        mobil={mobil}
        metin={metin}
      />
    </div>
  )
}
