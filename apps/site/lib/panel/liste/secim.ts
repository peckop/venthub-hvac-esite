import type { ListeDurumu } from './tipler'

/**
 * Seçim kuralı (şartname LK-10, D-6). Saf.
 * Sayfa ya da sıralama değişince seçim KALIR; süzgeç ya da arama değişince TEMİZLENİR (görünmeyen satıra toplu işlem riski).
 * Gruplama ve özet görünümü seçimi etkilemez.
 */
export function secimiKoru(onceki: ListeDurumu, yeni: ListeDurumu, secili: readonly string[]): string[] {
  const suzgecAyni =
    Object.keys(onceki.suzgec).length === Object.keys(yeni.suzgec).length && Object.entries(onceki.suzgec).every(([k, v]) => yeni.suzgec[k] === v)
  return suzgecAyni && onceki.arama === yeni.arama ? [...secili] : []
}

/** Kimlik listesinden kayıt haritası: seçili kayıtlar başka sayfadaysa elde kalsın (sunucu kipinde dışa aktarma için). */
export function seciliKayitlar<T>(ids: readonly string[], gorunen: readonly T[], kimlik: (k: T) => string, onceki: ReadonlyMap<string, T>): Map<string, T> {
  const yeni = new Map<string, T>()
  for (const k of gorunen) yeni.set(kimlik(k), k)
  const sonuc = new Map<string, T>()
  for (const id of ids) {
    const k = yeni.get(id) ?? onceki.get(id)
    if (k !== undefined) sonuc.set(id, k)
  }
  return sonuc
}

/** LK-19: toplu işlem kısmen başarısızsa seçim yalnız hatalı satırlarla kalır. */
export interface TopluSonuc {
  basarili: readonly string[]
  hatali: readonly string[]
}
export function topluSonrasiSecim(secili: readonly string[], sonuc: TopluSonuc | undefined): string[] {
  if (sonuc === undefined) return [...secili]
  return secili.filter((id) => sonuc.hatali.includes(id))
}
