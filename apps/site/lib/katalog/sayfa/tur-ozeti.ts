import type { Dil } from '@/lib/dil'
import { turSirasiylaDiz } from '@/lib/services/katalog/aile'
import type { KatalogAile, KatalogMarkaSerisi } from '@/lib/services/katalog/tipler'
import { seriKartlari, type SeriKarti } from './icerik'

/**
 * Bir serinin bağlı olduğu TÜRÜN özeti ("öteki seriler" satırı): seri sayfası (SR-88/92) ve model sayfası (MD-54) AYNI okuyucuyu kullanır.
 * SAF: yeni sorgu yok, çağıranın zaten okuduğu seri listesinden kurulur. Öteki seriler kategori listesindeki (katalog) sırayla gelir; modeli
 * olmayan seri yok sayılır.
 */

export interface TurOzeti {
  /** Türün (kategorinin) bu dildeki adı. */
  ad: string
  href?: string
  /** Türdeki (bu seri dahil) yayındaki, modeli olan seri sayısı. */
  seriSayisi: number
  /** Aynı türdeki öteki seriler. */
  otekiler: Array<SeriKarti & { modelSayisi: number }>
}

/** Aynı gruptaki öteki seriler: kendisi ve modeli olmayanlar hariç, verilen (katalog) sırasıyla. */
export function otekiSeriler(aileler: readonly KatalogAile[], benId: string, sayilar: ReadonlyMap<string, number>, dil: Dil): Array<SeriKarti & { modelSayisi: number }> {
  const sirali: Array<SeriKarti & { modelSayisi: number }> = []
  for (const aile of aileler) {
    if (aile.id === benId) continue
    const n = sayilar.get(aile.id) ?? 0
    const kart = seriKartlari([aile], dil, sayilar)[0]
    if (kart !== undefined && n > 0) sirali.push({ ...kart, modelSayisi: n })
  }
  return sirali
}

/**
 * `tur`: serinin kategori zincirindeki son öğe (türün adı ve adresi); `kategoriId`: o kategori; `seriler`: yayındaki bütün seriler
 * (`kategori_id` ve `model_sayisi` ile). Tür adı yoksa ya da türde modeli olan seri yoksa `null` (satır çizilmez).
 */
export function turOzeti(girdi: {
  tur: { ad: string; href?: string } | undefined
  kategoriId: string | null | undefined
  seriler: readonly KatalogMarkaSerisi[]
  benId: string
  dil: Dil
}): TurOzeti | null {
  const { tur, kategoriId, seriler, benId, dil } = girdi
  if (tur === undefined || kategoriId === null || kategoriId === undefined) return null
  // Öteki seriler tür sayfasındaki sırayla (prototip `d.aile` sırası = `tur_sira`, KTL-225): `sira` değil. Yalnız bu özet; marka ve ana sayfa sırası değişmez.
  const turdekiler = turSirasiylaDiz(seriler.filter((s) => s.kategori_id === kategoriId))
  const seriSayisi = turdekiler.filter((s) => s.model_sayisi > 0).length
  if (seriSayisi === 0) return null
  const sayilar = new Map(seriler.map((s) => [s.id, s.model_sayisi] as const))
  return { ad: tur.ad, ...(tur.href === undefined ? {} : { href: tur.href }), seriSayisi, otekiler: otekiSeriler(turdekiler, benId, sayilar, dil) }
}
