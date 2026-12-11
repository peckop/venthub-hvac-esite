import type { Dil } from '@/lib/dil'

/**
 * Rota tablosu (plan §2.8). İskelette BOŞ: kayıtlar Dalga 0 parça D (rota modülü) ile veritabanından ve tohumdan gelir.
 * Sayfa ve bağlantı adresleri yalnız buradan üretilir; elle `/tr/` yazmak yasak (kural 7).
 */
export type RotaTuru = 'urun' | 'aile' | 'kategori' | 'uygulama' | 'rehber' | 'sabit'

export interface RotaKaydi {
  tur: RotaTuru
  /** Kanonik kimlik (EN slug, kural 7). */
  kimlik: string
  /** Dile göre görünen adres, dil öneki dahil (ör. `/tr/urunler/x`). */
  adres: Readonly<Record<Dil, string>>
}

export const ROTA_TABLOSU: readonly RotaKaydi[] = []

/**
 * Çakışma kapısı: iki kayıt aynı adresi üretirse o adres döner (boş = sağlam). Farklı önekte aynı son parçalı
 * adreslerin kuralı açık karardır (plan §6, K3); karar gelince bu işlev genişler, gevşemez.
 */
export function adresCakismalari(tablo: readonly RotaKaydi[]): string[] {
  const gorulen = new Map<string, string>()
  const cakisan = new Set<string>()
  for (const kayit of tablo) {
    for (const adres of Object.values(kayit.adres)) {
      const sahip = `${kayit.tur}:${kayit.kimlik}`
      const onceki = gorulen.get(adres)
      if (onceki !== undefined && onceki !== sahip) cakisan.add(adres)
      else gorulen.set(adres, sahip)
    }
  }
  return [...cakisan].sort()
}
