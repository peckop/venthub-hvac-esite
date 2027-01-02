/**
 * Ürünler "İçe aktar" kutusu, Dilim A (URN-408): saf çekirdek tipleri. Veritabanı, Supabase ve DOM yok.
 * Cetvel: docs/standards/csv-import-export-standard.md §1.2 (dosya kapısı), şartname `sartname-urunler-ice-aktarma-2026-12-26` (IA-1..16, D2 kararları).
 */

export type IceAktarDili = 'tr' | 'en'

/**
 * Biçimden bağımsız giriş sözleşmesi. CSV ayrıştırıcısı ve (Altyapı'nın seçeceği paketle) xlsx okuyucusu aynı şekli üretir.
 * `satirNolari`: her veri satırının DOSYADAKİ gerçek satır numarası (başlık = 1). Verilmezse `indeks + 2` (boş satırlar dahil sayılır).
 */
export interface IceAktarGirisi {
  readonly baslik: readonly string[]
  readonly satirlar: readonly (readonly string[])[]
  readonly satirNolari?: readonly number[]
}

/** HVAC alan sözlüğünden gelen teknik alan tanımı (kod → tanım). Sözlük çağıranın girdisidir; bu modül sözlük bilmez. */
export interface TeknikAlan {
  readonly tip: 'sayi' | 'metin' | 'secim'
  readonly birim?: string
  readonly ornek?: string
  readonly secenek?: readonly string[]
}
export type TeknikAlanlar = Readonly<Record<string, TeknikAlan>>

/** Dosyanın TAMAMINI reddeden sebepler (kısmi okuma yoktur). */
export type DosyaRedSebebi = 'uzanti' | 'bos' | 'boyut' | 'cokSatir' | 'kapanmamisTirnak' | 'tekrarBaslik' | 'kodSutunuYok' | 'okunamadi'

/** Normalize başlıklı, kırpılmış, boş olmayan bir veri satırı. `satirNo` dosyadaki gerçek satırdır (F2). */
export interface HamSatir {
  readonly satirNo: number
  readonly deger: Readonly<Record<string, string>>
}

/** Tek satırın ilk hatası (F1). Sıra `SATIR_HATA_SIRASI`. */
export type SatirHatasi = 'kod-yok' | 'kod-tekrar' | 'para' | 'kdv' | 'sitede' | 'fiyat' | 'uzun' | 'ad-yok' | 'seri-yok' | 'seri-belirsiz' | 'tur'

export type ParaBirimi = 'TRY' | 'USD' | 'EUR'
export type KdvKipi = 'dahil' | 'haric'

export interface Fiyat {
  readonly tutar: number
  readonly para: ParaBirimi
  readonly kdv: KdvKipi
}

export interface Satis {
  readonly stok?: 'yok' | 'adet' | 'var'
  readonly adet?: number
  readonly teslim?: number
}

/** Önizlemede görünür uyarı (sessiz atlama yok, D2). */
export type Uyari =
  | { readonly tur: 'taninmayan-sutun'; readonly ad: string }
  | { readonly tur: 'teknik-sayi'; readonly satirNo: number; readonly kod: string; readonly alan: string }
  /** Seçim tipli alanda değer izin verilen listede yok: değer atlanır, satırın kalanı yazılabilir kalır. */
  | { readonly tur: 'teknik-secim'; readonly satirNo: number; readonly kod: string; readonly alan: string; readonly deger: string }
  /** URN-409: Teslim günü hücresi dolu ama 0-365 tam sayı değil (ondalık, negatif, harf, birimli metin): satırın kalanı yazılır, teslim YAZILMAZ ve görünür uyarı olur (sessiz boş yok). */
  | { readonly tur: 'teslim-gun'; readonly satirNo: number; readonly kod: string; readonly deger: string }
  /** OPS kararı: fiyat ve stok sütunları dosyada dolu ama henüz yazılmıyor. Satır geçerliliğini ve "Uygula"yı ETKİLEMEZ. */
  | { readonly tur: 'yazilmayan-sutun'; readonly ad: YazilmayanSutun }

export type YazilmayanSutun = 'fiyat' | 'stok' | 'para_birimi' | 'kdv'

/**
 * Hata dosyasının ve hata listesinin TEK biçimi: istemci doğrulama hatası da sunucunun reddettiği satır da bu şekle iner.
 * `sebep` görünür metindir (istemci hatası `hataKaydiYap` ile, sunucu sebebi çağıranın metniyle).
 */
export interface HataKaydi {
  readonly satirNo: number
  readonly kod: string
  readonly sebep: string
}
