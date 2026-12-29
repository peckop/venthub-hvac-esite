import type { UrunDurumu, UrunFiyati } from './tipler'

/**
 * Panel › Ürün kartı (TSR-260 PR1, şartname UK-1..UK-24, VB-1..VB-23, HL-1..HL-12): okuma modeli ve sabitler.
 * `katalog_panel_model_oku` yalnız `katalog_model` satırını döner (EV-10: görsel, kademe, stok, fiyat, aile ve marka adı yok); seri adı, marka adı,
 * görsel sayısı, stok ve fiyat aralığı AYNI ürünün liste satırından gelir (`kart-okuma.ts`). Okunmayan değer uydurulmaz: `null`.
 */

/** Sekme kimlikleri, ekrandaki sırayla (UK-2). Adresteki `?sekme=` bu kimlikleri okur; başka değer Genel'i açar. */
export const KART_SEKMELERI = ['genel', 'teknik', 'gorsel', 'satis', 'tedarik', 'iliski', 'agac', 'gecmis'] as const
export type KartSekmesi = (typeof KART_SEKMELERI)[number]

export const kartSekmesiMi = (deger: unknown): deger is KartSekmesi => typeof deger === 'string' && (KART_SEKMELERI as readonly string[]).includes(deger)

/** Yeni ürün kabuğunun özel kodu (`/panel/urunler/yeni`): bu kodlu SKU kartı açılamaz, kod ayrılmıştır. */
export const YENI_URUN_KODU = 'yeni'

/**
 * Ürünün kaynağı (VB, M1): `panel` = elle eklenen (bütün alanlar yazılır); `unopim` = UnoPIM'den yüklenen. `kaynak` kolonu NULL ya da bilinmeyen
 * bir değerse güvenli taraf tutulur: UnoPIM sayılır (kilitli).
 */
export type UrunKaynagi = 'unopim' | 'panel'

/**
 * UnoPIM kaynaklı üründe istemcinin gönderebildiği TEK alanlar (VB-12..14, HL-6); gerisi RPC'de 42501'dir. `teslim_gun` (URN-409) ticari alandır, `kdv_orani` gibi firmaya aittir:
 * `katalog_tablo_kurali` Y kümesindedir, paket (P) kümesinde değildir.
 */
export const UNOPIM_YAZILABILIR_ALANLAR = ['durum', 'teklif_modu', 'kdv_orani', 'teslim_gun'] as const

/** Elle eklenen ürünün yazılabilir alanları (`katalog_urun_guncelle` paket kolonları; `sku` HARİÇ: güncellemede değişmez, VB-2). */
export const PANEL_YAZILABILIR_ALANLAR = [
  'aile_id',
  'model_kodu',
  'ad_tr',
  'ad_en',
  'kisa_aciklama_tr',
  'kisa_aciklama_en',
  'teknik',
  'ekstra',
  'durum',
  'teklif_modu',
  'kdv_orani',
  'teslim_gun',
] as const

export type KartAlani = (typeof PANEL_YAZILABILIR_ALANLAR)[number]

export function kaynakSinifi(ham: unknown): UrunKaynagi {
  return ham === 'panel' ? 'panel' : 'unopim'
}

/** Alan bu kaynakta yazılabilir mi (PR2 formu ve PR1 işareti aynı kuralı okur). */
export function alanYazilabilirMi(kaynak: UrunKaynagi, alan: string): boolean {
  if (kaynak === 'panel') return (PANEL_YAZILABILIR_ALANLAR as readonly string[]).includes(alan)
  return (UNOPIM_YAZILABILIR_ALANLAR as readonly string[]).includes(alan)
}

/** Teknik değer: `[sayı, birim]` çifti, düz sayı, metin ya da "var" (true). Boş ve false değerler listelenmez (K7). Biçimlemeyi (ondalık ayracı) ekran dile göre yapar. */
export type TeknikDeger = { tur: 'metin'; metin: string } | { tur: 'sayi'; sayi: number; birim: string | null } | { tur: 'evet' }

export interface TeknikSatiri {
  /** Ham anahtar: özellik sözlüğü okuma RPC'si yok (EV-2), anahtar adı olduğu gibi gösterilir. */
  anahtar: string
  deger: TeknikDeger
  /**
   * Ham jsonb değeri (PR2 düzenleme biçimini buradan çıkarır: düz sayı, `[sayı, birim]` çifti, metin, `true`; karmaşık değer düzenlenmez).
   * `deger` görüntüleme içindir, `ham` düzenleme kararı içindir: kısaltılmış JSON metni ile gerçek metin değeri `deger`den ayırt edilemez.
   */
  ham: unknown
}

/**
 * Maddeler (`ekstra`). Sözleşme (VB-8, M2) "dizi" der ve PR2'de bütün dizi gönderilir; ama vitrin kodu `ekstra`yı `<anahtar>_tr` biçimli NESNE olarak okur
 * (`lib/katalog/sayfa/model-sayfasi.ts` `ekstraMetni`). Dizi olmayan ya da metin olmayan eleman içeren değer `taninmayan`dır: gösterilmez ve PR2 onu ASLA göndermez.
 */
export type KartMaddeleri = { bicim: 'dizi'; maddeler: readonly string[] } | { bicim: 'yok' } | { bicim: 'taninmayan' }

export interface UrunKarti {
  id: string
  /** Kiracıda tekil, güncellemede DEĞİŞMEZ; adresteki `kod`. */
  sku: string
  modelKodu: string | null
  adTr: string
  adEn: string | null
  kisaAciklamaTr: string | null
  kisaAciklamaEn: string | null
  maddeler: KartMaddeleri
  durum: UrunDurumu
  teklifModu: boolean
  kdvOrani: number
  /** Teslim günü (`katalog_model.teslim_gun`, 0-365): `null` = belirtilmemiş; aralık dışı ya da tam sayı olmayan ham değer uydurulmaz, `null` okunur (URN-409). */
  teslimGun: number | null
  kaynak: UrunKaynagi
  /** `updated_at` HAM metni (mikrosaniye): PR2'de `p_beklenen_guncelleme` olarak aynen geri gider. DÖNÜŞTÜRÜLMEZ. */
  guncelleme: string
  /** `slug_en` (boştan doldurma: yayına alırken slug_en yoksa PR2 sunucusu ad_en'den üretir; dolu slug ASLA değiştirilmez, M1 (C)). */
  slugEn: string | null
  aileId: string | null
  seriAd: string | null
  markaAd: string | null
  gorselSayisi: number
  /**
   * Seri türü (VB-6): liste satırından gelir (`katalog_panel_model_liste` tür alanlarını vermiyorsa ya da seri türsüzse `null`).
   * `stok_adedi` kartta YOKTUR (OPS kararı 26 Aralık: stok yalnız hareketten; canlı tablo 0 satır, K19): stok kutuları "Henüz açık değil" yazar.
   */
  turAdTr: string | null
  turAdEn: string | null
  fiyat: UrunFiyati | null
  teknik: readonly TeknikSatiri[]
}

/** Okuma sonucu: `yok` = bu SKU yok (ya da başka kiracıda; ayırt edilemez, HL-2); `yetkisiz` ≠ `olculemedi` (HL-3, HL-4). */
export type UrunKartiOkuma = { durum: 'tamam'; kart: UrunKarti } | { durum: 'yok' } | { durum: 'yetkisiz' } | { durum: 'olculemedi' }
