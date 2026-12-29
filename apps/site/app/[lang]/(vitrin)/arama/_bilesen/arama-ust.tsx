'use client'

import React from 'react'
import { PageTitle } from '@/components/ds/cover/PageTitle'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'

/**
 * Arama sayfasının üst bölümü (URN-189 / TSR-308). İstemci ucu yalnız ölçü (telefon / masaüstü) için (`MetinUst` ile aynı gerekçe).
 *
 * Kırıntı şeridi (`AramaSerit`) sayfa sütununun ÇOCUĞUDUR, 760 px'lik başlık bloğunun içinde değil: prototipte (Arama.dc `SiteShell serit`) şerit
 * kabuktadır, içerik kadar geniştir (1440×48) ve kaydırınca üst başlığın altında yapışık kalır. Yapışkan (`sticky`) kutunun sınırı üst öğesidir;
 * şerit 760 px × ~119 px'lik başlık bloğunun içindeyken hem 760'a daralıyor hem de blok ekrandan çıkınca şerit onunla gidiyordu (1604'te 620 px
 * kaydırmada üst −403). `GrupSerit` ile aynı kalıp: kabuk içeriğe zaten `--kapak-ust` üst boşluk verir, şerit en üstte (üst kenar eksi); şerit ile
 * başlık arası yine `--kapak-ust`, aralığın `--space-block` kısmını sayfa sütunu aralığı verir, kalanı `AramaSutunu`nun üst kenarı tamamlar (alt
 * kenar `SectionRail`in telefon kolunda `cek` durumunda kendi değerini taşıdığından şeride verilmez).
 */

export interface AramaSeritProps {
  konum: { ad: string; href?: string }[]
  metin: Record<string, string>
}

/**
 * Şeridin altındaki sayfa sütununa verilen üst kenar: `--space-block` (sütun aralığı) + bu = `--kapak-ust`. YALNIZ `md` ve üstünde: telefonda
 * `SectionRail` konum ve geri yokken hiçbir şey çizmez (`null`), sütunun üstünde aralık da yoktur; eski `calc(--kapak-ust - --space-block)` orada
 * -8 verip başlığı 2 px'e çekiyordu (prototip 10; URN-429, 375 ölçümü). Masaüstü değeri 20 - 30 = -10 = `-mt-bosluk-10` (1366 değişmez).
 */
export const ARAMA_SUTUNU_UST_KENAR_SINIFI = 'md:-mt-bosluk-10'

export function AramaSerit({ konum, metin }: AramaSeritProps) {
  const mobil = React.useContext(OlcuBaglam)
  return <SectionRail mobil={mobil} metin={metin} konum={konum} bolumler={[]} style={{ marginTop: 'calc(-1 * var(--kapak-ust))' }} />
}

/** Sayfa başlığı (h1): `MetinUst` ile aynı `PageTitle`, şeritsiz. */
export function AramaBaslik({ baslik }: { baslik: string }) {
  const mobil = React.useContext(OlcuBaglam)
  return <PageTitle mobil={mobil} baslik={baslik} />
}
