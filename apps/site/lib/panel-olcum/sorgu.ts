/**
 * Panel ÖLÇÜM YOLU adres seçenekleri (STS-125). YALNIZ `(panel-olcum)` rota grubundaki sayfalar okur; üretim sayfaları (`(panel)`) bu dosyayı İÇE ALMAZ ve
 * bu seçenekleri bilmez (kaynak taraması: `bos-secenegi.test.tsx`). Kapı (`panelOlcumKapisi`) önceden geçilmiş olmalıdır; bu dosya kapı sayılmaz.
 *   - `?bos=1`: örnek veri yerine BOŞ okuma sonucu (gerçek boş hâl ve süzgeç-sonucu-yok hâlini ölçmek için). Başka değer (`0`, `true`, boş) örnek veri demektir.
 *   - `?zor=1`: varsayılan örnek verinin ÜSTÜNE zor kayıtlar (sayfa destekliyorsa). Başka değer zor kayıt yok demektir.
 *   - `?yeniseri=1` (URN-409; yalnız ürün kartı `yeni`): "+ Yeni seri" bloğu AÇILABİLİR olur (sahte tür ve marka listesi, hiçbir yere yazmayan seri eylemi). Başka değer blok kapalı demektir.
 *   - `?s=<kod>`: süzgeç sekmesi (her ekran kendi kodlarını çözer); ham değer burada yorumlanmaz.
 * Çift parametrede ilk değer geçer (Next `searchParams` dizisi).
 */

export type OlcumAdresParametreleri = Record<string, string | string[] | undefined> | undefined

export interface OlcumSorgusu {
  /** `?bos=1`. */
  bos: boolean
  /** `?zor=1`: ölçüm örnek verisine ZOR KAYITLAR eklenir (çok uzun ad, boş tutar, süresi geçmiş, eksi kâr...). Varsayılan örnek küme değişmez; yalnız ekranı destekleyen sayfalar okur. */
  zor: boolean
  /** `?yeniseri=1`. */
  yeniSeri: boolean
  /** `?s=` ham değeri; yoksa `undefined` (ekran kendi varsayılanını seçer). */
  suzgec: string | undefined
}

const ilk = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

export function olcumSorgusu(ham: OlcumAdresParametreleri): OlcumSorgusu {
  return { bos: ilk(ham?.bos) === '1', zor: ilk(ham?.zor) === '1', yeniSeri: ilk(ham?.yeniseri) === '1', suzgec: ilk(ham?.s) }
}
