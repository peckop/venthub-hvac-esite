import type { ModelKomsusu, ModelSayfaVerisi } from './model-sayfasi'

/**
 * Komşu model tablosunun saf kurucusu (MD-46; prototip `Urun.dc` `seriSatirlari`). Her komşu bir sütun; satırlar Debi, Statik basınç, Güç ve
 * Ses. Bu modelin sütunu `secili` olur; sütun başlığı ("Ø100") modelin çapından, aynı çapta birden çok model varsa ad farkıyla ("Ø125 T")
 * ayrışır; çapsız modelde kısa model adı yazılır (prototip `Urun.dc.html` `kolonlar`: ad, seri adının sözcükleri ve çap atılarak kalan kısım;
 * kalan yoksa tam ad). Hiçbir sütunda değeri olmayan satır tabloya girmez. Girdi değişmez.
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

/** Model adından seri adının sözcükleri (büyük/küçük harf farkı yok) atılır: "LINEO 160 T QUIET" − "Lineo Quiet" = "160 T". */
function serisiz(ad: string, seriAdi: string): string[] {
  const seri = new Set(seriAdi.toLocaleLowerCase('en-US').split(/\s+/).filter((w) => w !== ''))
  return ad.split(/\s+/).filter((w) => w !== '' && !seri.has(w.toLocaleLowerCase('en-US')))
}

function kisaAd(k: ModelKomsusu, komsular: readonly ModelKomsusu[], seriAdi: string): string {
  const kalan = serisiz(k.ad, seriAdi)
  if (k.cap === undefined) return kalan.join(' ') || k.ad
  const ayni = komsular.filter((x) => x.cap === k.cap).length > 1
  const ek = ayni ? kalan.filter((w) => w !== String(k.cap)).join(' ') : ''
  return `\u00D8${k.cap}${ek === '' ? '' : ` ${ek}`}`
}

/**
 * Seri modelleri, prototipteki "ayni" listesi (`Urun.dc.html`): bu modelle AYNI motor tipindekiler (AC sayfasında AC modeller; motoru bilinmeyen model
 * hepsini görür) ve debiye göre artan sırada (debisi olmayan sona, eşitlikte girdi sırası). "12 model · AC", komşu tablosu ve çekmece bunu kullanır; çap +
 * motor seçicisi ise serinin BÜTÜN modellerini okur (motor ekseni). Girdi değişmez.
 */
export function seriModelleri(sku: string, komsular: readonly ModelKomsusu[]): ModelKomsusu[] {
  const motor = komsular.find((k) => k.sku === sku)?.motor
  const ayni = motor === undefined ? [...komsular] : komsular.filter((k) => k.motor === motor)
  return ayni
    .map((k, i) => ({ k, i }))
    .sort((a, b) => (a.k.debiSayi ?? Number.POSITIVE_INFINITY) - (b.k.debiSayi ?? Number.POSITIVE_INFINITY) || a.i - b.i)
    .map((x) => x.k)
}

export function komsuTablosuKur(veri: Pick<ModelSayfaVerisi, 'sku' | 'komsular' | 'seriAdi'>, e: KomsuTablosuEtiketleri): KomsuTablosuVerisi {
  const komsular = veri.komsular
  const kolonlar = komsular.map((k) => ({
    kisa: kisaAd(k, komsular, veri.seriAdi ?? ''),
    tam: k.ad,
    ...(k.href === undefined || k.sku === veri.sku ? {} : { href: k.href }),
  }))
  const satirlar = SATIRLAR.flatMap((r) => {
    const degerler = komsular.map((k) => k.tablo[r.alan])
    return degerler.every((d) => d === null) ? [] : [{ ad: e[r.alan], birim: r.birim, degerler }]
  })
  return { kolonlar, satirlar, secili: komsular.findIndex((k) => k.sku === veri.sku), seciliEtiketi: e.buModel, not: e.not }
}
