'use client'

/**
 * Vitrin kabuğunu tarayıcıdaki teklif listesine bağlar (STS-40). Depo `lib/teklif/liste-deposu`, bağlanma noktası
 * `KabukListesiSaglayici`; burada yalnız ikisi birleştirilir. Gönderme yok (ayrı parça): `onGonder` verilmediği için
 * panel "Talebi tamamla" çizmez.
 */
import { useEffect, useState, type ReactNode } from 'react'

import { KabukListesiSaglayici, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import type { Dil } from '@/lib/dil'
import { kalemAdi, listeDeposu, type ListeKalemi } from '@/lib/teklif/liste-deposu'

export function TeklifKabugu({ dil, children }: { dil: Dil; children: ReactNode }) {
  const [depo] = useState(() => listeDeposu())
  /* Sunucu ve ilk istemci çizimi boş listedir; depo ancak tarayıcıda, bağlandıktan sonra okunur (hidrasyon). */
  const [kalemler, setKalemler] = useState<ListeKalemi[]>([])

  useEffect(() => {
    const oku = () => setKalemler(depo.al())
    oku()
    return depo.abone(oku)
  }, [depo])

  const liste: KabukListesi = {
    urunler: kalemler.map((kalem) => ({
      sku: kalem.sku,
      ad: kalemAdi(kalem, dil),
      kod: kalem.sku,
      adet: kalem.adet,
      ...(kalem.foto ? { foto: kalem.foto } : {}),
    })),
    ekle: depo.ekle,
    onAdet: depo.adetYaz,
    onSil: depo.sil,
    onGeriKoy: depo.geriKoy,
    onTemizle: depo.temizle,
  }

  return <KabukListesiSaglayici liste={liste}>{children}</KabukListesiSaglayici>
}
