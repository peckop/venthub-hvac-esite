import type { KatalogModelGorsel } from '@/lib/services/katalog/tipler'

/**
 * Bir modelin fotoğrafı: TEK kural, her yüzey buradan okur (URN-448, OPS hükmü A; prototip esas, Y28). SAF, sorgu atmaz.
 *
 * Sıra:
 *  1. `foto_turu = 'model'` satırları (her zaman önce; okuma sırası korunur). Etiketsiz.
 *  2. Yoksa, `seri` türündeki yollardan DOSYA ADI (uzantısız, küçük harf, `?` ve `#` eki atılmış) modelin SKU'suna eşit olanlar. Aktarım, modele
 *     özel fotoğrafı `seri` yazar ve dosyayı SKU ile adlandırır (`.../VRT-30134.webp`); prototip bunu modelin kendi fotoğrafı sayar ve etiket
 *     çizmez (`Urun.dc.html` `KT.gorseller`). Etiketsiz.
 *     İSTİSNA (URN-449, OPS 2 Ocak): liste yüzeyleri (model sayfası paneli, grup listesi, arama tür bloğu) `skuAdliEtiketli = true` verir; prototipin
 *     ekranı (KT.modeller `seriGorseli = !r[2] && seri görseli var`) bu satırlarda "Seri görseli" etiketini ÇİZER. Ana görsel ve galeri etiketsiz kalır.
 *  3. Hiçbiri yoksa serinin başka fotoğrafı ya da serinin kapağı, "Seri görseli" etiketli (`seriGorseli: true`). Hiçbiri yoksa boş liste.
 */

/** Galeri satırı: seçim için gereken iki alan. */
export type ModelFotoSatiri = Pick<KatalogModelGorsel, 'foto_turu' | 'yol'>

export interface ModelFotografi {
  gorseller: string[]
  seriGorseli: boolean
}

const dolu = (yol: string | null | undefined): yol is string => typeof yol === 'string' && yol.trim() !== ''

/** Dosya adı (uzantısız, küçük harf): `https://.../VRT-30134.webp?v=2` -> `vrt-30134`. */
function dosyaAdi(yol: string): string {
  const son = yol.trim().split(/[?#]/)[0]?.split('/').pop() ?? ''
  const nokta = son.lastIndexOf('.')
  return (nokta > 0 ? son.slice(0, nokta) : son).toLowerCase()
}

/** Yolun dosya adı (uzantısız) modelin SKU'suna eşit mi; büyük/küçük harf ve `?#` eki sayılmaz, boş SKU hiçbir şeyle eşleşmez. */
export function dosyaAdiSkuMu(yol: string, sku: string): boolean {
  const aranan = sku.trim().toLowerCase()
  return aranan !== '' && dosyaAdi(yol) === aranan
}

/**
 * Modelin fotoğraf listesi (model sayfası galerisi). `galeri` modelin kendi satırlarıdır (yalnız `model` türü sayılır); `seriYollari` modelin
 * `seri` türündeki yollarıdır (galeri satırlarından ya da toplu seri okumasından); `seriKapagi` serinin kapağıdır (yoksa `null`).
 */
export function modelFotograflari(
  sku: string,
  galeri: readonly ModelFotoSatiri[],
  seriYollari: readonly string[],
  seriKapagi: string | null,
  skuAdliEtiketli = false,
): ModelFotografi {
  const kendi = galeri.filter((g) => g.foto_turu === 'model' && dolu(g.yol)).map((g) => g.yol.trim())
  if (kendi.length > 0) return { gorseller: kendi, seriGorseli: false }
  const skuAdli = [...new Set(seriYollari.filter((y) => dolu(y) && dosyaAdiSkuMu(y, sku)).map((y) => y.trim()))]
  if (skuAdli.length > 0) return { gorseller: skuAdli, seriGorseli: skuAdliEtiketli }
  const seri = seriYollari.find(dolu) ?? (dolu(seriKapagi) ? seriKapagi : undefined)
  return seri === undefined ? { gorseller: [], seriGorseli: false } : { gorseller: [seri.trim()], seriGorseli: true }
}

/** Kart ve satır: aynı kural, TEK fotoğraf (ilk). Kartın fare ile gezilen galerisi model sayfasındaki tam listeden ayrıdır. */
export function modelKartFotosu(
  sku: string,
  galeri: readonly ModelFotoSatiri[],
  seriYollari: readonly string[],
  seriKapagi: string | null,
  skuAdliEtiketli = false,
): ModelFotografi {
  const tam = modelFotograflari(sku, galeri, seriYollari, seriKapagi, skuAdliEtiketli)
  const ilk = tam.gorseller[0]
  return ilk === undefined ? tam : { gorseller: [ilk], seriGorseli: tam.seriGorseli }
}
