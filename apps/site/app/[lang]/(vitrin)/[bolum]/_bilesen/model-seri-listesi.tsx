'use client'

import React from 'react'
import { ModelList, type ModelListUrun } from '@/components/ds/listing/ModelList'
import { ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { ModelKomsusu } from '@/lib/katalog/sayfa/model-sayfasi'

/**
 * "Bu üründeki modeller" (TSR-150, MD-45..48): serinin bütün modelleri, bu sayfadaki dahil. İstemci ucu: sayfa numarası istemci durumudur
 * (DS `ModelList` işlev prop'ları ister), veri sunucudan düz gelir. Her satır ürün sayfasına gider (`href`); teklif düğmesi kabuktaki liste
 * bağlamına yazar (`ListeBaglam.ekle`, MD-48), kıyas DS satırında kabuk bağlamından gelir. Süzgeç YOK: prototipin çekmece süzgeci
 * (debi, basınç, ses aralığı) DS aralık girişleridir ve burada çizilmez; kapalı başlığa da gerek yoktur (liste açık, `onAcik` verilmez).
 */

export interface ModelSeriListesiProps {
  dil: 'tr' | 'en'
  baslik: string
  seriAdi?: string
  modeller: readonly ModelKomsusu[]
  /** Sütun başlıkları (`kol.<kod>` sözlük değerleri), `degerler` sırasıyla. */
  sutunlar: readonly string[]
  metin: Record<string, string>
}

export function ModelSeriListesi({ dil, baslik, seriAdi, modeller, sutunlar, metin }: ModelSeriListesiProps) {
  const mobil = React.useContext(OlcuBaglam)
  const ekle = React.useContext(ListeBaglam)?.ekle
  const [sayfa, setSayfa] = React.useState(1)
  const onEkle = (sku: string, eylem: 'teklif' | 'sepet') => {
    if (eylem !== 'teklif' || ekle === undefined) return
    const m = modeller.find((x) => x.sku === sku)
    if (m === undefined) return
    ekle({ sku, adlar: m.adlar, adresler: m.adresler, ...(m.gorsel === undefined ? {} : { foto: m.gorsel }) })
  }
  const urunler: ModelListUrun[] = modeller.map((m) => ({
    sku: m.sku,
    ad: m.ad,
    kod: m.sku,
    ...(seriAdi === undefined ? {} : { seri: seriAdi }),
    degerler: m.degerler.map((d) => ({ v: d.v, ...(d.birim === undefined ? {} : { birim: d.birim }) })),
    ...(m.href === undefined ? {} : { href: m.href }),
    ...(m.gorsel === undefined ? {} : { gorseller: [m.gorsel], seriGorseli: true }),
  }))
  return (
    <ModelList
      baslik={baslik}
      modeller={urunler}
      sutunlar={[...sutunlar]}
      sayfa={sayfa}
      onSayfa={setSayfa}
      sayfaBoyutu={24}
      kip="teklif"
      {...(ekle === undefined ? {} : { onEkle })}
      mobil={mobil}
      metin={metin}
      dil={dil === 'tr' ? 'TR' : 'EN'}
      yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
    />
  )
}
