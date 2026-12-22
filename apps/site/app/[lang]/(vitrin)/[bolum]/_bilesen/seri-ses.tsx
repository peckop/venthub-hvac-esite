'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { SoundTable } from '@/components/ds/product/SoundTable'
import { ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { SeriModeli, SeriSesModeli } from '@/lib/katalog/sayfa/seri-sayfasi'

/**
 * Seri sayfasının "Ses" bölümü gövdesi (TSR-150, SR-60..64): DS `SoundTable` (en sessiz cümlesi, 20-60 dB(A) ölçeği, 3 hız değeri, model
 * satırı açılır). İstemci ucu: açık satır DS'nin kendi durumudur; teklif düğmesi kabuğun liste bağlamına yazar, kıyas DS'nin kendi kabuk
 * bağlamındandır. Çağıran yalnız tablo çizilecekse (en az bir modelde ≥2 hız değeri) bu bileşeni kullanır; DS de aksi hâlde kendini çizmez.
 */

export interface SeriSesProps {
  dil: 'tr' | 'en'
  ses: readonly SeriSesModeli[]
  /** Teklif listesine ekleme için iki dilin adı ve adresi (sku ile aranır). */
  modeller: readonly SeriModeli[]
  metin: Record<string, string>
}

export function SeriSes({ dil, ses, modeller, metin }: SeriSesProps) {
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  const liste = React.useContext(ListeBaglam)
  const ekle = liste?.ekle
  const onEkle = (sku: string) => {
    if (ekle === undefined) return
    const m = modeller.find((x) => x.sku === sku)
    if (m === undefined) return
    ekle({ sku, adlar: m.adlar, adresler: m.adresler, ...(m.gorseller[0] === undefined ? {} : { foto: m.gorseller[0] }) })
  }
  const onAc = (sku: string) => {
    const href = ses.find((x) => x.sku === sku)?.href
    if (href !== undefined) router.push(href)
  }
  return (
    <SoundTable
      modeller={ses.map((m) => ({ sku: m.sku, ad: m.ad, hizlar: m.hizlar, ...(m.foto === undefined ? {} : { foto: m.foto }) }))}
      listede={Object.fromEntries(ses.map((m) => [m.sku, (liste?.adet(m.sku) ?? 0) > 0]))}
      {...(ekle === undefined ? {} : { onEkle })}
      onAc={onAc}
      mobil={mobil}
      metin={metin}
      yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
    />
  )
}
