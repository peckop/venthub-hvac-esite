import type { Dil } from '@/lib/dil'

/**
 * Ses basıncı (Lp) ölçüm mesafesi (URN-341): kademe satırında `katalog_model_kademe.ses_lp_mesafe_m` (metre; `null` = bilinmiyor). Vitrin bu değeri
 * VERİDEN okur: sabit "3 m" yazılmaz. 2 m ve 3 m değerleri aynı kıyasa girmez (2 m'de ölçülen Lp 3 m'dekinden yüksek çıkar; "daha sessiz" demek
 * yanlış iddiadır): aynı yüzeyde birden çok mesafe varsa mesafe HÜCREDE yazılır ve değerler mesafeye göre ayrı kümelenir.
 *
 * Teknik alanı `noise_lpa_3m_db` mesafesi adında yazılı 3 m'dir (`SES_ALANI_MESAFESI_M`, `ses-alani.ts`); bu modül yalnız kademe mesafesini yönetir.
 */

/**
 * Ham mesafeyi (metre) sayıya çevirir: sonlu ve > 0 sayı (ya da sayı yazan metin: PostgREST `numeric` kolonunu sayı verir, yine de metin gelirse okunur).
 * Boş, sıfır, negatif, sayı olmayan değer `null` (bilinmiyor) olur: uydurma mesafe yazılmaz.
 */
export function mesafeOku(ham: unknown): number | null {
  const d = typeof ham === 'string' && ham.trim() !== '' ? Number(ham) : ham
  return typeof d === 'number' && Number.isFinite(d) && d > 0 ? d : null
}

/** Bir yüzeydeki değerlerin mesafe durumu: hiçbirinin mesafesi yok · hepsi aynı bilinen mesafe · karışık (iki ayrı mesafe ya da bilinen + bilinmeyen). */
export type MesafeKumesi = { tur: 'yok' } | { tur: 'tek'; m: number } | { tur: 'karisik' }

export function mesafeKumesi(mesafeler: ReadonlyArray<number | null>): MesafeKumesi {
  const bilinen = new Set(mesafeler.filter((m): m is number => m !== null))
  if (bilinen.size === 0) return { tur: 'yok' }
  const [ilk] = [...bilinen]
  if (bilinen.size === 1 && ilk !== undefined && mesafeler.every((m) => m !== null)) return { tur: 'tek', m: ilk }
  return { tur: 'karisik' }
}

/** Yüzeyde başlığa tek mesafe yazılabilir mi: yalnız hepsi aynı bilinen mesafedeyse. Değilse `null` (başlıkta mesafe iddiası yok). */
export const baslikMesafesi = (k: MesafeKumesi): number | null => (k.tur === 'tek' ? k.m : null)

/** Mesafe sayısı dile göre ("2", "1,5" · "1.5"); birimi (m) sözlük şablonundadır. */
export function mesafeYaz(m: number, dil: Dil): string {
  return new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { maximumFractionDigits: 2 }).format(m)
}

/**
 * Kayıtları mesafeye göre ayırır: önce bilinen mesafeler küçükten büyüğe, bilinmeyenler (`m: null`) en sonda. Kayıt sırası her grupta korunur.
 * Seri ses tablosu ve aile ses kartları bunu kullanır: farklı mesafe aynı kıyasa (sıralama, "en sessiz" cümlesi, çubuk ölçeği) girmez.
 */
export function mesafeyeGoreAyir<T>(kayitlar: readonly T[], mesafe: (k: T) => number | null): Array<{ m: number | null; kayitlar: T[] }> {
  const gruplar = new Map<number | null, T[]>()
  for (const k of kayitlar) {
    const m = mesafe(k)
    gruplar.set(m, [...(gruplar.get(m) ?? []), k])
  }
  return [...gruplar.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a - b))
    .map(([m, grup]) => ({ m, kayitlar: grup }))
}
