/**
 * Mekân izi (URN-262 AN-35): ana sayfada bir mekân seçilince tarayıcı oturumuna `{ id, ad }` yazılır; seri, ürün ve teklif formu "o mekândan
 * geldiniz" bilgisini buradan okur. Prototip: `katalog.js` `mekanKoy` (`sessionStorage['vh-mekan']`). Yalnız tarayıcıda çalışır, sunucuya hiçbir şey gitmez.
 *
 * Yazım iki yerde olur: ana sayfada mekân seçilince (prototip `onClick`) ve uygulama alanı (bina türü, mekân) sayfası AÇILIRKEN (UA-65, `MekanIziYazici`; prototip
 * `KT.mekanKoy` sayfa açılışında da yazar). Ana sayfada paylaşılan `?mekan=` bağlantısıyla açılış ya da geri tuşu izi yazmaz. Genel (boş kod) izi siler.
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

/** Mekân (ya da bina) seçildi: izi yazar. `ad` seçilen kaydın `dil` dilindeki adıdır (okuyan başka dilde sayfada yanlış dilde ad göstermesin diye yazılır). Kod boşsa (Genel) izi siler. */
export function mekanIziYaz(id: string, ad: string, dil?: string): void {
  const depo = oturumDeposu()
  if (depo === null) return
  try {
    if (id === '') depo.removeItem(MEKAN_IZI_ANAHTARI)
    else depo.setItem(MEKAN_IZI_ANAHTARI, JSON.stringify(dil === undefined ? { id, ad } : { id, ad, dil }))
  } catch {
    // Depo dolu ya da yazma yasak: iz yok, seçim yine çalışır.
  }
}

/** `useSyncExternalStore` anlık görüntüsü: iz metni olduğu gibi (değişmedikçe aynı dizgi); yoksa ya da depo kapalıysa `null`. */
export function mekanIziHam(): string | null {
  const depo = oturumDeposu()
  if (depo === null) return null
  try {
    return depo.getItem(MEKAN_IZI_ANAHTARI)
  } catch {
    return null
  }
}

/** Okuyan sayfalar için: iz yoksa, bozuksa ya da depo kapalıysa `null` (depodaki metin güvenilmez girdidir). `dil` verilirse ve iz başka dilde yazılmışsa `null` (ad sayfanın dilinde yazılır). */
export function mekanIziOku(dil?: string): MekanIzi | null {
  const depo = oturumDeposu()
  if (depo === null) return null
  try {
    const ham = depo.getItem(MEKAN_IZI_ANAHTARI)
    if (ham === null) return null
    const veri: unknown = JSON.parse(ham)
    if (typeof veri !== 'object' || veri === null) return null
    const { id, ad, dil: yazilanDil } = veri as Record<string, unknown>
    if (dil !== undefined && typeof yazilanDil === 'string' && yazilanDil !== dil) return null
    return typeof id === 'string' && id !== '' && typeof ad === 'string' ? { id, ad } : null
  } catch {
    return null
  }
}
