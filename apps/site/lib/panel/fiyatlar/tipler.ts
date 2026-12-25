/**
 * Panel › Fiyatlar (URN-376; şartname panelfiyatlar FY-1..FY-12, C ve E bölümleri): okuma şekilleri.
 * Veri üç tablodan gelir ve bu ekran onlara YAZMAZ: `katalog_model_fiyat` (model başına, liste başına net / kdv_orani / brut),
 * `katalog_fiyat_listesi` (liste başlığı), `currency_rates` (kur kaydı). Hesap burada yapılmaz: tutarlar tablodaki hâliyle taşınır.
 * Para birimi sembolü VERİDEN gelir (`para_birimi`), arayüz dilinden türetilmez.
 */

/** Kur kartında gösterilen yabancı para birimleri (şartname FY-2: "USD" ve "EUR"). */
export const KUR_PARALARI = ['USD', 'EUR'] as const
export type KurParasi = (typeof KUR_PARALARI)[number]

/** `tcmb` günlük çekim, `elle` elle ezilmiş kayıt (`manual`/`elle`), `diger` başka kaynak (etiketsiz). */
export type KurKaynagi = 'tcmb' | 'elle' | 'diger'

export interface KurDegeri {
  para: KurParasi
  /** Kurun ifade edildiği para birimi (veriden: `base_ccy`; bugün TRY). */
  taban: string
  /** 1 birim yabancı paranın taban cinsinden karşılığı (kayıttaki `rate`, olduğu gibi). */
  kur: number
  /** `spread_pct` (kur farkı payı); 0 ise yazılmaz. */
  spreadYuzde: number
  kaynak: KurKaynagi
  /** `effective_date` (YYYY-MM-DD). */
  gun: string
  /** Bugünden kaç gün önce (negatif olamaz; gelecek tarih 0 sayılır). */
  gunFarki: number
  /** `gunFarki > KUR_BAYAT_GUN`. */
  bayat: boolean
}

export type KurOkuma = { durum: 'tamam'; kurlar: readonly KurDegeri[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

export interface FiyatListesi {
  id: string
  kod: string
  segment: string | null
  paraBirimi: string
  gecerliBas: string | null
  gecerliBit: string | null
  aktif: boolean
  durum: string
  kaynak: string | null
}

export type ListeOkuma = { durum: 'tamam'; listeler: readonly FiyatListesi[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

export interface ModelFiyati {
  id: string
  modelId: string
  listeId: string
  paraBirimi: string
  net: number
  kdvOrani: number
  brut: number | null
  gecerliBas: string
  gecerliBit: string | null
  turetilmis: boolean
  durum: string
  kaynak: string | null
}

export type FiyatOkuma = { durum: 'tamam'; fiyatlar: readonly ModelFiyati[] } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/** Tablo satırındaki bir fiyat kaydı (liste kodu eklenmiş). */
export interface SatirFiyati {
  listeKodu: string | null
  paraBirimi: string
  net: number
  kdvOrani: number
  brut: number | null
  gecerliBas: string
  gecerliBit: string | null
  turetilmis: boolean
  durum: string
}

/** Model tablosunun satırı: Ürünler listesinin model satırı + modelin bütün fiyat kayıtları (çoklu liste, çoklu para birimi). */
export interface FiyatSatiri {
  id: string
  sku: string
  modelKodu: string | null
  adTr: string
  adEn: string | null
  aileAdTr: string | null
  markaAd: string | null
  durum: 'taslak' | 'yayinda' | 'arsiv'
  teklifModu: boolean
  fiyatlar: readonly SatirFiyati[]
}

/** Fiyat kaydı okumasının tablo düzeyindeki durumu: satırlar hazırsa ama fiyatlar okunamadıysa hücre "Fiyatsız" değil "okunamadı" der. */
export type FiyatDurumu = 'tamam' | 'yetkisiz' | 'olculemedi'
