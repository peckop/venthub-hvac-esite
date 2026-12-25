import type { UrunDurumu } from './tipler'

/**
 * Panel › Ürünler › Seri seviyesi (URN-380): satır ve sayfa şekli. Veri `katalog_aile` + gömülmeyen üç yardımcı okumadan gelir
 * (`seri-okuma.ts`). Öne çıkan, gizli/üst gizli, fotoğrafsız, fiyat aralığı ve toplam stok seri düzeyinde KAYNAK OLMADIĞI için burada da yoktur.
 */

export interface SeriSatiri {
  id: string
  kod: string
  seriKodu: string | null
  adTr: string
  adEn: string | null
  durum: UrunDurumu
  markaAd: string | null
  /** Birincil kategori adları; kategori okunamıyorsa (yayında olmayan kategori yönetici politikası taşımaz) `null`. */
  turAdTr: string | null
  turAdEn: string | null
  modelSayisi: number
}

export interface SeriSayfasi {
  satirlar: readonly SeriSatiri[]
  toplam: number
  sayfa: number
  boyut: number
}

/** `bos` = süzgeçsiz, aramasız okumada hiç seri kaydı yok; süzgeçli sıfır sonuç `tamam` + `toplam: 0`. */
export type SeriListeOkuma =
  | { durum: 'tamam'; sayfa: SeriSayfasi }
  | { durum: 'bos' }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }
