/**
 * Marka süzgeci adres parçası (UK-26/27, URN-319 K3): `#marka=vortice,seat`; küçük harf, boşluk tire. Ürünler kökü, ürün türü sayfası ve ürün
 * grubu sayfası AYNI parçayı okur (kök, tür bağlantılarına `#marka=` taşır). SAF: adres okuması çağıranda.
 */

/** Marka adı ya da kodu → adres anahtarı. */
export const markaAnahtari = (m: string): string => m.trim().toLocaleLowerCase('en-US').replace(/\s+/g, '-')

/** `#marka=a,b` (ya da `marka=a,b`) parçasından anahtarlar; parça yoksa boş. */
export function markalariOku(parca: string): string[] {
  const kaynak = parca.startsWith('#') ? parca.slice(1) : parca
  const deger = new URLSearchParams(kaynak).get('marka')
  return deger === null ? [] : deger.split(',').map(markaAnahtari).filter((m) => m !== '')
}

/**
 * Adres parçasındaki marka anahtarlarından, sayfadaki modellerin GERÇEK marka adları (süzgeç değeri); listede olmayan marka yok sayılır
 * (uydurma süzgeç yok). `kodlar`: marka adı → adres anahtarları (kod, slug); verilmezse yalnız ad anahtarı eşleşir.
 */
export function markaSecimi(parca: string, adlar: readonly string[], kodlar?: ReadonlyMap<string, readonly string[]>): string[] {
  const istenen = markalariOku(parca)
  if (istenen.length === 0) return []
  const benzersiz = [...new Set(adlar.filter((a) => a !== ''))]
  return benzersiz.filter((ad) => istenen.includes(markaAnahtari(ad)) || (kodlar?.get(ad) ?? []).some((k) => istenen.includes(k)))
}
