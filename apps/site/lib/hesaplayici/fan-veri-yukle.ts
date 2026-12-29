import type { Dil } from '@/lib/dil'
import type { FanVeriSeti } from './fan-tipler'

/**
 * Hesapla aracı fan veri yükleyicisi (TSR-311 dilim 2b; şartname HS2-105…HS2-107, HS2-113).
 * `/api/hesapla-sec` ucu veriyi YALNIZ buradan okur: 1.238 modelin listesi (~514 KB) tarayıcıya gitmez, sunucuda okunur ve uç küçük özet döner.
 *
 * Bu dosya bir ADAPTÖRDÜR ve henüz gerçek veriye bağlı DEĞİLDİR: Ürün'ün veri katmanı (URN-432, dal `urun/urn432-hesapla-adaylar`)
 * `fanVeriSetiYukle(dil)` çağrısını sağlayınca aşağıdaki gövde o çağrıya bağlanır. O zamana dek uç açık bir hata ile 503 döner
 * ve araç istemcide "öneri yüklenemedi" durumunu gösterir; sahte ya da gömülü veri YOKTUR.
 */
export class FanVerisiYokHatasi extends Error {
  constructor() {
    super('fan-veri-seti-yok')
    this.name = 'FanVerisiYokHatasi'
  }
}

/** Dilin fan veri seti: model listesi, eğriler, mekân uygunluğu, ürün grubu adları. */
export type FanVeriYukleyici = (dil: Dil) => Promise<FanVeriSeti>

export const fanVeriSetiYukle: FanVeriYukleyici = async () => {
  // TODO(URN-432): Ürün'ün fanVeriSetiYukle(dil) çağrısına bağlanacak (FanVeriSeti döner; önbellekli sunucu okuması).
  throw new FanVerisiYokHatasi()
}
