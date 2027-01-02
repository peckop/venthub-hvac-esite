'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { SectionHeading } from '@/components/ds/content/SectionHeading'
import { CompareTable } from '@/components/ds/data/CompareTable'
import { ModelList, type ModelListUrun } from '@/components/ds/listing/ModelList'
import { ListeBaglam, OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { Panel } from '@/components/ds/surface/Panel'
import type { ModelKomsusu } from '@/lib/katalog/sayfa/model-sayfasi'

/**
 * "Bu üründeki modeller" (TSR-150, MD-45..48): serinin bütün modelleri, bu sayfadaki dahil. İstemci ucu: sayfa numarası, liste açılışı ve
 * sütun başlığı gezintisi istemci durumudur (DS `ModelList` ve `CompareTable` işlev prop'ları ister), veri sunucudan düz gelir.
 *
 * Komşu model tablosu (MD-46, prototip `Urun.dc` `PEN`): bu model ve iki yanındaki komşular, masaüstünde en çok 5 telefonda 3 sütun; her model bir
 * sütun, satırlar Debi, Statik basınç, Güç ve Ses; bu modelin sütunu vurgulu ve "bu model" yazar; sütun başlığı o modelin sayfasına götürür; altında
 * "Değerler en yüksek kademede" notu. Pencereye sığmayan model varsa (MD-45/47) bölüm başlığında "Tümü →" çıkar ve serinin bütün modellerini sayfalı
 * `ModelList` ile bir çekmecede (DS `Panel`) açar; sayfada ikinci bir "Modeller" listesi YOKTUR. Liste satırı ürün sayfasına gider (`href`), teklif
 * düğmesi kabuktaki liste bağlamına yazar (`ListeBaglam.ekle`, MD-48), kıyas DS satırında kabuk bağlamından gelir. Süzgeç YOK: prototipin çekmece
 * süzgeci DS aralık girişleridir ve burada çizilmez.
 */

/** Komşu penceresi: seçili modelin etrafında `genislik` sütun (prototip `Urun.dc`: bas = min(si - ⌊PEN/2⌋, n - PEN), alt sınır 0). Girdi değişmez. */
export function komsuPenceresi(tablo: ModelSeriTablosu, genislik: number): ModelSeriTablosu {
  const n = tablo.kolonlar.length
  if (n <= genislik) return tablo
  const si = Math.max(0, tablo.secili)
  const bas = Math.max(0, Math.min(si - Math.floor(genislik / 2), n - genislik))
  return {
    ...tablo,
    kolonlar: tablo.kolonlar.slice(bas, bas + genislik),
    satirlar: tablo.satirlar.map((r) => ({ ...r, degerler: r.degerler.slice(bas, bas + genislik) })),
    secili: tablo.secili < 0 ? -1 : tablo.secili - bas,
  }
}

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
  /** Çekmece başlığının altındaki satır ("12 model", prototip `Urun.dc` `tumPanel.alt`): seri adı çekmece başlığıdır, bölüm altı satırdaki "· Seri adı" eki burada yoktur. */
  cekmeceAlt?: string
  /** "Tümü →" bağlantısı ve erişilebilir adı ("Ürünün bütün modelleri (12)"); komşu penceresine sığmayan model varsa kullanılır. */
  tumu: { metin: string; aria: string }
  seriAdi?: string
  modeller: readonly ModelKomsusu[]
  tablo: ModelSeriTablosu
  /** Sütun başlıkları (`kol.<kod>` sözlük değerleri), `degerler` sırasıyla. */
  sutunlar: readonly string[]
  metin: Record<string, string>
}

export function ModelSeriListesi({ dil, baslik, altBaslik, cekmeceAlt, tumu, seriAdi, modeller, tablo, sutunlar, metin }: ModelSeriListesiProps) {
  const mobil = React.useContext(OlcuBaglam)
  const ekle = React.useContext(ListeBaglam)?.ekle
  const router = useRouter()
  const [sayfa, setSayfa] = React.useState(1)
  const [cekmece, setCekmece] = React.useState(false)
  const pencere = mobil ? 3 : 5
  const gorunen = komsuPenceresi(tablo, pencere)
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
    ...(m.gorsel === undefined ? {} : { gorseller: [m.gorsel], ...(m.seriGorseli === true ? { seriGorseli: true } : {}) }),
  }))
  const yerelDil = dil === 'tr' ? 'TR' : 'EN'
  // URN-410 ek: prototip `k-seri` başlık ile gövde arası `--bolum-ic` (masaüstü 16, telefon 10); sabit 16 telefonda +6 veriyordu.
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--bolum-ic)', minWidth: 0 }}>
      <SectionHeading
        baslik={baslik}
        {...(altBaslik === undefined ? {} : { alt: altBaslik })}
        {...(modeller.length > pencere ? { tumu: { metin: tumu.metin, aria: tumu.aria, onClick: () => setCekmece(true) } } : {})}
        mobil={mobil}
      />
      {gorunen.satirlar.length === 0 ? null : (
        <CompareTable
          dil={yerelDil}
          kartIci
          mobil={mobil}
          kolonlar={gorunen.kolonlar.map((k) => ({
            kisa: k.kisa,
            tam: k.tam,
            ...(k.href === undefined ? {} : { onAc: () => router.push(k.href ?? '') }),
          }))}
          satirlar={gorunen.satirlar.map((r) => ({ ad: r.ad, birim: r.birim, degerler: [...r.degerler] }))}
          {...(gorunen.secili < 0 ? {} : { secili: gorunen.secili, seciliEtiket: gorunen.seciliEtiketi })}
          not={gorunen.not}
          ozellikEtiketi={baslik}
        />
      )}
      <Panel acik={cekmece} onKapat={() => setCekmece(false)} baslik={seriAdi ?? baslik} {...(cekmeceAlt === undefined ? {} : { alt: cekmeceAlt })} mobil={mobil} sorma metin={metin}>
        <ModelList
          modeller={urunler}
          sutunlar={[...sutunlar]}
          sayfa={sayfa}
          onSayfa={setSayfa}
          sayfaBoyutu={24}
          kip="teklif"
          onAc={(sku) => {
            // Satır tıklaması çekmeceyi kapatır ve modelin sayfasına gider (URN-360); adresi olmayan satır yalnız kapatır.
            const href = modeller.find((x) => x.sku === sku)?.href
            setCekmece(false)
            if (href !== undefined && href !== '') router.push(href)
          }}
          {...(ekle === undefined ? {} : { onEkle })}
          mobil={mobil}
          metin={metin}
          dil={yerelDil}
          yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
        />
      </Panel>
    </div>
  )
}
