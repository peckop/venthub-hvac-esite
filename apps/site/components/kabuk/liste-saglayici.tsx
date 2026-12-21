'use client'

import { createContext, type ReactNode } from 'react'
import { ListeBaglam, type ListeDeger, type ListeyeEklenecek } from '../ds/shell/KiyasBaglam'
import type { QuotePanelProps, QuotePanelUrun } from '../ds/shell/QuotePanel'

export type { ListeyeEklenecek, QuotePanelUrun }

/**
 * Teklif listesinin kabuğa bağlanma noktası. Depoyu çağıran tutar (kabuk durum tutmaz): sunucu çiziminde ve ilk
 * istemci çiziminde boş `urunler` verilmeli, depo tarayıcıda okununca dolu verilir (hidrasyon uyuşmazlığı olmaz).
 * Dolu panelde düğmesi çizilen her işlem için karşılığı verilmeli; `onGonder` ya da `onTamamla` yoksa "Talebi tamamla" çizilmez
 * (STS-42: prototipte talep teklif formu sayfasında tamamlanır, panelde gönderme yoktur; `onTamamla` o sayfaya götürür).
 */
export interface KabukListesi {
  urunler: QuotePanelUrun[]
  ekle: (urun: ListeyeEklenecek) => void
  onAdet: NonNullable<QuotePanelProps['onAdet']>
  onSil: NonNullable<QuotePanelProps['onSil']>
  onGeriKoy: NonNullable<QuotePanelProps['onGeriKoy']>
  onTemizle: NonNullable<QuotePanelProps['onTemizle']>
  /** Paneldeki ürün adı ve fotoğrafı düğmedir: ürüne buradan gidilir. */
  onAc: NonNullable<QuotePanelProps['onAc']>
  onGonder?: QuotePanelProps['onGonder']
  /** Panelde gönderme yoksa "Talebi tamamla" bu işlevi çağırır (teklif listesi sayfasına gider). `onGonder` varsa o kullanılır. */
  onTamamla?: QuotePanelProps['onTamamla']
  iller: NonNullable<QuotePanelProps['iller']>
  onKvkk?: QuotePanelProps['onKvkk']
  bilgi?: QuotePanelProps['bilgi']
}

/** Kabuğun başlığı ve paneli okur; sağlayıcı yoksa `null` (boş liste davranışı). */
export const KabukListeBaglam = createContext<KabukListesi | null>(null)

/** "Teklif listeniz" paneli açık mı: başlık (açar) ve alt tepsi (panel açıkken gizlenir) paylaşır; `OlcuKoku` tutar. */
export const ListePaneliBaglam = createContext<{ acik: boolean; ayarla: (acik: boolean) => void }>({ acik: false, ayarla: () => {} })

export function KabukListesiSaglayici({ liste, children }: { liste: KabukListesi; children: ReactNode }) {
  const deger: ListeDeger = {
    adet: (sku) => liste.urunler.find((u) => u.sku === sku)?.adet ?? 0,
    onAdet: liste.onAdet,
    onSil: liste.onSil,
    ekle: liste.ekle,
  }
  return (
    <KabukListeBaglam.Provider value={liste}>
      <ListeBaglam.Provider value={deger}>{children}</ListeBaglam.Provider>
    </KabukListeBaglam.Provider>
  )
}
