/**
 * Katalog sayfaları yapısal verisi (URN-349; cetvel docs/standards/urun-yapisal-veri-standard.md §1, §2, §3.2, §4a). SAF modül: sorgu atmaz, çizmez.
 *
 *  - A1/A2: yalnız sayfada görünen veri işaretlenir; değeri olmayan alan hiç yazılmaz (null, boş dize, yedek yok).
 *  - Teklif kipi (sepet kapalı): `Offer`, `price`, `review`, `aggregateRating` YAZILMAZ; Google ürün snippet'i `offers`/`review` ister, bu yüzden
 *    `Product`, `ProductGroup` ve `hasVariant` de yazılmaz (§2, URN-138): seri sayfası `ProductGroup` değil `CollectionPage` + `ItemList`dir.
 *  - `FAQPage` yazılmaz (SSS zengin sonucu 7 Mayıs 2026'da kalktı; yazı standardı R6).
 *  - `BreadcrumbList` §4a kalıbı: ana sayfa halkası yok, her halkada `item` dolu, son halka sayfanın kanonik adresi, 2 halkaya ulaşılamıyorsa basılmaz.
 *  - Adresler mutlaktır (`SITE_KOKU` + rota adresi); adresi çağıran rota modülünden verir, burada elle yazılmaz.
 *
 * Görünür kırıntı (`konum`) tek kaynaktır: yapısal veri ondan türetilir (A3), ikinci bir zincir yazılmaz.
 */
import { SITE_KOKU } from '@/lib/yazi/jsonld'

export type JsonLd = Readonly<Record<string, unknown>>

/** Görünür kırıntı halkası (gövdelerin `konum` dizisiyle aynı biçim): son halkada `href` olmaz. */
export interface KonumHalkasi {
  ad: string
  href?: string
}

const mutlak = (adres: string): string => (/^https?:\/\//.test(adres) ? adres : `${SITE_KOKU}${adres}`)

/**
 * `BreadcrumbList`. `konum` görünür kırıntıdır (ilk halka ana sayfa, düşer). Kalan halkalar 2'den azsa ya da son halka dışında adressiz/adsız halka varsa
 * `null` (basılmaz); son halkanın adresi `sayfaAdresi`dir (canonical ile aynı kaynak).
 */
export function konumYoluVerisi(konum: readonly KonumHalkasi[], sayfaAdresi: string): JsonLd | null {
  const halkalar = konum.slice(1)
  if (halkalar.length < 2 || sayfaAdresi.trim() === '') return null
  const sonu = halkalar.length - 1
  const ogeler: Record<string, unknown>[] = []
  for (const [i, h] of halkalar.entries()) {
    const ad = h.ad.trim()
    const adres = i === sonu ? sayfaAdresi : h.href
    if (ad === '' || adres === undefined || adres.trim() === '') return null
    ogeler.push({ '@type': 'ListItem', position: i + 1, name: ad, item: mutlak(adres) })
  }
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: ogeler }
}

export interface KoleksiyonOgesi {
  ad: string
  /** Öğenin kendi sayfası; yoksa `url` yazılmaz. */
  adres?: string
}

export interface KoleksiyonGirdisi {
  ad: string
  adres: string
  /** Sayfada görünen açıklama; boşsa alan yazılmaz. */
  aciklama?: string
  /** Sayfada görünen marka adı; verilirse `about: Brand`. */
  marka?: string
  /** Sayfada görünen kapak görseli adresi; yoksa alan yazılmaz. */
  gorsel?: string
  ogeler: readonly KoleksiyonOgesi[]
}

/**
 * `CollectionPage` + `mainEntity` `ItemList` (kök, grup, tür, seri). Teklifsiz olduğu için ürün düğümü ve fiyat yoktur. Adsız öğe atlanır; hiç öğe kalmazsa
 * `mainEntity` yazılmaz (boş liste beyan edilmez).
 */
export function koleksiyonVerisi(g: KoleksiyonGirdisi): JsonLd {
  const ogeler = g.ogeler
    .map((o) => ({ ad: o.ad.trim(), adres: o.adres?.trim() ?? '' }))
    .filter((o) => o.ad !== '')
    .map((o, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: o.ad,
      ...(o.adres === '' ? {} : { url: mutlak(o.adres) }),
    }))
  const sayfa: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: g.ad.trim(),
    url: mutlak(g.adres),
    isPartOf: { '@type': 'WebSite', url: SITE_KOKU },
  }
  const aciklama = g.aciklama?.trim() ?? ''
  if (aciklama !== '') sayfa.description = aciklama
  const marka = g.marka?.trim() ?? ''
  if (marka !== '') sayfa.about = { '@type': 'Brand', name: marka }
  const gorsel = g.gorsel?.trim() ?? ''
  if (gorsel !== '') sayfa.image = mutlak(gorsel)
  if (ogeler.length > 0) sayfa.mainEntity = { '@type': 'ItemList', numberOfItems: ogeler.length, itemListElement: ogeler }
  return sayfa
}
