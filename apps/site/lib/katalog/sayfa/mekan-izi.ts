/**
 * Mekân izi (URN-262 AN-35): ana sayfada bir mekân seçilince tarayıcı oturumuna `{ id, ad }` yazılır; seri, ürün ve teklif formu "o mekândan
 * geldiniz" bilgisini buradan okur. Prototip: `katalog.js` `mekanKoy` (`sessionStorage['vh-mekan']`). Yalnız tarayıcıda çalışır, sunucuya hiçbir şey gitmez.
 *
 * Yazım yalnız TIKLAMADA olur (prototip `onClick`); paylaşılan `?mekan=` bağlantısıyla açılış ya da geri tuşu izi yazmaz. Genel (boş kod) izi siler.
 * Depo kapalı ya da dolu ise iz yazılmaz, sayfa bozulmaz.
 */
export const MEKAN_IZI_ANAHTARI = 'vh-mekan'

export interface MekanIzi {
  id: string
  ad: string
}

function oturumDeposu(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

/** Mekân (ya da bina) seçildi: izi yazar. `ad` seçilen kaydın o dildeki adıdır. Kod boşsa (Genel) izi siler. */
export function mekanIziYaz(id: string, ad: string): void {
  const depo = oturumDeposu()
  if (depo === null) return
  try {
    if (id === '') depo.removeItem(MEKAN_IZI_ANAHTARI)
    else depo.setItem(MEKAN_IZI_ANAHTARI, JSON.stringify({ id, ad }))
  } catch {
    // Depo dolu ya da yazma yasak: iz yok, seçim yine çalışır.
  }
}

/** Okuyan sayfalar için: iz yoksa, bozuksa ya da depo kapalıysa `null` (depodaki metin güvenilmez girdidir). */
export function mekanIziOku(): MekanIzi | null {
  const depo = oturumDeposu()
  if (depo === null) return null
  try {
    const ham = depo.getItem(MEKAN_IZI_ANAHTARI)
    if (ham === null) return null
    const veri: unknown = JSON.parse(ham)
    if (typeof veri !== 'object' || veri === null) return null
    const { id, ad } = veri as Record<string, unknown>
    return typeof id === 'string' && id !== '' && typeof ad === 'string' ? { id, ad } : null
  } catch {
    return null
  }
}
