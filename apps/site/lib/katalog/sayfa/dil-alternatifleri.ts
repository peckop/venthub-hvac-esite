import { DILLER, type Dil } from '@/lib/dil'

/**
 * Sayfanın hreflang haritası (URN-356): sayfası olan her dilin adresi (kendisi dahil, karşılıklı) + `x-default`. Birden çok dilde sayfası olan
 * her dizine açık sayfa üç bağlantı taşır (`tr`, `en`, `x-default`); `x-default` varsayılan dilin (tr) adresidir, o dilde sayfa yoksa
 * bulunan ilk dilin adresi. Tek dilli sayfada (örn. yalnız Türkçe rehber yazısı) hreflang yazılmaz: harita boş döner, çağıran yalnız canonical verir.
 * Adresler her zaman çağıranın rota modülünden verdiği değerdir (tam adrese çözme `metadataBase`, `siteKoku()`: tek ortam değeri).
 */
export function dilAlternatifleri(adresler: Partial<Record<Dil, string | null | undefined>>): Record<string, string> {
  const languages: Record<string, string> = {}
  for (const dil of DILLER) {
    const adres = adresler[dil]
    if (typeof adres === 'string' && adres !== '') languages[dil] = adres
  }
  const adlar = Object.keys(languages)
  if (adlar.length < 2) return {}
  languages['x-default'] = languages['tr'] ?? (languages[adlar[0] as string] as string)
  return languages
}

/** Rota tablosundan okunan her dil adresini (`adres(dil)`) hreflang haritasına çevirir; canonical bu dilin adresidir. */
export function dilAlternatifleriKur(adres: (dil: Dil) => string | null | undefined, dil: Dil): { canonical: string | undefined; languages: Record<string, string> } {
  const adresler: Partial<Record<Dil, string | null | undefined>> = {}
  for (const d of DILLER) adresler[d] = adres(d)
  const canonical = adresler[dil]
  return { canonical: typeof canonical === 'string' && canonical !== '' ? canonical : undefined, languages: dilAlternatifleri(adresler) }
}
