/**
 * Liste tercihleri tarayıcıda (şartname D-1, LK-2, LK-13, LB-2). Depo ENJEKTE edilir (`DepoBenzeri`); bozuk, boş ya da erişilemeyen
 * değerde varsayılana düşülür, hiçbir hata dışarı çıkmaz. Yalnız KOD saklanır (görünüm kipi, süzgeç kodu, kimlik listesi): kişisel veri
 * (ad, e-posta, arama metni) bu dosya üzerinden depoya yazılmaz.
 * Anahtar öneki `vh-liste-` (prototip: `vh-liste-gor-<liste>`, `vh-liste-sira-<ekran>`).
 */

export interface DepoBenzeri {
  getItem(anahtar: string): string | null
  setItem(anahtar: string, deger: string): void
  removeItem(anahtar: string): void
}

export type GorunumKipi = 'tablo' | 'kart'
export const GORUNUM_KIPLERI: readonly GorunumKipi[] = ['tablo', 'kart']

export const TERCIH_ONEKI = 'vh-liste-'
const anahtarTemizle = (ad: string): string => ad.replace(/[^\p{L}\p{N}_-]+/gu, '-')

export const gorunumAnahtari = (liste: string): string => `${TERCIH_ONEKI}gor-${anahtarTemizle(liste)}`
export const siraKaydiAnahtari = (ekran: string): string => `${TERCIH_ONEKI}sira-${anahtarTemizle(ekran)}`

/** Tarayıcı deposu; kapalı ya da erişilemezse null (çağıran varsayılanla devam eder). */
export function tarayiciDeposu(tur: 'local' | 'session'): DepoBenzeri | null {
  try {
    if (typeof window === 'undefined') return null
    return tur === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

export function gorunumOku(depo: DepoBenzeri | null, liste: string): GorunumKipi {
  try {
    const v = depo?.getItem(gorunumAnahtari(liste)) ?? null
    return v !== null && (GORUNUM_KIPLERI as readonly string[]).includes(v) ? (v as GorunumKipi) : 'tablo'
  } catch {
    return 'tablo'
  }
}

export function gorunumYaz(depo: DepoBenzeri | null, liste: string, kip: GorunumKipi): void {
  try {
    depo?.setItem(gorunumAnahtari(liste), kip)
  } catch {
    // Depolama kapalı ya da dolu: seçim yalnız oturumda kalır.
  }
}

/** Geçerli küme dışı değer yok sayılır (`gecerli` boşsa her dolu değer geçerli). */
export function saklananOku(depo: DepoBenzeri | null, anahtar: string, gecerli: readonly string[] = []): string | null {
  try {
    const v = depo?.getItem(anahtar) ?? null
    if (v === null || v === '') return null
    return gecerli.length === 0 || gecerli.includes(v) ? v : null
  } catch {
    return null
  }
}

export function saklananYaz(depo: DepoBenzeri | null, anahtar: string, deger: string | null): void {
  try {
    if (deger === null || deger === '') depo?.removeItem(anahtar)
    else depo?.setItem(anahtar, deger)
  } catch {
    // Depolama kapalı: seçim yalnız oturumda kalır.
  }
}

/** LK-13: süzülmüş ve sıralı kimlik listesi oturum deposuna; kayıt kartındaki önceki/sonraki bu sıraya göre gezer. */
export function siraKaydiYaz(depo: DepoBenzeri | null, ekran: string, ids: readonly string[]): void {
  try {
    depo?.setItem(siraKaydiAnahtari(ekran), JSON.stringify(ids))
  } catch {
    // Depolama kapalı ya da kota dolu: kayıt kartı tüm kayıt sırasına düşer.
  }
}

export function siraKaydiOku(depo: DepoBenzeri | null, ekran: string): string[] | null {
  try {
    const ham = depo?.getItem(siraKaydiAnahtari(ekran)) ?? null
    if (ham === null) return null
    const v: unknown = JSON.parse(ham)
    return Array.isArray(v) && v.every((x): x is string => typeof x === 'string') ? v : null
  } catch {
    return null
  }
}
