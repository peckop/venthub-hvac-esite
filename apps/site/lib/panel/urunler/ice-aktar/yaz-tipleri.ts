/**
 * Ürünler "İçe aktar" Dilim B (URN-409): yazma sözleşmesi. Tip ve sabit taşır (`'use server'` dosyası tip dışında değer dışa açamaz).
 * Cetvel: csv-import-export-standard.md §1.2, şartname `sartname-urunler-ice-aktarma-2026-12-26` (IA-11..13, F7, F8), KATALOG yazma cevapları (Q1..Q5).
 *
 * Yazılan: yeni satırda model kodu (sku), seri, ad (ad_tr; durum `taslak`); güncel satırda ad (yalnız elle eklenen ürün), durum (sitede sütunu: evet → yayında,
 * hayır → taslak) ve var olan teknik anahtarların değeri. Yazılmayan: fiyat, stok, teslim, para birimi, KDV kipi (yazıcı yok, migration gerekir), yeni seri
 * oluşturma (seri açan işlev yok). UnoPIM ürününde yalnız durum yazılır (D-3). Kiracı kimliği HİÇBİR sözleşmede yoktur: yalnız oturum belirtecinden okunur.
 */

/** Tek istekteki en çok satır (sunucu eylemi): uzun aktarım istemcide parçalanır, her parça kendi raporunu döner. */
export const YAZIM_PARCA_UST = 100

/** Yazılacak tek satır. Önizleme sonucundan türetilir (`yazimSatirlari`); sunucu her alanı yeniden doğrular ve kaynağı kendisi okur. */
export type YazimSatiri =
  | {
      readonly tur: 'yeni'
      readonly satirNo: number
      readonly kod: string
      readonly ad: string
      /** Var olan serinin kimliği; yeni seri istenmişse `null`. */
      readonly seriId: string | null
    }
  | {
      readonly tur: 'guncel'
      readonly satirNo: number
      readonly kod: string
      readonly ad: string | null
      /** `null` = sütun boş, durum değişmez; `true` yayında, `false` taslak. */
      readonly sitede: boolean | null
      readonly teknik: Readonly<Record<string, number | string>>
    }

/** Satırın yazılamama sebebi (görünür metne `YAZIM_HATA_ANAHTARI` ile çevrilir). Ham RPC metni ASLA yoktur. */
export type YazimHatasi = 'var' | 'dogrulama' | 'eski' | 'yok' | 'yetkisiz' | 'kayit' | 'ag' | 'yeni-seri' | 'yazilmadi'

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
  /** Teknik değeri kartta olmayan anahtar yüzünden yazılmayan değer sayısı (görünür uyarı; satırın kalanı yazılır). */
  readonly atlananTeknik: number
  /** Başarıyla yazılan satır numaraları (ekle ve güncelle), dosya sırasıyla. */
  readonly yazilanSatirlar: readonly number[]
}

export type YazimSonucu = { readonly ok: true; readonly rapor: YazimRaporu } | { readonly ok: false; readonly hata: 'girdi' | 'yetkisiz' }
