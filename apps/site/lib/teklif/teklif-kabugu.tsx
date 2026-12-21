'use client'

/**
 * Vitrin kabuğunu tarayıcıdaki teklif listesine bağlar (STS-40). Depo `lib/teklif/liste-deposu`, bağlanma noktası
 * `KabukListesiSaglayici`; burada yalnız ikisi birleştirilir. Gönderme yok (ayrı parça): `onGonder` verilmediği için
 * panel "Talebi tamamla" çizmez.
 */
import { useEffect, useState, type ReactNode } from 'react'

import { KabukKiyasSaglayici, type KabukKiyasi } from '@/components/kabuk/kiyas-saglayici'
import { KabukListesiSaglayici, type KabukListesi } from '@/components/kabuk/liste-saglayici'
import type { Dil } from '@/lib/dil'
import { kiyasDeposu, type KiyasKalemi } from '@/lib/teklif/kiyas-deposu'
import { kalemAdi, kalemAdresi, listeDeposu, type ListeKalemi } from '@/lib/teklif/liste-deposu'

const sayfayaGit = (adres: string) => window.location.assign(adres)

/** O dilin sayfa adresleri; rota tablosu büyük olduğu için sunucuda çözülür, buraya düz metin gelir. */
export interface TeklifAdresleri {
  karsilastir: string
}

/** `gitAction` yalnız testte verilir (sunucu düzeni işlev geçiremez). */
export function TeklifKabugu({
  dil,
  adresler,
  children,
  gitAction = sayfayaGit,
}: {
  dil: Dil
  adresler: TeklifAdresleri
  children: ReactNode
  gitAction?: (adres: string) => void
}) {
  const [depo] = useState(() => listeDeposu())
  const [kiyasDepo] = useState(() => kiyasDeposu())
  /* Sunucu ve ilk istemci çizimi boş listedir; depo ancak tarayıcıda, bağlandıktan sonra okunur (hidrasyon). */
  const [kalemler, setKalemler] = useState<ListeKalemi[]>([])
  const [kiyasKalemleri, setKiyasKalemleri] = useState<KiyasKalemi[]>([])

  useEffect(() => {
    const oku = () => setKalemler(depo.al())
    oku()
    return depo.abone(oku)
  }, [depo])

  useEffect(() => {
    const oku = () => setKiyasKalemleri(kiyasDepo.al())
    oku()
    return kiyasDepo.abone(oku)
  }, [kiyasDepo])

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
    onAc: (sku) => {
      const kalem = kalemler.find((k) => k.sku === sku)
      const adres = kalem && kalemAdresi(kalem, dil)
      if (adres) gitAction(adres)
    },
    /* Şehir yalnız gönderme adımında sorulur; o adım `onGonder` gelene dek çizilmez (ayrı parça). */
    iller: [],
  }

  /* Karşılaştır sayfası henüz yok (404): adres cetvelinde sorgu "m=<sku>,<sku>"; bağlantı hedef sayfa olmasa da görünür kalır (STS-42). */
  const kiyas: KabukKiyasi = {
    panelAdres: (skular) => `${adresler.karsilastir}?m=${skular.map(encodeURIComponent).join(',')}`,
    ogeler: kiyasKalemleri.map((kalem) => ({
      sku: kalem.sku,
      ad: kalemAdi(kalem, dil),
      ...(kalem.foto ? { foto: kalem.foto } : {}),
    })),
    cevir: kiyasDepo.cevir,
    temizle: kiyasDepo.temizle,
  }

  return (
    <KabukListesiSaglayici liste={liste}>
      <KabukKiyasSaglayici kiyas={kiyas}>{children}</KabukKiyasSaglayici>
    </KabukListesiSaglayici>
  )
}
