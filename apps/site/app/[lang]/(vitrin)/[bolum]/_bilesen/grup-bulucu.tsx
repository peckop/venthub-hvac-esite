'use client'

import React from 'react'
import { ProductFinder, type ProductFinderSecim } from '@/components/ds/navigation/ProductFinder'
import { OlcuBaglam } from '@/components/ds/shell/KiyasBaglam'
import { bulucuHesapla, type GrupBulucuPaketi } from '@/lib/katalog/sayfa/grup-bulucu'
import type { GrupTuru } from '@/lib/katalog/sayfa/grup'
import { GrupTurleri } from './grup-turler'

/**
 * Ürün grubu sayfasının "Ürün bulucu" + "Ürün türleri" çifti (URN-258, GR-31..41; prototip `UrunGrubu.dc.html`). Bulucu seçimi türler bölümünü
 * süzer (prototip: sonuç sayfanın gövdesindeki tür kartlarıdır), bu yüzden ikisi aynı istemci ucunda durur. Bulucu bölümü (`ProductFinder`
 * kip 'is') hemen ardından gelen bölüme kayar ("N modeli göster →"): bu çağrı DOM kardeşine dayanır, araya başka öğe girmemeli.
 * Mobilde (GR-32..34, 40) listeler alt alta, oklar yok, seçenekler alttan panelde: DS `mobil` kipidir.
 */

export interface GrupBulucuTurleriProps {
  dil: 'tr' | 'en'
  paket: GrupBulucuPaketi
  /** Bulucu sözlük parçası (`bulucuMetni`). */
  bulucuMetin: Record<string, string>
  turBaslik: string
  turler: readonly GrupTuru[]
  /** Tür bölümü kart ve görünüm anahtarı sözlük parçası (`turBolumuMetni`). */
  turMetin: Record<string, string>
}

export function GrupBulucuTurleri({ dil, paket, bulucuMetin, turBaslik, turler, turMetin }: GrupBulucuTurleriProps) {
  const mobil = React.useContext(OlcuBaglam)
  const [secim, setSecim] = React.useState<ProductFinderSecim>({})
  // Süzülemeyen iş (hızlı seçimde prototipteki yerinde): sonucu süzmez, prototipteki hedef adrese gider; adres çözülemediyse bir şey yapmaz.
  const sec = (yeni: ProductFinderSecim) => {
    const yon = yeni.t === 'is' ? paket.isler.find((i) => i.id === yeni.id)?.yonlendir : undefined
    if (yon === undefined) {
      setSecim(yeni)
      return
    }
    if (yon.adres !== undefined) window.location.assign(yon.adres)
  }
  const hesap = React.useMemo(() => bulucuHesapla(paket, secim, bulucuMetin), [paket, secim, bulucuMetin])
  const sayilar = hesap.turSayilari
  const gorunen = React.useMemo(
    () => (sayilar === null ? turler : turler.filter((t) => (sayilar[t.id] ?? 0) > 0).map((t) => ({ ...t, modelSayisi: sayilar[t.id] ?? 0 }))),
    [sayilar, turler],
  )
  return (
    <>
      <ProductFinder kip="is" mobil={mobil} metin={bulucuMetin} onSecim={sec} {...hesap.props} />
      {gorunen.length === 0 ? null : <GrupTurleri dil={dil} baslik={turBaslik} turler={gorunen} metin={turMetin} />}
    </>
  )
}
