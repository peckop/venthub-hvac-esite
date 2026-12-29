/**
 * Panel › Ürünler (TSR-259, şartname UL-9..UL-21, UL-56): `katalog_panel_model_liste` RPC'sinin satır ve sayfa şekli.
 * RPC `jsonb` döner ve üretilmiş veritabanı tiplerinde yoktur; bu arayüzler çalışma zamanı doğrulamasından (`okuma.ts`) geçen şekildir.
 * Tür, barkod, kritik stok, birim, maliyet, teslim süresi ve görsel adresi RPC'de YOKTUR (şartname UL-12, 17..22): burada da yoktur.
 */

export const URUN_DURUMLARI = ['taslak', 'yayinda', 'arsiv'] as const
export type UrunDurumu = (typeof URUN_DURUMLARI)[number]

export interface UrunFiyati {
  min: number | null
  max: number | null
  /** RPC birden çok birimde `null` döner (AS-6): karışık birimde tutar yazılmaz. */
  paraBirimi: string | null
}

export interface UrunSatiri {
  id: string
  sku: string
  modelKodu: string | null
  adTr: string
  adEn: string | null
  aileId: string | null
  aileAdTr: string | null
  markaAd: string | null
  durum: UrunDurumu
  teklifModu: boolean
  kdvOrani: number | null
  gorselSayisi: number
  stokAdedi: number | null
  fiyat: UrunFiyati | null
  /**
   * ALT-442 A2 alanları (RPC #3807 sonrası). Alan RPC yanıtında YOKSA anahtar da yoktur (`undefined`: ekran bugünkü "Henüz açık değil" hücresine düşer);
   * yanıtta var ama boşsa `null` (gerçekten değer yok: "—").
   */
  markaId?: string | null
  turId?: string | null
  turAdTr?: string | null
  turAdEn?: string | null
  grupId?: string | null
  grupAdTr?: string | null
  grupAdEn?: string | null
  /** Tam https adresi (küçük resim); `okuma.ts` https dışını `null` yapar. */
  gorselUrl?: string | null
  barkod?: string | null
  dusukStokEsigi?: number | null
  /** Teslim günü (URN-409; `katalog_model.teslim_gun`, 0-365 tam sayı). Anahtar yoksa RPC eskidir: sütun "Henüz açık değil" der. */
  teslimGun?: number | null
}

export interface UrunSayfasi {
  satirlar: readonly UrunSatiri[]
  toplam: number
  sayfa: number
  boyut: number
}

/** Okuma sonucu (satis-talep kalıbı): `bos` = süzgeçsiz, aramasız katalog hiç kayıt içermiyor; süzgeçli sıfır sonuç `tamam` + `toplam: 0`. */
export type UrunOkuma =
  | { durum: 'tamam'; sayfa: UrunSayfasi }
  | { durum: 'bos' }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }

export interface SeriSecenegi {
  deger: string
  ad: string
}

export type SeriOkuma = { durum: 'tamam'; seriler: readonly SeriSecenegi[] } | { durum: 'olculemedi' }
