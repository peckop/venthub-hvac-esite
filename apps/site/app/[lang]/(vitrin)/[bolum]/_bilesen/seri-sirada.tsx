'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { NextSteps } from '@/components/ds/navigation/NextSteps'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir } from '@/components/ds/shell/SectionRail'
import { KabukListeBaglam, ListePaneliBaglam } from '@/components/kabuk/liste-saglayici'
import { listeUrunSayisi } from './liste-sayisi'

/**
 * Seri sayfasının "Sırada ne var?" bandı (TSR-150, SR-89..92). Kartlar düğmedir (DS `NextSteps`): bağlantılı olanlar sayfa geçişiyle açılır
 * (`router.push`), `hedef` verilenler aynı sayfadaki bölüme kaydırır. Yalnız düz veri alır; sözlük metni sunucudan gelir. URN-260: "Teklif
 * listesine git (n ürün)" kabuktaki liste panelini açar, "Kataloğu açın" prototipteki yerinde durur (katalog sayfa görselleri yoksa alt satırı
 * boş-durum metni).
 */

export interface SeriSiradaEylem {
  ad: string
  alt?: string
  /** Sayfa geçişi. */
  href?: string
  /** Aynı sayfada kaydırılacak bölüm kimliği. */
  hedef?: string
  /** Sayfaya özgü işlem (öncelik alır): karşılaştır sayfasının "teklif listesine ekle" kartı. */
  onClick?: () => void
}

type KartEylemi = SeriSiradaEylem & { listeAc?: boolean }

export interface SeriSiradaProps {
  baslik: string
  durum: string
  basaDon: string
  satirBaslik: string
  satirlar: Array<{ ad: string; alt: string; foto?: string; href: string }>
  /** Kartlar, verilen sırayla; `liste` ve `katalog` konumunda kendi kartları araya girer (aşağıya bakın). */
  eylemler: SeriSiradaEylem[]
  /**
   * "Teklif listesine git (n ürün)" kartı (SR-90): kabuktaki liste panelini açar, n listedeki ürün sayısıdır. Liste boşken ya da henüz okunmamışken
   * (sunucu çıktısı, ilk istemci çizimi) sayı yazılmaz: şablonun parantezli kısmı atılır, "0" yazılmaz. Kart `eylemler`in `modellerHedefinden` sonra gelir.
   */
  liste?: {
    ad: string
    alt: string
    /** Liste boşken kart hiç çizilmez (Hesapla, HS-101); seri sayfasında kart her zaman durur ve sayı atılır. */
    bosGizle?: boolean
    /** Kart ilk sırada durur (tür sayfası, TR-101: liste kartı grup kartından önce); varsayılan: ilk eylemden sonra. */
    ilk?: boolean
  }
  /**
   * "Kataloğu açın" kartı (SR-90): katalog görüntüleyici katalog sayfa görsellerini ister (seri içerik dosyası); o gelene kadar kart belgeler
   * sayfasına gider (`href`, rota tablosundan); alt satırı boş-durum metnidir. `href` yoksa basınca bir şey açılmaz.
   */
  katalog?: { ad: string; alt: string; href?: string }
}

export function SeriSirada({ baslik, durum, basaDon, satirBaslik, satirlar, eylemler, liste, katalog }: SeriSiradaProps) {
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  const kabukListesi = React.useContext(KabukListeBaglam)
  const panel = React.useContext(ListePaneliBaglam)
  const n = listeUrunSayisi(kabukListesi)
  const listeKarti: KartEylemi[] = liste === undefined || (liste.bosGizle === true && n === 0) ? [] : [{ ad: n > 0 ? liste.ad.split('{n}').join(String(n)) : liste.ad.replace(/\s*\([^)]*\)\s*$/, ''), alt: liste.alt, listeAc: true }]
  const katalogKarti: KartEylemi[] = katalog === undefined ? [] : [{ ad: katalog.ad, alt: katalog.alt, ...(katalog.href === undefined ? {} : { href: katalog.href }) }]
  const tum: KartEylemi[] = liste?.ilk === true ? [...listeKarti, ...katalogKarti, ...eylemler] : [...eylemler.slice(0, 1), ...listeKarti, ...katalogKarti, ...eylemler.slice(1)]
  return (
    <NextSteps
      baslik={baslik}
      durum={durum}
      basaDon={basaDon}
      {...(satirlar.length === 0 ? {} : { satirBaslik })}
      satirlar={satirlar.map((s) => ({ ad: s.ad, alt: s.alt, ...(s.foto === undefined ? {} : { foto: s.foto }), onClick: () => router.push(s.href) }))}
      eylemler={tum.map((e) => ({
        ad: e.ad,
        ...(e.alt === undefined ? {} : { alt: e.alt }),
        onClick: () => {
          if (e.onClick !== undefined) e.onClick()
          else if (e.listeAc === true) panel.ayarla(true)
          else if (e.hedef !== undefined) bolumeKaydir(e.hedef)
          else if (e.href !== undefined) router.push(e.href)
        },
      }))}
      mobil={mobil}
    />
  )
}
