'use client'

import { createContext, type ReactNode } from 'react'
import { ListeBaglam, type ListeDeger, type ListeyeEklenecek } from '../ds/shell/KiyasBaglam'
import type { QuotePanelProps, QuotePanelUrun } from '../ds/shell/QuotePanel'
import type { UzerineSonuc } from '@/lib/teklif/liste-deposu'

export type { ListeyeEklenecek, QuotePanelUrun }

/**
 * Teklif listesinin kabuğa bağlanma noktası. Depoyu çağıran tutar (kabuk durum tutmaz): sunucu çiziminde ve ilk
 * istemci çiziminde boş `urunler` verilmeli, depo tarayıcıda okununca dolu verilir (hidrasyon uyuşmazlığı olmaz).
 * Dolu panelde düğmesi çizilen her işlem için karşılığı verilmeli; `onGonder` ya da `onTamamla` yoksa "Talebi tamamla" çizilmez.
 * Talep panelde tamamlanır (prototip 11-23: 1 Liste · 2 Bilgiler · 3 Alındı; STS-51, TSR-198 TL-17/35-46); `onGonder` verilirse
 * "Talebi tamamla" 2. adıma geçer, `onTamamla` yalnız `onGonder` yokken sayfaya götüren yedek yoldur.
 */
export interface KabukListesi {
  urunler: QuotePanelUrun[]
  ekle: (urun: ListeyeEklenecek) => void
  /**
   * Hesapla OTOPARK aracının eylemi (STS-168): birden çok ürünün adedini TOPLAMADAN üzerine yazar (yoksa ekler); ATOMİK, tek depo yazımı, 999 aşımında
   * kırpmaz hata döner. Üç eski araç (oda, perde, jet fan) bunu kullanmaz. Kartlar `ekle` ile +1 toplar.
   */
  uzerineYaz?: (ogeler: readonly (ListeyeEklenecek & { adet: number })[]) => UzerineSonuc
  onAdet: NonNullable<QuotePanelProps['onAdet']>
  onSil: NonNullable<QuotePanelProps['onSil']>
  onGeriKoy: NonNullable<QuotePanelProps['onGeriKoy']>
  onTemizle: NonNullable<QuotePanelProps['onTemizle']>
  /** Paneldeki ürün adı ve fotoğrafı düğmedir: ürüne buradan gidilir. */
  onAc: NonNullable<QuotePanelProps['onAc']>
  /** Kalemin ürün adresi (o dilde; yoksa diğer dil), bilinmiyorsa `undefined`. Sepet sayfası ürün adını gerçek bağlantı çizmek için okur (STS-103, prototip Sepet.dc.html satır 18 ve 23). */
  urunAdresi?: (sku: string) => string | undefined
  /** "Sonraya saklananlar" (TL-26, TL-30): satır listeden çıkıp hatırlanır. */
  saklananlar?: QuotePanelProps['saklananlar']
  onSakla?: QuotePanelProps['onSakla']
  onSaklaGeri?: QuotePanelProps['onSaklaGeri']
  onSaklaSil?: QuotePanelProps['onSaklaSil']
  /** Proje klasörleri (TL-18/19): "Genel liste" çipi + proje çipleri + "+ Yeni proje". Verilmezse çip satırı çizilmez. */
  projeler?: QuotePanelProps['projeler']
  aktifProje?: QuotePanelProps['aktifProje']
  onProjeSec?: QuotePanelProps['onProjeSec']
  onProjeEkle?: QuotePanelProps['onProjeEkle']
  /** "Listeyi paylaş" (TL-20): liste adresi paylaşılır ya da kopyalanır; yalnız model kodu ve adet adrese girer. */
  onPaylas?: QuotePanelProps['onPaylas']
  /** Paylaşılan adresle gelen liste (`?liste=`) bir kez içe alınır (teklif iste sayfası çağırır). */
  iceAl?: (ogeler: readonly { sku: string; adet: number }[]) => void
  onGonder?: QuotePanelProps['onGonder']
  /** Gönderim henüz açık değil: Gönder'e basınca panel "gönderim henüz açık değil" uyarısını gösterir, talep gitmez, bilgiler kalır. */
  gonderimKapali?: boolean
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
