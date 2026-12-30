'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import { KiyasBaglam, ListeBaglam, type ListeyeEklenecek } from '@/components/ds/shell/KiyasBaglam'

/**
 * Hesapla aracı: teklif listesi, karşılaştırma ve gezinme eylemleri (TSR-311 dilim 2b; şartname HS2-58, 83, 84, 118). Kaynak: çizim `app.jsx` satır 69-73.
 * Kabuk bağlamlarına yazar (`ListeBaglam`, `KiyasBaglam`; `grup-model-listesi.tsx` kalıbı). Çizimdeki önizleme tostu yoktur (HS2-118): gezinme gerçektir.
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
  /** Listede değilse ekler ve adedi ayarlar; listedeyse teklif sayfasına gider (QuoteRequestButton `listede` kalıbı) */
  ekle: (u: EylemUrun, adet?: number) => void
  kiyasla: (u: EylemUrun) => void
  ac: (href: string) => void
}

export const bilgi = (u: EylemUrun): Omit<ListeyeEklenecek, 'sku'> => ({
  adlar: { tr: u.ad, en: u.ad },
  ...(u.href === undefined ? {} : { adresler: { tr: u.href, en: u.href } }),
  ...(u.foto === undefined ? {} : { foto: u.foto }),
})

export function useEylemler(teklifHref: string): Eylemler {
  const router = useRouter()
  const liste = React.useContext(ListeBaglam)
  const kiyas = React.useContext(KiyasBaglam)
  return React.useMemo<Eylemler>(() => {
    const listede = (sku: string): boolean => (liste?.adet(sku) ?? 0) > 0
    return {
      listede,
      kiyasta: (sku) => kiyas?.skular.includes(sku) ?? false,
      ekle: (u, adet = 1) => {
        if (listede(u.sku)) { router.push(teklifHref); return }
        if (liste?.ekle === undefined) return
        liste.ekle({ sku: u.sku, ...bilgi(u) })
        if (adet > 1) liste.onAdet(u.sku, adet)
      },
      kiyasla: (u) => { kiyas?.cevir(u.sku, bilgi(u)) },
      ac: (href) => { router.push(href) },
    }
  }, [liste, kiyas, router, teklifHref])
}
