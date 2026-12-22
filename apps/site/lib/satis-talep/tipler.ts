import type { Database } from '@db/database.types'

/** Site talebi satırı (ziyaretçi talebi: teklif / geri arama). Tip dosyasından gelir. KİŞİSEL VERİ içerir: loglanmaz. */
export type SatisTalepSatiri = Database['public']['Tables']['satis_talep']['Row']

/**
 * `satis_talep_imha_gunlugu` satırı (STS-48; yalnız sayılar, kişisel veri yok).
 * DAR ELLE TİP: tablo `@db/database.types` içinde henüz yok (ALTYAPI tip yenilemesi migration birleşince). Yenilenince bu
 * tip tablo satırından türetilir ve `okuma.ts` içindeki `GunlukIstemci` dönüşümü kalkar.
 */
export interface ImhaGunlukSatiri {
  kosum_id: string
  kosum_zamani: string
  silinen: number
  kalan: number
  parti_sayisi: number
  tenant_id: string
}

/** Talep okumasının sonucu: "kayıt yok" ile "okunamadı" AYRI durumlardır (boş liste hatayı gizlemez). */
export type TalepOkuma =
  | { durum: 'tamam'; satirlar: readonly SatisTalepSatiri[] }
  | { durum: 'bos' }
  | { durum: 'olculemedi' }

/** İmha günlüğü okumasının sonucu. */
export type GunlukOkuma =
  | { durum: 'tamam'; satirlar: readonly ImhaGunlukSatiri[] }
  | { durum: 'olculemedi' }

/** İmha uyarısı: yalnız `tamam` yeşildir; `olculemedi` yeşil DEĞİLDİR. */
export type ImhaUyarisi = 'tamam' | 'gecikti' | 'hic-kosmadi' | 'olculemedi'
