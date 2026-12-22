import type { KatalogYaziOzeti } from '../services/katalog/tipler'
import { bilgiMerkeziKoku, yaziAdresi } from './adres'
import { SITE_KOKU } from './jsonld'

/**
 * XML site haritası girdileri: Bilgi Merkezi kökü ve yayındaki her yazı (URN-204; BM-188, BM-213, BM-241). SAF modül; `lastmod` = `guncelleme_tarihi`
 * (okura görünmez, yalnız haritada; v0.30). Yalnız TR: EN yazı rotası yok, `alternates` yazılmaz. Girdi biçimi Next `MetadataRoute.Sitemap` ile uyumludur
 * (`{ url, lastModified? }`); bir site haritası rotası (`app/sitemap.ts`) bu işlevi çağırır.
 */
export interface YaziHaritaGirdisi {
  url: string
  lastModified?: string
}

export function yaziHaritaGirdileri(yazilar: ReadonlyArray<Pick<KatalogYaziOzeti, 'kod' | 'slug_tr' | 'guncelleme_tarihi'>>): YaziHaritaGirdisi[] {
  const kok = bilgiMerkeziKoku('tr')
  if (kok === null) return []
  const adresliler = yazilar.flatMap((y) => {
    const adres = yaziAdresi(y.kod, y.slug_tr, 'tr')
    return adres === null ? [] : [{ adres, tarih: y.guncelleme_tarihi }]
  })
  const enYeni = adresliler.map((a) => a.tarih ?? '').reduce((en, t) => (t > en ? t : en), '')
  const kokGirdisi: YaziHaritaGirdisi = enYeni === '' ? { url: SITE_KOKU + kok } : { url: SITE_KOKU + kok, lastModified: enYeni }
  return [
    kokGirdisi,
    ...adresliler.map((a): YaziHaritaGirdisi => (a.tarih === null ? { url: SITE_KOKU + a.adres } : { url: SITE_KOKU + a.adres, lastModified: a.tarih })),
  ]
}
