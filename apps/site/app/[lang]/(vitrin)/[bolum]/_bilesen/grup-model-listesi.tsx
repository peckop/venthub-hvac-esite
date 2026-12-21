'use client'

import React from 'react'
import { ModelList, type FiltreGrubu, type ModelListUrun } from '@/components/ds/listing/ModelList'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import type { GrupModeli } from '@/lib/katalog/sayfa/grup'

/**
 * Ürün grubu sayfasının "Tüm modeller" listesi (TSR-150, GR-60..70; prototip `UrunGrubu.dc.html` satır 30 ve `liste` değerleri). İstemci
 * ucu: açık/kapalı, süzgeç seçimi ve sayfa numarası istemci durumudur (DS `ModelList` işlev prop'ları ister); veri sunucudan düz gelir.
 *
 * Açılışta kapalıdır (GR-60), kapalıyken satırlar DOM'da kalır (SEO, DS kuralı). Süzgeç: ürün türü ve marka (≥2 seçenekli olanlar çizilir,
 * tek seçenekli grup çizilmez). Teknik süzgeçler (`KT.turSuzgec`: faz, motor, kanal çapı, koruma sınıfı) ve debi/basınç/ses aralıkları için
 * teknik alan sözlüğü verisi katalogda yoktur; aralık girişleri DS'nin kendi alanlarıdır. Teklif ve kıyas düğmeleri (GR-68, 69) DS satırındadır,
 * davranışları SATIS'a aittir (`onEkle`, `onKarsilastir` verilmez; kabuk bağlamı karşılar).
 */

export interface GrupModelListesiProps {
  dil: 'tr' | 'en'
  baslik: string
  modeller: readonly GrupModeli[]
  /** Sütun başlıkları (`kol.<kod>` sözlük değerleri), `degerler` sırasıyla. */
  sutunlar: readonly string[]
  /** Tür kimliği → görünen ad. */
  turAdlari: Readonly<Record<string, string>>
  /** Süzgeç grup başlıkları. */
  turBasligi: string
  markaBasligi: string
  metin: Record<string, string>
}

type Secili = Record<string, Array<string | number>>

function secenekler(degerler: readonly string[], adOf: (d: string) => string): FiltreGrubu['secenekler'] {
  const sayac = new Map<string, number>()
  for (const d of degerler) if (d !== '') sayac.set(d, (sayac.get(d) ?? 0) + 1)
  return [...sayac].map(([deger, n]) => ({ deger, ad: adOf(deger), n }))
}

export function GrupModelListesi({ dil, baslik, modeller, sutunlar, turAdlari, turBasligi, markaBasligi, metin }: GrupModelListesiProps) {
  const mobil = React.useContext(OlcuBaglam)
  const [acik, setAcik] = React.useState(false)
  const [secili, setSecili] = React.useState<Secili>({})
  const [sayfa, setSayfa] = React.useState(1)

  const urunler: ModelListUrun[] = modeller.map((m) => ({
    sku: m.sku,
    ad: m.ad,
    seri: m.seri,
    degerler: m.degerler.map((d) => ({ v: d.v, ...(d.birim === undefined ? {} : { birim: d.birim }) })),
    suz: { tur: m.tur, marka: m.marka_suz },
    ...(m.href === undefined ? {} : { href: m.href }),
    ...(m.marka === undefined ? {} : { marka: m.marka }),
    ...(m.kod === undefined ? {} : { kod: m.kod }),
    ...(m.gorsel === undefined ? {} : { gorseller: [m.gorsel], seriGorseli: true }),
  }))
  const gruplar: FiltreGrubu[] = [
    { id: 'tur', baslik: turBasligi, secenekler: secenekler(modeller.map((m) => m.tur), (d) => turAdlari[d] ?? d) },
    { id: 'marka', baslik: markaBasligi, secenekler: secenekler(modeller.map((m) => m.marka_suz), (d) => d) },
  ].filter((g) => g.secenekler.length > 1)

  return (
    <section id="k-modeller" data-bolum="" style={{ scrollMarginTop: 'var(--capa-pay)' }}>
      <ModelList
        filtreYan={!mobil}
        filtreDugmesi={mobil}
        acik={acik}
        onAcik={setAcik}
        baslik={baslik}
        modeller={urunler}
        gruplar={gruplar}
        sutunlar={[...sutunlar]}
        serit="tur"
        secili={secili}
        onSecili={(s) => {
          setSecili(s)
          setSayfa(1)
        }}
        sayfa={sayfa}
        onSayfa={setSayfa}
        sayfaBoyutu={24}
        kip="teklif"
        seriGoster
        mobil={mobil}
        metin={metin}
        dil={dil === 'tr' ? 'TR' : 'EN'}
        yerel={dil === 'tr' ? 'tr-TR' : 'en-GB'}
      />
    </section>
  )
}
