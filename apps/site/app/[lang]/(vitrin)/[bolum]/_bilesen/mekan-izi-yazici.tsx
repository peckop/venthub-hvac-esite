'use client'

import { useEffect } from 'react'
import { mekanIziYaz } from '@/lib/katalog/sayfa/mekan-izi'

/**
 * Uygulama alanı sayfası (bina türü ya da mekân) AÇILIRKEN mekân izini yazar (UA-65, UA-146; prototip `KT.mekanKoy(MH.id, MH.ad)`): paylaşılan
 * bağlantıyla ya da arama sonucundan gelen ziyaretçi de seri, ürün ve teklif formunda "o mekândan geldiniz" bilgisini görür. Görsel çıktısı yoktur.
 * `ad` sayfanın dilindeki ad; `dil` iz başka dilde okunmasın diye yazılır (`mekanIziYaz`). Depo kapalıysa sessizce atlar.
 */
export function MekanIziYazici({ kod, ad, dil }: { kod: string; ad: string; dil: string }): null {
  useEffect(() => {
    mekanIziYaz(kod, ad, dil)
  }, [kod, ad, dil])
  return null
}
