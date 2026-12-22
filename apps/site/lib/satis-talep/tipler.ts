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

/** Listenin ihtiyaç duyduğu sütunlar (okuma select listesiyle aynı; kiracı, KVKK ve bildirim alanları OKUNMAZ). */
export type TalepSatiri = Pick<
  SatisTalepSatiri,
  | 'id' | 'tur' | 'kaynak' | 'durum' | 'ad' | 'eposta' | 'telefon' | 'firma' | 'rol' | 'donus_kanallari' | 'il' | 'proje_durumu' | 'zaman'
  | 'proje_adi' | 'ek_not' | 'ihtiyac' | 'teknik' | 'red_nedeni' | 'created_at' | 'urunler'
>

/**
 * Talep okumasının sonucu: "kayıt yok", "yetki yok" ve "okunamadı" AYRI durumlardır (boş liste hatayı gizlemez).
 * kesildi: sınırın ötesinde daha eski kayıt var (ilk sinir satır verilir).
 */
export type TalepOkuma =
  | { durum: 'tamam'; satirlar: readonly TalepSatiri[]; kesildi: boolean }
  | { durum: 'bos' }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }

/** İmha günlüğü okumasının sonucu. */
export type GunlukOkuma =
  | { durum: 'tamam'; satirlar: readonly ImhaGunlukSatiri[] }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }

/**
 * İmha uyarısı: yalnız tamam yeşildir; olculemedi yeşil DEĞİLDİR. eksik: son koşum süresi geçen kayıtların bir kısmını silemedi
 * (kalan > 0). yetkisiz: okuma yetkisi yok, imha hakkında hüküm verilmez.
 */
export type ImhaUyarisi = 'tamam' | 'gecikti' | 'hic-kosmadi' | 'eksik' | 'yetkisiz' | 'olculemedi'
