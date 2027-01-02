'use client'

import React from 'react'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { GrupSerit } from './grup-ust'

/**
 * Ürünler kökü sayfasının masaüstü konum şeridi (UK-4, kabul tablosu TSR-204): prototipte "Anasayfa › Ürünler" şeridi ağaç ve başlığın ÜSTÜNDE,
 * sayfa içeriği kadar geniştir (nav[aria-label=Konum] x40 y172, h1 y225); yeni sitede kök sayfada şerit yoktu (h1 y177, 48 px yukarıda).
 * Telefonda şerit çizilmez: prototipte telefon kapağı `PageCover sade` ile başlar (UK-17), şerit değil. Şerit mantığı grup sayfasıyla ortak (`GrupSerit`).
 */
export function UrunlerKokuSerit({ ad, konum, geri, metin }: { ad: string; konum: { ad: string; href?: string }[]; geri: { ad: string; href?: string }; metin: Record<string, string> }) {
  const mobil = React.useContext(OlcuBaglam)
  if (mobil) return null
  return <GrupSerit ad={ad} konum={konum} geri={geri} metin={metin} />
}
