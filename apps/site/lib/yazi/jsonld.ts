/**
 * Bilgi Merkezi yapısal verisi (URN-204; şartname BM-186, BM-187, BM-212; docs/standards/rehber-yazisi-standard.md R6). SAF modül.
 *
 *  - Yazı: `Article` + `BreadcrumbList`. `headline` = h1; `author` Organization (ad + adres); `image` yalnız gerçek bir görsel varsa. `datePublished`, `dateModified`
 *    ve `FAQPage` YAZILMAZ (Recep kararı, v0.30 BLG-88: tarih arama sonucunda görünmez; SSS zengin sonucu 7 Mayıs 2026'da kalktı).
 *  - Liste: tek halkalı `BreadcrumbList`.
 *  - BreadcrumbList: Ana Sayfa halkası yok, her halkada `item` dolu, son halka kanonik adres (urun-yapisal-veri-standard.md §4a).
 *  - Adresler mutlaktır (`SITE_KOKU` + rota adresi); rota adresini çağıran rota modülünden verir, burada elle yazılmaz.
 */

/** Kanonik site kökü (CLAUDE.md: `venthub.com.tr`, www'suz). Yapısal veri mutlak adres ister; uygulamada başka kaynak tanımlı değildir. */
export const SITE_KOKU = 'https://venthub.com.tr'

type JsonLd = Readonly<Record<string, unknown>>

const mutlak = (adres: string): string => (/^https?:\/\//.test(adres) ? adres : `${SITE_KOKU}${adres}`)

function yol(halkalar: ReadonlyArray<{ ad: string; adres: string }>): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: halkalar.map((h, i) => ({ '@type': 'ListItem', position: i + 1, name: h.ad, item: mutlak(h.adres) })),
  }
}

export interface YaziJsonLdGirdisi {
  /** h1 (`baslik_tr`). */
  baslik: string
  /** Yazının kanonik adresi (rota modülünden, dil öneki dahil). */
  adres: string
  kokAdres: string
  kokAd: string
  /** Marka adı (yazar kurum). */
  marka: string
  /** Yazının gerçek görseli varsa adresi; yoksa verilmez. */
  gorsel?: string
}

export function yaziJsonLd(g: YaziJsonLdGirdisi): [JsonLd, JsonLd] {
  const makale: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: g.baslik,
    inLanguage: 'tr',
    mainEntityOfPage: mutlak(g.adres),
    author: { '@type': 'Organization', name: g.marka, url: SITE_KOKU },
  }
  if (g.gorsel !== undefined && g.gorsel.trim() !== '') makale.image = mutlak(g.gorsel.trim())
  return [makale, yol([{ ad: g.kokAd, adres: g.kokAdres }, { ad: g.baslik, adres: g.adres }])]
}

export function listeJsonLd(g: { kokAdres: string; kokAd: string }): [JsonLd] {
  return [yol([{ ad: g.kokAd, adres: g.kokAdres }])]
}

/** `<script type="application/ld+json">` içeriği: `<` kaçışlanır, metin script öğesini kapatamaz. */
export function jsonLdMetni(veri: unknown): string {
  return JSON.stringify(veri).replace(/</g, '\\u003c')
}
