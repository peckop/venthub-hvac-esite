'use client'

import React from 'react'
import { ToastBaglam } from '@/components/ds/shell/KiyasBaglam'
import { KabukListeBaglam } from '@/components/kabuk/liste-saglayici'
import type { UzerineSonuc } from '@/lib/teklif/liste-deposu'
import { bilgi, type EylemUrun } from './hesapla-eylem'
import type { HesaplaMetinFn } from './hesapla-ortak'

/**
 * Otopark aracının "Teklif listesine ekle" eylemi (STS-168; şartname HS3-185, 186, 187, 188). Oda, perde ve jet fan araçlarındaki `useEylemler.ekle`
 * (HS2-58: listedeyse teklif sayfasına gider, adet değişmez, tost yok) DEĞİŞMEZ; bu eylem onlardan ayrıdır ve yalnız otopark çağırır
 * (çağıran TSR-332'de bağlanır). Birden çok ürünü (jet fan ve ana egzoz ayrı satır) TEK depo yazımıyla alır, adedi TOPLAMAZ üzerine yazar,
 * 999 aşılırsa kırpmaz hata döner ve hiçbir satır yazılmaz; depo yazılamıyorsa `depo-kapali` döner. Sayfaya gitmez.
 * Ürün listedeyse ("güncellendi") "Listedeki adet {n} olarak güncellendi." tostu çıkar; yalnız eklenenler için tost yoktur.
 * Birden çok satır güncellendiyse tost, SIRADAKİ İLK güncellenen satırın adedini söyler (tek tost bağlamı vardır); sonuç yine her satır için döner.
 * Hata iletisini çizmek çağıranındır (bu işte hata metni tanımlı değil).
 */
export interface OtoparkOge {
  urun: EylemUrun
  adet: number
}

export function useOtoparkListeEylemi(A: HesaplaMetinFn): (ogeler: readonly OtoparkOge[]) => UzerineSonuc {
  const kabuk = React.useContext(KabukListeBaglam)
  const tost = React.useContext(ToastBaglam)
  return React.useCallback(
    (ogeler) => {
      if (kabuk?.uzerineYaz === undefined) return { tamam: false, hata: 'depo-kapali' }
      const sonuc = kabuk.uzerineYaz(ogeler.map(({ urun, adet }) => ({ sku: urun.sku, ...bilgi(urun), adet })))
      if (sonuc.tamam) {
        const guncellenen = sonuc.satirlar.find((s) => s.sonuc === 'guncellendi')
        if (guncellenen !== undefined) tost?.goster({ metin: A('ha.tost-adet', { n: guncellenen.adet }) })
      }
      return sonuc
    },
    [kabuk, tost, A],
  )
}
