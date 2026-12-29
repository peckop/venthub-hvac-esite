/**
 * Panel ÖLÇÜM YOLU adres seçenekleri (STS-125). YALNIZ `(panel-olcum)` rota grubundaki sayfalar okur; üretim sayfaları (`(panel)`) bu dosyayı İÇE ALMAZ ve
 * bu seçenekleri bilmez (kaynak taraması: `bos-secenegi.test.tsx`). Kapı (`panelOlcumKapisi`) önceden geçilmiş olmalıdır; bu dosya kapı sayılmaz.
 *   - `?bos=1`: örnek veri yerine BOŞ okuma sonucu (gerçek boş hâl ve süzgeç-sonucu-yok hâlini ölçmek için). Başka değer (`0`, `true`, boş) örnek veri demektir.
 *   - `?zor=1`: yalnız ürün kartı; ORNEK-A1-125'in dolu hâli (varsayılan prototip hâlidir: fotoğrafsız, tür seçili değil, teknik değer yok).
 *   - `?s=<kod>`: süzgeç sekmesi (her ekran kendi kodlarını çözer); ham değer burada yorumlanmaz.
 * Çift parametrede ilk değer geçer (Next `searchParams` dizisi).
 */

export type OlcumAdresParametreleri = Record<string, string | string[] | undefined> | undefined

export interface OlcumSorgusu {
  /** `?bos=1`. */
  bos: boolean
  /** `?s=` ham değeri; yoksa `undefined` (ekran kendi varsayılanını seçer). */
  suzgec: string | undefined
  /** `?zor=1`: ürün kartında ORNEK-A1-125'in DOLU hâli (fotoğraflı, türlü, teknik değerli); yoksa prototip hâli (URN-425). */
  zor: boolean
}

const ilk = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

export function olcumSorgusu(ham: OlcumAdresParametreleri): OlcumSorgusu {
  return { bos: ilk(ham?.bos) === '1', suzgec: ilk(ham?.s), zor: ilk(ham?.zor) === '1' }
}
