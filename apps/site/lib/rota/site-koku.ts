/**
 * Sitenin tam adres kökü (ALT-372): canonical ve hreflang bağlantıları göreli (`/tr/destek`) değil tam adres
 * (`https://yeni.venthub.com.tr/tr/destek`) olmalıdır. Alan adı kodda sabit değildir; tek kaynak derleme anında
 * verilen `NEXT_PUBLIC_SITE_KOKU` değeridir (önizleme `https://yeni.venthub.com.tr`, alan adı geçişinden sonra
 * `https://venthub.com.tr`). Değer verilmezse ya da geçersizse ÖNİZLEME adresine düşer: yanlış yapılandırma
 * önizlemeyi canlı siteye canonical yapıp canlı sitenin dizinini bozamaz.
 */

/** Değer yoksa ya da geçersizse kullanılan güvenli varsayılan (önizleme). */
export const VARSAYILAN_SITE_KOKU = 'https://yeni.venthub.com.tr'

/**
 * Ham değeri `https://alan.adi` kök biçimine çevirir: yalnız https, yol/sorgu/parça yok, sondaki eğik çizgi atılır.
 * Geçersizse `null`.
 */
export function siteKokunuCoz(ham: string | undefined): string | null {
  const deger = ham?.trim()
  if (!deger) return null
  let adres: URL
  try {
    adres = new URL(deger)
  } catch {
    return null
  }
  if (adres.protocol !== 'https:') return null
  if (adres.username || adres.password || adres.search || adres.hash) return null
  if (adres.pathname !== '/') return null
  return adres.origin
}

/** Sitenin tam adres kökü (sonunda eğik çizgi yok). Derleme anında gömülen tek ortam değerinden okunur. */
export function siteKoku(ham: string | undefined = process.env.NEXT_PUBLIC_SITE_KOKU): string {
  return siteKokunuCoz(ham) ?? VARSAYILAN_SITE_KOKU
}
