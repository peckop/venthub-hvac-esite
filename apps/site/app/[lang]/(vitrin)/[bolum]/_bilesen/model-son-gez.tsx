'use client'

import * as React from 'react'
import type { Dil } from '@/lib/dil'
import { modeldenSonGezilen } from '@/lib/katalog/sayfa/model-son-gez'
import type { ModelSayfaVerisi } from '@/lib/katalog/sayfa/model-sayfasi'
import { SON_GEZILENLER } from '@/lib/katalog/sayfa/son-gezilen'

/**
 * Model sayfası açılınca ürünü "Son baktıklarınız" kaydına yazar (URN-265, prototip `vh-son-gez`; ana sayfa şeridi, kabuk araması ve menü
 * aynı kaydı okur). Yalnız tarayıcıda ve sayfa verisi değişince; sunucu çıktısı ve statik sayfa değişmez, hiçbir şey çizmez. `ekle` tekrar
 * yazımda kaydı yalnız başa alır (çift kayıt olmaz). Depo yazılamıyorsa (gizli kip, kota) sessiz kalır: sayfa o yüzden bozulmaz.
 */
export function ModelSonGez({ veri, dil }: { veri: ModelSayfaVerisi; dil: Dil }) {
  React.useEffect(() => {
    try {
      SON_GEZILENLER.ekle(modeldenSonGezilen(veri, dil))
    } catch {
      /* depo yazılamadı: kayıt tutulmaz, sayfa çalışır */
    }
  }, [veri, dil])
  return null
}
