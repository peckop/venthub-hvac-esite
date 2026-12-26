/**
 * Liste tercihleri tarayıcıda (şartname D-1, LK-2, LK-13, LB-2). Depo ENJEKTE edilir (`DepoBenzeri`); bozuk, boş ya da erişilemeyen
 * değerde varsayılana düşülür, hiçbir hata dışarı çıkmaz. Yalnız KOD saklanır (görünüm kipi, süzgeç kodu, kimlik listesi): kişisel veri
 * (ad, e-posta, arama metni) bu dosya üzerinden depoya yazılmaz.
 * Anahtar öneki `vh-liste-` (prototip: `vh-liste-gor-<liste>`, `vh-liste-sira-<ekran>`).
 *
 * ALT-476 (TSR-299) KAPSAM: anahtar sonuna `@<kullanıcı+kiracı>` eklenebilir (`kapsam`, `ds/listing/DepoKapsami.ts` `depoKapsami`): aynı tarayıcıda iki kişinin ya da iki firmanın ayarı karışmaz.
 * Kayıt kimliği taşıyan sıra kaydı (LK-13) kapsam OLMADAN yazılmaz (kimlik bilinmiyorsa gizli şey saklanmaz); kimlik taşımayan görünüş tercihi eski anahtarında kalır.
 * Arama metni bu dosyadan HİÇBİR koşulda depoya yazılmaz.
 */

import { kapsamliAnahtar } from '@/components/ds/listing/depo-kapsami-saf'

export interface DepoBenzeri {
  getItem(anahtar: string): string | null
  setItem(anahtar: string, deger: string): void
  removeItem(anahtar: string): void
}

export type GorunumKipi = 'tablo' | 'kart'
export const GORUNUM_KIPLERI: readonly GorunumKipi[] = ['tablo', 'kart']

export const TERCIH_ONEKI = 'vh-liste-'
const anahtarTemizle = (ad: string): string => ad.replace(/[^\p{L}\p{N}_-]+/gu, '-')

export const gorunumAnahtari = (liste: string, kapsam: string | null = null): string => kapsamliAnahtar(`${TERCIH_ONEKI}gor-${anahtarTemizle(liste)}`, kapsam)
export const siraKaydiAnahtari = (ekran: string, kapsam: string | null = null): string => kapsamliAnahtar(`${TERCIH_ONEKI}sira-${anahtarTemizle(ekran)}`, kapsam)

/** Tarayıcı deposu; kapalı ya da erişilemezse null (çağıran varsayılanla devam eder). */
export function tarayiciDeposu(tur: 'local' | 'session'): DepoBenzeri | null {
  try {
    if (typeof window === 'undefined') return null
    return tur === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

export function gorunumOku(depo: DepoBenzeri | null, liste: string, kapsam: string | null = null): GorunumKipi {
  try {
    const v = depo?.getItem(gorunumAnahtari(liste, kapsam)) ?? null
    return v !== null && (GORUNUM_KIPLERI as readonly string[]).includes(v) ? (v as GorunumKipi) : 'tablo'
  } catch {
    return 'tablo'
  }
}

export function gorunumYaz(depo: DepoBenzeri | null, liste: string, kip: GorunumKipi, kapsam: string | null = null): void {
  try {
    depo?.setItem(gorunumAnahtari(liste, kapsam), kip)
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
export function siraKaydiYaz(depo: DepoBenzeri | null, ekran: string, ids: readonly string[], kapsam: string | null): void {
  // Kapsamsız (kullanıcı+kiracı bilinmiyor) kayıt kimliği listesi yazılmaz: bir sonraki kullanıcı önceki kişinin süzgeç sonucunu görmesin.
  if (kapsam === null) return
  try {
    depo?.setItem(siraKaydiAnahtari(ekran, kapsam), JSON.stringify(ids))
  } catch {
    // Depolama kapalı ya da kota dolu: kayıt kartı tüm kayıt sırasına düşer.
  }
}

export function siraKaydiOku(depo: DepoBenzeri | null, ekran: string, kapsam: string | null): string[] | null {
  if (kapsam === null) return null
  try {
    const ham = depo?.getItem(siraKaydiAnahtari(ekran, kapsam)) ?? null
    if (ham === null) return null
    const v: unknown = JSON.parse(ham)
    return Array.isArray(v) && v.every((x): x is string => typeof x === 'string') ? v : null
  } catch {
    return null
  }
}
