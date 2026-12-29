/**
 * Ürünler "İçe aktar" Dilim B (URN-409): yazma sözleşmesi. Tip ve sabit taşır (`'use server'` dosyası tip dışında değer dışa açamaz).
 * Cetvel: csv-import-export-standard.md §1.2, şartname `sartname-urunler-ice-aktarma-2026-12-26` (IA-11..13, F7, F8), KATALOG yazma cevapları (Q1..Q5).
 *
 * Yazılan: yeni satırda model kodu (sku), seri, ad (ad_tr; durum `taslak`); güncel satırda ad (yalnız elle eklenen ürün), durum (sitede sütunu: evet → yayında,
 * hayır → taslak), teslim günü (yeni ve güncel satırda, UnoPIM dahil) ve var olan teknik anahtarların değeri. Yazılmayan: fiyat, stok, para birimi, KDV kipi (yazıcı yok, migration gerekir), yeni seri
 * oluşturma (seri açan işlev yok). UnoPIM ürününde yalnız durum yazılır (D-3). Kiracı kimliği HİÇBİR sözleşmede yoktur: yalnız oturum belirtecinden okunur.
 */

/** Tek istekteki en çok satır (sunucu eylemi): uzun aktarım istemcide parçalanır, her parça kendi raporunu döner. */
export const YAZIM_PARCA_UST = 100

/** Sunucu eylemi bir istekte bu süreden (ms) fazla satır yazmaz: bütçe dolunca kalan satırlar denenmez ve `yazilmadi` raporlanır (platform zaman aşımından ÖNCE kendi durur). */
export const BUTCE_MS = 45_000

/** Yazılacak tek satır. Önizleme sonucundan türetilir (`yazimSatirlari`); sunucu her alanı yeniden doğrular ve kaynağı kendisi okur. */
export type YazimSatiri =
  | {
      readonly tur: 'yeni'
      readonly satirNo: number
      readonly kod: string
      readonly ad: string
      /** Var olan serinin kimliği; yeni seri istenmişse `null`. */
      readonly seriId: string | null
      /** Dosyadaki teknik değerler. Ekleme RPC'si teknik taşımaz: yazılmaz, SAYILIR ve rapora görünür uyarı olur (`atlananTeknik`). */
      readonly teknik: Readonly<Record<string, number | string>>
      /** `true` = dosya "yayında" istiyor; yeni satır her zaman taslak eklenir, istek SAYILIR (`yayinaAlinmayan`). */
      readonly sitede: boolean | null
      /** Teslim günü (0-365); `null` = sütun boş ya da okunamadı, yazılmaz. */
      readonly teslim: number | null
    }
  | {
      readonly tur: 'guncel'
      readonly satirNo: number
      readonly kod: string
      readonly ad: string | null
      /** `null` = sütun boş, durum değişmez; `true` yayında, `false` taslak. */
      readonly sitede: boolean | null
      readonly teknik: Readonly<Record<string, number | string>>
      /** Teslim günü (0-365); `null` = sütun boş ya da okunamadı, değişmez. UnoPIM'de de yazılır. */
      readonly teslim: number | null
      /** Önizlemenin okuduğu `updated_at` HAM metni; kartın güncel damgası farklıysa satır YAZILMAZ (`eski`). `null` = bilinmiyor, kartın o anki damgası kullanılır. */
      readonly beklenen: string | null
    }

/** Satırın yazılamama sebebi (görünür metne `YAZIM_HATA_ANAHTARI` ile çevrilir). Ham RPC metni ASLA yoktur. */
export type YazimHatasi = 'var' | 'dogrulama' | 'eski' | 'yok' | 'yetkisiz' | 'kayit' | 'ag' | 'yeni-seri' | 'yazilmadi' | 'arsiv'

export interface YazimHataKaydi {
  readonly satirNo: number
  readonly kod: string
  readonly hata: YazimHatasi
}

/** Parça raporu. `yazilmayan` = aktarım durduğu için hiç denenmeyen satırlar (yarıda kalan aktarım hangi satırların yazıldığını söyler). */
export interface YazimRaporu {
  readonly eklenen: number
  readonly guncellenen: number
  readonly degismeyen: number
  readonly hatalar: readonly YazimHataKaydi[]
  /** Yazılmayan teknik değer sayısı: kartta olmayan anahtar ya da biçim uyuşmazlığı (var olan ürün) ve yeni satırın tüm teknik değerleri (görünür uyarı; satırın kalanı yazılır). */
  readonly atlananTeknik: number
  /** "Sitede: evet" isteyen YENİ satır sayısı: satır taslak eklendi, yayına alınmadı (yayın ürün kartından). Görünür uyarı. */
  readonly yayinaAlinmayan: number
  /** Arşivdeki ürünün durumu değiştirilmedi ama diğer alanları yazıldı (durum dışında değişiklik yoksa satır `arsiv` hatasıdır, bu sayaca girmez). Görünür uyarı. */
  readonly arsivDurumuKorunan: number
  /** Başarıyla yazılan satır numaraları (ekle ve güncelle), dosya sırasıyla. */
  readonly yazilanSatirlar: readonly number[]
}

/**
 * Doğrulanmış parça: geçerli satırlar yazılır, geçersiz satır YALNIZ kendi hata kaydını alır (tek uzun hücre 100 satırlık parçayı düşürmez).
 * Parça YAPISI bozuksa (dizi değil, boş, tavan aşımı, çift satır no ya da kod, satır no okunamıyor) doğrulama `null` döner ve parça tümden reddedilir.
 */
export interface DogrulananParca {
  readonly satirlar: readonly YazimSatiri[]
  readonly gecersiz: readonly YazimHataKaydi[]
}

export type YazimSonucu = { readonly ok: true; readonly rapor: YazimRaporu } | { readonly ok: false; readonly hata: 'girdi' | 'yetkisiz' }
