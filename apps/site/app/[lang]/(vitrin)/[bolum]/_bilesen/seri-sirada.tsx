'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { NextSteps } from '@/components/ds/navigation/NextSteps'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bolumeKaydir } from '@/components/ds/shell/SectionRail'
import { KabukListeBaglam, ListePaneliBaglam } from '@/components/kabuk/liste-saglayici'
import type { KatalogAdimi } from '@/lib/katalog/sayfa/katalog-adimi'
import { useKatalogKipiAc } from './katalog-kipi'
import { listeUrunSayisi } from './liste-sayisi'

/**
 * Seri sayfasının "Sırada ne var?" bandı (TSR-150, SR-89..92). Kartlar düğmedir (DS `NextSteps`): bağlantılı olanlar sayfa geçişiyle açılır
 * (`router.push`), `hedef` verilenler aynı sayfadaki bölüme kaydırır. Yalnız düz veri alır; sözlük metni sunucudan gelir. URN-260: "Teklif
 * listesine git (n ürün)" kabuktaki liste panelini açar. URN-352: katalog adımı mod varsa modu açar, yoksa PDF'i indirir, ikisi de yoksa çizilmez.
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
  /**
   * `href` + `onClick` birlikte ve `bag: true`: kart GERÇEK bağlantıdır (JavaScript yokken, yeni sekmede ve Ctrl/Shift/orta tıkta `href`e gider); düz sol tıkta
   * varsayılan engellenir, `onClick` çalışır ve odak karta verilir (Safari bağlantıya tıklamada odak vermez; panel kapanınca odak karta dönsün). URN-434.
   */
  bag?: boolean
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
    /** Liste boşken kart hiç çizilmez (prototip: liste boşsa eylem yok; Hesapla HS-101, seri ve aile sayfası URN-372/A4b); yoksa kart durur ve sayı atılır. */
    bosGizle?: boolean
    /** Kart ilk sırada durur (tür sayfası, TR-101: liste kartı grup kartından önce); varsayılan: ilk eylemden sonra. */
    ilk?: boolean
  }
  /**
   * Katalog adımı (URN-352; karar `katalogAdimi`): `ac` katalog modunu ilk sayfadan açar (kap yoksa basınca bir şey olmaz), `indir` serinin katalog
   * PDF'ini yeni sekmede açar. Adım yoksa (mod da PDF de yok) `katalog` verilmez ve kart çizilmez.
   */
  katalog?: KatalogAdimi
}

export function SeriSirada({ baslik, durum, basaDon, satirBaslik, satirlar, eylemler, liste, katalog }: SeriSiradaProps) {
  const router = useRouter()
  const mobil = React.useContext(OlcuBaglam)
  const kabukListesi = React.useContext(KabukListeBaglam)
  const panel = React.useContext(ListePaneliBaglam)
  const n = listeUrunSayisi(kabukListesi)
  const listeKarti: KartEylemi[] = liste === undefined || (liste.bosGizle === true && n === 0) ? [] : [{ ad: n > 0 ? liste.ad.split('{n}').join(String(n)) : liste.ad.replace(/\s*\([^)]*\)\s*$/, ''), alt: liste.alt, listeAc: true }]
  const kipAc = useKatalogKipiAc()
  const katalogKarti: KartEylemi[] =
    katalog === undefined
      ? []
      : [
          {
            ad: katalog.ad,
            alt: katalog.alt,
            onClick:
              katalog.tur === 'ac'
                ? () => kipAc?.()
                : () => {
                    window.open(katalog.href, '_blank', 'noopener,noreferrer')
                  },
          },
        ]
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
        ...(e.bag === true && e.href !== undefined && e.onClick !== undefined ? { href: e.href } : {}),
        // DS `NextSteps` tıklamayı olayla çağırır (tür `() => void`; gerçek bağlantıda olay gelir).
        onClick: (olay?: React.MouseEvent<HTMLElement>) => {
          if (e.bag === true && e.href !== undefined && e.onClick !== undefined) {
            if (olay !== undefined) {
              if (olay.button !== 0 || olay.metaKey || olay.ctrlKey || olay.shiftKey || olay.altKey) return
              olay.preventDefault()
              olay.currentTarget.focus()
            }
            e.onClick()
            return
          }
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
