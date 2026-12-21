import type { KokGrubu } from './icerik'

/**
 * Kategori sayfasının düzeyi (TSR-150): ürün grubu (kök kategori; GR şartnamesi) mu, ürün türü (alt kategori; TR şartnamesi) mü?
 * İkisi de `kategori` sayfa türüdür; ayrım ürünler kökünün ağacındaki adresle yapılır (`kokGruplari`: grup `href`, tür `href`).
 * SAF: adres ağaçta yoksa (modeli olmayan ya da adı o dilde boş kategori ağaca girmez) `null`; çağıran genel kategori gövdesine düşer.
 * Grup ve tür sayfası gövdeleri ayrı dosyalardır; ikisi de bu yardımcıyı kullanır, sayfa dosyasında düzey dizesi taşınmaz.
 */
export type KategoriSeviyesi = 'grup' | 'tur'

export function kategoriSeviyesi(gruplar: readonly KokGrubu[], adres: string): KategoriSeviyesi | null {
  for (const grup of gruplar) {
    if (grup.href === adres) return 'grup'
    if (grup.turler.some((tur) => tur.href === adres)) return 'tur'
  }
  return null
}
