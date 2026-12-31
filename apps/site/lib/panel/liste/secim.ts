/**
 * Seçim kuralı (URN-435, OPS kararı; prototip iki kural taşır, liste başına ZORUNLU `secimKurali` ile seçilir). Saf.
 *  - `'dusur'` (prototip urunler-mantik/teklifler-mantik/cariler-mantik/panel-fiyatlar `yaz`: `secili: []`): ARAMA, SÜZGEÇ ve SAYFA değişince seçim düşer;
 *    SIRALAMA (onSira, setState) seçimi düşürmez. Sıralama değişince sayfa 1'e döner; sayfa değişimi sıralamadan geliyorsa seçim KALIR.
 *  - `'kal'` (prototip ortak liste-kalip.js: Ürün ilişkileri, Talepler): arama, süzgeç, sıralama ve sayfa seçimi düşürmez; gizli (süzgeç dışı) satırlar da seçili sayılır.
 * İki kuralda da seçimi çubuktaki × ("Seçimi kaldır") ya da başarılı bir toplu iş temizler (`topluSonrasiSecim`, LK-19). Gruplama ve özet görünümü seçimi etkilemez.
 */
export type SecimKurali = 'dusur' | 'kal'

/** Seçim kuralının baktığı liste durumu (adres durumunun bu işe yarayan dilimi). */
export interface SecimDurumu {
  readonly arama: string
  readonly suzgec: Readonly<Record<string, string>>
  readonly sayfa: number
  readonly sira: { readonly id: string; readonly yon: string } | null
}

const suzgecAnahtari = (s: Readonly<Record<string, string>>): string => JSON.stringify(Object.entries(s).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
const siraAnahtari = (s: SecimDurumu['sira']): string => (s === null ? '' : `${s.id}:${s.yon}`)

/**
 * Liste durumu değişince seçimin yeni hâli. `'kal'`: aynen. `'dusur'`: arama ya da süzgeç değiştiyse boş; sıralama değiştiyse (sayfa onunla 1'e döner) aynen;
 * yalnız sayfa değiştiyse boş. Değişiklik yoksa AYNI dizi (referans) döner, çağıran gereksiz yeniden çizim yapmaz.
 */
export function seciminYeniDurumda(kural: SecimKurali, eski: SecimDurumu, yeni: SecimDurumu, secili: readonly string[]): readonly string[] {
  if (kural === 'kal' || secili.length === 0) return secili
  if (eski.arama !== yeni.arama || suzgecAnahtari(eski.suzgec) !== suzgecAnahtari(yeni.suzgec)) return []
  const siraDegisti = siraAnahtari(eski.sira) !== siraAnahtari(yeni.sira)
  if (!siraDegisti && eski.sayfa !== yeni.sayfa) return []
  return secili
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
