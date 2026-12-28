import type { KatalogModelGorsel } from '@/lib/services/katalog'

/**
 * Sayfa yükleyicilerinin galeri okuması (ALT-460 madde 5): bir sayfanın birden çok modelinin galerisi.
 *
 * `modelGalerileri` TANIMLIYSA (canlı bağlama: `modelGalerileriYukle`) modeller tek toplu okumayla alınır: yayın sonrası soğuk bir tür ya da seri sayfası
 * fotoğraflı her model için ayrı okuma atıyordu. Tanımlı DEĞİLSE (eski bağlamalar, testlerin sahteleri) model başına `modelGorselleri`, yani eski davranış.
 * İki yolun sonucu aynıdır: her model kimliği haritada vardır (galerisi yoksa `[]`), satırlar `sira, id` sırasıyladır.
 */
export interface GaleriYukleyicisi {
  modelGorselleri(modelId: string): Promise<readonly KatalogModelGorsel[]>
  modelGalerileri?(modelIdleri: readonly string[]): Promise<ReadonlyMap<string, readonly KatalogModelGorsel[]>>
}

export async function galerileriOku(y: GaleriYukleyicisi, modeller: ReadonlyArray<{ readonly id: string }>): Promise<Map<string, readonly KatalogModelGorsel[]>> {
  const kimlikler = [...new Set(modeller.map((m) => m.id))]
  if (y.modelGalerileri !== undefined) {
    const toplu = await y.modelGalerileri(kimlikler)
    return new Map(kimlikler.map((kimlik): [string, readonly KatalogModelGorsel[]] => [kimlik, toplu.get(kimlik) ?? []]))
  }
  return new Map(await Promise.all(kimlikler.map(async (kimlik): Promise<[string, readonly KatalogModelGorsel[]]> => [kimlik, await y.modelGorselleri(kimlik)])))
}
