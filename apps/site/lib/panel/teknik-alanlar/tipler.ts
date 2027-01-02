/**
 * Panel › Teknik alanlar (URN-378; şartname paneltekniğin TK-1..TK-10, TM-1..TM-6, C ve E bölümleri): okuma şekilleri.
 * Veri üç tablodan gelir ve bu ekran onlara YAZMAZ: `katalog_ozellik` (alan sözlüğü), `katalog_ozellik_grup` (grup adları, sırası),
 * `katalog_kategori` (tür adı + liste kolonları `kart_kolonlari`). Tür → alan bağı canlıda YOKTUR (şartname E-2); depodaki 23 Aralık 2026
 * anlık görüntüsünden gelir (`birlestir.ts`), bu yüzden ekran sayı ya da "tam liste" iddiası taşımaz.
 */

/** `katalog_ozellik` satırı (ekranın okuduğu kolonlar). */
export interface OzellikSatiri {
  anahtar: string
  etiketTr: string
  etiketEn: string | null
  grup: string
  birim: string | null
  sira: number
  /** `durum === 'yayinda'`; pasif alan türden düşer (TM-1). */
  yayinda: boolean
}

/** `katalog_ozellik_grup` satırı. */
export interface GrupSatiri {
  kod: string
  etiketTr: string
  etiketEn: string | null
  sira: number
  yayinda: boolean
}

/** `katalog_kategori` satırı (tür). `kartKolonlari`: listede (tür tablosunda) sütun olan alan anahtarları. */
export interface TurSatiri {
  kod: string
  adTr: string
  adEn: string | null
  kartKolonlari: readonly string[]
}

export interface TeknikVeri {
  ozellikler: readonly OzellikSatiri[]
  gruplar: readonly GrupSatiri[]
  turler: readonly TurSatiri[]
}

export type TeknikOkuma = { durum: 'tamam'; veri: TeknikVeri } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }

/** Tabloda görünen bir alan satırı. */
export interface AlanGorunumu {
  anahtar: string
  etiketTr: string
  etiketEn: string | null
  birim: string | null
  /** Türün `kart_kolonlari` listesinde bu alanın anahtarı var (TM-2). */
  listede: boolean
}

export interface GrupGorunumu {
  kod: string
  etiketTr: string
  etiketEn: string | null
  alanlar: readonly AlanGorunumu[]
}

/** Tür seçicisindeki bir tür ve onun grupları. Alan yoksa tür seçeneğe girmez. */
export interface TurGorunumu {
  kod: string
  adTr: string
  adEn: string | null
  gruplar: readonly GrupGorunumu[]
}
