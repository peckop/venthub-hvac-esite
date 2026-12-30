'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { KiyasBaglam, ListeBaglam, ToastBaglam, type ListeyeEklenecek } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam } from '@/components/kabuk/liste-saglayici'
import type { HesaplaMetinFn } from './hesapla-ortak'

/**
 * Hesapla aracı: teklif listesi, karşılaştırma ve gezinme eylemleri (TSR-311 dilim 2b; şartname HS2-58, 83, 84, 118). Kaynak: çizim `app.jsx` satır 69-73.
 * Kabuk bağlamlarına yazar (`ListeBaglam`, `KiyasBaglam`; `grup-model-listesi.tsx` kalıbı). Çizimdeki önizleme tostu yoktur (HS2-118): gezinme gerçektir.
 * STS-168 (Tasarım kararı, şartname HS3-186): "Teklif listesine ekle" Hesapla'da adedi TOPLAMAZ, üzerine yazar (kart, seri ve model sayfaları +1 toplamaya
 * devam eder); ürün listedeyse "Adet N olarak güncellendi" tostu çıkar. Bir basış bir depo yazımıdır (`KabukListesi.uzerineYaz`).
 */
export interface EylemUrun {
  sku: string
  ad: string
  foto?: string | undefined
  /** Model sayfası adresi; yoksa "Modeli aç" çizilmez ve listeye adres yazılmaz */
  href?: string | undefined
}

export interface Eylemler {
  listede: (sku: string) => boolean
  kiyasta: (sku: string) => boolean
  /** Listede değilse `adet` ile ekler; listedeyse adedi `adet` OLARAK DEĞİŞTİRİR (toplamaz) ve "Adet N olarak güncellendi" tostu verir. */
  ekle: (u: EylemUrun, adet?: number) => void
  kiyasla: (u: EylemUrun) => void
  ac: (href: string) => void
}

const bilgi = (u: EylemUrun): Omit<ListeyeEklenecek, 'sku'> => ({
  adlar: { tr: u.ad, en: u.ad },
  ...(u.href === undefined ? {} : { adresler: { tr: u.href, en: u.href } }),
  ...(u.foto === undefined ? {} : { foto: u.foto }),
})

/** `A`: Hesapla metin işlevi (`ha.tost-adet`). */
export function useEylemler(A: HesaplaMetinFn): Eylemler {
  const router = useRouter()
  const liste = React.useContext(ListeBaglam)
  const kabuk = React.useContext(KabukListeBaglam)
  const tost = React.useContext(ToastBaglam)
  const kiyas = React.useContext(KiyasBaglam)
  return React.useMemo<Eylemler>(() => {
    const listede = (sku: string): boolean => (liste?.adet(sku) ?? 0) > 0
    return {
      listede,
      kiyasta: (sku) => kiyas?.skular.includes(sku) ?? false,
      ekle: (u, adet = 1) => {
        const vardi = listede(u.sku)
        let yazilan = adet
        if (kabuk?.uzerineYaz !== undefined) {
          // Tek depo yazımı: ekle + onAdet çift yazımı kalktı.
          yazilan = kabuk.uzerineYaz({ sku: u.sku, ...bilgi(u) }, adet)
          if (yazilan === 0) return
        } else {
          // Kabuk `uzerineYaz` vermiyorsa (yalnız ListeBaglam): `onAdet` zaten üzerine yazar.
          if (!vardi) {
            if (liste?.ekle === undefined) return
            liste.ekle({ sku: u.sku, ...bilgi(u) })
          }
          if (vardi || adet > 1) liste?.onAdet(u.sku, adet)
        }
        if (vardi) tost?.goster({ metin: A('ha.tost-adet', { n: yazilan }), ...(u.foto === undefined ? {} : { foto: u.foto }) })
      },
      kiyasla: (u) => { kiyas?.cevir(u.sku, bilgi(u)) },
      ac: (href) => { router.push(href) },
    }
  }, [liste, kabuk, tost, kiyas, router, A])
}
