'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CompareTable } from '@/components/ds/data/CompareTable'
import { ModelList, type ModelListUrun } from '@/components/ds/listing/ModelList'
import { ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { ModelKomsusu } from '@/lib/katalog/sayfa/model-sayfasi'

/**
 * "Bu üründeki modeller" (TSR-150, MD-45..48): serinin bütün modelleri, bu sayfadaki dahil. İstemci ucu: sayfa numarası, liste açılışı ve
 * sütun başlığı gezintisi istemci durumudur (DS `ModelList` ve `CompareTable` işlev prop'ları ister), veri sunucudan düz gelir.
 *
 * Üstte komşu model tablosu (MD-46): her model bir sütun, satırlar Debi, Statik basınç, Güç ve Ses; bu modelin sütunu vurgulu ve "bu model"
 * yazar; sütun başlığı o modelin sayfasına götürür; altında "Değerler en yüksek kademede" notu. Altında sayfalı model listesi (açılır başlık):
 * her satır ürün sayfasına gider (`href`), teklif düğmesi kabuktaki liste bağlamına yazar (`ListeBaglam.ekle`, MD-48), kıyas DS satırında
 * kabuk bağlamından gelir. Süzgeç YOK: prototipin çekmece süzgeci DS aralık girişleridir ve burada çizilmez.
 */

export interface ModelSeriTablosu {
  /** Her model bir sütun: kısa ad ("Ø100"), tam ad (üzerine gelince) ve gidilecek adres. */
  kolonlar: ReadonlyArray<{ kisa: string; tam: string; href?: string }>
  /** Değeri olmayan satır `satirlar`a girmez (en az bir sütunda değer varsa çizilir, boş hücre boş kalır). */
  satirlar: ReadonlyArray<{ ad: string; birim: string; degerler: ReadonlyArray<string | null> }>
  /** Bu modelin sütunu (0'dan); sütun yoksa -1. */
  secili: number
  seciliEtiketi: string
  /** "Değerler en yüksek kademede, katalog tablosundan." */
  not: string
}

export interface ModelSeriListesiProps {
  dil: 'tr' | 'en'
  baslik: string
  /** Bölüm başlığının altındaki satır ("5 model · Seri adı"). */
  altBaslik?: string
  /** Açılır liste başlığı ("Modeller"). */
  listeBasligi: string
  seriAdi?: string
  modeller: readonly ModelKomsusu[]
  tablo: ModelSeriTablosu
  /** Sütun başlıkları (`kol.<kod>` sözlük değerleri), `degerler` sırasıyla. */
  sutunlar: readonly string[]
  metin: Record<string, string>
}

export function ModelSeriListesi({ dil, baslik, altBaslik, listeBasligi, seriAdi, modeller, tablo, sutunlar, metin }: ModelSeriListesiProps) {
  const mobil = React.useContext(OlcuBaglam)
  const ekle = React.useContext(ListeBaglam)?.ekle
  const router = useRouter()
  const [sayfa, setSayfa] = React.useState(1)
  const [acik, setAcik] = React.useState(true)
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
    ...(m.gorsel === undefined ? {} : { gorseller: [m.gorsel] }),
  }))
  const yerelDil = dil === 'tr' ? 'TR' : 'EN'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bosluk-16)', minWidth: 0 }}>
      <SectionHeading baslik={baslik} {...(altBaslik === undefined ? {} : { alt: altBaslik })} mobil={mobil} />
      {tablo.satirlar.length === 0 ? null : (
        <CompareTable
          dil={yerelDil}
          kartIci
          mobil={mobil}
          kolonlar={tablo.kolonlar.map((k) => ({
            kisa: k.kisa,
            tam: k.tam,
            ...(k.href === undefined ? {} : { onAc: () => router.push(k.href ?? '') }),
          }))}
          satirlar={tablo.satirlar.map((r) => ({ ad: r.ad, birim: r.birim, degerler: [...r.degerler] }))}
          {...(tablo.secili < 0 ? {} : { secili: tablo.secili, seciliEtiket: tablo.seciliEtiketi })}
          not={tablo.not}
          ozellikEtiketi={baslik}
        />
      )}
      <ModelList
        baslik={listeBasligi}
        modeller={urunler}
        sutunlar={[...sutunlar]}
        sayfa={sayfa}
        onSayfa={setSayfa}
        sayfaBoyutu={24}
        kip="teklif"
        acik={acik}
        onAcik={setAcik}
        {...(ekle === undefined ? {} : { onEkle })}
        mobil={mobil}
        metin={metin}
        dil={yerelDil}
        yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
      />
    </div>
  )
}
