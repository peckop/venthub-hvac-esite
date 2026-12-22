import type { ModelKomsusu, ModelSayfaVerisi } from './model-sayfasi'

/**
 * Komşu model tablosunun saf kurucusu (MD-46; prototip `Urun.dc` `seriSatirlari`). Her komşu bir sütun; satırlar Debi, Statik basınç, Güç ve
 * Ses. Bu modelin sütunu `secili` olur; sütun başlığı ("Ø100") modelin çapından, aynı çapta birden çok model varsa kodla ("Ø125 · SKU")
 * ayrışır; çapsız modelde kod yazılır. Hiçbir sütunda değeri olmayan satır tabloya girmez. Girdi değişmez.
 */

export interface KomsuTablosuEtiketleri {
  debi: string
  basinc: string
  guc: string
  ses: string
  /** "bu model". */
  buModel: string
  /** "Değerler en yüksek kademede, katalog tablosundan." */
  not: string
}

export interface KomsuTablosuVerisi {
  kolonlar: Array<{ kisa: string; tam: string; href?: string }>
  satirlar: Array<{ ad: string; birim: string; degerler: Array<string | null> }>
  secili: number
  seciliEtiketi: string
  not: string
}

const SATIRLAR = [
  { alan: 'debi', birim: 'm³/h' },
  { alan: 'basinc', birim: 'Pa' },
  { alan: 'guc', birim: 'W' },
  { alan: 'ses', birim: 'dB(A)' },
] as const satisfies ReadonlyArray<{ alan: keyof ModelKomsusu['tablo']; birim: string }>

function kisaAd(k: ModelKomsusu, komsular: readonly ModelKomsusu[]): string {
  if (k.cap === undefined) return k.sku
  const ayni = komsular.filter((x) => x.cap === k.cap).length > 1
  return ayni ? `\u00D8${k.cap} \u00B7 ${k.sku}` : `\u00D8${k.cap}`
}

export function komsuTablosuKur(veri: Pick<ModelSayfaVerisi, 'sku' | 'komsular'>, e: KomsuTablosuEtiketleri): KomsuTablosuVerisi {
  const komsular = veri.komsular
  const kolonlar = komsular.map((k) => ({
    kisa: kisaAd(k, komsular),
    tam: k.ad,
    ...(k.href === undefined || k.sku === veri.sku ? {} : { href: k.href }),
  }))
  const satirlar = SATIRLAR.flatMap((r) => {
    const degerler = komsular.map((k) => k.tablo[r.alan])
    return degerler.every((d) => d === null) ? [] : [{ ad: e[r.alan], birim: r.birim, degerler }]
  })
  return { kolonlar, satirlar, secili: komsular.findIndex((k) => k.sku === veri.sku), seciliEtiketi: e.buModel, not: e.not }
}
