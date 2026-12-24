import type { KokGrubu } from './icerik'

/**
 * Kategori sayfasının düzeyi (TSR-150): ürün grubu (kök kategori; GR şartnamesi) mu, ürün türü (alt kategori; TR şartnamesi) mü?
 * İkisi de `kategori` sayfa türüdür; ayrım ürünler kökünün ağacındaki adresle yapılır (`kokGruplari`: grup `href`, tür `href`).
 * SAF: adres ağaçta yoksa (modeli olmayan ya da adı o dilde boş kategori ağaca girmez) `null`; çağıran genel kategori gövdesine düşer.
 * Grup ve tür sayfası gövdeleri ayrı dosyalardır; ikisi de bu yardımcıyı kullanır, sayfa dosyasında düzey dizesi taşınmaz.
 */
export type KategoriSeviyesi = 'grup' | 'tur'

/**
 * URN-339: yaprak kök (alt kategorisi yok, serileri doğrudan köke bağlı; `kokGruplari` ona grubun kendi adresini taşıyan TEK sentetik tür ekler)
 * ürün türü görünümünü açar (prototip `Urunler.dc.html`: tek türlü grubun kartı grup sayfasını değil doğrudan türü açar). Kural VERİDEN okunur:
 * tek tür VE tür adresi grup adresiyle aynı. Köke alt kategori eklenince tür sayısı artar (ya da tür adresi ayrışır) ve grup görünümü kendiliğinden döner.
 */
export function yaprakKokMu(grup: KokGrubu): boolean {
  const [tur] = grup.turler
  return grup.turler.length === 1 && tur !== undefined && grup.href !== undefined && tur.href === grup.href
}

export function kategoriSeviyesi(gruplar: readonly KokGrubu[], adres: string): KategoriSeviyesi | null {
  for (const grup of gruplar) {
    if (grup.href === adres) return yaprakKokMu(grup) ? 'tur' : 'grup'
    if (grup.turler.some((tur) => tur.href === adres)) return 'tur'
  }
  return null
}
