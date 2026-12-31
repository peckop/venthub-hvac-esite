'use client'

import React from 'react'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { SectionRail } from '@/components/ds/shell/SectionRail'

/**
 * Hesapla giriş sayfasının yol satırı (TSR-331, HS3-33): "Anasayfa › Hesapla"; son parça bağlantı değildir. İstemci ucu yalnız telefon kipi içindir
 * (`MetinUst` ile aynı gerekçe); sayfanın geri kalanı sunucuda çizilir. Araç sayfası aynı şeridi `HesaplaGovdesi` içinden çizer (HS3-12).
 */
export function HesaplaSerit({ konum, metin }: { konum: { ad: string; href?: string }[]; metin: Record<string, string> }) {
  const mobil = React.useContext(OlcuBaglam)
  return <SectionRail mobil={mobil} metin={metin} konum={konum} bolumler={[]} />
}
