import type { UrunDurumu } from '@/lib/panel/urunler/tipler'

/**
 * Panel › Mağaza › Görseller veri şekilleri (URN-386). Kaynak tablo `katalog_model_gorsel` (model galerisi); bu ekran onu SALT OKUR.
 * Tabloda OLMAYAN alanlar (kod GR, ad, genişlik/yükseklik/dosya boyutu, etiket, yazı/sayfa/tema kullanımı) burada da yoktur ve uydurulmaz.
 */

export type FotoTuru = 'model' | 'seri'
export const FOTO_TURLERI: readonly FotoTuru[] = ['model', 'seri']

/** Tablodan okunan ham satır (yalnız canlıda `authenticated`'a açık kolonlar; `kaynak` iç kolondur, okunmaz). */
export interface GorselKaydi {
  id: string
  modelId: string
  yol: string
  fotoTuru: FotoTuru
  sira: number
  altTr: string | null
  altEn: string | null
  durum: UrunDurumu
  olusturma: string
}

/** Bağ kurulan modelin ekranda gösterilen alanları (`katalog_model`). */
export interface GorselModeli {
  id: string
  sku: string
  adTr: string
  adEn: string | null
}

/** Listede ve ayrıntıda çizilen satır: kayıt + (varsa) model + çözülmüş görsel adresi + ürün kartı adresi. */
export interface GorselSatiri extends GorselKaydi {
  /** Dosya adı: `yol`un son parçası (kayıttan türetilir, ayrı bir "ad" alanı yoktur). */
  dosyaAdi: string
  /** Sitenin çözdüğü görsel adresi; çözülemezse `null` (önizleme yerine boş kutu). */
  adres: string | null
  modelKodu: string | null
  modelAdTr: string | null
  modelAdEn: string | null
  /** `urunKartiAdresi(dil, sku)`; model bulunamadıysa `null`. */
  kartAdresi: string | null
}

export type GorselOkuma =
  | { durum: 'tamam'; kayitlar: readonly GorselKaydi[]; modeller: ReadonlyMap<string, GorselModeli> }
  | { durum: 'yetkisiz' }
  | { durum: 'olculemedi' }
