/**
 * Teklif onay ekranının SAF biçim yardımcıları (STS-52, TSR-200): tarih, süre, para, adet, iskonto. İstemci bileşeni de içe alır,
 * bu yüzden zod, sözlük ve sunucu modülü İÇERMEZ (kural 4). Model ve zod'lu yardımcılar `gorunum.ts`'tedir (burayı yeniden dışa açar).
 */
import type { Dil } from '@/lib/dil'

export type TeklifParaBirimi = 'TRY' | 'USD' | 'EUR'

/** Süre uyarı eşiği (gün): bu değer ve altı uyarı bandı çıkarır (TO-10, mantık dosyası `gun <= 3`). */
export const UYARI_ESIGI_GUN = 3

const ISO_GUN = /^(\d{4})-(\d{2})-(\d{2})/

/** `YYYY-MM-DD` (ya da tam ISO) başının gün sayısı (UTC gece yarısı, ms); geçersizse null. */
function gunDamgasi(iso: string | null): number | null {
  if (iso === null) return null
  const m = ISO_GUN.exec(iso)
  if (m === null) return null
  const [, y, a, g] = m
  const t = Date.UTC(Number(y), Number(a) - 1, Number(g))
  return Number.isNaN(t) ? null : t
}

/** Bugünün Türkiye günü (`YYYY-MM-DD`). Sayfa çağırır; görünüm bugünü prop olarak alır, saat okumaz. */
export function bugunIso(simdi: Date): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(simdi)
}

/**
 * Geçerlilik gününe kalan gün: bugün 0, yarın 1, dün -1. Geçerlilik ya da bugün çözülemezse null (süre bilgisi yok).
 * Mantık dosyasıyla aynı: `Math.round((geçerlilik - bugün) / 864e5)`.
 */
export function kalanGun(gecerlilik: string | null, bugun: string): number | null {
  const son = gunDamgasi(gecerlilik)
  const simdi = gunDamgasi(bugun)
  if (son === null || simdi === null) return null
  return Math.round((son - simdi) / 86_400_000)
}

const PARA_SIMGESI: Readonly<Record<TeklifParaBirimi, string>> = { TRY: '₺', USD: '$', EUR: '€' }

/**
 * Para yazımı: iki ondalık, binlik ayraçlı, simge SONDA ("14.976,58 ₺"); her yerde ve İKİ DİLDE aynı tr-TR ortak biçimleyici
 * (Tasarım kararı 22 Aralık: EN sayfada da "14.976,58 ₺"; dile göre değişmez).
 */
export function paraYaz(tutar: number, para: TeklifParaBirimi): string {
  // Sayı olmayan tutar "0,00" diye yazılmaz (sahte sıfır müşteriyi yanıltır); çizgi yazılır, "NaN" ekrana çıkmaz.
  if (typeof tutar !== 'number' || !Number.isFinite(tutar)) return '–'
  const sayi = tutar.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${sayi} ${PARA_SIMGESI[para]}`
}

/**
 * ÖZET para yazımı (özet şeridi ve karar kutusundaki genel toplam): simge ÖNDE ("₺14.976,58"). Prototipte iki yerde de katalog biçimleyicisi
 * (simge önde) kullanılır; kalem tablosu ve toplamlar ise `paraYaz` ile simge sonda kalır (prototip: şerit "₺14.976,58", tablo "6.240,24 ₺").
 * Sayı kısmı `paraYaz` ile aynıdır (tr-TR, iki ondalık, iki dilde aynı); sayı olmayan tutar çizgi olur.
 */
export function ozetParaYaz(tutar: number, para: TeklifParaBirimi): string {
  if (typeof tutar !== 'number' || !Number.isFinite(tutar)) return '–'
  const sayi = tutar.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${PARA_SIMGESI[para]}${sayi}`
}

/** `2026-12-22` → `22.12.2026`; boş ya da çözülemeyen değer için boş dize. */
export function tarihYaz(iso: string | null): string {
  if (iso === null) return ''
  const m = ISO_GUN.exec(iso)
  return m === null ? '' : `${m[3]}.${m[2]}.${m[1]}`
}

/** `[10, 5, 0]` → `%10 + %5` (yalnız sıfırdan büyükler); iskonto yoksa boş dize (TO-5). */
export function iskontoYaz(iskontolar: readonly number[]): string {
  return iskontolar
    .filter((x) => Number.isFinite(x) && x > 0)
    .map((x) => `%${String(x).replace('.', ',')}`)
    .join(' + ')
}

/** Adet yazımı: TR'de ondalık virgül (`2,5`), EN'de nokta. */
export function miktarYaz(miktar: number, dil: Dil): string {
  return dil === 'tr' ? String(miktar).replace('.', ',') : String(miktar)
}
