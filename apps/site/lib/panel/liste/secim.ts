/**
 * Seçim kuralı (URN-435, OPS kararı; eski LK-10/D-6 "süzgeçte temizle" kuralının yerine). Saf.
 * Seçim sayfa, sıralama, arama ve süzgeç değişince KALIR: gizli (süzgeç dışı kalan) satırlar da seçili sayılır ve toplu çubuk onları da sayar.
 * Seçimi yalnız çubuktaki × ("Seçimi kaldır") ya da başarılı bir toplu iş temizler (`topluSonrasiSecim`, LK-19). Gruplama ve özet görünümü seçimi etkilemez.
 */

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

/** "Süzgece uyan satırların hepsini seç": mevcut seçim sırası korunur, yeni kimlikler sona eklenir, yinelenen kimlik tek sayılır (çubuk sayısı = benzersiz kimlik sayısı). */
export function seciminUstuneEkle(secili: readonly string[], eklenecek: readonly string[]): string[] {
  return [...new Set([...secili, ...eklenecek])]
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
