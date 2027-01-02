import type { KartSekmesi } from '@/lib/panel/urunler/kart-tipleri'

/**
 * Ürün kartı ÖLÇÜM EK VERİSİ (URN-404): prototipte değeri olan ama bu depoda GERÇEK veri yolu bulunmayan kutular (stok hareketi, teklif sayıları, tedarik, ürün tipi, lojistik).
 * Yalnız ölçüm rotası (`(panel-olcum)/panel-olcum/urunler/[kod]/page.tsx`) bu veriyi verir ve değerleri `lib/panel-olcum/ornek-urun-karti.ts` kurar; üretim sayfası (`(panel)`)
 * hiçbir zaman vermez, o zaman her kutu "Henüz açık değil" yazmaya devam eder (kilit: `olcum-ek-uretimde-yok.test.ts`). Bu dosya yalnız TİP taşır; ölçüm verisini içe almaz.
 */

/** Alan kimlikleri (Genel sekmesindeki kapalı alanlar). */
export type OlcumAlani = 'tip' | 'fat-pol' | 'lj-birim' | 'lj-gtip' | 'lj-mensei' | 'lj-agirlik' | 'lj-en' | 'lj-boy' | 'lj-yukseklik' | 'lj-koli' | 'barkod'

export interface OlcumAlanDegeri {
  /** Alanda görünen değer (sözlük anahtarı ya da düz metin değil: çağıran dile göre çözülmüş metni verir). */
  deger?: string
  /** Boş alandaki ipucu (prototipte örnek biçim: GTİP, menşei, barkod). */
  yerTutucu?: string
}

export interface OlcumEk {
  /** Stok kutuları: adet. `null` = prototipte çizgi ("–"). */
  stok: { stok: number | null; yolda: number | null; ayrilmis: number | null; sonAlis: number | null }
  /** Tekliflerde kutusu sayıları. */
  teklif: { acik: number; kazanilan: number; toplam: number }
  /** Bağlantılar kutusu: ürün ağacı ve tedarik sayıları (ilişki sayısı gerçek okumadan gelir). */
  baglanti: { agac: number; tedarik: number }
  /** Eksik bilgiler kutusunda "Düzelt →" satırı olarak çizilecek ölçülemeyen satırlar ve gidecekleri sekme. */
  eksik: readonly { id: 'tedarik' | 'gtip'; sekme: KartSekmesi }[]
  /** Genel sekmesi alan değerleri. */
  alanlar: Readonly<Partial<Record<OlcumAlani, OlcumAlanDegeri>>>
}
