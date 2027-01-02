'use client'

import React from 'react'
import { SoundTable } from '@/components/ds/product/SoundTable'
import { KiyasBaglam, ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'

/**
 * Ses bölümünün ses ölçeği (TSR-150, MD-41, URN-260): DS `SoundTable` (20-60 dB(A) ölçeği, "En sessizi ... dB(A)" cümlesi, satıra basınca kademe
 * değerleri, teklif ve kıyas düğmeleri). İstemci ucu: açık satır durumu DS'nindir; teklif ve kıyas düğmeleri kabuk bağlamlarına yazar (MD-18/20 ile
 * aynı kalıp: `ListeBaglam.ekle` iki dilin adı ve adresiyle, listedeyken ikinci basış çıkarır). Değerler emiş tarafı (katalog Lp; ölçüm uzaklığı modelde saklanmaz, yazılmaz); emiş kaydı
 * yoksa ya da tek kademe varsa DS kendisi hiçbir şey çizmez. "Ürün sayfası" düğmesi VERİLMEZ: model kendi sayfasındadır, düğme işlevsiz olurdu.
 */
export interface ModelSesProps {
  dil: 'tr' | 'en'
  sku: string
  ad: string
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
  foto?: string
  /** Emiş Lp, kademe başına (katalog değeri, dB(A)). */
  hizlar: ReadonlyArray<{ ad: string; db: number }>
  metin: Record<string, string>
}

export function ModelSes({ dil, sku, ad, adlar, adresler, foto, hizlar, metin }: ModelSesProps) {
  const mobil = React.useContext(OlcuBaglam)
  const liste = React.useContext(ListeBaglam)
  const kiyas = React.useContext(KiyasBaglam)
  const listede = (liste?.adet(sku) ?? 0) > 0
  const bilgi = { adlar, adresler, ...(foto === undefined ? {} : { foto }) }

  const onEkle = () => {
    if (liste === null) return
    if (listede) {
      liste.onSil?.(sku)
      return
    }
    liste.ekle?.({ sku, ...bilgi })
  }

  return (
    <SoundTable
      modeller={[{ sku, ad, ...(foto === undefined ? {} : { foto }), hizlar: hizlar.map((h) => ({ ad: h.ad, db: h.db })) }]}
      kip="teklif"
      listede={{ [sku]: listede }}
      karsilastirmada={{ [sku]: kiyas?.skular.includes(sku) ?? false }}
      {...(liste?.ekle === undefined ? {} : { onEkle })}
      {...(kiyas === null ? {} : { onKarsilastir: () => kiyas.cevir(sku, bilgi) })}
      mobil={mobil}
      metin={metin}
      yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
    />
  )
}
