'use client'

import { useRouter } from 'next/navigation'
import { useContext } from 'react'
import { ModelRow } from '@/components/ds/listing/ModelRow'
import { ListeBaglam } from '@/components/ds/shell/KiyasBaglam'
import { useMobil } from '@/components/kabuk/mobil-mi'

/**
 * Arama sonucunun model satırı (URN-203 AR-19..25, AR-31): DS `ModelRow` + iki bağ.
 *  - Teklif listesine ekleme (AR-24): `onEkle(sku, 'teklif')` kabuğun liste bağlamına (`ListeBaglam.ekle`, `TeklifKabugu` verir; depo
 *    tarayıcıda `vh-liste`) yazar; satırın "listede" durumunu ve adedi `ModelRow` aynı bağlamdan (`adet`) okur. Kabuk yoksa düğme çalışmaz,
 *    çökmez.
 *  - Kıyas (AR-25): `ModelRow` `KiyasBaglam`'dan (`SiteShell`) kendisi okur; burada ek bağ yoktur. Tepsi kabuktadır.
 * Satır bağlantısı, `href` varsa modelin gerçek adresidir (sayfa içi gezinme `router.push`; ad ayrıca gerçek `<a>`dır).
 * Modelin kendi görseli bu okumada yoktur: serinin kapağı kullanılır ve `seriGorseli` VERİLİR (URN-410, 26 Aralık ölçümü): güncel prototip
 * (Arama.dc, çatı fanı sorgusu) seri görselli her satırda "Seri görseli" etiketini çizer, sahne 44 + etiket 16,9 ile satır 76,6 px'tir (etiketsiz 73,7).
 * (Önceki AR-19/AR-20 kararı etiketsizdi; prototip değişti.) Değer sütunları (debi, ses; AR-22)
 * ve motor tipi (AR-21) modelin `teknik` alanından gelir, değeri olmayan sütun "—" yazar. Fiyat SATIS işidir (AR-23); kip `teklif`
 * olduğundan fiyat sütunu boştur.
 */

export interface ModelSatiriVerisi {
  sku: string
  ad: string
  href?: string
  seriAd: string
  /** Motor tipi ("EC"): satırın alt yazısında kodun yanında yazar (AR-21). */
  motor?: string
  /** Değer sütunları (AR-22); değeri olmayanın `v`si `null`, satır "—" yazar. */
  degerler: { v: string | null; birim?: string; ek?: string }[]
  foto?: string
  /** `foto` serinin fotoğrafıdır: rozet çizilir (URN-449); verilmemişse etiketli sayılır. */
  seriGorseli?: boolean
  adlar: { tr: string | null; en: string | null }
  adresler: { tr: string | null; en: string | null }
}

export function ModelSatiri({ model, metin, yerel }: { model: ModelSatiriVerisi; metin: Record<string, string>; yerel: string }) {
  const router = useRouter()
  const liste = useContext(ListeBaglam)
  const mobil = useMobil()
  const ekle = liste?.ekle
  const href = model.href
  return (
    <ModelRow
      urun={{
        sku: model.sku,
        ad: model.ad,
        kod: model.sku,
        seri: model.seriAd,
        degerler: model.degerler.map((d) => ({ v: d.v, ...(d.birim === undefined ? {} : { birim: d.birim }), ...(d.ek === undefined ? {} : { ek: d.ek }) })),
        ...(model.motor === undefined ? {} : { motor: model.motor }),
        ...(href === undefined ? {} : { href }),
        ...(model.foto === undefined ? {} : { gorseller: [model.foto], seriGorseli: model.seriGorseli ?? true }),
      }}
      kip="teklif"
      seriGoster
      degerSayisi={2}
      mobil={mobil}
      metin={metin}
      yerel={yerel}
      onEkle={
        ekle === undefined
          ? undefined
          : (sku, eylem) => {
              if (eylem !== 'teklif') return
              ekle({ sku, adlar: model.adlar, adresler: model.adresler, ...(model.foto === undefined ? {} : { foto: model.foto }) })
            }
      }
      onAc={href === undefined ? undefined : () => router.push(href)}
    />
  )
}
