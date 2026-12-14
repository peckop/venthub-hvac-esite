/** Belge çıktılarının girdi tipleri. Veri DB'den değil, çağırandan tipli prop olarak gelir. */
import type { BelgeSatiri } from '@/lib/alan/belge'

export interface BankaHesabi {
  banka?: string
  sube?: string
  hesapAdi?: string
  iban?: string
  /** Hesabın para birimi; verilirse yalnız aynı para birimli belgede görünür. */
  para?: string
}

export interface BelgeSaticisi {
  unvan?: string
  marka?: string
  adres?: string
  vergiDairesi?: string
  vkn?: string
  mersis?: string
  sicilNo?: string
  tel?: string
  eposta?: string
  web?: string
  /** Kiracı logosu; güvenli olmayan adres yok sayılır, varsayılan işaret basılır. */
  logo?: string
  /** Alt künye satırını olduğu gibi ezer. */
  kunye?: string
  banka?: readonly BankaHesabi[]
}

export interface BelgeAlicisi {
  unvan: string
  vergiDairesi?: string
  vkn?: string
  adres?: string
  yetkili?: string
  eposta?: string
  tel?: string
}

/** Para alanları ana birimdedir (TL, EUR). Hesap `lib/alan/belge.ts` kuruş kuralıyladır. */
export interface BelgeKalemi extends BelgeSatiri {
  no?: number
  kod?: string
  ad: string
  miktar: number
  birim?: string
  fiyat: number
  kdv: number
  not?: string
  /** Aynı gruptaki ardışık kalemlerin başlığı (teklif). */
  grup?: string
}

export interface Kosul {
  /** Görünen etiket ya da panel anahtarı ('odeme', 'kur_esasi' …). */
  ad: string
  /** `ad` boşsa anahtar buradan okunur. */
  tur?: string
  metin: string
}
